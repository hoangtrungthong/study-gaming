import { randomInt } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, lt } from 'drizzle-orm';
import { buildVietQrPayload, generateOrderCode } from '@study/content';
import { AuditService } from '../audit/audit.service.js';
import { Clock, HOUR } from '../common/clock.js';
import { AppError } from '../common/errors.js';
import { SlidingWindow } from '../common/rate.js';
import { DB } from '../common/tokens.js';
import type { Database, Executor } from '../db/db.js';
import { orders } from '../db/schema.js';
import type { BankAccount, BillingConfig } from './config.js';
import { EntitlementService } from './entitlement.service.js';
import { OPEN_STATUSES, type OrderRow, type OrderStatus } from './payment.js';
import { webPrice } from './pricing.js';
import { BILLING_CONFIG } from './tokens.js';

/** Đơn tạo tối đa mỗi giờ mỗi tài khoản (Yêu cầu 2.9). */
export const ORDERS_PER_HOUR = 10;
const CODE_ATTEMPTS = 5;

/** Đơn trả cho người mua (`POST /billing/orders`, `GET /billing/orders/:code`). */
export interface OrderView {
  code: string;
  status: OrderStatus;
  amount: number;
  listPrice: number;
  priceKind: 'standard' | 'launch';
  paidAmount: number;
  /** Còn thiếu (CC-8); 0 khi đã đủ. */
  remaining: number;
  expiresAt: string;
  /** Lý do từ chối (người mua thấy, Yêu cầu 2.5). */
  decisionNote: string | null;
  bank: BankAccount | null;
  /** Chuỗi VietQR cho số còn thiếu, nội dung là mã đơn; `null` khi đơn không còn nhận tiền. */
  qrPayload: string | null;
}

/** Lỗi trùng `unique` của PostgreSQL (drizzle bọc lỗi gốc trong `cause`). */
export function isUniqueViolation(error: unknown, constraint: string): boolean {
  const pg = ((error as { cause?: unknown }).cause ?? error) as { code?: string; constraint?: string };
  return pg.code === '23505' && pg.constraint === constraint;
}

/** Đơn chuyển khoản (design §3.3). */
@Injectable()
export class OrderService {
  private readonly rate = new SlidingWindow(ORDERS_PER_HOUR, HOUR);
  /** Sinh mã đơn (test thay để thử trùng mã). */
  newCode = () => generateOrderCode((max) => randomInt(max), this.config.prefix);

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(BILLING_CONFIG) private readonly config: BillingConfig,
    private readonly entitlements: EntitlementService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  /** `GET /billing/offer`: giá web hiện tại, có bán bằng chuyển khoản không, có tự xác nhận không. */
  offer() {
    const price = webPrice(this.config, this.clock.now());
    return {
      web: { amount: price.amount, listPrice: price.listPrice, launchUntil: price.launchUntil },
      transfer: this.config.bank !== null,
      autoConfirm: this.config.sepay !== null,
    };
  }

  view(order: OrderRow): OrderView {
    const status = order.status as OrderStatus;
    const remaining = Math.max(0, order.amount - order.paidAmount);
    const bank = this.config.bank;
    const open = OPEN_STATUSES.includes(status) && remaining > 0;
    return {
      code: order.code,
      status,
      amount: order.amount,
      listPrice: order.listPrice,
      priceKind: order.priceKind as 'standard' | 'launch',
      paidAmount: order.paidAmount,
      remaining,
      expiresAt: order.expiresAt.toISOString(),
      decisionNote: status === 'rejected' ? order.decisionNote : null,
      bank,
      qrPayload:
        open && bank
          ? buildVietQrPayload({ bin: bank.bin, accountNo: bank.accountNo, amount: remaining, content: order.code })
          : null,
    };
  }

  /**
   * Tạo đơn hoặc trả lại đơn đang mở (CC-7). Giá do máy chủ tính (Yêu cầu 2.2). Đã bỏ quảng cáo → 409 `already_ad_free`.
   * Hai yêu cầu cùng lúc: chỉ mục một phần chặn đơn thứ hai, yêu cầu thua đọc lại đơn đã tạo.
   */
  async create(userId: string): Promise<OrderView> {
    const now = this.clock.now();
    if (!this.config.bank)
      throw new AppError('transfer_unavailable', 'Chưa mở bán bằng chuyển khoản. Thử lại sau.', 503);
    if (await this.entitlements.adFree(userId)) {
      throw new AppError('already_ad_free', 'Bạn đã bỏ quảng cáo. Cảm ơn bạn!', 409);
    }
    const open = await this.openOrder(userId);
    if (open) return this.view(open);
    // Chỉ đếm lần tạo đơn mới: mở lại màn mua (trả đơn đang chờ) không tốn lượt
    const wait = this.rate.take(userId, now.getTime());
    if (wait > 0) {
      throw new AppError('rate_limited', 'Bạn thao tác nhiều quá. Chờ một lát rồi thử lại.', 429, {
        retryAfterSeconds: wait,
      });
    }
    const price = webPrice(this.config, now);
    for (let attempt = 1; ; attempt++) {
      const code = this.newCode();
      try {
        const [row] = await this.db
          .insert(orders)
          .values({
            code,
            userId,
            listPrice: price.listPrice,
            amount: price.amount,
            priceKind: price.kind,
            expiresAt: new Date(now.getTime() + this.config.orderTtlMs),
            createdAt: now,
            updatedAt: now,
          })
          .returning();
        return this.view(row!);
      } catch (error) {
        if (isUniqueViolation(error, 'orders_one_open_per_user')) {
          const raced = await this.openOrder(userId);
          if (raced) return this.view(raced);
        }
        if (!isUniqueViolation(error, 'orders_code_key') || attempt >= CODE_ATTEMPTS) throw error;
      }
    }
  }

