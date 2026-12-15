import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, desc, eq, inArray, isNull, ne, type InferSelectModel } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service.js';
import { Clock, DAY, HOUR } from '../common/clock.js';
import { maskEmail } from '../common/email.js';
import { AppError } from '../common/errors.js';
import { DB } from '../common/tokens.js';
import type { Database, Tx } from '../db/db.js';
import { auditLogs, entitlementGrants, storePurchases, users } from '../db/schema.js';
import type { AuthUser } from '../auth/session.service.js';
import type { BillingConfig, GooglePlayConfig } from './config.js';
import { EntitlementService } from './entitlement.service.js';
import type { GooglePlayClient, ProductPurchase, VoidedPurchase } from './google-play.client.js';
import { BILLING_CONFIG, GOOGLE_PLAY_CLIENT } from './tokens.js';

export type StorePurchaseRow = InferSelectModel<typeof storePurchases>;

export type VerifyResult =
  | { status: 'granted'; noAds: true }
  | { status: 'pending'; noAds: false }
  /** Giao dịch đã gắn với tài khoản khác (CC-15); máy vẫn không quảng cáo theo tài khoản cửa hàng. */
  | { status: 'owned_by_other'; noAds: true; maskedEmail: string | null };

/** Token chỉ ghi 8 ký tự cuối ra log / giao diện quản trị (Yêu cầu 10.4). */
export const tokenTail = (token: string) => `…${token.slice(-8)}`;

/** Voided Purchases API chỉ trả 30 ngày gần nhất. */
const VOIDED_WINDOW_MS = 30 * DAY;
/** Chồng lên lần chạy trước để không lỡ giao dịch ghi muộn (design §3.6). */
const VOIDED_OVERLAP_MS = HOUR;
const VOIDED_SYNC_ACTION = 'google.voided_sync';

/** Google Play ở máy chủ (design §3.6, CC-12..15). */
@Injectable()
export class GooglePlayService {
  private readonly logger = new Logger('GooglePlay');

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(BILLING_CONFIG) private readonly config: BillingConfig,
    @Inject(GOOGLE_PLAY_CLIENT) private readonly client: GooglePlayClient | null,
    private readonly entitlements: EntitlementService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  private google(): { config: GooglePlayConfig; client: GooglePlayClient } {
    if (!this.config.google || !this.client) {
      throw new AppError('google_play_unavailable', 'Chưa mua được qua Google Play. Thử lại sau.', 503);
    }
    return { config: this.config.google, client: this.client };
  }

