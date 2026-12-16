import { createHmac } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service.js';
import { Clock } from '../common/clock.js';
import { DB } from '../common/tokens.js';
import type { Database, Executor } from '../db/db.js';
import { entitlementGrants } from '../db/schema.js';
import type { BillingConfig } from './config.js';
import { BILLING_CONFIG } from './tokens.js';

export type GrantSource = 'web_transfer' | 'google_play' | 'app_store' | 'admin';

export interface GrantInput {
  userId: string | null;
  source: GrantSource;
  orderId?: string;
  storePurchaseId?: string;
}

export interface Entitlements {
  noAds: boolean;
  sources: { kind: GrantSource; grantedAt: string }[];
  /** `obfuscatedAccountId` app truyền vào luồng mua Google Play; `null` khi Google Play tắt. */
  purchaseAccountId: string | null;
  /** `applicationUsername` (UUID) app truyền vào luồng mua App Store, thành `appAccountToken`; `null` khi App Store tắt. */
  appAccountToken: string | null;
  checkedAt: string;
}

/**
 * `appAccountToken` suy từ `purchaseAccountId` (phase-2 F-1, §9.4): 32 ký tự hex đầu của HMAC, đặt bit phiên bản 8 và biến thể
 * RFC 9562 cho thành UUID hợp lệ (StoreKit 2 chỉ nhận UUID, chuỗi khác bị bỏ qua). Chữ thường, như Apple trả về.
 */
export function appAccountTokenOf(purchaseAccountId: string): string {
  const hex = purchaseAccountId.slice(0, 32).toLowerCase().split('');
  hex[12] = '8';
  hex[16] = ((parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16);
  const h = hex.join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

const hmacHex = (key: string, userId: string) => createHmac('sha256', key).update(userId).digest('hex');

/**
 * Nơi duy nhất cấp / thu hồi quyền bỏ quảng cáo (Yêu cầu 1.3), luôn kèm một dòng audit trong cùng giao dịch. Cấp theo đơn /
 * giao dịch cửa hàng là idempotent nhờ `unique` (Yêu cầu 1.4); thu hồi một nguồn không đụng nguồn khác (Yêu cầu 1.5).
 */
@Injectable()
export class EntitlementService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(BILLING_CONFIG) private readonly config: BillingConfig,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  /** Trả mã nguồn vừa cấp; đã cấp cho đơn / giao dịch này rồi thì `null` (không ghi gì). */
  async grant(exec: Executor, input: GrantInput, actor: string, reason?: string): Promise<string | null> {
    const [row] = await exec
      .insert(entitlementGrants)
      .values({
        userId: input.userId,
        source: input.source,
        orderId: input.orderId ?? null,
        storePurchaseId: input.storePurchaseId ?? null,
        grantedAt: this.clock.now(),
      })
      .onConflictDoNothing()
      .returning({ id: entitlementGrants.id });
    if (!row) return null;
    await this.audit.write(
      {
        actor,
        action: 'entitlement.grant',
        targetType: 'entitlement_grant',
        targetId: row.id,
        after: { ...input, status: 'active' },
        reason,
      },
      exec,
    );
    return row.id;
  }

  /** Thu hồi một nguồn đang `active`; đã thu hồi rồi thì không làm gì. */
  async revoke(exec: Executor, grantId: string, reason: string, actor: string): Promise<boolean> {
    const rows = await exec
      .update(entitlementGrants)
      .set({ status: 'revoked', revokedAt: this.clock.now(), revokeReason: reason })
      .where(and(eq(entitlementGrants.id, grantId), eq(entitlementGrants.status, 'active')))
      .returning({ id: entitlementGrants.id });
    if (rows.length === 0) return false;
    await this.audit.write(
      {
        actor,
        action: 'entitlement.revoke',
        targetType: 'entitlement_grant',
        targetId: grantId,
        before: { status: 'active' },
        after: { status: 'revoked' },
        reason,
      },
      exec,
    );
    return true;
  }

  async adFree(userId: string, exec: Executor = this.db): Promise<boolean> {
    const [row] = await exec
      .select({ id: entitlementGrants.id })
      .from(entitlementGrants)
      .where(
        and(
          eq(entitlementGrants.userId, userId),
          eq(entitlementGrants.entitlement, 'no_ads'),
          eq(entitlementGrants.status, 'active'),
        ),
      )
      .limit(1);
    return row !== undefined;
  }

  /** `obfuscatedAccountId` (Yêu cầu 4.3): HMAC-SHA256 của `users.id`, hex 64 ký tự (giới hạn của Google). */
  purchaseAccountId(userId: string): string | null {
    const google = this.config.google;
    return google ? hmacHex(google.hmacKey, userId) : null;
  }

  /** `appAccountToken` của tài khoản (F-1); cùng khoá `PURCHASE_ACCOUNT_HMAC_KEY` nên khớp `purchaseAccountId`. */
  appAccountToken(userId: string): string | null {
    const apple = this.config.appStore;
    return apple ? appAccountTokenOf(hmacHex(apple.hmacKey, userId)) : null;
  }

  /** `GET /me/entitlements` (Yêu cầu 1.2): không có số tiền, mã giao dịch, token. */
  async forUser(userId: string): Promise<Entitlements> {
    const rows = await this.db
      .select({ kind: entitlementGrants.source, grantedAt: entitlementGrants.grantedAt })
      .from(entitlementGrants)
      .where(and(eq(entitlementGrants.userId, userId), eq(entitlementGrants.status, 'active')))
      .orderBy(asc(entitlementGrants.grantedAt));
    return {
      noAds: rows.length > 0,
      sources: rows.map((r) => ({ kind: r.kind as GrantSource, grantedAt: r.grantedAt.toISOString() })),
      purchaseAccountId: this.purchaseAccountId(userId),
      appAccountToken: this.appAccountToken(userId),
      checkedAt: this.clock.now().toISOString(),
    };
  }
}
