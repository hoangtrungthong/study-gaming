/* v8 ignore file -- điểm khởi động của app, được kiểm bằng E2E (apps/game/e2e). */
import { createApp } from 'vue';
import './theme/fonts';
import './style.css';
import { registerSW } from 'virtual:pwa-register';
import App from './App.vue';
import { bootstrap } from './bootstrap';
import { bootPacks, noteStartupError, trackRenderErrors } from './packs/manager';
import { isNativeApp } from './platform';
import { setupPwa } from './pwa';
import { initProgressWithin } from './progress/store';
import { settings } from './settings';
import { syncAgeDensity } from './theme/density';

// Mật độ giao diện theo nhóm tuổi của hồ sơ đang chơi (UI-7, theme/tokens.css).
syncAgeDensity(settings);

// Thứ tự khởi động và nhánh web / app ở bootstrap.ts (có unit test). Tải sql.js + .wasm không tính vào giờ mở kho (mạng chậm
// lần đầu không làm mất phiên); không mở được kho thì vẫn dựng app và chơi được, không lưu, có dải báo (`storeOff`).
void bootstrap({
  native: isNativeApp(),
  initProgress: () => initProgressWithin(),
  loadPacks: () => bootPacks(),
  startupFailed: () => noteStartupError(),
  mount: () => {
    const app = createApp(App);
    trackRenderErrors(app);
    app.mount('#app');
  },
  setupPwa: () => setupPwa(registerSW),
  setupNative: async () => (await import('./native')).setupNative(),
});
