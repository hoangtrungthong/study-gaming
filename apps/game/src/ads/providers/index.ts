import type { AdProvider, Platform } from '../types';
import { noopProvider } from './noop';

/**
 * Chọn nhà cung cấp (design §Tầng 1). `__ADS_ENABLED__` / `__ADS_FAKE__` là hằng thay lúc build: tắt quảng cáo thì các nhánh
 * `import()` là mã chết, bản build không có chunk `fake` / `adsense`. App (Android / iOS) dùng `noop` cho tới khi có
 * provider `admob` (task 7, cần dự án Capacitor của mvp-android).
 */
export function loadProvider(platform: Platform): Promise<AdProvider> {
  if (!__ADS_ENABLED__) return Promise.resolve(noopProvider);
  if (__ADS_FAKE__) return import('./fake').then((m) => m.fakeProvider);
  if (platform === 'web') return import('./adsense').then((m) => m.adsenseProvider);
  return Promise.resolve(noopProvider);
}
