import type { InferSelectModel } from 'drizzle-orm';
import type { orders } from '../db/schema.js';

export type OrderRow = InferSelectModel<typeof orders>;
export type OrderStatus = 'pending' | 'underpaid' | 'paid' | 'expired' | 'rejected' | 'refunded' | 'cancelled';
export type BankTxStatus = 'applied' | 'unmatched' | 'extra' | 'ignored';

/** Trạng thái cuối: không nhận thêm tiền vào đơn, không duyệt / từ chối lại (Yêu cầu 5.8). */
export const FINAL_STATUSES: readonly OrderStatus[] = ['paid', 'rejected', 'refunded', 'cancelled'];
/** Đơn đang mở (tối đa một đơn mỗi tài khoản, CC-7). */
export const OPEN_STATUSES: readonly OrderStatus[] = ['pending', 'underpaid'];

export interface PaymentOutcome {
  /** Trạng thái giao dịch ngân hàng sau khi áp. */
  txStatus: BankTxStatus;
  /** Thay đổi của đơn; `null` khi đơn giữ nguyên. */
  order: { status: OrderStatus; paidAmount: number; overpaid: boolean } | null;
  /** Đủ tiền: cấp quyền nguồn `web_transfer`. */
  grant: boolean;
}

/**
 * Bảng design §3.5 (CC-8, CC-9): cộng một khoản tiền vào đơn. Hàm thuần; nơi gọi đã khoá dòng đơn và ghi kết quả trong cùng
 * giao dịch.
 */
export function applyPayment(
  order: Pick<OrderRow, 'status' | 'amount' | 'paidAmount'>,
  amount: number,
): PaymentOutcome {
  const status = order.status as OrderStatus;
  if (status === 'paid' || status === 'refunded') return { txStatus: 'extra', order: null, grant: false };
  if (status === 'rejected' || status === 'cancelled') return { txStatus: 'unmatched', order: null, grant: false };
  const paidAmount = order.paidAmount + amount;
  if (paidAmount >= order.amount) {
    return {
      txStatus: 'applied',
      order: { status: 'paid', paidAmount, overpaid: paidAmount > order.amount },
      grant: true,
    };
  }
  return { txStatus: 'applied', order: { status: 'underpaid', paidAmount, overpaid: false }, grant: false };
}
