import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { and, eq, isNotNull, lt } from 'drizzle-orm';
import { Clock, DAY } from '../common/clock.js';
import { DB } from '../common/tokens.js';
import type { Database, Tx } from '../db/db.js';
import { bankTransactions, entitlementGrants, orders, storePurchases, webhookEvents } from '../db/schema.js';
import type { AccountDeletionHook } from '../account/account.service.js';
import { disabledParts, type BillingConfig } from './config.js';
import { GooglePlayService } from './google-play.service.js';
import { OrderService } from './order.service.js';
import { BILLING_CONFIG } from './tokens.js';

/** CC-23: xoá nội dung chuyển khoản của giao dịch đã khớp sau 90 ngày; nhật ký webhook giữ 90 ngày. */
export const BILLING_RETENTION_MS = 90 * DAY;

/** Lệnh định kỳ của mua hàng (design §3): hết hạn đơn, Voided Purchases, dọn dữ liệu cũ. Lỗi chỉ ghi log, lần sau chạy lại. */
@Injectable()
export class BillingMaintenanceService implements OnApplicationBootstrap {
  private readonly logger = new Logger('BillingCron');

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(BILLING_CONFIG) private readonly config: BillingConfig,
    private readonly orders: OrderService,
    private readonly google: GooglePlayService,
    private readonly clock: Clock,
  ) {}

  /** Một dòng log lúc khởi động nêu phần mua hàng đang tắt vì thiếu biến (design §3.1). */
  onApplicationBootstrap(): void {
    const off = disabledParts(this.config);
    if (off.length) this.logger.warn(`Đang tắt: ${off.join('; ')}`);
  }

  /** Bỏ nội dung chuyển khoản của giao dịch `applied` quá 90 ngày (giữ mã đơn, số tiền), xoá `webhook_events` quá 90 ngày. */
  async purgeOld(): Promise<{ contents: number; events: number }> {
    const cutoff = new Date(this.clock.now().getTime() - BILLING_RETENTION_MS);
    const contents = await this.db
      .update(bankTransactions)
      .set({ content: null })
      .where(
        and(
          eq(bankTransactions.status, 'applied'),
          isNotNull(bankTransactions.content),
          lt(bankTransactions.receivedAt, cutoff),
        ),
      );
    const events = await this.db.delete(webhookEvents).where(lt(webhookEvents.receivedAt, cutoff));
    return { contents: contents.rowCount ?? 0, events: events.rowCount ?? 0 };
  }

  private async run(name: string, job: () => Promise<unknown>): Promise<void> {
    try {
      const result = await job();
      this.logger.log({ job: name, result }, 'Xong lệnh định kỳ');
    } catch (error) {
      this.logger.error({ job: name, error: (error as Error).message }, 'Lệnh định kỳ lỗi');
    }
  }

  @Cron('*/10 * * * *', { name: 'billing-expire' })
  expireOrders(): Promise<void> {
    return this.run('expire', () => this.orders.expireDue());
  }

  @Cron('30 4 * * *', { name: 'billing-voided', timeZone: 'Asia/Ho_Chi_Minh' })
  async voided(): Promise<void> {
    if (this.config.google) await this.run('voided', () => this.google.syncVoided());
  }

  @Cron('15 3 * * *', { name: 'billing-purge', timeZone: 'Asia/Ho_Chi_Minh' })
  purge(): Promise<void> {
    return this.run('purge', () => this.purgeOld());
  }
}

/**
 * Xoá tài khoản (mvp-accounts CC-16): bỏ liên kết đơn, giao dịch cửa hàng, nguồn quyền với tài khoản (giữ số liệu cho kế
 * toán) trong cùng giao dịch xoá. Giao dịch Google Play bỏ gắn nên lần "Khôi phục" sau gắn được vào tài khoản mới.
 */
export class BillingDeletionHook implements AccountDeletionHook {
  async onAccountDelete(tx: Tx, userId: string): Promise<void> {
    await tx.update(entitlementGrants).set({ userId: null }).where(eq(entitlementGrants.userId, userId));
    await tx.update(orders).set({ userId: null }).where(eq(orders.userId, userId));
    await tx.update(storePurchases).set({ userId: null }).where(eq(storePurchases.userId, userId));
  }
}