  /**
   * Xác minh một giao dịch ở máy chủ Google trước khi cấp quyền (Yêu cầu 4.4–4.8). Đã đăng nhập thì gắn giao dịch vào tài
   * khoản (chưa gắn ai); chưa đăng nhập thì lưu `user_id = null`. Máy chủ gọi acknowledge sau khi đã ghi quyền; lỗi
   * acknowledge thì lần verify sau thử lại (Google hoàn tiền giao dịch không xác nhận trong 3 ngày).
   */
  async verify(user: AuthUser | null, input: { productId: string; purchaseToken: string }): Promise<VerifyResult> {
    const { config, client } = this.google();
    const tail = tokenTail(input.purchaseToken);
    if (input.productId !== config.productId) {
      this.logger.warn({ tail }, 'Google Play: sai mã sản phẩm');
      throw new AppError('wrong_product', 'Sản phẩm không đúng.', 400);
    }
    const purchase = await client.getProduct(input.productId, input.purchaseToken);
    if (!purchase) {
      this.logger.warn({ tail }, 'Google Play: token không hợp lệ');
      throw new AppError('invalid_token', 'Giao dịch không hợp lệ.', 400);
    }
    // Giao dịch mua kèm `obfuscatedAccountId` của tài khoản khác (hoặc của tài khoản đã xoá): không gắn vào người đang gọi.
    // Máy vẫn được bỏ quảng cáo theo tài khoản cửa hàng (CC-15); chỉ gắn tài khoản khi mã khớp hoặc giao dịch không có mã.
    const expected = user ? this.entitlements.purchaseAccountId(user.id) : null;
    const mismatch = !!(
      user &&
      purchase.obfuscatedExternalAccountId &&
      purchase.obfuscatedExternalAccountId !== expected
    );
    const binder = mismatch ? null : user;
    if (mismatch) this.logger.warn({ tail }, 'Google Play: giao dịch mua bằng tài khoản khác, không gắn');
    if (purchase.purchaseState === 2) {
      await this.db.transaction((tx) => this.upsert(tx, input, purchase, binder, 'pending'));
      return { status: 'pending', noAds: false };
    }
    if (purchase.purchaseState !== 0) {
      this.logger.warn({ tail }, 'Google Play: giao dịch chưa mua / đã huỷ');
      throw new AppError('not_purchased', 'Giao dịch chưa hoàn tất hoặc đã huỷ.', 400);
    }
    const sp = await this.db.transaction(async (tx) => {
      const row = await this.upsert(tx, input, purchase, binder, 'purchased');
      if (row.state === 'voided') throw new AppError('not_purchased', 'Giao dịch chưa hoàn tất hoặc đã huỷ.', 400);
      await this.entitlements.grant(
        tx,
        { userId: row.userId, source: 'google_play', storePurchaseId: row.id },
        'system:google',
      );
      // Giao dịch mua lúc chưa đăng nhập vừa được gắn tài khoản: nguồn quyền theo về tài khoản đó
      if (row.userId) {
        await tx
          .update(entitlementGrants)
          .set({ userId: row.userId })
          .where(and(eq(entitlementGrants.storePurchaseId, row.id), isNull(entitlementGrants.userId)));
      }
      return row;
    });
    if (!sp.acknowledged) await this.acknowledge(client, sp.id, input);
    if (user && (mismatch || (sp.userId && sp.userId !== user.id))) {
      const [owner] = sp.userId
        ? await this.db.select({ email: users.email }).from(users).where(eq(users.id, sp.userId))
        : [];
      return { status: 'owned_by_other', noAds: true, maskedEmail: owner ? maskEmail(owner.email) : null };
    }
    return { status: 'granted', noAds: true };
  }

  /** Thêm / cập nhật dòng `store_purchases` theo `purchase_token` (khoá dòng); gắn tài khoản khi chưa gắn ai (CC-15). */
  private async upsert(
    tx: Tx,
    input: { productId: string; purchaseToken: string },
    purchase: ProductPurchase,
    user: AuthUser | null,
    state: 'pending' | 'purchased',
  ): Promise<StorePurchaseRow> {
    const fields = {
      productId: input.productId,
      orderIdStore: purchase.orderId ?? null,
      obfuscatedAccountId: purchase.obfuscatedExternalAccountId ?? null,
      purchaseTime: purchase.purchaseTimeMillis ? new Date(Number(purchase.purchaseTimeMillis)) : null,
      regionCode: purchase.regionCode ?? null,
    };
    const [have] = await tx
      .select()
      .from(storePurchases)
      .where(and(eq(storePurchases.store, 'google_play'), eq(storePurchases.purchaseToken, input.purchaseToken)))
      .for('update');
    if (!have) {
      const [row] = await tx
        .insert(storePurchases)
        .values({
          ...fields,
          purchaseToken: input.purchaseToken,
          userId: user?.id ?? null,
          state,
          createdAt: this.clock.now(),
        })
        .onConflictDoNothing()
        .returning();
      // Hai lần verify cùng token chạy song song: lần thua đọc lại dòng vừa được tạo
      return row ?? this.upsert(tx, input, purchase, user, state);
    }
    if (have.state === 'voided') return have;
    const [row] = await tx
      .update(storePurchases)
      .set({ ...fields, state, userId: have.userId ?? user?.id ?? null })
      .where(eq(storePurchases.id, have.id))
      .returning();
    return row!;
  }

