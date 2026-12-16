# Đăng nhập với Apple — phần máy chủ (phase-2 việc 20.4)

2026-12-15, feature. Nguồn: spec [`.kiro/specs/phase-2/`](../../.kiro/specs/phase-2/design.md) §9.3 (P2-Q35), việc 20.4
(phần máy chủ **[dev]**). Worktree `sg-wt-apl`, nhánh `feat/apple-signin-server` từ `origin/main` `6770db0`. **Chưa commit**
(người điều phối duyệt, commit, mở PR). Phần app `account/appleNative.ts` cần máy Mac: **chưa làm**.

## Đã làm

- `apps/server/src/auth/apple.verifier.ts`: `AppleVerifier` (như `GoogleVerifier`), `fetchAppleKeys` (GET
  `https://appleid.apple.com/auth/keys`, hạn 5 giây, chỉ giữ khoá RSA), `AppleKeyStore` (giữ khoá 24 giờ; `kid` lạ tải lại tối
  đa mỗi phút; các yêu cầu cùng lúc dùng chung một lần tải; tải lỗi / không có khoá dùng được thì giữ khoá cũ; chưa có khoá
  nào → 503), `AppleIdTokenVerifier` (JWT RS256 kiểm bằng `node:crypto`: `alg` phải là `RS256`, chữ ký theo `kid`, rồi
  `iss = https://appleid.apple.com`, `aud` thuộc `APPLE_CLIENT_IDS`, `exp` / `iat` lệch ±60 giây, `sub` 1–255 ký tự, `email` +
  `email_verified` (`true` hoặc `"true"`)), `UnavailableAppleVerifier`, `createAppleVerifier(env, clock, load)`.
- `POST /api/auth/apple` (`auth.controller.ts`), giới hạn 30 lần / 10 phút / IP như Google. Thân
  `{ identityToken: string (1–4096), client: 'web' | 'android', consent?: { version, adult: true } }`. Trả như `/auth/google`:
  `200 { user: { id, email, providers, createdAt }, isNewUser, token? }` (`token` chỉ khi `client = 'android'`; web nhận cookie
  `tomo_sid`). Lỗi: 400 `validation_failed`, 401 `invalid_apple_token`, 409 `consent_required`, 429 `rate_limited`, 503
  `apple_login_unavailable` (chưa cấu hình hoặc chưa tải được khoá).
- Đăng nhập qua `AuthService.signIn` với `provider: 'apple'`, `subject = sub`: chỉ lưu những gì Google lưu (email ở `users`,
  `provider` + `sub` ở `auth_identities`); cùng email thì gắn vào tài khoản đã có (CC-10). `Provider` thêm `'apple'`.
- Migration `0002_apple_sign_in` (+ `down/0002_apple_sign_in.sql`, snapshot drizzle): check `auth_identities_provider_check`
  thêm `'apple'`, comment tiếng Việt.
- Biến `APPLE_CLIENT_IDS` (`config/env.ts`, `docker-compose.prod.yml`); redact log thêm `*.identityToken`; `APPLE_VERIFIER`
  (`common/tokens.ts`); `AppModule.forRoot({ appleKeys })` cho test.
- Test: `src/auth/apple.verifier.test.ts` (13 test unit), `env.test.ts` (thêm ca), `test/auth-apple.e2e.test.ts` (9 test API,
  token ký bằng khoá RSA tự sinh `test/apple-helpers.ts`): tạo tài khoản, lần sau, gắn với Google cùng email, token sai (khoá
  khác, `aud`, `iss`, email chưa xác minh, rác), hết hạn, thân sai, thiếu đồng ý, chưa cấu hình, log không lộ token / email /
  `sub`, migration lên / xuống.
- Tài liệu: `docs/deploy.md` (bảng khoá + mục 8), `docs/ai/00-overview.md`, `docs/ai/50-stack-patterns.md`,
  `docs/feature-checklist.md` (dòng mới), `docs/game-design.md` 12.2 mục 12 (P2-F1), design §9.3 + §12 (F-2…F-5), `tasks.md`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt (phần máy chủ) | `POST /auth/apple` kiểm bằng `node:crypto`, migration `'apple'`, test unit + `auth-apple.e2e.test.ts` (token sai / hết hạn, log không lộ token). Phần app chưa làm (cần Mac) |
