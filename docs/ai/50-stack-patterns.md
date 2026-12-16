# study-gaming: Mẫu dùng thư viện

> Viết ngày 2026-11-17. Phiên bản: Vue 3.5, Phaser 4.2, Vite 8, vite-plugin-pwa 2, Vitest 5, Playwright 1.65, @fontsource 5.3,
> TypeScript 6.0, wanakana 5.3 (`apps/game/package.json`, `packages/content/package.json`).

## Phaser 4

- Import: `import * as Phaser from 'phaser'` (gói chỉ có ESM named exports).
- Tải lazy: `RainView.vue` gọi `await import('./RainScene')` khi bắt đầu, nên trang chủ không phải tải ~1,4 MB Phaser.
  Sau `await` phải kiểm component còn sống (`unmounted`, `phase`, `playArea`) trước khi dựng cảnh.
- Canvas sắc nét: kích thước = CSS × `devicePixelRatio` (tối đa 3), hiển thị `zoom: 1 / ratio`, `Scale.NONE`,
  tự `resize` bằng `ResizeObserver` (`startRainScene`, `RainScene.ts:138`). Mọi kích thước vẽ nhân `pixelRatio`.
- Bước thời gian giới hạn 100 ms (`update`) để chuyển tab quay lại hạt mưa không rơi một mạch.
- Màu từ `theme/tokens.ts` (`COLOR`, `phaserColor`), phông `FONT.canvas`. CSS `prefers-reduced-motion` không chạm tới canvas:
  cảnh đọc `sceneMotion(prefersReducedMotion())` (`theme/motion.ts`) một lần khi dựng, giảm chuyển động thì không nảy / bay,
  chỉ mờ dần 120 ms.
- Cảnh chỉ đọc trạng thái từ `RainController`; luật nằm ở `RainGame`.
- Hứng Sao (`star/StarScene.ts`) theo cùng mẫu: `StarView.vue` tải lazy `./StarScene`, `startStarScene(parent, ctl)` trả
  `{ scene, destroy }`; luật `StarGame` giới hạn bước `MAX_STEP`. Kéo giỏ bằng con trỏ trên canvas hoặc phím mũi tên, kèm nút trợ năng
  `star-catch-<id>` (bàn phím, trình đọc màn hình, E2E).

## Nhập liệu tiếng Nhật

- Ô gõ là `<input>` HTML (không phải canvas) để bộ gõ của máy hoạt động.
- Không chấm khi đang soạn chữ bằng bộ gõ (`compositionstart` → `composing = true`), chấm ở `compositionend`.
- iOS chỉ bật bàn phím khi `focus()` được gọi đồng bộ trong lần chạm: ô gõ luôn có sẵn trong DOM, `start()` gọi
  `input.focus()` trước mọi `await`.

## wanakana

- Chấm: `toHiragana(text)` (Hepburn) và `toHiragana(text, { IMEMode: true })` + `n` cuối → ん (bộ gõ); nhận cả hai.
- Xem trước: `IMEMode: true`, giữ `n` cuối để gõ tiếp.
- `toHiragana('コーヒー')` cho こうひい nên với かな/カナ tự kéo dài `ー` bằng `expandLongVowels` trước.

## vite-plugin-pwa / Workbox

- `registerType: 'prompt'`, `injectRegister: false`; đăng ký ở `main.ts` qua `registerSW` từ `virtual:pwa-register`,
  bọc trong `src/pwa.ts` để test được.
- `clientsClaim: true`, không `skipWaiting`: lần cài đầu nắm quyền trang ngay, bản cập nhật chờ người chơi bấm Tải lại.
- Âm thanh dùng `runtimeCaching` CacheFirst `rangeRequests: true`, tên cache `tomo-audio-v1` (trùng `AUDIO_CACHE` trong
  `src/audio/offlineCache.ts`). Đổi tên cache thì đổi cả hai.
