# Tài khoản, máy chủ và đồng bộ MVP (mvp-accounts)

> Sửa 2026-12-02: thêm quyết định 15–18 (giới hạn OTP theo IP, tách quyền migrate, nội dung trang chính sách, CSP), chạy lại đủ cổng.
> Sửa 2026-12-02 (lần 2): gộp `origin/main` 59dc61d (mvp-android #8, mvp-ads #9, content-sources #10, english-accent #11) vào
> `feat/mvp-accounts` (ff9fed1) — xem mục "Gộp main"; chưa commit (chủ sản phẩm tự commit bản merge).

2026-12-01, feature. Nguồn: spec [`.kiro/specs/mvp-accounts/`](../../.kiro/specs/mvp-accounts/requirements.md), kịch bản
`docs/game-design.md` mục 10.7, 12.1. Worktree `study-gaming-wt/mvp-accounts`, gốc `f3bba15` (trước khi `main` có mvp-android,
PR #8). **Chưa commit** (chờ duyệt; người điều phối gỡ xung đột với `main` khi gộp).

## Đã làm

- **Máy chủ `apps/server`** (NestJS 12 + Drizzle + PostgreSQL 17): `GET /api/health`; đăng nhập Google (`POST /api/auth/google`,
  token giả chỉ ở dev / test) và email + mã (`/api/auth/email/start|verify`, Resend / Mailpit); phiên cookie `tomo_sid` (web) /
  Bearer (Android), `OriginGuard` chống CSRF, CORS; đồng ý của người lớn (409 `consent_required`); `POST /api/sync/progress` (gộp
  bằng `mergeProgress`, khoá dòng theo thứ tự, giới hạn CC-14), `DELETE /api/sync/profiles/:id` (dấu xoá 180 ngày,
  `deletedProfileIds`); `DELETE /api/me`; vai trò quản trị (`cli admin:grant|revoke|list`, `AdminGuard`); dọn dữ liệu hằng ngày;
  log pino che email / mã / token.
- **Game `apps/game`**: màn Tài khoản (`views/AccountView.vue`, ô mã một ô số `OtpInput.vue`), mục "Tài khoản" ở Cài đặt, nút
  "Đăng nhập để giữ tiến độ" ở hộp nhắc Safari, lời báo đồng bộ ở App; `src/account/` (gọi API, phiên, đồng bộ tự động theo
  CC-14, hàng chờ xoá hồ sơ, mã phiên app trong Keystore); bảng SQLite `account_state`, `sync_outbox`; trang
  `public/privacy.html`, `public/delete-account.html` (bản nháp, Việt + Anh).
- **Docker**: compose dev (`db`, `mailpit`, `server` tự migrate, `game`); `docker/server/Dockerfile` (dev / build / runtime không
  root), `docker/web/Dockerfile` + `docker/caddy/Caddyfile`, `docker/backup/` (pg_dump + age + rclone), `docker-compose.prod.yml`,
  `.env.prod.example`, `scripts/deploy-prod.sh`, `scripts/check-prod-compose.sh`.
- **CI**: job `check` có PostgreSQL; job mới `account-e2e`, `docker`.
- **Quyết định 2026-12-01** ghi vào requirements (12–14), design, `AGENTS.md` mục 4: một ô OTP; `/api/health` chỉ theo app + DB
  (sao lưu cũ báo ở `backup.stale`); `pnpm test` không cần Docker, test API là `pnpm test:api`.
- **Quyết định 15–18 (chốt 2026-12-01)**:
  - Giới hạn gửi mã 20 / IP / 24 giờ (`OTP_PER_IP_DAY`, `otp.service.ts`), 429 `otp_rate_limited { retryAfterSeconds }`;
    test unit (`env.test.ts`) + API (`auth.e2e.test.ts`: IP khác vẫn gửi được, sau 24 giờ gửi lại được).
  - `docker-compose.prod.yml`: `server` liệt kê từng biến (không `env_file`), chỉ `DATABASE_URL` của `tomo_app`; service
    `migrate` (profile `tools`) mới có mật khẩu chủ sở hữu; `deploy-prod.sh` chạy `run --rm migrate`;
    `check-prod-compose.sh` báo lỗi nếu `server` có biến chủ sở hữu (job CI `docker` chạy, bước smoke CI cũng tách).
  - `privacy.html` / `delete-account.html`: phiên bản `2026-12-01` (`CONSENT_VERSION` trong các file `.example`), bên thứ ba
    Google, Resend, nhà cung cấp máy ảo `[chờ chốt CC-22]`, Cloudflare R2, Google AdSense / AdMob; email hỗ trợ còn `[chờ chốt]`;
    sửa thời hạn bản sao lưu cho khớp CC-23 (14 ngày trên máy chủ, 30 ngày ở R2).
  - Caddy: CSP (cùng nguồn + GIS + miền AdSense + `'wasm-unsafe-eval'` cho sql.js), `frame-ancestors 'none'`, `X-Frame-Options
    DENY`. Thử image web chạy cục bộ bằng Playwright: tạo hồ sơ (sql.js), Mưa Chữ (Phaser), màn Tài khoản (nút GIS tải iframe từ
    `accounts.google.com`), hai trang chính sách → 0 vi phạm CSP trên console; thử ngược (chèn script lạ) thì có báo vi phạm.
- **Sửa lỗi tìm thấy khi làm**:
  - E2E bắt được: lần gửi mã bị 409 `consent_required` làm mã bị dùng mất, gửi lại kèm đồng ý thì `otp_expired`. Mã giờ chỉ bị
    dùng trong giao dịch tạo phiên (`otp.service.ts` `consume`, `auth.service.ts` `accept`); test API mới.
  - Review: xoá dữ liệu trên máy rồi đăng nhập lại cùng tài khoản thì hồ sơ không về (`store.ts` `forgetDeletedProfiles`,
    `forgotDeletedAt`, `mergeDeleted`, có test nhiều tab); hàng chờ xoá hồ sơ bỏ yêu cầu khi gặp 429 / 403 (`sync.ts`
    `KEEP_QUEUED`); đồng bộ song song vượt giới hạn số hồ sơ (`sync.service.ts` `lockUser`); cookie web hết sau 90 ngày dù dùng
    hằng ngày (Max-Age = hạn tuyệt đối); hết giờ không áp lúc đọc thân, `keepalive` với thân > 64 KB (`api.ts`); `.dockerignore`
    `**/.env*`; xoá dữ liệu trên máy xong thì về màn tạo hồ sơ (`App.vue`).

## Gộp main (2026-12-02)

**14 file xung đột, giữ đủ hai phía:**
- `.gitignore`, `apps/game/.env.example`: giữ cả khối `.env` và khối Android / quảng cáo. Bỏ qua `.cache` của content-sources nằm ở `tools/content-sources/.gitignore` (không đụng).
- `AGENTS.md`, `README.md`, `docs/ai/00-overview.md`: gộp bảng lệnh / bảng thư mục; giữ đoạn tài khoản và đoạn quảng cáo.
- `apps/game/tsconfig.json`: `customConditions: ["source"]` + `allowImportingTsExtensions`.
- `apps/game/vite.config.ts`: `defineConfig(({ mode }) => …)` của main (bundleAudio, `define` quảng cáo) + `resolve` / `ssr` điều kiện `source` + proxy `/api` cho dev / preview.
- `apps/game/playwright.config.ts`: hai webServer của main; thêm `env` client ID Google giả khi `E2E_API` vào server 4173.
- `apps/game/src/App.vue`: `type Screen = AppScreen`, giữ code tài khoản; `onMounted` chạy cả `initAccount` và `adService.init`; giữ `GameHoldDialog` và nút tài khoản của hộp nhắc Safari.
- `apps/game/src/App.test.ts`: git trộn hai describe; dựng lại đủ cả "App — tài khoản" và "App — nút Back của Android".
- `packages/content/src/phrases.ts`: giữ câu tài khoản + câu quảng cáo / nút Back.
- `packages/content/src/validate.ts`: bản của main, thêm đuôi `.js` cho import tương đối (máy chủ đọc `dist` bằng Node).
- `scripts/coverage-changed.mjs`: đo cả `apps/server` và `tools/content-sources`; bỏ qua file đã xoá trong cây làm việc.
- `pnpm-lock.yaml`: lấy bản của main rồi `pnpm install` sinh lại (gồm gói máy chủ và hai plugin mới).

**Việc ghép:**
- `'account'` vào `AppScreen`; Back trên màn Tài khoản = nút quay lại của màn (`closeAccount`); màn quảng cáo `account → 'parent'` (không quảng cáo); test `backButton.test.ts`, `App.test.ts`.
- Bỏ `account/platform.ts`: mọi nhánh app / web qua `src/platform.ts` (`isNativeApp`, thêm `isOnline`); test giả app bằng `vi.spyOn(Capacitor, 'isNativePlatform')`.
- Cài `@capgo/capacitor-social-login@^8.7.13`, `capacitor-secure-storage-plugin@~0.14.2` (bản 9 / 0.15 đòi Capacitor 9); import tĩnh (web không nạp gì khi chưa gọi, test xanh); `cap sync android` thêm hai plugin vào `capacitor.settings.gradle` / `capacitor.build.gradle`; `AndroidManifest.xml` bỏ quyền `USE_CREDENTIALS` của plugin (`tools:node="remove"`) để giữ "chỉ INTERNET" — **chưa kiểm manifest đã gộp** (máy không có Android SDK).
- `docs/mobile-app.md` mục 11 (plugin, Web client ID, OAuth client Android + SHA-1 debug / upload / Play App Signing, Bearer + `CORS_ORIGINS`) và mục 8.3 Data safety (email, tiến độ, xoá: trong app + `/delete-account.html`). Task 12.3 xong.
- `@study/content` giờ có `exports` điều kiện `source`: `tools/content-sources` thêm `customConditions` (tsconfig), `resolve.conditions` (vitest), `tsx --conditions=source` (cli).
- Test của main `db/index.test.ts` so phiên bản schema với `SCHEMA_VERSION` (tài khoản thêm bước migrate 2).
- `pnpm ads:check` báo nhầm chữ "AdMob" trong `privacy.html`: script chỉ xét thẻ `<script>` của file HTML; thử bản `ADS_ENABLED=true` vẫn bị bắt.
- CSP Caddy với main: image web build có `ADS_ENABLED=true` (AdSense thật, mã giả) + nút Google: AdSense tải và gọi `pagead2.googlesyndication.com`, `googleads.g.doubleclick.net`, `ep1/ep2.adtrafficquality.google`, `www.google.com`, `ssl.gstatic.com`; 0 vi phạm CSP. Giọng UK là file âm thanh cùng nguồn. `docker/web/Dockerfile` + `docker-compose.prod.yml` nhận biến build quảng cáo (`ADS_ENABLED`, `VITE_ADS_CONFIG_URL`, `VITE_ADSENSE_*`), `.env.prod.example`, `docs/deploy.md`.

**Cổng sau khi gộp:** `pnpm format:check`, `pnpm lint` sạch; `pnpm typecheck` 4 gói Done; `pnpm -r test:coverage`: content 338, content-sources 87, game 765, server 95 passed, không cảnh báo; `pnpm coverage:changed` (và so với `origin/main`): 100%; `pnpm build` sạch; `pnpm ads:check` đạt (39 file); `pnpm test:api` 63 passed; `CI=1 pnpm e2e` 88 passed, 4 skipped (account.spec không có `E2E_API`); `account.spec.ts` với compose 4 passed; `check-prod-compose.sh` đạt.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Yêu cầu 1–14 của spec có code + test (unit, API, E2E); `tasks.md` đánh dấu. Riêng 11.5 (chạy trên máy ảo thật) chờ CC-21/22 |
| 2 | Test xanh | Đạt | `pnpm test` khi **đã dừng** container `db`: content 328, server 32, game 555 passed, 0 failed (trước vòng sửa review; lần chạy cuối 2026-12-02: `-r test:coverage` content 328, game 558, server 95 passed). `pnpm test:api`: 63 passed. `CI=1 pnpm e2e`: 52 passed, 4 skipped. Không thêm `skip` (account.spec bỏ qua khi thiếu `E2E_API`, theo design §12) |
| 2a | Độ phủ 100% file bị đổi | Đạt | `pnpm -r test:coverage` rồi `pnpm coverage:changed`: "Đạt: mọi file bị đổi phủ 100%" (game, server, content) |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch, `pnpm typecheck` 3 gói Done, `pnpm format:check` sạch; log test / build không có cảnh báo (`grep -ci warn` = 0) |
| 3 | Chơi không cần mạng | Đạt | Tài khoản khởi động không chặn chơi; `navigateFallbackDenylist` `/api/`, `/admin/`; 2 trang HTML mới trong precache (`globPatterns` có `html`). `CI=1 pnpm e2e`: 52 passed (gồm offline). `account.spec.ts`: mất mạng vẫn chơi, có mạng lại tự đồng bộ (kiểm sao trên máy chủ) |
| 4 | Song ngữ, giọng đọc | Đạt | Câu Tomo mới ở `phrases.ts` (tiếng Việt, đọc bằng `speaker.say`); màn Tài khoản dành cho người lớn, không có nội dung học. Dùng giọng của máy (chưa chạy `tools/tts` cho câu mới) |
| 5 | Nhóm tuổi | Đạt | Mầm / Chồi: cổng phụ huynh trước khi đăng nhập; Mầm: đọc tên nút rồi mới làm (`readLabel`). Test `AccountView.test.ts` |
| 6 | Nội dung bài học | Không đổi | Không đổi bộ bài / nội dung (chỉ thêm đuôi `.js` vào import của `@study/content`) |
| 7 | Quảng cáo, mua bán | Không đổi | Không có quảng cáo / mua; chỉ để sẵn `AccountDeletionHook`, `onAuthChange` cho mvp-purchases |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Gói đồng bộ không có biệt danh (test); email chỉ lưu dạng che trên máy; test API kiểm log không có email / mã / token; không secret trong code (CI dùng mật khẩu thử ngẫu nhiên) |
| 9 | Cấu hình, build | Đạt | `.env.example`, `apps/game/.env.example`, `.env.prod.example` (chỉ tên + giá trị dev / trống). `pnpm build` xanh (gồm PWA, server). Image prod build được: server runtime chạy uid 1000, `--read-only`, `cap_drop ALL`, migrate + `/api/health` 200; web; backup: sao lưu một lần → giải mã age → `pg_restore` vào DB tạm đủ 6 bảng. `check-prod-compose.sh` hợp lệ, `server` không có biến chủ sở hữu DB. Header CSP thử trên image web (mục "Đã làm"). README, `docs/deploy.md` cập nhật |
| 10 | Chạy thật, E2E | Đạt | `apps/game/e2e/account.spec.ts` với compose dev (db + mailpit + server): 4 passed (máy tính + điện thoại): OTP qua Mailpit, đồng ý, máy thứ hai thấy sao, đăng xuất giữ hồ sơ, Google giả, mất mạng, xoá tài khoản, đăng nhập lại là tài khoản mới; ảnh chụp `shot()` 7 màn × 2 khổ (đã xem, rồi xoá `test-results`). Chưa thử app Android (plugin của mvp-android) |
| 11 | Tài liệu | Đạt | requirements (quyết định 12–14, Yêu cầu 1.1, 5.3, CC-23), design (§2.1, §3, §5.4, §10.1), `tasks.md`, `docs/deploy.md` (viết lại), `docs/ai/00-overview.md`, `40-conventions.md`, `50-stack-patterns.md`, `docs/feature-checklist.md`, `README.md`, `AGENTS.md` mục 4. `docs/mobile-app.md` chưa có ở nhánh này (đến từ mvp-android trên `main`) |
| 12 | Self review | Đạt | Tự đọc lại và sửa 4 chỗ trước review: health không còn 503 vì sao lưu, mã OTP bị dùng trước khi đồng ý, server dev không migrate, `APP_ORIGIN` cho E2E |
| 13 | Review + phản biện | Đạt | 3 vòng, bảng dưới. 3 finding High đều tái hiện bằng test đỏ trước khi sửa (thay cho 3 agent phản biện: đã xác nhận bằng test nên sửa luôn), xanh sau khi sửa. Vòng 3 không còn Critical / High |
| 14 | Bảo mật | Đạt | Reviewer riêng chiều bảo mật: 0 Critical, 0 High, 2 Medium, 7 Low (xem "Còn lại") |
| 15 | CI xanh | Chưa đạt | Chưa commit / push (chờ duyệt); job mới `account-e2e`, `docker` chưa chạy trên GitHub (các bước đã chạy tay trên máy dev) |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff main` + file mới: máy chủ (đúng sai) | 0 | 0 | 2 | 7 | 0 |
| 1 | game (đúng sai, offline, hiệu năng) | 0 | 2 | 4 | 6 | 0 (2 High tái hiện bằng test đỏ) |
| 1 | bảo mật (mục 14) | 0 | 0 | 2 | 7 | 0 |
| 2 | các chỗ sửa của vòng 1 | 0 | 1 | 1 | 2 | 0 (High: xác nhận bằng đọc `store.ts:341` + test nhiều tab) |
| 3 | chỗ sửa `forgotDeletedAt` | 0 | 0 | 1 | 2 | 0 |

Đã sửa: 3 High; Medium: giới hạn hồ sơ song song, cookie 90 ngày, hết giờ đọc thân, keepalive > 64 KB; Low: khoá chéo xoá tài
khoản / đồng bộ, `.dockerignore`, lần quên chạy lại xoá dấu mới.

## Còn lại

- **Chờ chủ sản phẩm**: tên miền (CC-21), nhà cung cấp máy ảo (CC-22) → việc 11.5 (chạy `deploy-prod.sh` trên máy ảo thật);
  Google OAuth client ID, khoá Resend + xác minh tên miền gửi; email hỗ trợ và nhà cung cấp máy ảo trong `privacy.html` /
  `delete-account.html` (đang `[chờ chốt]`), và người có chuyên môn pháp lý xem chính sách (CC-12).
- **Sau khi gộp main**: kiểm manifest đã gộp (chỉ INTERNET) và thử đăng nhập Google trên máy Android thật (cần Android SDK, OAuth
  client Android + SHA-1).
- **Rủi ro chưa sửa (Medium)**:
  - Trần 90 mã / ngày toàn hệ thống vẫn có thể bị nhiều IP (5 IP × 20, hoặc xoay địa chỉ IPv6 — chưa gộp theo /64) làm cạn.
  - Nhiều tab: tin `saved{deleted}` tới muộn sau lần quên đóng dấu thời gian mới (store.ts `pull` `heardDeleted`), có thể làm hồ
    sơ vừa nhận lại bị ẩn lại; cần gửi kèm thời điểm xoá trong tin.
  - Ghi cả file DB hai lần mỗi lần đồng bộ (cả khi không đổi), đồng bộ mỗi lần chuyển nền; 429 `sync_rate_limited` bị bỏ qua im lặng.
- **Low chưa sửa**: Caddy chạy root; CSP cho AdSense dựa trên danh sách miền (Google khuyên CSP nonce) — `mvp-ads` thử lại bằng `Content-Security-Policy-Report-Only`; `settings` trong gói đồng bộ
  nhận khoá lạ; số dấu xoá hồ sơ mỗi tài khoản không giới hạn; so sánh "không đổi" ở máy chủ gần như luôn ghi lại; map đếm tần suất
  trong bộ nhớ không dọn; `lockUser` không báo khi tài khoản vừa bị xoá (500 thay vì 401); hồ sơ xoá lúc offline rồi đăng xuất có
  thể về lại khi đăng nhập lại; đăng xuất offline ở web không thu hồi cookie trên máy chủ; script Google không có hết giờ.
- `/api/health` không đổi mã khi sao lưu cũ: cần thêm monitor từ khoá `"stale":true` ở UptimeRobot (`docs/deploy.md` mục 7).
- Server dev trong container không thấy file đổi trên ổ Windows: sửa mã máy chủ xong phải `docker compose restart server`.
