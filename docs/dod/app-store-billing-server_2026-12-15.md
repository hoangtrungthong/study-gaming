# Mua bỏ quảng cáo qua App Store — phần máy chủ

Ngày 2026-12-15, feature. Nguồn: spec `phase-2` việc 20.5 (phần máy chủ), design §9.4, requirements P2-Q36, Yêu cầu 10.3;
X-1 (chủ sản phẩm đồng ý thêm `@apple/app-store-server-library` ngày 2026-12-15), F-1. Nhánh `feat/app-store-billing-server`
từ `main` `6770db0`, chưa commit (người điều phối commit). Phần app (`apps/game/src/billing/appStore.ts`, cần máy Mac) còn chờ.

## Đã làm

- Thư viện `@apple/app-store-server-library` `^3.1.0` (thêm bằng pnpm trong container, cập nhật `pnpm-lock.yaml`).
- `apps/server/src/billing/app-store.client.ts`: lớp mỏng quanh `SignedDataVerifier` (bật OCSP), một bộ kiểm mỗi môi trường
  nhận (`Production`, `Sandbox`); chứng chỉ gốc Apple Root CA - G3 ở `apps/server/certs/apple/` (README ghi nguồn, dấu vân tay).
- `apps/server/src/billing/app-store.service.ts`: `POST /api/billing/apple/verify` (kiểm chữ ký, mã app, môi trường, mã sản phẩm,
  `appAccountToken`, giao dịch đã hoàn; cấp nguồn `app_store` chống trùng theo `originalTransactionId`; mua bằng tài khoản khác /
  chia sẻ gia đình không gắn tài khoản) và `POST /api/billing/apple/notifications` (V2: `REFUND`, `REVOKE` thu hồi; loại khác chỉ
  ghi `webhook_events`).
- `appAccountToken` = UUID phiên bản 8 suy từ `purchaseAccountId` (F-1), trả ở `GET /me/entitlements`.
- Migration `0003_app_store` (+ `down/`): check `store`, khoá `(store, purchase_token)`, cột `environment`, nguồn `'app_store'`.
  Đánh số 0003 vì nhánh đăng nhập Apple thêm 0002; snapshot dựng trên 0002 của nhánh đó, journal cần gộp khi rebase.
- Google Play và báo cáo doanh thu Google lọc `store = 'google_play'`; nhãn "App Store" ở trang quản trị.
- Thân thông báo App Store đọc tới 64 KB (`app.ts`); `signedTransaction`, `signedPayload` thêm vào `REDACT_PATHS`.
- `pnpm store:check --ios [thư mục]` (mặc định `apps/game/ios/App/App/public`).
- Test: `test/apple-signing.ts` dựng chuỗi chứng chỉ giả bằng `node:crypto` (không có khoá riêng trong repo), `FakeAppStore`
  dùng client thật; `src/billing/app-store.client.test.ts`, ca cấu hình trong `billing.test.ts`, `test/billing-apple.e2e.test.ts`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Phần máy chủ của 20.5: xác minh (ký đúng / sai mã app / sai môi trường / gốc lạ / chuỗi thiếu / đã hoàn), chống trùng (gọi lại, song song), hoàn tiền thu hồi (`REFUND`, `REVOKE`, thông báo tới trước, chạy song song với xác minh), log không lộ chuỗi ký — `billing-apple.e2e.test.ts` 18 test, `app-store.client.test.ts` 8 test. Phần app còn chờ (Mac) |
