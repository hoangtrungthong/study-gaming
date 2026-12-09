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

export type GrantSource = 'web_transfer' | 'google_play' | 'admin';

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
  checkedAt: string;
}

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
    return google ? createHmac('sha256', google.hmacKey).update(userId).digest('hex') : null;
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
      checkedAt: this.clock.now().toISOString(),
    };
  }
}
