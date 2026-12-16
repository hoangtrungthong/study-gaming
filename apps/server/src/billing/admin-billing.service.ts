import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gte, ilike, inArray, lt, or, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { AuditService } from '../audit/audit.service.js';
import { Clock, DAY } from '../common/clock.js';
import { normalizeEmail } from '../common/email.js';
import { AppError } from '../common/errors.js';
import { DB } from '../common/tokens.js';
import type { Database, Tx } from '../db/db.js';
import { auditLogs, bankTransactions, entitlementGrants, orders, storePurchases, users } from '../db/schema.js';
import { parseVnTime, type BillingConfig } from './config.js';
import { EntitlementService } from './entitlement.service.js';
import { tokenTail } from './google-play.service.js';
import { FINAL_STATUSES, type OrderRow, type OrderStatus } from './payment.js';
import { PaymentRecorder } from './payment-recorder.js';
import { BILLING_CONFIG } from './tokens.js';

export const PAGE_SIZE = 50;
/** Phần Google giữ lại (chương trình phí 15%, CC-24): doanh thu ước tính = số giao dịch × giá × 85%. */
export const GOOGLE_SHARE = 0.85;
const TZ = 'Asia/Ho_Chi_Minh';

export interface RevenueRow {
  period: string;
  webOrders: number;
  webAmount: number;
  webRefunded: number;
  googlePurchases: number;
  googleEstimate: number;
  googleVoided: number;
}

const actorOf = (adminId: string) => `admin:${adminId}`;
const orderSnapshot = (o: OrderRow) => ({ status: o.status, paidAmount: o.paidAmount, overpaid: o.overpaid });

