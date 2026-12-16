/** `59.000 đ` (vi-VN). */
export function money(amount: number): string {
  return `${amount.toLocaleString('vi-VN')} đ`;
}

/** Ngày giờ theo giờ Việt Nam; trống thì `—`. */
export function when(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

/** Tên trạng thái đơn / giao dịch / quyền để hiện. */
export const STATUS_NAMES: Record<string, string> = {
  pending: 'Chờ chuyển khoản',
  underpaid: 'Thiếu tiền',
  overpaid: 'Thừa tiền',
  paid: 'Đã thanh toán',
  expired: 'Hết hạn',
  rejected: 'Bị từ chối',
  refunded: 'Đã hoàn tiền',
  cancelled: 'Đã huỷ',
  unmatched: 'Chưa khớp',
  extra: 'Chuyển thừa / trùng',
  applied: 'Đã khớp',
  active: 'Còn hiệu lực',
  revoked: 'Đã thu hồi',
  purchased: 'Đã mua',
  voided: 'Đã hoàn / huỷ',
  web_transfer: 'Chuyển khoản',
  google_play: 'Google Play',
  app_store: 'App Store',
  admin: 'Cấp tay',
};

export const statusName = (status: string) => STATUS_NAMES[status] ?? status;

/** Ngày `YYYY-MM-DD` theo giờ Việt Nam. */
export function vnDate(date: Date): string {
  return new Date(date.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}
