/**
 * Trường bị che trong log (design §9, Yêu cầu phi chức năng 1): header xác thực, cookie, email, mã OTP, token (Google, Apple), gói đồng bộ.
 * Thân yêu cầu không bao giờ được log (serializer `req` chỉ giữ method, url, id — `app.module.ts`).
 */
export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  '*.email',
  '*.code',
  '*.idToken',
  '*.identityToken',
  '*.token',
  '*.docs',
  '*.content',
  '*.purchaseToken',
  '*.signedTransaction',
  '*.signedPayload',
];