  /** Đơn đang mở của tài khoản; đơn `pending` đã quá hạn thì cho hết hạn trước (Yêu cầu 2.7). */
  private async openOrder(userId: string): Promise<OrderRow | null> {
    const [row] = await this.db
      .select()
      .from(orders)
      .where(and(eq(orders.userId, userId), inArray(orders.status, [...OPEN_STATUSES])));
    if (!row) return null;
    const fresh = await this.expireIfDue(row);
    return fresh.status === 'expired' ? null : fresh;
  }

  /** Đơn `pending` quá hạn → `expired` (kiểm lại mỗi khi đọc đơn). Lần đọc song song thua thì đọc lại đơn. */
  private async expireIfDue(order: OrderRow): Promise<OrderRow> {
    const now = this.clock.now();
    if (order.status !== 'pending' || order.expiresAt > now) return order;
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(orders)
        .set({ status: 'expired', updatedAt: now })
        .where(and(eq(orders.id, order.id), eq(orders.status, 'pending')))
        .returning();
      if (!row) return (await tx.select().from(orders).where(eq(orders.id, order.id)))[0]!;
      await this.audit.write(
        {
          actor: 'system:billing',
          action: 'order.expire',
          targetType: 'order',
          targetId: order.id,
          before: { status: 'pending' },
          after: { status: 'expired' },
        },
        tx,
      );
      return row;
    });
  }

  /** Chỉ chủ đơn đọc được; đơn của người khác / không có → 404 (Yêu cầu 2.8). */
  async get(userId: string, code: string): Promise<OrderView> {
    return this.view(await this.expireIfDue(await this.owned(this.db, userId, code)));
  }

  private async owned(exec: Executor, userId: string, code: string, lock = false): Promise<OrderRow> {
    const query = exec
      .select()
      .from(orders)
      .where(and(eq(orders.code, code.toUpperCase()), eq(orders.userId, userId)));
    const [row] = lock ? await query.for('update') : await query;
    if (!row) throw new AppError('order_not_found', 'Không tìm thấy đơn này.', 404);
    return row;
  }

  /** Huỷ đơn chưa nhận đồng nào (CC-7) để tạo đơn mới. */
  async cancel(userId: string, code: string): Promise<OrderView> {
    const row = await this.db.transaction(async (tx) => {
      const order = await this.owned(tx, userId, code, true);
      if (order.status !== 'pending' || order.paidAmount > 0) {
        throw new AppError('order_not_cancellable', 'Đơn này không huỷ được nữa.', 409);
      }
      const [updated] = await tx
        .update(orders)
        .set({ status: 'cancelled', updatedAt: this.clock.now() })
        .where(eq(orders.id, order.id))
        .returning();
      await this.audit.write(
        {
          actor: `user:${userId}`,
          action: 'order.cancel',
          targetType: 'order',
          targetId: order.id,
          before: { status: 'pending' },
          after: { status: 'cancelled' },
        },
        tx,
      );
      return updated!;
    });
    return this.view(row);
  }

  /**
   * Cho hết hạn mọi đơn `pending` quá hạn (lệnh định kỳ 10 phút, design §3.3). Đơn `underpaid` không tự hết hạn (đã có tiền,
   * chờ duyệt tay, CC-8). Một dòng audit cho cả lượt (Yêu cầu 6.2).
   */
  async expireDue(): Promise<number> {
    const now = this.clock.now();
    return this.db.transaction(async (tx) => {
      const rows = await tx
        .update(orders)
        .set({ status: 'expired', updatedAt: now })
        .where(and(eq(orders.status, 'pending'), lt(orders.expiresAt, now)))
        .returning({ id: orders.id });
      if (rows.length > 0) {
        await this.audit.write(
          {
            actor: 'system:cron',
            action: 'order.expire_batch',
            targetType: 'order',
            targetId: `batch:${rows.length}`,
            after: { status: 'expired', count: rows.length, ids: rows.map((r) => r.id) },
          },
          tx,
        );
      }
      return rows.length;
    });
  }
}
