/** Đang chạy trong app Capacitor (Android) chứ không phải trình duyệt. Capacitor gắn `window.Capacitor` khi chạy trong app. */
export function isNative(scope: object = globalThis): boolean {
  const capacitor = (scope as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return capacitor?.isNativePlatform?.() === true;
}

/** Máy đang có mạng (theo trình duyệt; `false` là chắc chắn mất mạng, `true` chưa chắc máy chủ trả lời). */
export function isOnline(nav: Pick<Navigator, 'onLine'> | undefined = globalThis.navigator): boolean {
  return nav?.onLine !== false;
}
