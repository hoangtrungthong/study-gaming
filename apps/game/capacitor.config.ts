import type { CapacitorConfig } from '@capacitor/cli';

/** Plugin AdMob (spec mvp-ads CC-1, đã duyệt 2026-12-11). */
export const ADMOB_PLUGIN = '@capacitor-community/admob';

/**
 * Plugin native luôn có trong app. `cap sync` mặc định đưa **mọi** plugin cài qua npm vào dự án Android (kể cả khi JS không
 * import), nên `includePlugins` liệt kê tường minh để bỏ AdMob khi tắt quảng cáo (mvp-ads design §Tầng 1). Thêm plugin
 * Capacitor mới thì thêm vào đây; `scripts/capacitor-config.test.ts` báo lỗi khi danh sách lệch `package.json`.
 */
export const NATIVE_PLUGINS = [
  '@capacitor-community/sqlite',
  '@capacitor/app',
  '@capacitor/network',
  '@capacitor/splash-screen',
  '@capgo/capacitor-social-login',
  'capacitor-plugin-cdv-purchase',
  'capacitor-secure-storage-plugin',
];

/** Tầng 1 (CC-13): chỉ `ADS_ENABLED=true` lúc `cap sync` mới đưa SDK AdMob vào app; không đặt = không có SDK quảng cáo. */
export function nativePlugins(env: Record<string, string | undefined>): string[] {
  return env.ADS_ENABLED === 'true' ? [...NATIVE_PLUGINS, ADMOB_PLUGIN] : [...NATIVE_PLUGINS];
}

// Bản app Android (spec mvp-android). Build: `pnpm --filter @study/game build:app` (docs/mobile-app.md).
const config: CapacitorConfig = {
  // CC-1: không đổi được sau khi đã lên Google Play
  appId: 'com.trungthong.tomo',
  // CC-2: tên dưới icon; tên trên cửa hàng điền ở Play Console
  appName: 'Tomo',
  webDir: 'dist',
  // Origin https://localhost: dữ liệu WebView (Cache Storage của giọng tải thêm) giữ nguyên qua các bản cập nhật
  server: { androidScheme: 'https' },
  android: { allowMixedContent: false },
  includePlugins: nativePlugins(process.env),
  plugins: {
    // CC-6, edge-to-edge: Capacitor đặt biến CSS --safe-area-inset-* (style.css dùng kèm env(safe-area-inset-*)).
    // LIGHT = chữ / biểu tượng thanh hệ thống màu tối trên nền sáng của game (#f3f7fa).
    SystemBars: { insetsHandling: 'css', style: 'LIGHT' },
    // CC-13: splash tự ẩn khi màn đầu đã vẽ (src/native/splash.ts), không chớp màn trắng
    SplashScreen: { launchAutoHide: false, backgroundColor: '#f3f7fa' },
  },
};

export default config;
