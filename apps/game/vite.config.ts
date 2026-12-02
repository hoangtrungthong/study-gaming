/// <reference types="vitest/config" />
import { defaultClientConditions, defaultServerConditions, defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { VitePWA } from 'vite-plugin-pwa';

// Máy chủ API cho `/api` khi chạy dev / preview (cùng origin như bản thật để cookie phiên chạy được, mvp-accounts CC-20).
// Compose dev: http://server:3000; chạy trên máy / E2E: http://localhost:3000.
const apiProxy = { '/api': { target: process.env.VITE_API_PROXY ?? 'http://localhost:3000', changeOrigin: false } };

export default defineConfig({
  // `@study/content` không cần build khi chạy game / test: đọc thẳng nguồn TS qua điều kiện `source` của `exports`.
  // Vitest (jsdom) giữ điều kiện của Node như trước: bản `browser` của sql.js không nạp được .wasm trong jsdom.
  resolve: { conditions: ['source', ...(process.env.VITEST ? defaultServerConditions : defaultClientConditions)] },
  ssr: { resolve: { conditions: ['source', ...defaultServerConditions] } },
  server: {
    // Chạy trong Docker trên Windows: ổ gắn vào container không báo đổi file, phải dò định kỳ (docker-compose.yml).
    ...(process.env.VITE_USE_POLLING ? { watch: { usePolling: true, interval: 300 } } : {}),
    proxy: apiProxy,
  },
  preview: { proxy: apiProxy },
  plugins: [
    vue(),
    VitePWA({
      // Hỏi trước khi cập nhật (src/pwa.ts): không tự tải lại giữa ván chơi.
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Tomo và Quần đảo Tri Thức',
        short_name: 'Tomo',
        description: 'Học tiếng Anh, tiếng Nhật và IT qua trò chơi',
        lang: 'vi',
        theme_color: '#2f6f8f',
        background_color: '#f3f7fa',
        display: 'standalone',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
      workbox: {
        // Toàn bộ game và phông chữ được lưu sẵn để chơi không cần mạng; wasm là bộ máy SQLite (sql.js) giữ tiến độ.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,json,wasm}'],
        // Âm thanh: không precache (precache không trả lời được yêu cầu Range mà Safari/iOS dùng cho <audio>).
        // Phục vụ bằng CacheFirst có rangeRequests; src/audio/offlineCache.ts tải sẵn khi có mạng.
        runtimeCaching: [
          {
            urlPattern: ({ url }) => /\/audio\/.+\.(m4a|ogg|mp3|wav)$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'tomo-audio-v1', rangeRequests: true },
          },
        ],
        // Đủ cho file lớn nhất (Phaser ~1,4 MB, sql-wasm.wasm ~0,7 MB): file vượt mức bị bỏ khỏi precache mà không báo lỗi.
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: 'index.html',
        // API và trang quản trị cùng tên miền (mvp-accounts CC-20): không trả index.html của game cho các đường này.
        navigateFallbackDenylist: [/^\/api\//, /^\/admin\//],
        // Lần cài đầu nắm quyền trang ngay để chơi offline được luôn; bản cập nhật vẫn chờ người chơi đồng ý (không skipWaiting).
        clientsClaim: true,
      },
    }),
  ],
  build: {
    chunkSizeWarningLimit: 2000,
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
    coverage: {
      include: ['src/**/*.{ts,vue}'],
      exclude: ['src/**/*.test.ts', 'src/env.d.ts'],
    },
  },
});