- Âm thanh hiệu ứng nằm ở `public/sfx/` và trong `globPatterns` (`'sfx/*.{ogg,m4a}'`); thêm tiếng mới thì thêm vào `SFX`
  (`src/audio/sfx.ts`), test `sfx.test.ts` đỏ khi file và danh sách lệch nhau. Màn chơi gọi `playSfx(tên)`, không `new Audio`.
- Thêm định dạng âm thanh vào `tools/tts/generate.py` (`CLIP_EXTS`) thì thêm vào `urlPattern`; test
  `test_every_clip_format_is_cached_for_offline` sẽ đỏ nếu quên.

## Vitest

- `apps/game/vite.config.ts` → `test.environment: 'jsdom'`, độ phủ tính trên toàn bộ `src/**/*.{ts,vue}`.
- Mock module âm thanh: `vi.hoisted` + `vi.mock('../audio', async () => (await import('../test/audioMock')).createAudioMock())`,
  rồi `await import()` component sau khi mock.
- Phaser: mock `./rain/RainScene`, giữ `RainController` để test tự gọi `game.tick()` và `onEvents()`.
- Hẹn giờ: `vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval'] })`, nhớ `vi.useRealTimers()` ở `afterEach`.

## Playwright

- `apps/game/playwright.config.ts`: build thật (vue-tsc + vite build) rồi `vite preview` cổng 4173, để có service worker.
- Hai project: `desktop` 1280×800 và `phone` (Pixel 7).
- `muteSpeech(page)` thay `speechSynthesis` để test không phụ thuộc máy.
- Kiểm offline: chờ `navigator.serviceWorker.ready` và có `controller`, rồi `context.setOffline(true)` và tải lại.

## sql.js (SQLite trên web)

- `apps/game/src/db/` theo mẫu medicine-management `frontend/src/offline/db/`: `openSqlJs` nạp WASM lazy; trình duyệt dùng
  `import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url'` để Vite đóng gói và Workbox precache (đuôi `wasm` trong `globPatterns`).
- Cả file DB lưu vào IndexedDB (`tomo` / `files` / `progress.sqlite`), gom ghi 300 ms, lưu ngay khi `visibilitychange` ẩn và
  `pagehide`; `QuotaExceededError` chỉ lộ khi transaction IndexedDB xong nên chờ `oncomplete`.
- `migrate(db)`: bảng `schema_version` + danh sách bước chỉ thêm, mỗi bước một transaction; DB của bản mới hơn thì không đụng.
- Test: sql.js chạy được trong Vitest jsdom từ `node_modules`; `useDatabase(db)` để tiêm DB trong bộ nhớ.
- App Android: `@capacitor-community/sqlite` (`db/capacitor.ts`), chọn ở `openPlatformDb` (`db/index.ts`) theo `isNativeApp()`.
  Câu lệnh gửi với `transaction = false` (giao dịch mở tường minh qua `Db.transaction`); mỗi câu ghi chốt ngay nên
  `flushDatabase` không làm gì; không có file của tab khác để gộp (`openSavedFile` trả `null`). Test: plugin giả chạy sql.js
  (`db/capacitor.test.ts`).

## Capacitor (app Android)

- Một điểm hỏi "đang trong app?": `isNativeApp()` (`src/platform.ts`); test mock `Capacitor.isNativePlatform`.
- Code chỉ cho app ở `src/native/`, `main.ts` `import()` động trong `setupNative` để bản web không tải plugin. Plugin nhận qua
  tham số (`setupNative({ app, splash })`) để unit test bằng bản giả.
- Vòng đời dùng chung web / app ở `src/lifecycle.ts` (`onAppVisibility`, `setBackHandler`); trò chạy theo thời gian đọc
  `gamePaused` (`games/pause.ts`).
