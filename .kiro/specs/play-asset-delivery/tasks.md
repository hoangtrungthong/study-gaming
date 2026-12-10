# Kế hoạch triển khai — Âm thanh app Android qua Play Asset Delivery (play-asset-delivery)

Nhánh: `feat/play-asset-delivery` (từ `main` mới nhất, AGENTS mục 8). Node 22 + pnpm 11 (AGENTS mục 4).

PAD-Q1 … PAD-Q10 đã chốt ngày 2026-12-09 (`requirements.md`, "Quyết định đã thống nhất"). PAD-Q11 … PAD-Q14 chốt 2026-12-10;
máy thử của việc 6: một điện thoại Android 13+ và máy ảo API 24 (PAD-Q11).

Mỗi việc xong: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm -r test:coverage`, `pnpm coverage:changed` (100% dòng
file đổi) xanh, không cảnh báo.

Ký hiệu nơi làm: **[dev]** làm được trên máy dev hiện tại (không cần Android SDK); **[CI]** kiểm trên workflow `Android`;
**[SDK]** cần máy có Android SDK + `adb` (+ giả lập hoặc máy thật) — máy dev hiện **chưa có SDK, ổ C còn ~3,8 GB**, nên cần
máy khác / ổ khác; **[máy thật]** cần điện thoại Android thật và / hoặc Play Console.

- [x] 0. Hỏi chủ sản phẩm PAD-Q1 … PAD-Q10 — chốt 2026-12-09, đều theo đề xuất; đã chuyển vào "Quyết định đã thống nhất" của
  `requirements.md`. Người thử và máy thử chốt 2026-12-10 (PAD-Q11): xem việc 6.

- [ ] 1. Thử sớm: Capacitor phục vụ được file trong pack install-time — **[CI] + [SDK]** — **phần build xong 2026-12-09**
  (`design.md` mục 3.1: AAB có pack, APK universal có âm thanh, Gradle build được khi chưa có thư mục assets sau khi sửa);
  **còn phần chạy trên giả lập / máy** (cần máy có SDK + giả lập, máy dev không có KVM)
  - Nhánh thử (không merge): thêm `audio_bundled/` với 2–3 file `.m4a` mẫu ở `src/main/assets/public/audio/test/`, `include`,
    `assetPacks`; `bundleDebug` trên CI; tải AAB về máy có SDK.
  - `bundletool build-apks --local-testing` + `install-apks` lên giả lập API 24 và một máy / giả lập API 35–36: mở
    `chrome://inspect`, `new Audio('/audio/test/<file>.m4a').play()` phát được ở chế độ máy bay; phát lại nhanh nhiều lần.
  - `bundletool build-apks --mode=universal`: giải nén APK, kiểm có `assets/public/audio/test/…` (cờ gộp của AGP, PAD-Q5).
  - Kiểm Gradle build được khi thư mục `src/main/assets/` của pack chưa có.
  - Kết quả (được / không, phiên bản Capacitor, máy) ghi vào `design.md` mục 3. Không được thì **dừng, hỏi lại PAD-Q3 / PAD-Q5**.

- [x] 2. Script tách âm thanh vào pack + module Gradle — **[dev]**, Gradle kiểm ở **[CI]** — xong 2026-12-09 (Gradle kiểm trên máy dev
  trong container Android SDK; làm trước khi có kết quả phần chạy của việc 1). Thêm `scripts/asset-packs.mjs` (tên + kiểu giao pack,
  một nguồn cho hai script). `audio_bundled/build.gradle` tự tạo `src/main/assets/` (việc 1 thấy AGP lỗi khi thiếu)
  - `apps/game/scripts/split-audio-pack.mjs` (+ `.d.mts`) theo `design.md` mục 2.1; `build:app` = `vue-tsc` → `vite build
    --mode capacitor` → `split-audio-pack` → `cap sync android`.
  - `apps/game/android/audio_bundled/build.gradle` (install-time), `settings.gradle` thêm `include`, `app/build.gradle` thêm
    `assetPacks`; `.gitignore` cho `audio_bundled/src/main/assets/`, `audio_bundled/build/`. Không sửa
    `capacitor.settings.gradle`, `app/capacitor.build.gradle` (file sinh ra).
  - Test: Vitest `scripts/split-audio-pack.test.ts` (chuyển theo giọng, `manifest.json` ở lại, manifest rỗng, thiếu file → 1,
    file lạ → 1, dọn đích cũ, không file ở cả hai nơi); Vitest canh hằng pack ↔ Gradle; test `bundle.test.ts`,
    `clipSource.test.ts`, `speaker.test.ts`, `index.test.ts` xanh không sửa; `pnpm build` + `pnpm e2e` web không đổi (PAD-Q7).
  - Làm sau việc 1.

