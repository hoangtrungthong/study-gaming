/** Email đã chuẩn hoá: bỏ khoảng trắng hai đầu, NFC, chữ thường (Yêu cầu 5.1). */
export function normalizeEmail(email: string): string {
  return email.trim().normalize('NFC').toLowerCase();
}

/** Kiểm định dạng đơn giản (một `@`, tên miền có dấu chấm, không khoảng trắng), độ dài ≤ 254. */
export function isValidEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** Email đã che để in / hiển thị: `a***@gmail.com`. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at <= 0) return '***';
  return `${email[0]}***${email.slice(at)}`;
}
