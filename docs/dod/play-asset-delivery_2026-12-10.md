# Âm thanh app Android trong asset pack (spec play-asset-delivery)

Ngày 2026-12-10. Feature theo spec `.kiro/specs/play-asset-delivery/`, báo cáo **tạm**: mới xong việc 2, 3, phần build của việc 1,
phần trên máy của việc 4 và tài liệu của việc 7; việc 1 (phần chạy trên WebView), 5, 6 chưa làm. Nhánh `feat/play-asset-delivery`,
PR nháp #21. Commit: `216f7cd` (việc 1–4), `b3f100b` (merge `main` sau PR #20); bản sửa sau review chưa commit.

## Đã làm

- **Asset pack `audio_bundled`** (install-time): module `apps/game/android/audio_bundled/` (`com.android.asset-pack`, tạo sẵn
  `src/main/assets` cho clone mới), `include` ở `settings.gradle`, `assetPacks` ở `app/build.gradle`. Tên pack và kiểu giao
  một chỗ: `apps/game/scripts/asset-packs.mjs`.
- **Tách âm thanh**: `scripts/split-audio-pack.mjs` chuyển file âm thanh từ `dist/audio/` sang pack, `manifest.json` ở lại
  base, cùng URL `audio/<giọng>/<file>` (game không đổi code). Lỗi đầu vào (manifest thiếu / hỏng / sai dạng) mã 2; file lạ,
  manifest ghi file không có mã 1. `build:app` chạy bước này trước `cap sync`.
- **`app:size` theo module**: `scripts/check-app-size.mjs` đọc AAB như ZIP (có ZIP64): base ≤ 150 MB, mỗi pack ≤ 1,5 GB,
  tổng install-time ≤ 4 GB, base còn âm thanh / thiếu pack / module lạ là lỗi.
- **CI PR** (`.github/workflows/android.yml`): bộ âm thanh giả `scripts/fixtures/audio/` (3 file, 12 KB) → `build:app` →
  `bundleDebug` → `app:size` → APK universal bằng bundletool 1.18.3 (kiểm SHA-256), đòi ≥ 3 file `.m4a`; artifact
  `app-debug-universal-apk`. Lần CI đầu đỏ vì runner không có `debug.keystore` (`bundleDebug` không tạo); đã sửa: tạo
  keystore debug khi chưa có (chưa push).
- **Tài liệu**: `docs/mobile-app.md` §3, §4, §6, §9, §10; `docs/audio.md` §4; `docs/feature-checklist.md`; `AGENTS.md` §4;
  `docs/ai/00-overview.md` (thêm bước tách, sửa số dòng `vite.config.ts:112`); design §3.1, tasks.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Chưa đạt | Việc 2, 3 có code + test (`scripts/*.test.ts`, 23 test). Việc 1 phần chạy (WebView phát file trong pack), việc 5 (AAB phát hành có âm thanh thật), việc 6 (máy thật) chưa làm |
