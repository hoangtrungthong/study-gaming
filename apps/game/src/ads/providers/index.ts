import type { AdProvider, Platform } from '../types';
import { noopProvider } from './noop';

/**
 * Chọn nhà cung cấp (design §Tầng 1). `__ADS_ENABLED__` / `__ADS_FAKE__` là hằng thay lúc build: tắt quảng cáo thì các nhánh
 * `import()` là mã chết, bản build không có chunk `fake` / `adsense` / `admob`. Android dùng AdMob, web dùng AdSense (CC-11:
 * không AdSense trong app). iOS chưa có dự án (thiếu `GADApplicationIdentifier`, chưa xử lý hỏi theo dõi ATT) nên vẫn `noop`.
 */
export function loadProvider(platform: Platform): Promise<AdProvider> {
  if (!__ADS_ENABLED__) return Promise.resolve(noopProvider);
  if (__ADS_FAKE__) return import('./fake').then((m) => m.fakeProvider);
  if (platform === 'web') return import('./adsense').then((m) => m.adsenseProvider);
  if (platform === 'android') return import('./admob').then((m) => m.admobProvider);
  return Promise.resolve(noopProvider);
}