| 2 | Test xanh | Đạt | Máy chủ (Postgres riêng `aps-db`): `vitest run --coverage` 214 passed (unit 67, API 147), 0 failed. `sh verify.sh aps aps`: content 955 passed; game 150 file / 1541 passed; content-sources 183 passed, 1 failed = `decompress.test.ts` bzip2 (lỗi môi trường đã biết, không đụng) |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%" (14 file máy chủ, vd. `app-store.client.ts` 100%, `app-store.service.ts` 100%) |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch; `pnpm -r typecheck` cả 5 gói Done; `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Không đổi | Chỉ máy chủ, không đổi game |
| 4 | Song ngữ, giọng đọc | Không đổi | Không có chữ / câu đọc mới trong game |
| 5 | Nhóm tuổi | Không đổi | Không đổi luật chơi |
| 6 | Nội dung bài học | Không đổi | Không đổi nội dung |
| 7 | Quảng cáo, mua bán | Đạt | Quyền do máy chủ quyết sau khi kiểm chữ ký Apple; thông báo gửi lại không thu hồi hai lần (test "REFUND … gửi lại"); `pnpm store:check` 71 file đạt, `pnpm store:check --ios apps/game/dist-store` 71 file đạt, thư mục có chữ "chuyển khoản" → thoát 1 |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không log chuỗi ký (test so log với phần thân và chữ ký của JWS), chỉ 8 ký tự cuối của `originalTransactionId`; lý do kiểm chữ ký chỉ trong log; chứng chỉ công khai, không khoá riêng trong repo |
| 9 | Cấu hình, build | Đạt | Biến mới `APP_STORE_BUNDLE_ID`, `APP_STORE_PRODUCT_ID`, `APP_STORE_APP_ID`, `APP_STORE_ENVIRONMENTS` ghi ở `docs/deploy.md` 7a (theo yêu cầu không sửa file `.env*.example`, người điều phối thêm sau nếu cần). `pnpm --filter @study/server build` xanh; `node` nạp `dist/billing/app-store.client.js` đọc được 1 chứng chỉ gốc; `certs` thêm vào `files` để `pnpm deploy` đóng vào image |
| 10 | Chạy thật, E2E | Không đổi | Không có thay đổi người chơi thấy; thử sandbox trên iPhone ở việc 20.6 |
| 11 | Tài liệu | Đạt | `tasks.md` 20.5 tách phần máy chủ [x] / phần app [ ]; design §9.4 "Đã làm"; `game-design.md` 12.2 số 12; `docs/deploy.md` 7a "App Store"; `docs/ai/00-overview.md`, `50-stack-patterns.md`; `docs/feature-checklist.md`; `AGENTS.md` mục 4 (`store:check --ios`); `apps/server/certs/apple/README.md` |
| 12 | Self review | Đạt | Tự sửa 4 chỗ: lý do `INVALID_CHAIN_LENGTH` thực ra là `INVALID_CERTIFICATE`, nhãn kết quả `store:check`, đổi số migration 0002 → 0003, biến không dùng trong test |
| 13 | Review + phản biện | Đạt | 1 vòng, xem bảng dưới; không có Critical / High nên không cần phản biện. Đã sửa: hoàn tiền song song với xác minh đầu bị bỏ mất (M), ghi đè `appAccountToken` của người mua (L), lỗi lạ của thư viện trả 400 thay vì 503 (L) |
| 14 | Bảo mật | Đạt | Reviewer riêng: 0 Critical / High. Đã sửa: lý do kiểm chữ ký lộ trong thân trả về (L3), thông báo không giới hạn riêng (L4: 60 / phút / IP). Xác nhận môi trường `Xcode` / `LocalTesting` (thư viện không kiểm chữ ký) không cấu hình được |
| 15 | CI xanh | Chưa đạt | Chưa push — chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `origin/main` + chưa commit (đúng sai) | 0 | 0 | 2 | 6 | 0 |
| 1 | như trên (bảo mật) | 0 | 0 | 1 | 4 | 0 |

Medium còn mở là điểm chờ chủ sản phẩm (không phải lỗi code): `REFUND_REVERSED` không tự cấp lại, máy chủ thật nhận Sandbox
(`game-design.md` 12.2 số 12).

## Còn lại

- Phần app (`apps/game/src/billing/appStore.ts`, "Khôi phục giao dịch", `applicationUsername` = `appAccountToken`), cần máy Mac;
  `store:check --ios` trên `ios/App/App/public` sau `build:ios` (việc 20.2).
- Chờ chủ sản phẩm: `game-design.md` 12.2 số 12 (sandbox trên máy chủ thật, `REFUND_REVERSED`, Family Sharing, doanh thu App
  Store trong báo cáo, chữ "Google Play" trên bản iOS).
- Giống Google Play (CC-15): giao dịch mua lúc chưa đăng nhập (không có `appAccountToken`) gắn vào tài khoản đầu tiên gửi JWS
  lên; `owned_by_other` trả email đã che của chủ giao dịch.
- Khi rebase lên `main` có `0002_apple_sign_in`: gộp `migrations/meta/_journal.json` giữ cả idx 2 và 3.
- Việc người dùng phải tự làm: sản phẩm `no_ads` trên App Store Connect, URL thông báo V2, Apple ID của app, biến môi trường
  (`docs/deploy.md` 7a); thử sandbox trên máy thật (20.6).