| 2 | Test xanh | Đạt | `apps/game` 848/849: đỏ `adServiceEnabled.test.ts` do hết giờ 5 s khi máy tải nặng, chạy riêng xanh 3/3 (không đụng tới). `packages/content` 442/442, `apps/admin` 20/20. `tools/content-sources` 127/128: container thiếu `bzip2` (môi trường). `apps/server` cần PostgreSQL, container không có: CI job "Lint, kiểu, unit + API test" xanh. Không thêm `skip` / `todo` |
| 2a | Độ phủ 100% file bị đổi | Đạt | Không có file đổi trong `apps/*/src/`, `packages/*/src/` (code mới nằm ở `apps/game/scripts/`, ngoài phạm vi đo). Các script vẫn có test; test ZIP64 thử đột biến (bỏ bù 8 byte) thì đỏ |
| 2b | Lint, typecheck | Đạt | `pnpm lint` 0, `pnpm typecheck` 0, `pnpm format:check` sạch (sau khi `prettier --write AGENTS.md`) |
| 3 | Chơi không cần mạng | Chưa đạt | Bản web / PWA không đổi (precache như cũ). App: âm thanh mang sẵn chuyển vào pack install-time, phải thử máy thật / giả lập không mạng (việc 1 phần chạy, việc 6) |
| 4 | Song ngữ, giọng đọc | Không đổi | Không thêm câu đọc; chỉ đổi nơi chứa file âm thanh trong app |
| 5 | Nhóm tuổi | Không đổi | Không đổi luật chơi |
| 6 | Nội dung bài học | Không đổi | Không đổi nội dung; bộ âm thanh giả chỉ dùng cho CI (tiếng beep, không phải giọng) |
| 7 | Quảng cáo, mua bán | Không đổi | Không đụng `src/ads/`, `src/billing/` |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không đụng dữ liệu người chơi; không có secret mới (keystore debug mật khẩu công khai `android`, chỉ ở job PR) |
| 9 | Cấu hình, build | Đạt | Không có biến môi trường mới. `pnpm build` 0. Gradle thật (container Android SDK): AAB có pack, base không có âm thanh, APK universal có âm thanh. `build:app` ghi ở `AGENTS.md` §4, `docs/mobile-app.md` §3 |
| 10 | Chạy thật, E2E | Chưa đạt | Không đổi giao diện. Đổi app native: chưa thử trên máy / giả lập (máy nhóm chạy Docker trên Windows, không có KVM) |
| 11 | Tài liệu | Đạt | Xem "Đã làm"; tasks.md đánh dấu việc 2, 3, ghi tiến độ việc 1, 4, 7 |
| 12 | Self review | Đạt | 4 chỗ tự sửa: 2 file tài liệu lỡ đổi sang CRLF, bảng `AGENTS.md` lệch Prettier, số dòng cũ trong `docs/ai`, keystore debug trên CI |
| 13 | Review + phản biện | Đạt | 1 vòng, 2 reviewer (đúng sai + test; build / CI / offline). Không có Critical / High. Đã sửa: tài liệu chạy trên máy (Medium), test ZIP64 (Medium), voice `null` trong manifest ra mã 2, test kiểm mã thoát, fixture nhị phân bị hỏng khi chép trong test |
| 14 | Bảo mật | Đạt | Reviewer riêng: không có Critical / High / Medium; 3 Low (xem "Còn lại") |
| 15 | CI xanh | Chưa đạt | Lần chạy trên `b3f100b`: "Build APK debug" đỏ (keystore, đã sửa chưa push); "E2E offline" một lần đỏ do `apt` của runner lỗi khi cài Playwright, lần kia xanh; "E2E tài khoản + mua hàng" đỏ (EACCES, cũng đỏ trên `main`). Lint / unit / build, image, công cụ âm thanh xanh. `app:size` trên CI: base 24,4 MB, pack có mặt, Đạt |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `main...HEAD` + chưa commit (đúng sai + test, build / CI) | 0 | 0 | 2 | 10 | 0 (không có Critical / High để phản biện) |
| 1 | Bảo mật | 0 | 0 | 0 | 3 | 0 |

## Còn lại

- Việc 1 phần chạy và việc 6: thử trên giả lập / máy thật rằng WebView phát được file trong pack, kể cả khi không có mạng.
  Chờ chủ sản phẩm chọn người thử và máy.
- Việc 5: AAB phát hành chưa có âm thanh thật (lấy từ GitHub Release + `apps/game/audio-release.json`).
- Việc 4: chờ CI xanh sau khi push bản sửa keystore; thử cố ý bỏ `assetPacks` để thấy CI đỏ.
- Nhắc chủ sản phẩm cập nhật: `mvp-android` Yêu cầu 2.5 (đo theo module), `content-sources` 13.3 và việc 17 (pack theo tầng).
- Low chưa sửa: pin action theo SHA (có sẵn từ trước); `split-audio-pack` chạy lần hai sau khi đã tách thì xoá pack và báo
  "thiếu file"; manifest không có `bundled: true` thì bỏ qua bước kiểm file thiếu; `existsSync` không phân biệt hoa thường trên
  Windows (CI Linux bắt được); ZIP không ZIP64 có đúng 65.535 mục bị từ chối (AAB thật không gặp); script không kiểm đường
  `packAudio` truyền tay nằm trong repo.
- Test chập chờn có sẵn: `src/ads/adServiceEnabled.test.ts`, `src/billing/BuyAdFree.test.ts` (hết giờ khi máy tải nặng).
