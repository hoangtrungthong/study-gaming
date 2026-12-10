# Âm thanh app Android trong asset pack (spec play-asset-delivery)

Ngày 2026-12-10 (sửa cùng ngày: thêm việc 5, vòng review 2). Feature theo spec `.kiro/specs/play-asset-delivery/`, báo cáo
**tạm**: xong việc 2, 3, 5 (code + test), phần build của việc 1, phần trên máy của việc 4 và tài liệu của việc 7; việc 1 (phần
chạy trên WebView), 6 và lần chạy tay workflow phát hành với bộ âm thanh thật chưa làm. Nhánh `feat/play-asset-delivery`, PR
nháp #21. Commit: `216f7cd` (việc 1–4), `b3f100b` (merge `main` sau PR #20), `fb20cb7` (keystore CI, sửa sau review vòng 1,
tài liệu); việc 5 chưa commit.

## Đã làm

- **Asset pack `audio_bundled`** (install-time): module `apps/game/android/audio_bundled/` (`com.android.asset-pack`, tạo sẵn
  `src/main/assets` cho clone mới), `include` ở `settings.gradle`, `assetPacks` ở `app/build.gradle`. Tên pack và kiểu giao
  một chỗ: `apps/game/scripts/asset-packs.mjs`.
- **Tách âm thanh**: `scripts/split-audio-pack.mjs` chuyển file âm thanh từ `dist/audio/` sang pack, `manifest.json` ở lại
  base, cùng URL `audio/<giọng>/<file>` (game không đổi code). Lỗi đầu vào (manifest thiếu / hỏng / sai dạng) mã 2; file lạ
  (kể cả symlink), manifest ghi file không có mã 1. `TOMO_REQUIRE_AUDIO=1` (CI): manifest sau plugin `bundleAudio` không có
  giọng mang sẵn, hoặc có giọng mang sẵn không có đoạn, cũng là lỗi 1. `build:app` chạy bước này trước `cap sync`.
- **`app:size` theo module**: `scripts/check-app-size.mjs` đọc AAB như ZIP (có ZIP64): base ≤ 150 MB, mỗi pack ≤ 1,5 GB,
  tổng install-time ≤ 4 GB, base còn âm thanh / thiếu pack / module lạ là lỗi.
- **CI PR** (`.github/workflows/android.yml`): bộ âm thanh giả `scripts/fixtures/audio/` (3 file, 12 KB) → `build:app` →
  `bundleDebug` → `app:size` → APK universal bằng bundletool 1.18.3 (kiểm SHA-256), đòi ≥ 3 file `.m4a`; artifact
  `app-debug-universal-apk`. Runner không có `debug.keystore` (`bundleDebug` không tạo): workflow tạo khi chưa có.
- **Bộ âm thanh phát hành (việc 5, PAD-Q8)**: `scripts/release-audio.mjs` (`info`, `verify`, `check`, `pack`) và
  `apps/game/audio-release.json` (tag, tên tệp, SHA-256 của tệp `.tar.gz` trên GitHub Release; hiện `tag: null` vì chưa có
  bộ âm thanh thật). Job phát hành: `info` → `gh release download` → `verify` → giải vào `public/audio/` → `check` (manifest
  có giọng, có đoạn, đủ file, không file thừa, không symlink) → `build:app` với `TOMO_REQUIRE_AUDIO=1`. `tag: null`, sai
  SHA-256, manifest rỗng đều dừng job, không ra AAB im lặng. `pack` trên máy nhóm chỉ nén manifest + file manifest ghi, gọi
  `tar.exe` của System32 trên Windows.
- **Tài liệu**: `docs/mobile-app.md` §3, §4, §6, §9, §10; `docs/audio.md` §4 (cả cách tạo / tải bộ âm thanh lên Release);
  `docs/feature-checklist.md`; `AGENTS.md` §4; `docs/ai/00-overview.md` (thêm bước tách, sửa số dòng `vite.config.ts:112`);
  design §3.1, tasks.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Chưa đạt | Việc 2, 3, 5 có code + test (`scripts/*.test.ts`, 35 test). Việc 1 phần chạy (WebView phát file trong pack), việc 6 (máy thật), chạy tay workflow phát hành với bộ âm thanh thật chưa làm |
