# Gói bỏ quảng cáo: chuyển khoản VietQR + SePay, duyệt tay, Google Play, trang quản trị (mvp-purchases)

Viết 2026-12-02, cập nhật 2026-12-09. Feature theo spec `.kiro/specs/mvp-purchases/` (task 1–13; CC-1…CC-24 chốt 2026-11-18,
chốt thêm 2026-12-01), kịch bản `docs/game-design.md` mục 10.5, 10.7. Nhánh `feat/mvp-purchases` trên `feat/mvp-accounts`
(`d511118`), **chưa commit** (chờ chủ sản phẩm duyệt; `main` đã có review-srs — chưa merge vào nhánh này).

## Đã làm

- **Máy chủ** `apps/server/src/billing/`: 5 bảng (`migrations/0001_billing.sql`, gỡ bằng `migrations/down/0001_billing.sql`),
  cấu hình theo phần (`config.ts`, thiếu biến thì phần đó tắt, biến sai định dạng thì dừng), `EntitlementService`,
  đơn + giá ra mắt + VietQR (`order.service.ts`, `pricing.ts`), webhook SePay (`bank-feed.ts`, `payment-recorder.ts`,
  `webhook.service.ts`), Google Play verify / claim / Voided Purchases (`google-play.*`), quản trị (`admin.controller.ts`,
  `admin-billing.service.ts`: đơn, giao dịch chưa khớp, duyệt, từ chối, gán, đã hoàn tiền, cấp tay, chuyển quyền, tra người dùng,
  doanh thu + CSV, nhật ký), lệnh định kỳ (hết hạn đơn 10 phút, Voided Purchases mỗi ngày, xoá nội dung chuyển khoản / nhật ký
  webhook sau 90 ngày), hook xoá tài khoản (giữ đơn với `user_id = null`). Log lỗi CSDL bỏ tham số câu lệnh (`common/errors.ts`).
- **Game** `apps/game/src/billing/`: store `entitlement` thật (SQLite `entitlement_state`, chép một lần cờ `localStorage` của chỗ
  nối tạm mvp-ads, `adService` dùng như cũ, nạp trước khi khởi tạo quảng cáo), màn `buy` (`BuyAdFree.vue`, cổng phụ huynh Mầm /
  Chồi), web: `WebPurchase.vue` + `TransferOrder.vue` (QR SVG `qrcode`, chép nội dung, đếm hạn, hỏi 3 giây / dừng 30 phút / ẩn
  tab, còn thiếu, huỷ, hỗ trợ `mailto:`, đơn chờ xem lại khi mất mạng); app: `GooglePlayPurchase.vue` + `playStore.ts`
  (`capacitor-plugin-cdv-purchase`, máy chủ xác minh rồi mới `finish`). Mục "Bỏ quảng cáo" trong Cài đặt, `openAdFreeOffer()`.
  Hằng `__STORE_BUILD__` + `pnpm store:check` (bản Android không có chữ / mã / âm thanh chuyển khoản).
- **Trang quản trị** `apps/admin` (Vue + Vite, không PWA, `/admin/`): Đơn, Giao dịch chưa khớp, Người dùng, Doanh thu, Nhật ký;
  thao tác đổi trạng thái qua hộp xác nhận hai bước, ghi chú bắt buộc. Build vào image web, Caddy phục vụ `/admin/*`.
- **Dùng chung** `packages/content`: `orderCode.ts`, `vietqr.ts` (task 1; sửa: tự mã hoá UTF-8 vì bản build máy chủ không có
  `TextEncoder`), lời mới trong `phrases.ts` + `transferPhrases` (chỉ bản web).
