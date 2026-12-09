import { safeLocalStorage } from '../ads/storage';

/** Đơn chuyển khoản máy chủ trả (`apps/server/src/billing/order.service.ts`, `OrderView`). */
export interface TransferOrderView {
  code: string;
  status: 'pending' | 'underpaid' | 'paid' | 'expired' | 'rejected' | 'refunded' | 'cancelled';
  amount: number;
  listPrice: number;
  priceKind: 'standard' | 'launch';
  paidAmount: number;
  remaining: number;
  expiresAt: string;
  decisionNote: string | null;
  bank: { bin: string; accountNo: string; accountName: string; shortName: string } | null;
  qrPayload: string | null;
}

/** Đơn đang chờ lưu trên máy để mở lại khi mất mạng (design §6). Không có thông tin cá nhân. */
export const ORDER_KEY = 'tomo.order.v1';

const OPEN = ['pending', 'underpaid'];

/** Hỏi trạng thái mỗi 3 giây khi màn đang hiện, dừng sau 30 phút (CC-10). */
export const POLL_MS = 3000;
export const POLL_LIMIT_MS = 30 * 60_000;

export function readSavedOrder(
  storage: Pick<Storage, 'getItem'> | null = safeLocalStorage(),
): TransferOrderView | null {
  try {
    const raw = JSON.parse(storage?.getItem(ORDER_KEY) ?? 'null') as TransferOrderView | null;
    return raw && typeof raw.code === 'string' && OPEN.includes(raw.status) ? raw : null;
  } catch {
    return null;
  }
}

/** Đơn còn mở thì lưu, xong / hết hạn thì xoá. */
export function saveOrder(
  order: TransferOrderView,
  storage: Pick<Storage, 'setItem' | 'removeItem'> | null = safeLocalStorage(),
): void {
  try {
    if (OPEN.includes(order.status)) storage?.setItem(ORDER_KEY, JSON.stringify(order));
    else storage?.removeItem(ORDER_KEY);
  } catch {
    // Chế độ riêng tư / đầy bộ nhớ: chỉ mất khả năng xem lại khi mất mạng
  }
}

/** `59.000 đ`. */
export const money = (amount: number) => `${amount.toLocaleString('vi-VN')} đ`;

/** Còn bao lâu tới hạn: `23:59:10`; hết hạn thì `00:00:00`. */
export function countdown(expiresAt: string, now: number): string {
  const left = Math.max(0, Math.floor((Date.parse(expiresAt) - now) / 1000));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(left / 3600))}:${pad(Math.floor((left % 3600) / 60))}:${pad(left % 60)}`;
}
