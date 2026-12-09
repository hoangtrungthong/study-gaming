/* v8 ignore file -- điểm khởi động của trang quản trị; App.vue có unit test, luồng thật có E2E (apps/game/e2e). */
import { createApp } from 'vue';
import './style.css';
import App from './App.vue';

createApp(App).mount('#app');