- Build `vite build --mode capacitor`: `VitePWA({ disable: true })` vẫn cung cấp `virtual:pwa-register` rỗng.
- Plugin native: `cap sync` chỉ đưa vào app các plugin trong `includePlugins` (`NATIVE_PLUGINS` ở `capacitor.config.ts`).
  Cài plugin Capacitor mới thì thêm tên vào đó (`scripts/capacitor-config.test.ts` canh). Plugin AdMob chỉ thêm khi
  `ADS_ENABLED=true`; `app/build.gradle` gộp manifest quảng cáo (`src/ads/AndroidManifest.xml`) chỉ khi có dự án
  `:capacitor-community-admob` ([ads.md](../ads.md) mục 7).

## NestJS + Drizzle (apps/server)

- NestJS 12 (Express), ESM (`"type": "module"`, import tương đối có đuôi `.js`). DI cần `emitDecoratorMetadata`: tham số
  constructor phải import **giá trị** (không `import type`) hoặc dùng `@Inject(TOKEN)` (`common/tokens.ts`: `DB`, `ENV`, `MAIL_DRIVER`, `GOOGLE_VERIFIER`, `APPLE_VERIFIER`).
- Vitest dịch decorator bằng oxc của Vite 8 (`oxc.decorator: { legacy: true, emitDecoratorMetadata: true }` trong
  `apps/server/vitest.config.ts`), không cần SWC. Hai project: `unit` (`src/**/*.test.ts`, `pnpm test`) và `e2e`
  (`test/**/*.e2e.test.ts`, `pnpm test:api`, chạy lần lượt từng file trên một DB).
- `AppModule.forRoot(options)` nhận bản giả (đồng hồ, thư, Google Play, khoá Apple `appleKeys`) cho test thay cho `@nestjs/testing`.
- Đăng nhập: `POST /auth/google` (`google-auth-library`, `GOOGLE_VERIFIER`), `POST /auth/apple` (`APPLE_VERIFIER`,
  `auth/apple.verifier.ts`: JWT RS256 kiểm bằng `node:crypto` với JWKS của Apple giữ trong bộ nhớ, `iss` / `aud` thuộc
  `APPLE_CLIENT_IDS` / `exp` / `iat` lệch ±60 giây, email đã xác minh), email OTP. Mọi cách đều qua `AuthService.signIn`: cùng
  email thì gắn vào một tài khoản (CC-10), `auth_identities` chỉ lưu `provider` + `sub` (hoặc email). Test Apple ký token bằng
  khoá RSA tự sinh (`test/apple-helpers.ts`), truyền JWKS qua `startApp(env, { appleKeys })`.
- Drizzle + `pg`: giao dịch `db.transaction(async (tx) => …)`; hàm dùng được cả trong lẫn ngoài giao dịch nhận `Executor`
  (`db/db.ts`). Khoá dòng `.for('update')` theo thứ tự cố định để tránh deadlock (đồng bộ nhiều hồ sơ).
- Hai người dùng DB: `tomo_owner` chạy migration (`DATABASE_URL_MIGRATE`), `tomo_app` chỉ DML (`DATABASE_URL`), `audit_logs`
  chỉ INSERT / SELECT.
- Phiên: web dùng cookie `tomo_sid` (`HttpOnly; Secure; SameSite=Strict; Path=/api`) + `OriginGuard` chống CSRF; app Android
  dùng `Authorization: Bearer` (không cần Origin). Mã phiên chỉ lưu dạng băm.
- Log pino JSON có `redact` (cookie, authorization, email, code, `idToken`, `identityToken`); test API kiểm `t.logs` không chứa
  email / mã / token.

## Python (tools/tts)

- Chỉ dùng thư viện chuẩn trong phần lõi; bộ đọc nạp lazy trong `vieneu_engine` / `kokoro_engine` / `voicevox_engine`.
- Nén AAC bằng ffmpeg trong PATH hoặc `imageio-ffmpeg`; ghi ra `*.part.m4a` rồi đổi tên.
- Kokoro cần PyTorch: nên để môi trường ảo riêng với VieNeu.
- Đoạn có `say` (chữ đọc thay theo `accent`): bộ đọc nhận `Segment.spoken(voice)`, khoá manifest vẫn là `lang|text`; tên file
  chỉ thêm chữ đọc thay khi nó khác `text`, nên file cũ không phải tạo lại.