| 2 | Test xanh | Đạt | Máy chủ (unit + API, PostgreSQL 17 trong container riêng): 19 file, 209 passed, 0 failed (trong đó `apple.verifier.test.ts` 13, `auth-apple.e2e.test.ts` 9). `verify.sh`: content 955 passed; game 1541 passed (150 file); content-sources 183 passed, 1 failed = `decompress.test.ts` bzip2 (lỗi môi trường đã biết, không liên quan) |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%" (8 file máy chủ) (`apple.verifier.ts` 100% dòng, 100% nhánh) |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch; typecheck các gói sạch (lỗi `apple.verifier.test.ts` lần đầu đã sửa, chạy lại `tsc` máy chủ sạch); `prettier --check .` sạch; `pnpm --filter @study/server build` xanh |
| 3 | Chơi không cần mạng | Không đổi | Chỉ máy chủ; game không đổi |
| 4 | Song ngữ, giọng đọc | Không đổi | Không có chữ / lời đọc mới trong game |
| 5 | Nhóm tuổi | Không đổi | Không đổi luật chơi |
| 6 | Nội dung bài học | Không đổi | Không đổi nội dung |
| 7 | Quảng cáo, mua bán | Không đổi | Không đụng billing / quảng cáo |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Chỉ lưu `sub` + email như Google; không lưu `is_private_email`, không lưu token; thân yêu cầu không log, redact `*.identityToken`; test log không chứa token / email / `sub`; không có bí mật mới (không dùng khoá `.p8`) |
| 9 | Cấu hình, build | Chưa đạt | `APPLE_CLIENT_IDS` có ở `docker-compose.prod.yml`, `docs/deploy.md`; **chưa thêm vào `.env.example` / `.env.prod.example`** (agent không được sửa file `.env*`; người điều phối thêm dòng `APPLE_CLIENT_IDS=`). Build máy chủ xanh |
| 10 | Chạy thật, E2E | Không đổi | Không có giao diện mới; luồng API phủ bằng test API. Chưa thử với token Apple thật (cần app iOS) |
| 11 | Tài liệu | Đạt | Xem "Đã làm" |
| 12 | Self review | Đạt | Tự sửa 3 chỗ: test bộ đệm khoá đếm sai số lần tải, khoá hỏng dùng để thử không làm `createPublicKey` lỗi, gọi `verify()` thiếu tham số (typecheck) |
| 13 | Review + phản biện | Đạt | 1 vòng, reviewer đúng sai + test: 0 Critical / 0 High, 4 Low (đã sửa 4) |
| 14 | Bảo mật | Đạt | Reviewer bảo mật riêng: 0 Critical / 0 High / 0 Medium, 2 Low (sửa 1, 1 chỉ là độ trễ, giữ) |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `origin/main` + thay đổi chưa commit, chiều đúng sai / test | 0 | 0 | 0 | 4 | 0 (không có Critical / High để phản biện) |
| 1 | như trên, chiều bảo mật | 0 | 0 | 0 | 2 | 0 |

Đã sửa sau review: tải về không có khoá dùng được thì giữ khoá cũ (trước: xoá hết, mọi lượt 401); một khoá hỏng chỉ bỏ khoá đó;
503 chỉ khi chưa có khoá nào (có khoá mà `kid` lạ → 401); test migration xuống giữ dòng Google. Giữ: lúc hết 24 giờ mà Apple
không trả lời, mỗi phút một yêu cầu chờ tối đa 5 giây.

## Còn lại

- Phần app `apps/game/src/account/appleNative.ts` (nút chỉ trên iOS, gửi `client: 'android'` như mọi bản app gốc) — **[mac]**.
- Thêm `APPLE_CLIENT_IDS=` vào `.env.example` và `.env.prod.example` (mục 9).
- Chủ sản phẩm chốt F-2…F-5 (design §12, `docs/game-design.md` 12.2 mục 12): `aud` chỉ bundle ID; không kiểm `nonce`; email ẩn
  của Apple dùng như email thường (muốn gửi OTP tới đó phải khai tên miền gửi với Apple); token không có email → 401; quản trị
  không đăng nhập bằng Apple.
- Khi có bản iOS: thêm origin `capacitor://localhost` vào `CORS_ORIGINS`; bật "Sign in with Apple" cho App ID (việc 20.1).
- Chưa thử với token Apple thật.
