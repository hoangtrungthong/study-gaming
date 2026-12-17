import { generateKeyPairSync } from 'node:crypto';
import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
/** Bản build có quảng cáo bằng nhà cung cấp giả (spec mvp-ads, `e2e/ads.spec.ts`). */
const ADS_PORT = 4174;
const ADS_SPEC = /ads\.spec\.ts$/;
/**
 * Bản xem trước bản nháp (`VITE_SHOW_DRAFTS=1`, `e2e/draft-preview.spec.ts`); 4175 là trang quản trị. `alphabet.spec.ts`
 * chạy ở đây tới khi file chữ cái được duyệt (spec alphabet việc 9): trước đó bản thường không có góc chữ cái. Tương tự
 * `second-example-draft.spec.ts` tới khi file câu ví dụ thứ hai được duyệt (engagement Yêu cầu 2.4).
 */
const DRAFTS_PORT = 4176;
const DRAFTS_SPEC = /(draft-preview|alphabet|second-example-draft)\.spec\.ts$/;
/**
 * Bản có khoá thử để nhận gói nội dung (engagement design §8.9, `e2e/packs.spec.ts`): máy phát gói giả bằng `page.route`.
 * Cặp khoá thử tạo mỗi lượt chạy (không phải khoá thật); khoá riêng chỉ ở biến môi trường của lượt chạy, worker kế thừa.
 * Tên biến khác `PACKS_E2E_JWK` để các bản build khác không nhận khoá (`src/packs/buildFlags.ts` từ chối khi thiếu cờ).
 */
const PACKS_PORT = 4177;
const PACKS_SPEC = /packs\.spec\.ts$/;
if (!process.env.E2E_PACKS_PRIVATE) {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const { x, y } = publicKey.export({ format: 'jwk' });
  process.env.E2E_PACKS_PRIVATE = privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();
  process.env.E2E_PACKS_PUBLIC = JSON.stringify({ keyId: 'e2e-test', jwk: { kty: 'EC', crv: 'P-256', x, y } });
}

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      testIgnore: [ADS_SPEC, DRAFTS_SPEC, PACKS_SPEC],
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    { name: 'phone', testIgnore: [ADS_SPEC, DRAFTS_SPEC, PACKS_SPEC], use: { ...devices['Pixel 7'] } },
    {
      name: 'ads-desktop',
      testMatch: ADS_SPEC,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 800 },
        baseURL: `http://localhost:${ADS_PORT}`,
      },
    },
    { name: 'ads-phone', testMatch: ADS_SPEC, use: { ...devices['Pixel 7'], baseURL: `http://localhost:${ADS_PORT}` } },
    {
      name: 'drafts-desktop',
      testMatch: DRAFTS_SPEC,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 800 },
        baseURL: `http://localhost:${DRAFTS_PORT}`,
      },
    },
    {
      name: 'packs-desktop',
      testMatch: PACKS_SPEC,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 800 },
        baseURL: `http://localhost:${PACKS_PORT}`,
      },
    },
    {
      name: 'packs-phone',
      testMatch: PACKS_SPEC,
      use: { ...devices['Pixel 7'], baseURL: `http://localhost:${PACKS_PORT}` },
    },
    {
      name: 'drafts-phone',
      testMatch: DRAFTS_SPEC,
      use: { ...devices['Pixel 7'], baseURL: `http://localhost:${DRAFTS_PORT}` },
    },
  ],
  webServer: [
    {
      // Chạy bản build thật (có service worker) để kiểm được chế độ không có mạng. Bản mặc định: tắt quảng cáo.
      command: 'npx vue-tsc --noEmit && npx vite build && npx vite preview --port 4173 --strictPort',
      url: `http://localhost:${PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      // E2E tài khoản (`E2E_API=1`, account.spec.ts): nút Google dùng client ID giả (script GIS bị thay trong test); preview
      // chuyển `/api` tới máy chủ compose (`VITE_API_PROXY`, mặc định http://localhost:3000).
      // `VITE_SHOW_DRAFTS: '0'`: bản thường luôn tắt xem trước, dù máy dev có cờ trong `.env.local` / biến môi trường.
      env: {
        VITE_SHOW_DRAFTS: '0',
        ...(process.env.E2E_API
          ? {
              VITE_GOOGLE_WEB_CLIENT_ID:
                process.env.VITE_GOOGLE_WEB_CLIENT_ID ?? 'fake-client.apps.googleusercontent.com',
            }
          : {}),
      },
    },
    {
      // Bản bật quảng cáo với nhà cung cấp giả; file cấu hình từ xa do test trả bằng `page.route`.
      command: `npx vite build --outDir dist-ads-fake && npx vite preview --outDir dist-ads-fake --port ${ADS_PORT} --strictPort`,
      url: `http://localhost:${ADS_PORT}`,
      env: {
        ADS_ENABLED: 'true',
        ADS_PROVIDER: 'fake',
        // Cờ riêng của E2E: thiếu thì vite.config.ts từ chối build nhà cung cấp giả
        ADS_E2E: '1',
        VITE_SHOW_DRAFTS: '0',
        VITE_ADS_CONFIG_URL: `http://localhost:${ADS_PORT}/ads-config.json`,
      },
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
    {
      // Bản xem trước bản nháp: vùng `draft` hiện và chơi được, có nhãn "Bản nháp", kho tiến độ riêng.
      command: `npx vite build --outDir dist-drafts && npx vite preview --outDir dist-drafts --port ${DRAFTS_PORT} --strictPort`,
      url: `http://localhost:${DRAFTS_PORT}`,
      env: { VITE_SHOW_DRAFTS: '1' },
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
    {
      // Bản nhận gói nội dung bằng khoá thử; gói, danh mục do test trả bằng `page.route` (cùng origin, `/packs/`).
      command: `npx vite build --mode e2e-packs --outDir dist-e2e-packs && npx vite preview --mode e2e-packs --outDir dist-e2e-packs --port ${PACKS_PORT} --strictPort`,
      url: `http://localhost:${PACKS_PORT}`,
      env: { PACKS_E2E: '1', PACKS_E2E_JWK: process.env.E2E_PACKS_PUBLIC!, VITE_SHOW_DRAFTS: '0' },
      // Khoá thử đổi mỗi lượt: không dùng lại máy chủ của lượt trước
      reuseExistingServer: false,
      timeout: 180_000,
    },
    // Trang quản trị (spec mvp-purchases, e2e/purchases.spec.ts): chỉ khi có máy chủ (`E2E_API=1`). Proxy của apps/admin đặt
    // Origin bằng origin của game (APP_ORIGIN của máy chủ), như bản thật cùng tên miền.
    ...(process.env.E2E_API
      ? [
          {
            command: 'npx vite build && npx vite preview --port 4175 --strictPort',
            cwd: '../admin',
            url: 'http://localhost:4175/admin/',
            reuseExistingServer: !process.env.CI,
            timeout: 180_000,
            env: {
              VITE_APP_ORIGIN: `http://localhost:${PORT}`,
              VITE_GOOGLE_WEB_CLIENT_ID:
                process.env.VITE_GOOGLE_WEB_CLIENT_ID ?? 'fake-client.apps.googleusercontent.com',
            },
          },
        ]
      : []),
  ],
});
