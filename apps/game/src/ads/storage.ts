/** `localStorage` của trình duyệt; chế độ riêng tư chặn cả việc đọc thì `null` (quảng cáo, quyền đã mua vẫn chạy trong phiên). */
export function safeLocalStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
