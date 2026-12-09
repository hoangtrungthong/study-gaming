/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// Trang quản trị (mvp-purchases CC-18): app riêng, không PWA, chạy thật dưới /admin/ cùng tên miền với game (Caddy).
// Dev / E2E chạy ở cổng riêng nên Origin của trình duyệt khác APP_ORIGIN mà OriginGuard của máy chủ đòi cho yêu cầu ghi có
// cookie: proxy đặt lại Origin thành APP_ORIGIN (bản thật cùng nguồn, không qua proxy này).
const appOrigin = process.env.VITE_APP_ORIGIN ?? 'http://localhost:5173';
const apiProxy = {
  '/api': {
    target: process.env.VITE_API_PROXY ?? 'http://localhost:3000',
    changeOrigin: false,
    headers: { origin: appOrigin },
  },
};

export default defineConfig({
  base: '/admin/',
  plugins: [vue()],
  server: { proxy: apiProxy },
  preview: { proxy: apiProxy },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
    coverage: {
      include: ['src/**/*.{ts,vue}'],
      exclude: ['src/**/*.test.ts', 'src/env.d.ts', 'src/test/**'],
    },
  },
});
