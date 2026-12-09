import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, ne } from 'drizzle-orm';
import { parseOrderCodes } from '@study/content';
import { AuditService } from '../audit/audit.service.js';
import { Clock } from '../common/clock.js';
import { DB } from '../common/tokens.js';
import type { Database, Tx } from '../db/db.js';
import { bankTransactions, orders } from '../db/schema.js';
import type { BankTxInput } from './bank-feed.js';
import type { BillingConfig } from './config.js';
import { EntitlementService } from './entitlement.service.js';
import { OPEN_STATUSES, applyPayment, type BankTxStatus, type OrderRow } from './payment.js';
import { BILLING_CONFIG } from './tokens.js';

export type RecordResult = BankTxStatus | 'duplicate';

/**
 * Ghi tiền vào đơn (design §3.5): webhook và quản trị gán tay đều đi qua đây. Chống trùng bằng `unique (provider,
 * external_id)`; khoá dòng đơn (`FOR UPDATE`) trước khi cộng tiền nên hai webhook song song cùng đơn không cộng sai.
 */
@Injectable()
export class PaymentRecorder {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(BILLING_CONFIG) private readonly config: BillingConfig,
    private readonly entitlements: EntitlementService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  /** Một khoản tiền vào từ webhook. Gửi lại cùng mã giao dịch → `duplicate`, không cộng lần hai (Yêu cầu 3.3). */
  async record(input: BankTxInput, actor: string): Promise<RecordResult> {
    return this.db.transaction(async (tx) => {
      const codes = parseOrderCodes(`${input.content ?? ''} ${input.code ?? ''}`, this.config.prefix);
      const [inserted] = await tx
        .insert(bankTransactions)
        .values({
          provider: input.provider,
          externalId: input.externalId,
          amount: input.amount,
          content: input.content,
          matchedCode: codes[0] ?? null,
          status: 'unmatched',
          bankRef: input.bankRef,
          transactionAt: input.transactionAt,
          receivedAt: this.clock.now(),
        })
        .onConflictDoNothing()
        .returning({ id: bankTransactions.id });
      if (!inserted) return 'duplicate';
      const order = codes.length ? await this.lockFirst(tx, codes) : null;
      if (!order) return 'unmatched';
      return this.apply(tx, order, { id: inserted.id, amount: input.amount }, actor);
    });
  }

  /** Đơn đầu tiên khớp theo thứ tự mã xuất hiện trong nội dung, đã khoá dòng. */
  private async lockFirst(tx: Tx, codes: string[]): Promise<OrderRow | null> {
    const rows = await tx.select().from(orders).where(inArray(orders.code, codes)).for('update');
    for (const code of codes) {
      const row = rows.find((r) => r.code === code);
      if (row) return row;
    }
    return null;
  }

  /**
   * Áp một giao dịch ngân hàng vào đơn đã khoá dòng, theo bảng design §3.5; đủ tiền thì cấp quyền. Nơi gọi chạy trong giao
   * dịch và đã khoá đơn. Trả trạng thái mới của giao dịch.
   */
  async apply(tx: Tx, order: OrderRow, bankTx: { id: string; amount: number }, actor: string): Promise<BankTxStatus> {
    let outcome = applyPayment(order, bankTx.amount);
    const now = this.clock.now();
    // Đơn hết hạn nhận thiếu tiền mà người mua đã có đơn mới đang mở: không mở lại đơn cũ (mỗi tài khoản một đơn mở, CC-7),
    // giao dịch chờ quản trị xử lý tay — tiền không bị mất, webhook không lỗi
    if (order.status === 'expired' && outcome.order?.status === 'underpaid' && order.userId) {
      const [other] = await tx
        .select({ id: orders.id })
        .from(orders)
        .where(
          and(eq(orders.userId, order.userId), inArray(orders.status, [...OPEN_STATUSES]), ne(orders.id, order.id)),
        );
      if (other) outcome = { txStatus: 'unmatched', order: null, grant: false };
    }
    await tx
      .update(bankTransactions)
      .set({
        status: outcome.txStatus,
        orderId: outcome.txStatus === 'unmatched' ? null : order.id,
        matchedCode: order.code,
      })
      .where(eq(bankTransactions.id, bankTx.id));
    if (!outcome.order) return outcome.txStatus;
    await tx
      .update(orders)
      .set({ ...outcome.order, ...(outcome.grant ? { paidAt: now } : {}), updatedAt: now })
      .where(eq(orders.id, order.id));
    await this.audit.write(
      {
        actor,
        action: 'order.payment',
        targetType: 'order',
        targetId: order.id,
        before: { status: order.status, paidAmount: order.paidAmount },
        after: outcome.order,
      },
      tx,
    );
    if (outcome.grant) {
      await this.entitlements.grant(tx, { userId: order.userId, source: 'web_transfer', orderId: order.id }, actor);
      await this.closeOtherPending(tx, order, now);
    }
    return outcome.txStatus;
  }

  /** Đơn vừa mở khoá: huỷ đơn khác đang chờ mà chưa nhận đồng nào, để người mua không chuyển tiền lần hai. */
  async closeOtherPending(tx: Tx, order: Pick<OrderRow, 'id' | 'userId'>, now: Date): Promise<void> {
    if (!order.userId) return;
    await tx
      .update(orders)
      .set({ status: 'cancelled', updatedAt: now, decisionNote: 'Đã mở khoá bằng đơn khác' })
      .where(
        and(
          eq(orders.userId, order.userId),
          eq(orders.status, 'pending'),
          eq(orders.paidAmount, 0),
          ne(orders.id, order.id),
        ),
      );
  }
}
