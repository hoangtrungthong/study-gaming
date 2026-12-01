/* v8 ignore file -- điểm khởi động của app, được kiểm bằng E2E (apps/game/e2e). */
import { createApp } from 'vue';
import '@fontsource/noto-sans/vietnamese-400.css';
import '@fontsource/noto-sans/vietnamese-700.css';
import '@fontsource/noto-sans/latin-400.css';
import '@fontsource/noto-sans/latin-700.css';
import '@fontsource/noto-sans-jp/400.css';
import '@fontsource/noto-sans-jp/700.css';
import './style.css';
import { registerSW } from 'virtual:pwa-register';
import App from './App.vue';
import { bootstrap } from './bootstrap';
import { isNativeApp } from './platform';
import { setupPwa } from './pwa';
import { initProgressWithin } from './progress/store';

// Thứ tự khởi động và nhánh web / app ở bootstrap.ts (có unit test). Tải sql.js + .wasm không tính vào giờ mở kho (mạng chậm
// lần đầu không làm mất phiên); không mở được kho thì vẫn dựng app và chơi được, không lưu, có dải báo (`storeOff`).
void bootstrap({
  native: isNativeApp(),
  initProgress: () => initProgressWithin(),
  mount: () => createApp(App).mount('#app'),
  setupPwa: () => setupPwa(registerSW),
  setupNative: async () => (await import('./native')).setupNative(),
});
