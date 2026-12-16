import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { Clock } from '../common/clock.js';
import { maskEmail } from '../common/email.js';
import { AppError } from '../common/errors.js';
import { DB } from '../common/tokens.js';
import type { Database, Tx } from '../db/db.js';
import { entitlementGrants, storePurchases, users, webhookEvents } from '../db/schema.js';
import type { AuthUser } from '../auth/session.service.js';
import type { AppleTransaction, AppStoreClient, AppStoreError } from './app-store.client.js';
import type { AppStoreConfig, BillingConfig } from './config.js';
import { EntitlementService } from './entitlement.service.js';
import { tokenTail, type StorePurchaseRow, type VerifyResult } from './google-play.service.js';
import { APP_STORE_CLIENT, BILLING_CONFIG } from './tokens.js';

const STORE = 'app_store';
const ACTOR = 'system:apple';

/**
 * Thông báo máy chủ V2 làm mất quyền (phase-2 §9.4): `REFUND` (Apple hoàn tiền) và `REVOKE` (mất quyền chia sẻ trong gia đình).
 * Loại khác (`TEST`, `CONSUMPTION_REQUEST`, `REFUND_DECLINED`, `REFUND_REVERSED`, `ONE_TIME_CHARGE`…) chỉ ghi nhật ký
 * (**đề xuất**, chờ chốt trong spec).
 */
export const REVOKING_NOTIFICATIONS: readonly string[] = ['REFUND', 'REVOKE'];

export interface NotificationReply {
  status: number;
  body: unknown;
}