## Pointer Events (kéo-thả, vẽ)

- Không dùng kéo-thả HTML5 (không chạy trên phần lớn trình duyệt điện thoại). Dùng `useDrag` (`apps/game/src/games/drag.ts`):
  `setPointerCapture`, ngưỡng 6 px mới tính là kéo (dưới ngưỡng là chạm để chọn), thả lên phần tử có `data-drop`.
- Phần tử kéo / bảng vẽ có CSS `touch-action: none` để kéo không cuộn trang; `@pointerdown.prevent`.
- `pointercancel` (hệ điều hành cướp cử chỉ) thì bỏ nét / lượt kéo đang dở, không chấm.

## SVG nét kana

- Nét chuẩn ở khung 109 × 109 của KanjiVG (`BOX`, `kana/strokeMatch.ts`), sinh sẵn thành các điểm trong `kana-strokes.json`
  để lúc chơi không phải phân tích path SVG.
- Đổi toạ độ con trỏ sang khung: `getBoundingClientRect` của SVG (`KanaView.vue`, `toBox`); không dùng `getScreenCTM` vì
  jsdom không có.
- So nét: lấy mẫu lại 16 điểm (`resample`), kiểm điểm đầu, hướng và hình dạng trong một ngưỡng theo nhóm tuổi
  (`strokeMatch`). Kết quả sai trả lý do (`start` / `direction` / `shape`) để Tomo nhắc đúng chỗ.

## Mua hàng (mvp-purchases)

- VietQR tự dựng (`packages/content/src/vietqr.ts`, EMVCo + CRC-16/CCITT-FALSE, tự mã hoá UTF-8 vì bản build máy chủ không có
  `TextEncoder` trong kiểu); SVG vẽ bằng `qrcode` (`toString(payload, { type: 'svg' })`, kiểu khai ở `billing/qrcode.d.ts`).
- Webhook: xác thực trước khi đọc thân (`SepayDriver.authorize`, so sánh SHA-256 bằng `timingSafeEqual`), thân kiểm bằng zod, mỗi
  khoản tiền một giao dịch DB. Không log thân / nội dung (`REDACT_PATHS` có `*.content`, `*.purchaseToken`).
- Google Play: `@googleapis/androidpublisher` (gói một API, có kiểu) qua lớp `GooglePlayClient`; test thay bằng bản giả. Mốc
  lần chạy Voided Purchases lấy từ `audit_logs.after.ranAt` (đồng hồ máy chủ, test đổi được).
- `capacitor-plugin-cdv-purchase`: `obfuscator = 'disabled'` + `applicationUsername` = `purchaseAccountId` của máy chủ (HMAC
  64 hex); `approved` → `POST /billing/google/verify` → `finish()` chỉ khi máy chủ trả thành công.
- App Store (phase-2 §9.4): `@apple/app-store-server-library` (`SignedDataVerifier`, một bộ kiểm cho mỗi môi trường nhận,
  thử lần lượt khi gặp `INVALID_ENVIRONMENT`) qua lớp `AppStoreClient`. Test không giả lời giải mã: `test/apple-signing.ts`
  dựng chuỗi chứng chỉ giả (gốc → trung gian → lá, có OID đánh dấu của Apple) bằng `node:crypto` + bộ mã DER nhỏ, ký JWS ES256
  có `x5c`; `FakeAppStore` là client thật chỉ tin gốc giả, tắt OCSP. Không có khoá riêng nào nằm trong repo.
- `appAccountToken` (StoreKit 2 chỉ nhận UUID) = UUID phiên bản 8 từ `purchaseAccountId` (`appAccountTokenOf`), máy chủ trả ở
  `GET /me/entitlements`; app đặt làm `applicationUsername` của `capacitor-plugin-cdv-purchase`.
- Vitest đặt hằng `define` thành biến toàn cục: test đổi `globalThis.__STORE_BUILD__` rồi `vi.resetModules()` để thử hai nhánh.
