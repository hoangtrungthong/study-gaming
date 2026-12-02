import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/** HMAC-SHA256 với khoá `OTP_PEPPER` (CC-8): email, mã, IP không bao giờ lưu dạng gốc. */
export function hmac(pepper: string, value: string): Buffer {
  return createHmac('sha256', pepper).update(value).digest();
}

/** SHA-256 của mã phiên (bảng `sessions` chỉ lưu bản băm). */
export function sha256(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

/** So sánh hằng thời gian; khác độ dài là khác. */
export function sameBytes(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Mã phiên mới: 32 byte ngẫu nhiên, base64url (Yêu cầu 6.1). */
export function newToken(): string {
  return randomBytes(32).toString('base64url');
}