- [x] 3. Kiểm dung lượng theo module — **[dev]** — xong 2026-12-09
  - Viết lại `apps/game/scripts/check-app-size.mjs` theo `design.md` mục 4 (đọc central directory ZIP + ZIP64 bằng Node thuần;
    base ≤ 150 MB, pack ≤ 1,5 GB, base + install-time ≤ 4 GB; thiếu pack / base còn âm thanh → 1; giữ mã thoát 0/1/2 và tham
    số ngưỡng); cập nhật `.d.mts`.
  - Test: Vitest `scripts/check-app-size.test.ts` với ZIP mẫu dựng trong test (đạt, base vượt, pack vượt, tổng vượt, thiếu
    pack, base còn `.m4a`, ZIP64, file hỏng, ngưỡng tham số). Giữ các case cũ còn đúng nghĩa, không xoá test.
  - Làm sau việc 2 (tên pack).

- [x] 4. Bundletool + APK thử ở PR — **[CI]** — workflow đã viết (bundletool 1.18.3 ghim SHA-256, bộ âm thanh giả 3 file ở
  `apps/game/scripts/fixtures/audio`); **xong 2026-12-10:** "Build APK debug" xanh trên PR #21, #23 (APK universal có 3 file
  âm thanh); PR thử #26 bỏ `assetPacks` → đỏ ở bước "Kiểm dung lượng theo module" (`thiếu pack audio_bundled`), đã đóng
  - `android.yml` (PR): bộ âm thanh giả (`apps/game/scripts/fixtures/`, vài `.m4a` nhỏ + manifest mẫu, PAD-Q9) → `build:app`
    → `bundleDebug` → `app:size` → bundletool (ghim phiên bản + SHA-256) `build-apks --mode=universal` → kiểm APK có
    `assets/public/audio/<giọng>/…` → artifact APK universal; in `get-size total` ra log.
  - Test: workflow xanh trên PR; cố ý bỏ `assetPacks` ở một commit thử → `app:size` đỏ (ghi kết quả vào PR, rồi bỏ commit).
  - Làm sau việc 2, 3.

- [ ] 5. AAB phát hành có âm thanh thật — **[CI]** — code + test xong 2026-12-10 (`scripts/release-audio.mjs`, `audio-release.json`,
  bước "Bộ âm thanh thật" trong `android.yml`); chờ bộ âm thanh thật (content-sources 13.2) để chạy tay workflow
  - Bộ âm thanh theo PAD-Q8 (tệp nén trên GitHub Release + `apps/game/audio-release.json` ghi tag, tên tệp, SHA-256);
    workflow phát hành tải, kiểm SHA-256, giải vào `apps/game/public/audio/`, manifest rỗng → lỗi; `bundleRelease` →
    `app:size` (chặn) → artifact AAB.
  - Ghi cách tạo / tải bộ âm thanh lên Release (máy nhóm sau `tools/tts`) vào tài liệu (việc 7).
  - Test: Vitest cho phần đọc / kiểm `audio-release.json` nếu viết bằng script Node; chạy tay workflow với một bộ âm thanh
    thử nhỏ → AAB có pack, base không có âm thanh.
  - Làm sau việc 4.

- [ ] 6. Thử máy thật và đo số thật — **[SDK] + [máy thật]**
  - **Máy thử (PAD-Q11):** một điện thoại Android 13+ và máy ảo API 24; chạy ngay khi CI của PR xanh.
  - Sau content-sources 13.2 (âm thanh tầng đầu thật). Build AAB phát hành (việc 5).
  - `bundletool --local-testing` trên giả lập / máy API 24 và API 35–36: chế độ máy bay trước lần mở đầu → tự đọc, phát lại,
    đủ vi / en (UK) / ja; giọng tải thêm (nếu có) vẫn phát.
  - Internal app sharing trên ≥ 1 máy thật: như trên; cài bản versionCode mới đè lên → vẫn có tiếng.
  - Ghi: MB của base, pack, tổng (theo `app:size`, `get-size`, App bundle explorer) vào `design.md` mục 4 và `docs/audio.md`.
  - Làm sau việc 5 và content-sources 13.2.

- [ ] 7. Tài liệu + DoD — **[dev]** — tài liệu cho việc 1–4 xong 2026-12-10 (`docs/audio.md` §4, `feature-checklist`, `AGENTS.md` §4,
  `docs/ai/00-overview.md`); DoD tạm `docs/dod/play-asset-delivery_2026-12-10.md`, chờ việc 1 (phần chạy), 5, 6
  - `docs/mobile-app.md` mục 3, 6, 9, 10; `docs/audio.md` mục 4 (app + bộ âm thanh cho CI); `AGENTS.md` mục 4 nếu đổi lệnh;
    `docs/feature-checklist.md`; `docs/ai/` nếu lệch code. Đánh dấu `- [x]` trong file này.
  - Nhắc chủ sản phẩm cập nhật kịch bản / checklist liên quan: `mvp-android` Yêu cầu 2.5 (đo theo module), `content-sources`
    13.3 và việc 17 (pack theo tầng sau này).
  - DoD: skill `dod-report` → `docs/dod/play-asset-delivery_<ngày>.md` (mục offline: kết quả việc 6).