- Thư viện mới (đúng danh sách CC): `@googleapis/androidpublisher` (server), `qrcode` (game, kiểu tự khai — không thêm
  `@types/qrcode`), `capacitor-plugin-cdv-purchase` (game, bản Capacitor của `cordova-plugin-purchase` mà CC-12 nêu).

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Task 2–13.2 của `tasks.md` có code + test; mỗi dòng bảng design §3.5 có unit test (`billing.test.ts`) và API e2e (`billing.e2e.test.ts`). Lệch design đã ghi "Chờ chốt" CP-1…CP-5 (`requirements.md`) |
| 2 | Test xanh | Đạt | `pnpm -r test:coverage`: content 370, game 809, admin 20, content-sources 87, server 174 (unit + API) — 0 đỏ, không thêm skip |
| 2a | Độ phủ 100% | Đạt | `node scripts/coverage-changed.mjs HEAD`: "Đạt: mọi file bị đổi phủ 100%". `v8 ignore` mới: chỉ `loadPlugin()` của `playStore.ts` (nạp plugin gốc, chỉ chạy trong app — thử ở 12.4) |
| 2b | Lint, typecheck | Đạt | `pnpm lint`, `pnpm format:check`, `pnpm typecheck` sạch |
| 3 | Chơi không cần mạng | Đạt | Quyền đọc từ SQLite; E2E `purchases.spec.ts` tải lại khi mất mạng vẫn "đã bỏ quảng cáo"; `offline.spec.ts` xanh. Không thêm loại file mới cho precache |
| 4 | Song ngữ, giọng đọc | Đạt | Lời mới ở `phrases` / `transferPhrases`, đọc qua `speaker.say`; có trong `collectSpeech` (`speech-mvp.test.ts`). Chưa chạy `tools/tts` cho câu mới (dùng giọng máy trên web) |
| 5 | Nhóm tuổi | Đạt | Mầm / Chồi qua cổng phụ huynh trước màn mua (`BuyAdFree.test.ts`, E2E nhóm Chồi), Cây vào thẳng |
| 6 | Nội dung bài học | Không đổi | Không đổi bộ bài / dữ liệu bài học |
| 7 | Quảng cáo, mua bán | Đạt | `pnpm ads:check` "40 file … không có mã quảng cáo"; `pnpm store:check` "41 file trong apps/game/dist-store không có mã chuyển khoản" (quét cả `.json`); giá do máy chủ tính (test gửi `amount: 1000` vẫn 59.000); webhook gửi lại không cộng hai lần, hai webhook song song đúng tổng |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không lưu tên / số tài khoản người chuyển; test log không chứa nội dung chuyển khoản, token chỉ 8 ký tự cuối; lỗi CSDL không ghi tham số; không có secret trong code (`.env*.example` giá trị giả) |
| 9 | Cấu hình, build | Đạt | Biến mới trong `.env.example`, `.env.prod.example`, `docker-compose.prod.yml`; `pnpm build` xanh (game + admin + server + content); `scripts/check-prod-compose.sh` đạt; README + `docs/deploy.md` mục 7a |
| 10 | Chạy thật, E2E | Đạt | Cấu hình Playwright tạm (cổng 4593/4594/4595, máy chủ 13001, đã xoá): toàn bộ `88 passed, 8 skipped` (8 skip là `account.spec` + `purchases.spec` khi không có `E2E_API`, như CI job `e2e`); `E2E_API=1` với máy chủ thử + Mailpit: `account.spec` + `purchases.spec` `8 passed`; ảnh `buy-offer`, `buy-qr`, `buy-underpaid`, `buy-unlocked`, `buy-rejected`, `admin-assign` ở khổ máy tính + điện thoại. Chưa thử trên Android thật (12.4) |
| 11 | Tài liệu | Đạt | `tasks.md` đánh dấu; `docs/deploy.md` 7a; `docs/ai/00, 40, 50`; `docs/feature-checklist.md`; `docs/ads.md`; `docs/game-design.md` 12.1 + 12.2 (mục 8); `README.md`; `AGENTS.md` (lệnh `store:check`) |
| 12 | Self review | Đạt | Tự sửa 6 chỗ trước review: `withDefaults` hàm sai ở `RevenueView.vue`, lời "Đã cấp" bị xoá ở `UsersView.vue`, kiểu `RevenueQuery`, mốc Voided Purchases theo đồng hồ máy chủ, cổng phụ huynh hỏi lại khi quay về từ Tài khoản, chữ chuyển khoản lọt vào bản cửa hàng (tách `WebPurchase.vue`) |
| 13 | Review + phản biện | Chưa đạt | Vòng 1 có reviewer đúng sai riêng; 2 High (H1, H2) đã sửa. Không chạy được 3 phản biện độc lập cho mỗi High và vòng 2 (hết hạn mức API, điều phối viên yêu cầu không mở thêm agent): H1 được hai reviewer độc lập cùng tìm ra, H2 tự kiểm trong code; vòng 2 tự review |
| 14 | Bảo mật | Đạt | Reviewer bảo mật riêng: 0 Critical, 0 High; 5 Medium + 2 Low — sửa 4 Medium (log CSDL, tiền về muộn, gắn giao dịch Google Play khi đang chờ, khoá SePay yếu) + 1 Low (mã lỗi Google); M3 (trang quản trị cùng origin với script quảng cáo) chờ chốt CP-4; L1 (khoá JSON qua biến môi trường) ghi ở "Còn lại" |
| 15 | CI xanh | Chưa đạt | Chưa push — chờ CI. Đã thêm bước `store:check` (job `check`) và `purchases.spec.ts` vào job `account-e2e` |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | Đúng sai, `git diff HEAD` + file mới | 0 | 2 | 3 | 2 | 0 (không chạy phản biện, xem mục 13) |
| 1 | Bảo mật | 0 | 0 | 5 | 2 | 0 |
| 2 | Tự review phần sửa | 0 | 0 | 0 | 0 | — |

