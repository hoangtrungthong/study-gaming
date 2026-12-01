import { Capacitor } from '@capacitor/core';

/**
 * Đang chạy trong app Capacitor (Android) hay trên trình duyệt. Mọi nhánh "app hay web" đi qua hàm này để test chỉ cần mock
 * một chỗ (design §1).
 */
export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

/** Tên nền tảng của app (`android` / `ios`); trên trình duyệt là `web`. */
export function appPlatform(): 'android' | 'ios' | 'web' {
  if (!isNativeApp()) return 'web';
  const name = Capacitor.getPlatform();
  return name === 'android' || name === 'ios' ? name : 'web';
}
