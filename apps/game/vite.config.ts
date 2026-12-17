/// <reference types="vitest/config" />
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defaultClientConditions, defaultServerConditions, defineConfig, loadEnv, type Plugin } from 'vite';
import vue from '@vitejs/plugin-vue';
import { VitePWA } from 'vite-plugin-pwa';
import { adsDefines } from './src/ads/buildFlags.ts';
import { dropClips, pickBundledVoices } from './src/audio/bundle.ts';
import { packsDefines } from './src/packs/buildFlags.ts';
import { draftBuild, draftDefines } from './src/preview/buildFlags.ts';
import { COLOR } from './src/theme/tokens.ts';
// Nguồn TS thuần, không phụ thuộc: đọc thẳng để biết câu nào của luồng chuyển khoản phải bỏ khỏi bản app
import { transferPhrases } from '../../packages/content/src/phrases.ts';

// Máy chủ API cho `/api` khi chạy dev / preview (cùng origin như bản thật để cookie phiên chạy được, mvp-accounts CC-20).
// Compose dev: http://server:3000; chạy trên máy / E2E: http://localhost:3000.
const apiProxy = { '/api': { target: process.env.VITE_API_PROXY ?? 'http://localhost:3000', changeOrigin: false } };

/**
 * Bản app (mode `capacitor`, CC-7): `dist/audio` chỉ giữ giọng mặc định của mỗi ngôn ngữ, manifest ghi `bundled: true`;
 * giọng còn lại tải thêm khi có mạng (CC-9). Luật chọn giọng ở `pickBundledVoices` (có unit test).
 */
function bundleAudio(): Plugin {
  let outDir = '';
  return {
    name: 'tomo-bundle-audio',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const file = join(outDir, 'audio', 'manifest.json');
      if (!existsSync(file)) return;
      const picked = pickBundledVoices(JSON.parse(readFileSync(file, 'utf8')));
      for (const id of picked.dropped) rmSync(join(outDir, 'audio', id), { recursive: true, force: true });
      // Bản app không mang âm thanh của luồng chuyển khoản (mvp-purchases CC-17, `pnpm store:check` kiểm cả manifest)
      const transfer = new Set(Object.values(transferPhrases).map((text) => `vi|${text}`));
      const { manifest, files } = dropClips(picked.manifest, transfer);
      for (const path of files) rmSync(join(outDir, path), { force: true });
      writeFileSync(
        file,
        `${JSON.stringify(manifest, null, 2)}
`,
        'utf8',
      );
    },
  };
}