Đã sửa: H1 tiền thiếu về muộn cho đơn hết hạn làm webhook lỗi (CP-1), H2 quyền Google Play không mất sau hoàn tiền, M bản cửa
hàng mang âm thanh chuyển khoản, M giới hạn tạo đơn tính cả lần mở lại, M CC-15 khi khác tài khoản (CP-3), L trả tiền hai lần
(CP-2), L khoá chéo khi hai quản trị bấm cùng lúc; thêm chữ "Đơn đã được hoàn tiền".

## Còn lại

- **12.4 thủ công (chưa làm, cần máy thật + tài khoản):**
  - [ ] Đặt `BANK_*` thật, tạo đơn trên web, quét QR bằng **2 app ngân hàng** (vd. MBBank, Vietcombank): app hiện đúng tài
        khoản, số tiền, nội dung = mã đơn; ghi chuỗi QR đã quét vào `packages/content/src/vietqr.test.ts` (task 1.2).
  - [ ] Chuyển thật số nhỏ với SePay bật: đơn tự mở khoá trong vài giây; chuyển thiếu → "Còn thiếu"; xem `webhook_events`.
  - [ ] Google Play track kiểm thử nội bộ + tài khoản thử giấy phép: mua, thanh toán chờ (thẻ thử "chậm"), Khôi phục giao dịch
        trên máy khác, đăng nhập rồi gộp (claim), hoàn tiền trong Play Console → sau lệnh định kỳ 4:30 máy hết quyền.
  - [ ] Build `pnpm --filter @study/game build:app` + `cap sync` trên máy có Android SDK (plugin mới cần sync).
- **Chờ bí mật / cấu hình thật:** `SEPAY_API_KEY` (≥ 24 ký tự), `BANK_BIN` / `BANK_ACCOUNT_NO` / `BANK_ACCOUNT_NAME`,
  `GOOGLE_SERVICE_ACCOUNT_JSON`, `PURCHASE_ACCOUNT_HMAC_KEY`, `VITE_SUPPORT_EMAIL`, sản phẩm `no_ads` trên Play Console,
  đăng ký phí 15%. Các file mẫu chỉ có giá trị giả.
- **Chờ chốt:** CP-1…CP-5 (`requirements.md`, kịch bản 12.2 mục 8).
- Khoá tài khoản dịch vụ Google truyền qua biến môi trường (thấy được bằng `docker inspect`); có thể chuyển sang `secrets:` của
  compose + `GOOGLE_SERVICE_ACCOUNT_FILE`.
- `purchases.spec.ts` dùng `test.skip(!process.env.E2E_API)` như `account.spec.ts` (cần máy chủ); CI chạy ở job `account-e2e`.