/** Thao tác quản trị (Yêu cầu 5, 6, 9). Mọi thao tác đổi trạng thái khoá dòng, kiểm trạng thái, ghi audit cùng giao dịch. */
@Injectable()
export class AdminBillingService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(BILLING_CONFIG) private readonly config: BillingConfig,
    private readonly entitlements: EntitlementService,
    private readonly recorder: PaymentRecorder,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  /** Danh sách đơn: lọc trạng thái (`overpaid` là cờ), tìm theo mã đơn hoặc email người mua. */
  async listOrders(query: { status?: string; q?: string; page: number }) {
    const where: SQL[] = [];
    if (query.status === 'overpaid') where.push(eq(orders.overpaid, true));
    else if (query.status) where.push(eq(orders.status, query.status));
    const q = query.q?.trim();
    if (q) where.push(or(eq(orders.code, q.toUpperCase()), ilike(users.email, `%${q.replace(/[%_\\]/g, '')}%`))!);
    const rows = await this.db
      .select({ order: orders, email: users.email })
      .from(orders)
      .leftJoin(users, eq(users.id, orders.userId))
      .where(and(...where))
      .orderBy(desc(orders.createdAt))
      .limit(PAGE_SIZE)
      .offset((query.page - 1) * PAGE_SIZE);
    return { page: query.page, items: rows.map((r) => ({ ...r.order, email: r.email })) };
  }

  /** Giao dịch chờ xử lý tay: `unmatched` / `extra` (mặc định cả hai). */
  async listTransactions(status?: 'unmatched' | 'extra') {
    const items = await this.db
      .select()
      .from(bankTransactions)
      .where(inArray(bankTransactions.status, status ? [status] : ['unmatched', 'extra']))
      .orderBy(desc(bankTransactions.receivedAt))
      .limit(200);
    return { items };
  }

  private async lockOrder(tx: Tx, orderId: string): Promise<OrderRow> {
    const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).for('update');
    if (!order) throw new AppError('order_not_found', 'Không tìm thấy đơn này.', 404);
    return order;
  }

  private assertOpen(order: OrderRow): void {
    if (FINAL_STATUSES.includes(order.status as OrderStatus)) {
      throw new AppError('order_final', 'Đơn đã xử lý xong, không đổi được nữa.', 409);
    }
  }

  private async lockUnmatched(tx: Tx, transactionId: string) {
    const [bankTx] = await tx
      .select()
      .from(bankTransactions)
      .where(eq(bankTransactions.id, transactionId))
      .for('update');
    if (!bankTx) throw new AppError('transaction_not_found', 'Không tìm thấy giao dịch này.', 404);
    if (bankTx.status !== 'unmatched' || bankTx.orderId) {
      throw new AppError('transaction_used', 'Giao dịch này đã được gán vào đơn.', 409);
    }
    return bankTx;
  }

  /**
   * Duyệt đơn (Yêu cầu 5.3): gắn giao dịch khớp (nếu chọn) hoặc ghi "đã đối chiếu sao kê", đơn sang `paid`, cấp quyền.
   * Không chọn giao dịch thì số tiền nhận ghi bằng số phải trả (quản trị đã thấy tiền trên sao kê).
   */
  async approve(adminId: string, orderId: string, input: { transactionId?: string; note: string }) {
    const actor = actorOf(adminId);
    return this.db.transaction(async (tx) => {
      // Khoá giao dịch trước rồi mới tới đơn, cùng thứ tự với `assign` (tránh khoá chéo khi hai quản trị bấm cùng lúc)
      const bankTx = input.transactionId ? await this.lockUnmatched(tx, input.transactionId) : null;
      const order = await this.lockOrder(tx, orderId);
      this.assertOpen(order);
      let paidAmount = Math.max(order.paidAmount, order.amount);
      if (bankTx) {
        paidAmount = order.paidAmount + bankTx.amount;
        await tx
          .update(bankTransactions)
          .set({ status: 'applied', orderId: order.id, assignedBy: adminId })
          .where(eq(bankTransactions.id, bankTx.id));
      }
      const now = this.clock.now();
      const after = { status: 'paid' as const, paidAmount, overpaid: paidAmount > order.amount };
      const [row] = await tx
        .update(orders)
        .set({ ...after, paidAt: now, decidedBy: adminId, decisionNote: input.note, updatedAt: now })
        .where(eq(orders.id, order.id))
        .returning();
      await this.audit.write(
        {
          actor,
          action: 'order.approve',
          targetType: 'order',
          targetId: order.id,
          before: orderSnapshot(order),
          after: { ...after, transactionId: input.transactionId ?? null },
          reason: input.note,
        },
        tx,
      );
      await this.entitlements.grant(tx, { userId: order.userId, source: 'web_transfer', orderId: order.id }, actor);
      await this.recorder.closeOtherPending(tx, order, now);
      return row!;
    });
  }

  /** Từ chối đơn, lý do bắt buộc (người mua thấy lý do). */
  async reject(adminId: string, orderId: string, reason: string) {
    return this.db.transaction(async (tx) => {
      const order = await this.lockOrder(tx, orderId);
      this.assertOpen(order);
      const [row] = await tx
        .update(orders)
        .set({ status: 'rejected', decidedBy: adminId, decisionNote: reason, updatedAt: this.clock.now() })
        .where(eq(orders.id, order.id))
        .returning();
      await this.audit.write(
        {
          actor: actorOf(adminId),
          action: 'order.reject',
          targetType: 'order',
          targetId: order.id,
          before: orderSnapshot(order),
          after: { status: 'rejected' },
          reason,
        },
        tx,
      );
      return row!;
    });
  }

  /** Gán giao dịch `unmatched` vào một đơn chưa xong; cộng tiền theo bảng design §3.5 (đủ thì mở khoá). */
  async assign(adminId: string, transactionId: string, orderId: string) {
    const actor = actorOf(adminId);
    return this.db.transaction(async (tx) => {
      const bankTx = await this.lockUnmatched(tx, transactionId);
      const order = await this.lockOrder(tx, orderId);
      this.assertOpen(order);
      const applied = await this.recorder.apply(tx, order, { id: bankTx.id, amount: bankTx.amount }, actor);
      if (applied === 'unmatched') {
        throw new AppError(
          'order_conflict',
          'Người mua đang có đơn khác còn mở. Duyệt đơn đó hoặc cấp quyền tay.',
          409,
        );
      }
      await tx.update(bankTransactions).set({ assignedBy: adminId }).where(eq(bankTransactions.id, bankTx.id));
      await this.audit.write(
        {
          actor,
          action: 'bank_tx.assign',
          targetType: 'bank_transaction',
          targetId: bankTx.id,
          before: { status: 'unmatched', orderId: null },
          after: { orderId: order.id },
        },
        tx,
      );
      const [row] = await tx.select().from(orders).where(eq(orders.id, order.id));
      return row!;
    });
  }

  /** Đã hoàn tiền (CC-20): chỉ đơn `paid`; thu hồi nguồn quyền của đơn. */
  async refunded(adminId: string, orderId: string, note: string) {
    const actor = actorOf(adminId);
    return this.db.transaction(async (tx) => {
      const order = await this.lockOrder(tx, orderId);
      if (order.status !== 'paid') throw new AppError('order_not_paid', 'Chỉ hoàn tiền được đơn đã thanh toán.', 409);
      const [row] = await tx
        .update(orders)
        .set({ status: 'refunded', decidedBy: adminId, decisionNote: note, updatedAt: this.clock.now() })
        .where(eq(orders.id, order.id))
        .returning();
      await this.audit.write(
        {
          actor,
          action: 'order.refunded',
          targetType: 'order',
          targetId: order.id,
          before: orderSnapshot(order),
          after: { status: 'refunded' },
          reason: note,
        },
        tx,
      );
      const [grant] = await tx
        .select({ id: entitlementGrants.id })
        .from(entitlementGrants)
        .where(eq(entitlementGrants.orderId, order.id));
      if (grant) await this.entitlements.revoke(tx, grant.id, 'refunded', actor);
      return row!;
    });
  }

  private async requireUser(tx: Tx, userId: string) {
    const [user] = await tx.select({ id: users.id }).from(users).where(eq(users.id, userId));
    if (!user) throw new AppError('user_not_found', 'Không tìm thấy tài khoản này.', 404);
  }

  /** Cấp quyền tay (nguồn `admin`) khi xử lý sự cố; ghi chú bắt buộc. */
  async grantManual(adminId: string, userId: string, note: string) {
    return this.db.transaction(async (tx) => {
      await this.requireUser(tx, userId);
      const id = await this.entitlements.grant(tx, { userId, source: 'admin' }, actorOf(adminId), note);
      return { id };
    });
  }

  /** Chuyển giao dịch Google Play (và nguồn quyền của nó) sang tài khoản khác (CC-15). */
  async transfer(adminId: string, storePurchaseId: string, toUserId: string, note: string) {
    return this.db.transaction(async (tx) => {
      const [sp] = await tx.select().from(storePurchases).where(eq(storePurchases.id, storePurchaseId)).for('update');
      if (!sp) throw new AppError('purchase_not_found', 'Không tìm thấy giao dịch này.', 404);
      await this.requireUser(tx, toUserId);
      await tx.update(storePurchases).set({ userId: toUserId }).where(eq(storePurchases.id, sp.id));
      await tx.update(entitlementGrants).set({ userId: toUserId }).where(eq(entitlementGrants.storePurchaseId, sp.id));
      await this.audit.write(
        {
          actor: actorOf(adminId),
          action: 'store_purchase.transfer',
          targetType: 'store_purchase',
          targetId: sp.id,
          before: { userId: sp.userId },
          after: { userId: toUserId },
          reason: note,
        },
        tx,
      );
      return { id: sp.id, userId: toUserId };
    });
  }

  /** Tra người dùng theo email (Yêu cầu 5.6): nguồn quyền, đơn, giao dịch cửa hàng (token chỉ 8 ký tự cuối). */
  async findUser(email: string) {
    const [user] = await this.db
      .select({ id: users.id, email: users.email, role: users.role, createdAt: users.createdAt })
      .from(users)
      .where(eq(users.email, normalizeEmail(email)));
    if (!user) throw new AppError('user_not_found', 'Không tìm thấy tài khoản này.', 404);
    const [grants, userOrders, purchases] = await Promise.all([
      this.db.select().from(entitlementGrants).where(eq(entitlementGrants.userId, user.id)),
      this.db.select().from(orders).where(eq(orders.userId, user.id)).orderBy(desc(orders.createdAt)),
      this.db.select().from(storePurchases).where(eq(storePurchases.userId, user.id)),
    ]);
    return {
      user,
      grants,
      orders: userOrders,
      storePurchases: purchases.map(({ purchaseToken, ...rest }) => ({ ...rest, tokenTail: tokenTail(purchaseToken) })),
    };
  }

  /** Nhật ký theo đối tượng (Yêu cầu 6.3), mới nhất trước. */
  async auditTrail(query: { targetType?: string; targetId?: string }) {
    const where: SQL[] = [];
    if (query.targetType) where.push(eq(auditLogs.targetType, query.targetType));
    if (query.targetId) where.push(eq(auditLogs.targetId, query.targetId));
    const items = await this.db
      .select()
      .from(auditLogs)
      .where(and(...where))
      .orderBy(desc(auditLogs.id))
      .limit(200);
    return { items };
  }

  /**
   * Doanh thu theo ngày / tháng giờ Việt Nam (CC-24, Yêu cầu 9): web là tiền thật nhận (`paid_amount` của đơn `paid`), đơn
   * `refunded` đếm riêng; Google Play là ước tính. `from`, `to` là ngày `YYYY-MM-DD`, tính cả ngày `to`.
   */
  async revenue(query: { from: string; to: string; group: 'day' | 'month' }): Promise<RevenueRow[]> {
    const from = parseVnTime(query.from);
    const toDay = parseVnTime(query.to);
    if (!from || !toDay || from > toDay) throw new AppError('bad_range', 'Khoảng ngày không hợp lệ.', 400);
    const to = new Date(toDay.getTime() + DAY);
    const format = query.group === 'day' ? 'YYYY-MM-DD' : 'YYYY-MM';
    const bucket = (column: AnyPgColumn) => sql<string>`to_char(${column} at time zone ${TZ}, ${format})`;
    const web = await this.db
      .select({
        period: bucket(orders.paidAt),
        paid: sql<number>`count(*) filter (where ${orders.status} = 'paid')::int`,
        amount: sql<number>`coalesce(sum(${orders.paidAmount}) filter (where ${orders.status} = 'paid'), 0)::int`,
        refunded: sql<number>`count(*) filter (where ${orders.status} = 'refunded')::int`,
      })
      .from(orders)
      .where(and(inArray(orders.status, ['paid', 'refunded']), gte(orders.paidAt, from), lt(orders.paidAt, to)))
      .groupBy(sql`1`);
    const google = await this.db
      .select({
        period: bucket(storePurchases.purchaseTime),
        purchased: sql<number>`count(*) filter (where ${storePurchases.state} = 'purchased')::int`,
        voided: sql<number>`count(*) filter (where ${storePurchases.state} = 'voided')::int`,
      })
      .from(storePurchases)
      .where(
        and(
          eq(storePurchases.store, 'google_play'),
          inArray(storePurchases.state, ['purchased', 'voided']),
          gte(storePurchases.purchaseTime, from),
          lt(storePurchases.purchaseTime, to),
        ),
      )
      .groupBy(sql`1`);
    const price = this.config.googlePrice;
    const periods = [...new Set([...web.map((r) => r.period), ...google.map((r) => r.period)])].sort();
    return periods.map((period) => {
      const w = web.find((r) => r.period === period);
      const g = google.find((r) => r.period === period);
      return {
        period,
        webOrders: w?.paid ?? 0,
        webAmount: w?.amount ?? 0,
        webRefunded: w?.refunded ?? 0,
        googlePurchases: g?.purchased ?? 0,
        googleEstimate: Math.round((g?.purchased ?? 0) * price * GOOGLE_SHARE),
        googleVoided: g?.voided ?? 0,
      };
    });
  }
}

/** CSV doanh thu (dấu phẩy, dòng tiêu đề tiếng Việt không dấu cho Excel đọc đúng). */
export function revenueCsv(rows: RevenueRow[]): string {
  const header = 'ky,so_don_web,tien_web,don_web_hoan,giao_dich_google,uoc_tinh_google,google_hoan_huy';
  const lines = rows.map((r) =>
    [r.period, r.webOrders, r.webAmount, r.webRefunded, r.googlePurchases, r.googleEstimate, r.googleVoided].join(','),
  );
  return `${[header, ...lines].join('\n')}\n`;
}