/** App Store ở máy chủ (phase-2 §9.4), theo luồng Google Play (`google-play.service.ts`). */
@Injectable()
export class AppStoreService {
  private readonly logger = new Logger('AppStore');

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(BILLING_CONFIG) private readonly config: BillingConfig,
    @Inject(APP_STORE_CLIENT) private readonly client: AppStoreClient | null,
    private readonly entitlements: EntitlementService,
    private readonly clock: Clock,
  ) {}

  private apple(): { config: AppStoreConfig; client: AppStoreClient } {
    if (!this.config.appStore || !this.client) {
      throw new AppError('app_store_unavailable', 'Chưa mua được qua App Store. Thử lại sau.', 503);
    }
    return { config: this.config.appStore, client: this.client };
  }

  /**
   * Xác minh giao dịch ký của StoreKit 2 trước khi app gọi `finish()` (P2-Q36): chữ ký, mã app, môi trường do thư viện của
   * Apple kiểm; máy chủ kiểm mã sản phẩm, `appAccountToken`, giao dịch đã hoàn. Gọi lại cùng giao dịch không cấp thêm nguồn
   * quyền (khoá `originalTransactionId`). Giao dịch mua bằng tài khoản khác hoặc chia sẻ trong gia đình không gắn vào người
   * gọi; máy vẫn bỏ quảng cáo theo tài khoản Apple (như CC-15 của Google Play).
   */
  async verify(user: AuthUser | null, input: { signedTransaction: string }): Promise<VerifyResult> {
    const { config, client } = this.apple();
    const tx = await client.transaction(input.signedTransaction).catch((error: unknown) => {
      this.logger.warn({ reason: (error as AppStoreError).reason }, 'App Store: giao dịch không hợp lệ');
      throw error;
    });
    const id = tx.originalTransactionId ?? tx.transactionId;
    if (!id) throw new AppError('invalid_transaction', 'Giao dịch không hợp lệ.', 400);
    const tail = tokenTail(id);
    if (tx.productId !== config.productId) {
      this.logger.warn({ tail }, 'App Store: sai mã sản phẩm');
      throw new AppError('wrong_product', 'Sản phẩm không đúng.', 400);
    }
    const token = tx.appAccountToken?.toLowerCase() ?? null;
    const expected = user ? this.entitlements.appAccountToken(user.id) : null;
    const family = tx.inAppOwnershipType === 'FAMILY_SHARED';
    const mismatch = !!(user && (family || (token && token !== expected)));
    if (mismatch) this.logger.warn({ tail, family }, 'App Store: giao dịch của tài khoản khác, không gắn');
    if (tx.revocationDate) {
      await this.db.transaction((db) => this.voidTransaction(db, id, tx, 'verify'));
      this.logger.warn({ tail }, 'App Store: giao dịch đã hoàn / thu hồi');
      throw new AppError('not_purchased', 'Giao dịch chưa hoàn tất hoặc đã huỷ.', 400);
    }
    const binder = mismatch ? null : user;
    const sp = await this.db.transaction(async (db) => {
      const row = await this.upsert(db, id, tx, binder);
      if (row.state === 'voided') throw new AppError('not_purchased', 'Giao dịch chưa hoàn tất hoặc đã huỷ.', 400);
      await this.entitlements.grant(db, { userId: row.userId, source: STORE, storePurchaseId: row.id }, ACTOR);
      // Giao dịch mua lúc chưa đăng nhập vừa được gắn tài khoản: nguồn quyền theo về tài khoản đó
      if (row.userId) {
        await db
          .update(entitlementGrants)
          .set({ userId: row.userId })
          .where(and(eq(entitlementGrants.storePurchaseId, row.id), isNull(entitlementGrants.userId)));
      }
      return row;
    });
    if (user && (mismatch || (sp.userId && sp.userId !== user.id))) {
      const [owner] = sp.userId
        ? await this.db.select({ email: users.email }).from(users).where(eq(users.id, sp.userId))
        : [];
      return { status: 'owned_by_other', noAds: true, maskedEmail: owner ? maskEmail(owner.email) : null };
    }
    return { status: 'granted', noAds: true };
  }

  private fields(tx: AppleTransaction) {
    return {
      productId: tx.productId ?? '',
      orderIdStore: tx.transactionId ?? null,
      obfuscatedAccountId: tx.appAccountToken?.toLowerCase() ?? null,
      purchaseTime: tx.purchaseDate ? new Date(tx.purchaseDate) : null,
      regionCode: tx.storefront?.slice(0, 4) ?? null,
      environment: tx.environment ?? null,
    };
  }

  private async lock(db: Tx, id: string): Promise<StorePurchaseRow | undefined> {
    const [row] = await db
      .select()
      .from(storePurchases)
      .where(and(eq(storePurchases.store, STORE), eq(storePurchases.purchaseToken, id)))
      .for('update');
    return row;
  }

  /** Thêm / cập nhật dòng `store_purchases` (khoá dòng); gắn tài khoản khi chưa gắn ai. Apple không có bước xác nhận. */
  private async upsert(db: Tx, id: string, tx: AppleTransaction, user: AuthUser | null): Promise<StorePurchaseRow> {
    const have = await this.lock(db, id);
    if (!have) {
      const [row] = await db
        .insert(storePurchases)
        .values({
          ...this.fields(tx),
          store: STORE,
          purchaseToken: id,
          userId: user?.id ?? null,
          state: 'purchased',
          acknowledged: true,
          createdAt: this.clock.now(),
        })
        .onConflictDoNothing()
        .returning();
      // Hai lần verify cùng giao dịch chạy song song: lần thua đọc lại dòng vừa được tạo
      return row ?? this.upsert(db, id, tx, user);
    }
    if (have.state === 'voided') return have;
    const [row] = await db
      .update(storePurchases)
      .set({
        ...this.fields(tx),
        // Giữ `appAccountToken` của lần ghi đầu (người mua); lần gửi sau từ tài khoản khác / gia đình không ghi đè
        obfuscatedAccountId: have.obfuscatedAccountId ?? this.fields(tx).obfuscatedAccountId,
        userId: have.userId ?? user?.id ?? null,
      })
      .where(eq(storePurchases.id, have.id))
      .returning();
    return row!;
  }

  /**
   * Đánh dấu giao dịch đã hoàn / thu hồi và thu hồi nguồn `app_store` của nó (nguồn khác của tài khoản còn nguyên, Yêu cầu
   * 1.5). Chưa có dòng (thông báo tới trước khi app xác minh) thì tạo dòng `voided` để lần xác minh sau không cấp quyền.
   */
  private async voidTransaction(db: Tx, id: string, tx: AppleTransaction, cause: string): Promise<boolean> {
    const reason = tx.revocationReason ?? null;
    const voided = {
      state: 'voided',
      voidedAt: tx.revocationDate ? new Date(tx.revocationDate) : this.clock.now(),
      voidedReason: reason,
    };
    const have = await this.lock(db, id);
    if (!have) {
      const inserted = await db
        .insert(storePurchases)
        .values({
          ...this.fields(tx),
          ...voided,
          store: STORE,
          purchaseToken: id,
          acknowledged: true,
          createdAt: this.clock.now(),
        })
        .onConflictDoNothing()
        .returning({ id: storePurchases.id });
      // Lần xác minh chạy song song vừa tạo dòng `purchased`: đọc lại (khoá dòng) rồi thu hồi, không bỏ mất lần hoàn tiền
      return inserted.length > 0 ? false : this.voidTransaction(db, id, tx, cause);
    }
    if (have.state === 'voided') return false;
    await db.update(storePurchases).set(voided).where(eq(storePurchases.id, have.id));
    const grants = await db
      .select({ id: entitlementGrants.id })
      .from(entitlementGrants)
      .where(eq(entitlementGrants.storePurchaseId, have.id));
    for (const grant of grants) {
      await this.entitlements.revoke(db, grant.id, `apple_${cause}:${reason ?? 'unknown'}`, ACTOR);
    }
    return true;
  }

  /**
   * `POST /billing/apple/notifications` (App Store Server Notifications V2): App Store tắt → 404; chữ ký sai → 400; chưa kiểm
   * được (OCSP) → 503 để Apple gửi lại; đúng → 200. Chỉ ghi `webhook_events` (mã thông báo, kết quả), không ghi thân.
   */
  async notify(signedPayload: string): Promise<NotificationReply> {
    if (!this.config.appStore || !this.client) {
      return { status: 404, body: { code: 'not_found', message: 'Không tìm thấy.' } };
    }
    let notification;
    try {
      notification = await this.client.notification(signedPayload);
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
      const e = error;
      await this.event(false, null, e.status === 503 ? 'retry' : 'invalid', e.status);
      this.logger.warn({ reason: (e as AppStoreError).reason }, 'App Store: thông báo không hợp lệ');
      return { status: e.status, body: { code: e.code, message: e.message } };
    }
    const { type, uuid, transaction } = notification;
    const id = transaction?.originalTransactionId ?? transaction?.transactionId;
    let result = 'ignored';
    if (REVOKING_NOTIFICATIONS.includes(type) && transaction && id) {
      const revoked = await this.db.transaction((db) => this.voidTransaction(db, id, transaction, type.toLowerCase()));
      result = revoked ? 'revoked' : 'voided';
      this.logger.warn({ tail: tokenTail(id), type, result }, 'App Store: thu hồi theo thông báo');
    }
    await this.event(true, uuid, result, 200);
    return { status: 200, body: { received: true } };
  }

  private async event(authOk: boolean, externalId: string | null, result: string, httpStatus: number): Promise<void> {
    await this.db
      .insert(webhookEvents)
      .values({ provider: STORE, receivedAt: this.clock.now(), authOk, externalId, result, httpStatus });
  }
}
