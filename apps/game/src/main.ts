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
import { setupPwa } from './pwa';
import { initProgressWithin } from './progress/store';

// Nạp hồ sơ trước khi dựng app để các màn đọc `settings` / Đèn Pin đồng bộ như trước. Tải sql.js + .wasm không tính vào giờ
// mở kho (mạng chậm lần đầu không làm mất phiên). Không mở được kho (vd. trình duyệt chặn IndexedDB) hoặc mở quá lâu
// (INIT_TIMEOUT_MS sau khi tải xong, vd. IndexedDB treo) thì vẫn dựng app và chơi được, không lưu, có dải báo (`storeOff`).
initProgressWithin()
  .catch((e: unknown) => console.warn('[progress] Không mở được kho tiến độ trên máy.', e))
  .finally(() => {
    createApp(App).mount('#app');
    setupPwa(registerSW);
  });
