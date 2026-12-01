import type { CapacitorConfig } from '@capacitor/cli';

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
  plugins: {
    // CC-6, edge-to-edge: Capacitor đặt biến CSS --safe-area-inset-* (style.css dùng kèm env(safe-area-inset-*)).
    // LIGHT = chữ / biểu tượng thanh hệ thống màu tối trên nền sáng của game (#f3f7fa).
    SystemBars: { insetsHandling: 'css', style: 'LIGHT' },
    // CC-13: splash tự ẩn khi màn đầu đã vẽ (src/native/splash.ts), không chớp màn trắng
    SplashScreen: { launchAutoHide: false, backgroundColor: '#f3f7fa' },
  },
};

export default config;