export default defineConfig(({ mode }) => ({
  // `@study/content` không cần build khi chạy game / test: đọc thẳng nguồn TS qua điều kiện `source` của `exports`.
  // Vitest (jsdom) giữ điều kiện của Node như trước: bản `browser` của sql.js không nạp được .wasm trong jsdom.
  resolve: { conditions: ['source', ...(process.env.VITEST ? defaultServerConditions : defaultClientConditions)] },
  ssr: { resolve: { conditions: ['source', ...defaultServerConditions] } },
  server: {
    watch: {
      // Chạy trong Docker trên Windows: ổ gắn vào container không báo đổi file, phải dò định kỳ (docker-compose.yml).
      ...(process.env.VITE_USE_POLLING ? { usePolling: true, interval: 300 } : {}),
      // File sinh ra khi test / build (báo cáo độ phủ .html, bản build, project Android) không phải mã nguồn: theo dõi chúng
      // làm trang đang chơi tự tải lại giữa chừng.
      ignored: [
        '**/coverage/**',
        '**/dist/**',
        '**/dist-*/**',
        '**/dev-dist/**',
        '**/android/**',
        '**/test-results/**',
        '**/playwright-report/**',
      ],
    },
    // Dịch sẵn lúc khởi động các màn trò chơi (tải lazy): không thì lần đầu vào màn phải chờ dịch, trên Docker / Windows tới
    // hàng chục giây và trông như treo.
    warmup: { clientFiles: ['./src/main.ts', './src/games/*/*View.vue', './src/games/*/*Scene.ts'] },
    proxy: apiProxy,
  },
  // Phaser chỉ được import trong cảnh của trò (tải lazy): khai sẵn để Vite tối ưu ngay lúc khởi động, không phải tối ưu lại
  // giữa ván (lần đầu bấm "Bắt đầu" Hứng Sao / Mưa Chữ chờ ~40 giây, và lần tải đang dở bị bỏ).
  optimizeDeps: { include: ['phaser'] },
  preview: { proxy: apiProxy },
  // Tầng 1 của quảng cáo (spec mvp-ads): hằng thay thẳng để Rollup bỏ hẳn mã quảng cáo khi tắt. Không đặt = tắt (CC-13).
  // `ADS_PROVIDER=fake` thiếu `ADS_E2E=1` thì build lỗi (src/ads/buildFlags.ts).
  // Bản build cửa hàng (mvp-purchases design §4.3, CC-17): app Android (mode `capacitor`) hoặc `STORE_BUILD=true`. Hằng thay
  // thẳng để Rollup bỏ hẳn mã chuyển khoản khỏi bản cửa hàng và mã Google Play khỏi bản web (`pnpm store:check`).
  define: {
    ...adsDefines(process.env),
    // Vitest đặt hằng thành biến toàn cục: unit test đổi `globalThis.__STORE_BUILD__` để thử cả hai nhánh.
    __STORE_BUILD__: JSON.stringify(mode === 'capacitor' || process.env.STORE_BUILD === 'true'),
    // Xem trước vùng `draft` (`VITE_SHOW_DRAFTS=1`, docs/content-authoring.md mục 10): đọc cả biến môi trường lẫn
    // `apps/game/.env*.local`. Không đặt = tắt, Rollup bỏ hẳn mã xem trước. Bản cửa hàng bật cờ thì build lỗi.
    ...draftDefines({ ...process.env, ...loadEnv(mode, process.cwd(), 'VITE_SHOW_DRAFTS') }, mode),
    // Khoá thử của E2E gói nội dung (`PACKS_E2E=1`); không đặt = `{}` (src/packs/buildFlags.ts).
    ...packsDefines(process.env, mode),
  },
  plugins: [
    vue(),
    // Bản app không có service worker (design §2.1): mọi file đã nằm trong app; cập nhật qua Google Play (CC-12).
    // `disable` vẫn cung cấp module ảo `virtual:pwa-register` (hàm rỗng) nên main.ts không vỡ.
    ...(mode === 'capacitor' ? [bundleAudio()] : []),
    VitePWA({
      disable: mode === 'capacitor',
      // Hỏi trước khi cập nhật (src/pwa.ts): không tự tải lại giữa ván chơi.
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Tomo và Quần đảo Tri Thức',
        short_name: 'Tomo',
        description: 'Học tiếng Anh, tiếng Nhật và IT qua trò chơi',
        lang: 'vi',
        theme_color: COLOR.sea,
        background_color: COLOR.bg,
        display: 'standalone',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
      workbox: {
        // Toàn bộ game và phông chữ được lưu sẵn để chơi không cần mạng; wasm là bộ máy SQLite (sql.js) giữ tiến độ.
        // Âm thanh hiệu ứng (`public/sfx/`, src/audio/sfx.ts) được precache: chúng phát qua Web Audio (`fetch` cả file,
        // không yêu cầu Range) nên khác giọng đọc bên dưới. Chỉ vài file nhỏ, chung một bản cho mọi giọng.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,json,wasm}', 'sfx/*.{ogg,m4a}'],
        // Âm thanh: không precache (precache không trả lời được yêu cầu Range mà Safari/iOS dùng cho <audio>).
        // Phục vụ bằng CacheFirst có rangeRequests; src/audio/offlineCache.ts tải sẵn khi có mạng.
        runtimeCaching: [
          {
            // Âm thanh của gói nội dung tải về (`/packs/…`) không qua đây: bộ cài tải, kiểm SHA-256 rồi tự ghi vào
            // `tomo-audio-v1`, khi phát thì đọc thẳng Cache Storage (src/audio/clipSource.ts, engagement design §8.6).
            urlPattern: ({ url }) =>
              /\/audio\/.+\.(m4a|ogg|mp3|wav)$/.test(url.pathname) && !url.pathname.startsWith('/packs/'),
            handler: 'CacheFirst',
            options: { cacheName: 'tomo-audio-v1', rangeRequests: true },
          },
          {
            // Cấu hình quảng cáo từ xa (mvp-ads CC-2): luôn đọc từ mạng, Workbox không được phục vụ bản cũ.
            urlPattern: ({ url }) => url.pathname.endsWith('/ads-config.json'),
            handler: 'NetworkOnly',
          },
        ],
        // Đủ cho file lớn nhất (Phaser ~1,4 MB, sql-wasm.wasm ~0,7 MB): file vượt mức bị bỏ khỏi precache mà không báo lỗi.
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: 'index.html',
        // API và trang quản trị cùng tên miền (mvp-accounts CC-20): không trả index.html của game cho các đường này.
        navigateFallbackDenylist: [/^\/api\//, /^\/admin\//, /^\/packs\//],
        // Lần cài đầu nắm quyền trang ngay để chơi offline được luôn; bản cập nhật vẫn chờ người chơi đồng ý (không skipWaiting).
        clientsClaim: true,
      },
    }),
  ],
  build: {
    chunkSizeWarningLimit: 2000,
    // Bản xem trước bản nháp build ra `dist-drafts`, không ghi đè `dist` của bản phát hành (src/preview/buildFlags.ts).
    ...draftBuild({ ...process.env, ...loadEnv(mode, process.cwd(), 'VITE_SHOW_DRAFTS') }),
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    coverage: {
      include: ['src/**/*.{ts,vue}'],
      exclude: ['src/**/*.test.ts', 'src/env.d.ts'],
    },
  },
}));
