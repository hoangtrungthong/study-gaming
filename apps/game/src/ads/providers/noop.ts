import type { AdProvider } from '../types';

/** Không quảng cáo (tầng 1 tắt, hoặc nền tảng chưa có nhà cung cấp): mọi hàm trả ngay, không vẽ gì. */
export const noopProvider: AdProvider = {
  name: 'noop',
  init: async () => {},
  applyTreatment: async () => {},
  consent: async () => true,
  showRewarded: async () => 'failed',
  showInterstitial: async () => {},
  mountBanner: async () => () => {},
};