  private async acknowledge(
    client: GooglePlayClient,
    id: string,
    input: { productId: string; purchaseToken: string },
  ): Promise<void> {
    try {
      await client.acknowledge(input.productId, input.purchaseToken);
      await this.db.update(storePurchases).set({ acknowledged: true }).where(eq(storePurchases.id, id));
    } catch (error) {
      this.logger.warn(
        { tail: tokenTail(input.purchaseToken), error: (error as Error).message },
        'Google Play: chưa xác nhận được',
      );
    }
  }

  /** Gộp giao dịch đang có trên máy vào tài khoản sau khi đăng nhập (Yêu cầu 4.8); token lỗi không chặn token khác. */
  async claim(user: AuthUser, tokens: { productId: string; purchaseToken: string }[]) {
    const results: (VerifyResult | { status: 'error'; code: string })[] = [];
    for (const token of tokens) {
      try {
        results.push(await this.verify(user, token));
      } catch (error) {
        if (!(error instanceof AppError) || error.status >= 500) throw error;
        results.push({ status: 'error', code: error.code });
      }
    }
    return { noAds: await this.entitlements.adFree(user.id), results };
  }

  /**
   * Lệnh định kỳ mỗi ngày (CC-14): đọc giao dịch bị hoàn / huỷ / chargeback từ Voided Purchases API, thu hồi nguồn
   * `google_play` tương ứng, ghi audit. Mốc bắt đầu = lần chạy trước − 1 giờ (tối đa 30 ngày).
   */
  async syncVoided(): Promise<number> {
    const { client } = this.google();
    const now = this.clock.now().getTime();
    // Mốc lần chạy trước ghi trong audit theo đồng hồ của máy chủ (`ranAt`), không theo `created_at` của CSDL
    const [last] = await this.db
      .select({ after: auditLogs.after })
      .from(auditLogs)
      .where(eq(auditLogs.action, VOIDED_SYNC_ACTION))
      .orderBy(desc(auditLogs.id))
      .limit(1);
    const lastRun = Date.parse((last?.after as { ranAt?: string } | undefined)?.ranAt ?? '');
    const start = Math.max(now - VOIDED_WINDOW_MS, (Number.isNaN(lastRun) ? 0 : lastRun) - VOIDED_OVERLAP_MS);
    let revoked = 0;
    let page: string | undefined;
    do {
      const { items, nextPageToken } = await client.listVoided(start, page);
      const tokens = items.map((i) => i.purchaseToken).filter((t): t is string => !!t);
      if (tokens.length) revoked += await this.voidTokens(items, tokens);
      page = nextPageToken ?? undefined;
    } while (page);
    await this.audit.write({
      actor: 'system:google',
      action: VOIDED_SYNC_ACTION,
      targetType: 'store_purchase',
      targetId: 'batch',
      after: { revoked, startTime: new Date(start).toISOString(), ranAt: new Date(now).toISOString() },
    });
    return revoked;
  }

  private async voidTokens(items: VoidedPurchase[], tokens: string[]): Promise<number> {
    return this.db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(storePurchases)
        .where(
          and(
            eq(storePurchases.store, 'google_play'),
            inArray(storePurchases.purchaseToken, tokens),
            ne(storePurchases.state, 'voided'),
          ),
        )
        .for('update');
      for (const row of rows) {
        const item = items.find((i) => i.purchaseToken === row.purchaseToken)!;
        const reason = item.voidedReason ?? null;
        await tx
          .update(storePurchases)
          .set({
            state: 'voided',
            voidedAt: item.voidedTimeMillis ? new Date(Number(item.voidedTimeMillis)) : this.clock.now(),
            voidedReason: reason,
          })
          .where(eq(storePurchases.id, row.id));
        const grants = await tx
          .select({ id: entitlementGrants.id })
          .from(entitlementGrants)
          .where(eq(entitlementGrants.storePurchaseId, row.id));
        for (const grant of grants) {
          await this.entitlements.revoke(tx, grant.id, `google_voided:${reason ?? 'unknown'}`, 'system:google');
        }
      }
      return rows.length;
    });
  }
}