| 2 | Test xanh | Đạt | `apps/game` 848/849: đỏ `adServiceEnabled.test.ts` do hết giờ 5 s khi máy tải nặng, chạy riêng xanh 3/3 (không đụng tới). `packages/content` 442/442, `apps/admin` 20/20. `tools/content-sources` 127/128: container thiếu `bzip2` (môi trường). `apps/server` cần PostgreSQL, container không có: CI chạy. Test script sau việc 5: 35/35. Không thêm `skip` / `todo` |
| 2a | Độ phủ 100% file bị đổi | Đạt | Không có file đổi trong `apps/*/src/`, `packages/*/src/` (code mới nằm ở `apps/game/scripts/`, ngoài phạm vi đo). Các script vẫn có test; test ZIP64 thử đột biến (bỏ bù 8 byte) thì đỏ |
| 2b | Lint, typecheck | Đạt | `pnpm lint` 0, `pnpm typecheck` 0, `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Chưa đạt | Bản web / PWA không đổi (precache như cũ). App: âm thanh mang sẵn chuyển vào pack install-time, phải thử máy thật / giả lập không mạng (việc 1 phần chạy, việc 6) |
| 4 | Song ngữ, giọng đọc | Không đổi | Không thêm câu đọc; chỉ đổi nơi chứa file âm thanh trong app |
| 5 | Nhóm tuổi | Không đổi | Không đổi luật chơi |
| 6 | Nội dung bài học | Không đổi | Không đổi nội dung; bộ âm thanh giả chỉ dùng cho CI (tiếng beep, không phải giọng) |
| 7 | Quảng cáo, mua bán | Không đổi | Không đụng `src/ads/`, `src/billing/`. Plugin `bundleAudio` vẫn bỏ âm thanh luồng chuyển khoản trước bước tách |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không đụng dữ liệu người chơi; không có secret mới (keystore debug mật khẩu công khai `android`, chỉ ở job PR). Tệp tải về kiểm SHA-256 trước khi giải; symlink / file thừa sau khi giải là lỗi (không kéo upload key vào AAB) |
| 9 | Cấu hình, build | Đạt | Biến mới `TOMO_REQUIRE_AUDIO` chỉ đặt trong workflow, không phải biến của app (không vào `.example`). `pnpm build` 0. Gradle thật (container Android SDK): AAB có pack, base không có âm thanh, APK universal có âm thanh. Thử đầu cuối `vite build --mode capacitor` + bộ âm thanh giả + `TOMO_REQUIRE_AUDIO=1`: 3 file vào pack. Chạy thử chuỗi lệnh của bước "Bộ âm thanh thật" (trừ `gh release download`): `tag: null` dừng (mã 1), bộ hợp lệ qua `verify` và `check` |
| 10 | Chạy thật, E2E | Chưa đạt | Không đổi giao diện. Đổi app native: chưa thử trên máy / giả lập (máy nhóm chạy Docker trên Windows, không có KVM) |
| 11 | Tài liệu | Đạt | Xem "Đã làm"; tasks.md đánh dấu việc 2, 3, ghi tiến độ việc 1, 4, 5, 7 |
| 12 | Self review | Đạt | 6 chỗ tự sửa: 2 file tài liệu lỡ đổi sang CRLF, bảng `AGENTS.md` lệch Prettier (2 lần), số dòng cũ trong `docs/ai`, keystore debug trên CI, `INFO=$(…) \|\| exit 1` để bước dừng chắc chắn |
| 13 | Review + phản biện | Đạt | 2 vòng, không có Critical / High. Vòng 1 sửa: tài liệu chạy trên máy, test ZIP64, voice `null`, test mã thoát, fixture nhị phân. Vòng 2 (việc 5) sửa cả 4 Medium: manifest sau plugin không có giọng mang sẵn / giọng rỗng vẫn qua (thêm `TOMO_REQUIRE_AUDIO`), symlink trong tệp nén, `pack` nén cả file thừa, `tar` của Git Bash lỗi với `C:\…` |
| 14 | Bảo mật | Đạt | Reviewer riêng vòng 1: 3 Low. Vòng 2 (gộp đúng sai + bảo mật cho phần tải tệp ngoài): `eval`, thứ tự kiểm SHA-256, quyền token đạt; symlink trong tệp nén (Medium) đã sửa, có test |
| 15 | CI xanh | Chưa đạt | Lần chạy trên `fb20cb7`: "Build APK debug" xanh (APK universal có 3 file âm thanh). "Lint, kiểu, unit + API test" đỏ ở `src/games/memory/MemoryView.test.ts` ("tiếng Nhật: thẻ từ có かな"): lấy ngẫu nhiên từ của màn, lần chọn không có từ kanji thì chỉ số -1; không do PR này. E2E và image bị bỏ qua vì job trước đỏ. Việc 5 chưa push |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `main...HEAD` + chưa commit (đúng sai + test, build / CI) | 0 | 0 | 2 | 10 | 0 (không có Critical / High để phản biện) |
| 1 | Bảo mật | 0 | 0 | 0 | 3 | 0 |
| 2 | `fb20cb7..` chưa commit (việc 5: đúng sai + bảo mật) | 0 | 0 | 4 | 1 | 0 (không có Critical / High để phản biện) |

## Chủ sản phẩm chốt 2026-12-10 (theo đề xuất)

- PAD-Q11: chạy checklist `docs/mobile-app.md` ngay khi CI của PR xanh; việc 6 dùng một điện thoại Android 13+ và máy ảo API 24.
- PAD-Q12: GitHub Release âm thanh tạo sau khi có âm thanh thật (việc 5 bên dưới).
- PAD-Q13: ghim GitHub Action theo SHA ở một PR `ci/` riêng — đã làm ở nhánh `ci/pin-actions-sha`.
- PAD-Q14: mở PR ngay để CI chạy sớm; review độc lập làm song song.

## Còn lại

- Việc 1 phần chạy và việc 6: thử trên giả lập / máy thật rằng WebView phát được file trong pack, kể cả khi không có mạng.
  Máy thử: một điện thoại Android 13+ và máy ảo API 24 (PAD-Q11).
- Việc 5: chờ bộ âm thanh thật (content-sources 13.2, `tools/tts`), rồi `release-audio.mjs pack` → `gh release create` →
  commit `audio-release.json` → chạy tay workflow → AAB có pack, base không có âm thanh. Tới lúc đó job phát hành **dừng** ở
  bước "Bộ âm thanh thật" (trước đây ra AAB không có âm thanh).
- ~~Việc 4: thử cố ý bỏ `assetPacks` để thấy CI đỏ.~~ Xong 2026-12-10: PR thử #26 đỏ ở bước "Kiểm dung lượng theo module"
  (`thiếu pack audio_bundled`, base 24,4 MB), đã đóng và xoá nhánh.
- ~~Test chập chờn chặn CI: `MemoryView.test.ts`~~ — đã sửa ở PR #23 (cùng `games.test.ts` RainView và lỗi EACCES của job E2E
  tài khoản); CI trên `main` xanh lại từ `84f5889`.
- Nhắc chủ sản phẩm cập nhật: `mvp-android` Yêu cầu 2.5 (đo theo module), `content-sources` 13.3 và việc 17 (pack theo tầng).
- Low chưa sửa: `split-audio-pack` chạy lần hai sau khi đã tách thì xoá pack và báo
  "thiếu file"; `existsSync` không phân biệt hoa thường trên Windows (CI Linux bắt được); ZIP không ZIP64 có đúng 65.535 mục
  bị từ chối (AAB thật không gặp); script không kiểm đường `packAudio` truyền tay nằm trong repo; test CLI dựa vào
  `process.cwd()` là `apps/game`.
- Test chập chờn có sẵn khác: `src/ads/adServiceEnabled.test.ts`, `src/billing/BuyAdFree.test.ts` (hết giờ khi máy tải nặng).
