/**
 * Tầng 1 của quảng cáo (spec mvp-ads, CC-13): hằng `define` cho `vite.config.ts`, thay thẳng để Rollup bỏ hẳn mã quảng cáo
 * khi tắt. Không đặt `ADS_ENABLED` = tắt. Nhà cung cấp giả (`ADS_PROVIDER=fake`) chỉ cho E2E: build lỗi nếu thiếu cờ
 * `ADS_E2E=1` (đặt trong `playwright.config.ts`), để bản phát hành không bao giờ mang nó.
 */
export function adsDefines(
  env: Record<string, string | undefined>,
): Record<'__ADS_ENABLED__' | '__ADS_FAKE__', string> {
  const fake = env.ADS_PROVIDER === 'fake';
  if (fake && env.ADS_E2E !== '1') {
    throw new Error(
      'ADS_PROVIDER=fake chỉ dùng cho E2E: cần ADS_E2E=1 (playwright.config.ts). Bản phát hành không đặt ADS_PROVIDER.',
    );
  }
  return {
    __ADS_ENABLED__: JSON.stringify(env.ADS_ENABLED === 'true'),
    __ADS_FAKE__: JSON.stringify(fake),
  };
}
