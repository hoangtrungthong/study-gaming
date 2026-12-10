# Thiết kế — Âm thanh app Android qua Play Asset Delivery (play-asset-delivery)

> Viết ngày 2026-12-09. Thiết kế theo các quyết định PAD-Q1 … PAD-Q10 (`requirements.md`, chốt 2026-12-09); chỗ dựa vào
> quyết định nào thì ghi "(PAD-Qn)". Hai chỗ có điều kiện dừng và hỏi lại: PAD-Q3 (mục 3) và PAD-Q5 (mục 9), khi việc 1 cho
> thấy cách đã chốt không chạy.

## 1. Tổng quan

Chỉ đổi **cách gói** bản app Android. Mã chạy trong WebView gần như không đổi: file vẫn có URL `https://localhost/audio/…`,
chỉ khác là nằm trong asset pack `install-time` thay vì trong base.

| Lớp | Hiện nay | Sau spec này |
|---|---|---|
| Vite mode `capacitor` | `bundleAudio` lọc giọng trong `dist/audio` (`vite.config.ts:14-39`) | Giữ nguyên |
| Bước tách (mới) | — | Chuyển `dist/audio/<giọng>/` sang `android/audio_bundled/src/main/assets/public/audio/<giọng>/`; `dist/audio/` chỉ còn `manifest.json` (PAD-Q2, PAD-Q3) |
| `cap sync` | Chép cả âm thanh vào base | Chép `dist/` không còn âm thanh |
| Gradle | `:app` | `:app` + `:audio_bundled` (`com.android.asset-pack`, `install-time`, PAD-Q1) |
| Phát (TS) | `resolveClipUrl` → `/audio/…` | Không đổi (PAD-Q3 b) |
| Kiểm dung lượng | Cả file AAB ≤ 150 MB | Theo module: base ≤ 150 MB, pack ≤ 1,5 GB, tổng install-time ≤ 4 GB (PAD-Q6) |
| CI | PR: `assembleDebug`; phát hành: `bundleRelease` | PR: `bundleDebug` + APK universal; phát hành: `bundleRelease` có âm thanh thật (PAD-Q5, PAD-Q8) |
| Web | `dist/audio` đủ, `warmAudioCache` | Không đổi (PAD-Q7) |

## 2. Luồng build

```
pnpm --filter @study/game build:app
  1. vue-tsc --noEmit
  2. vite build --mode capacitor
       bundleAudio: dist/audio chỉ còn giọng đóng gói, manifest ghi bundled: true   (đã có)
  3. node scripts/split-audio-pack.mjs                                               (mới)
       dist/audio/<giọng>/*  →  android/audio_bundled/src/main/assets/public/audio/<giọng>/*
       xoá thư mục đích cũ trước khi chép (không để file của bản trước)
       dist/audio/manifest.json ở lại (base)
  4. cap sync android      → android/app/src/main/assets/public/ (không còn file âm thanh)
Trong apps/game/android:
  ./gradlew bundleRelease  → app-release.aab: base/ + audio_bundled/
```

### 2.1 Script tách `apps/game/scripts/split-audio-pack.mjs`

- Theo mẫu `check-app-size.mjs`: hàm thuần `splitAudioPack({ distAudio, packAssets, fs })` trả danh sách file đã chuyển và
  lỗi; phần dòng lệnh chỉ gọi hàm và đặt mã thoát. Có `.d.mts` như `check-app-size.d.mts` để test TS import được.
- Quy tắc:
  - Chuyển mọi file có đuôi âm thanh (`CLIP_EXTS` của `tools/tts`: `.m4a`, `.ogg`, `.mp3`, `.wav`) dưới `dist/audio/<giọng>/`.
  - `manifest.json` ở lại. Có file lạ khác trong `dist/audio/` thì thoát 1 và ghi tên file, để không lẫn file vào base.
  - Mọi đường trong `manifest.clips` của giọng `bundled` phải có ở đích sau khi chuyển; thiếu thì thoát 1 (bắt lỗi
    `tools/tts` chưa chạy đủ). Manifest rỗng (chưa có âm thanh) thì không làm gì, thoát 0.
  - Thư mục đích làm sạch trước (bản trước có giọng đã bỏ thì không còn sót trong pack).
- Vì sao script riêng mà không thêm vào plugin Vite: plugin không biết đường tới project Android; tách riêng thì test được và
  bản web không bao giờ chạm tới.

### 2.2 Module asset pack `apps/game/android/audio_bundled/`

- `audio_bundled/build.gradle` (commit):

  ```groovy
  plugins { id 'com.android.asset-pack' }
  assetPack {
      packName = "audio_bundled"
      dynamicDelivery { deliveryType = "install-time" }   // PAD-Q1
  }
  ```

- `settings.gradle`: thêm `include ':audio_bundled'` (file này không bị Capacitor sinh lại; chỉ `capacitor.settings.gradle` và
  `app/capacitor.build.gradle` bị sinh lại — không sửa hai file đó).
- `app/build.gradle`: thêm `assetPacks = [":audio_bundled"]` trong `android { }`.
- `.gitignore`: `apps/game/android/audio_bundled/src/main/assets/` và `apps/game/android/audio_bundled/build/`.
- Gradle có build được khi thư mục `src/main/assets/` của pack chưa có (clone mới, chưa chạy `build:app`) không: kiểm ở
  việc 1. Script tách luôn tạo thư mục này, kể cả khi manifest rỗng.
- `aaptOptions.ignoreAssetsPattern` (`app/build.gradle:15-19`) chỉ áp cho `:app`; tên file âm thanh là băm hex nên không bị
  mẫu bỏ qua của pack.
- File `.m4a` đã nén; AAB lưu như cũ, không thêm bước nén.

### 2.3 Trùng lặp với dự án khác đang chạy song song

`mvp-purchases` có thể sửa `app/build.gradle` (Play Billing). Khi rebase chỉ thêm dòng `assetPacks`, không sửa khối khác.

## 3. Đọc âm thanh khi chạy (offline ngay lần mở đầu)

- Pack `install-time` là split APK cài cùng app. `AssetManager` của app thấy cả asset của split, nên máy chủ nội bộ của
  Capacitor (`openAsset("public" + path)`) trả `public/audio/<giọng>/<file>` của pack cho `https://localhost/audio/<giọng>/<file>`.
  **Đây là suy từ mã nguồn, chưa có tài liệu Capacitor xác nhận** → việc 1 thử trước mọi việc khác (PAD-Q3).
- Mã TS không đổi: `resolveClipUrl` (`clipSource.ts:18-22`) trả `base + path` cho giọng `bundled`; `Speaker` phát bằng
  `<audio>` như cũ. Không cần mạng, không màn tải, không trạng thái "đang tải".
- Giọng tải thêm (CC-9): vẫn Cache Storage + `blob:` (`clipSource.ts:24-33`), không liên quan pack.
- Yêu cầu `Range`: máy chủ nội bộ trả 206 nhưng thân bắt đầu từ byte 0 (đọc mã, chưa thử). Clip 2–3 s nhỏ, `<audio>` thường
  tải cả file; việc 1 kiểm phát lại / phát nhanh nhiều lần không lỗi. Hành vi này đã có từ trước khi có pack (asset base đi
  cùng đường).
- Khi việc 1 cho thấy (b) không chạy: **dừng, hỏi lại PAD-Q3** giữa plugin native riêng (d) và chép ra `filesDir` (e). Hai
  hướng đó đổi `clipSource.ts` (thêm nhánh lấy URL từ plugin / `convertFileSrc`) và cần unit test mới — chưa thiết kế ở đây.

### 3.1 Kết quả việc 1 (2026-12-09)

Phần build — **đạt**, chạy trên máy dev trong container `ghcr.io/cirruslabs/android-sdk:36` (AGP 8.13.0, Gradle 8.14.3,
Capacitor 8.6.3, bundletool 1.18.3) với bộ âm thanh giả (`apps/game/scripts/fixtures/audio`, 3 file):

| Kiểm | Kết quả |
|---|---|
| `build:app` → `split-audio-pack` | 3 file vào `audio_bundled/src/main/assets/public/audio/<giọng>/`; `dist/audio` và `app/src/main/assets/public/audio` chỉ còn `manifest.json` |
| `./gradlew bundleDebug` | Được; AAB có `audio_bundled/assets/public/audio/<giọng>/*.m4a` + `audio_bundled/manifest/AndroidManifest.xml`; base không có file âm thanh |
| `app:size` (script mới) | base 24,0 MB, pack 0,0 MB (≈ 10 KB), đạt |
| `bundletool build-apks --mode=universal` | APK universal có `assets/public/audio/<giọng>/*.m4a` cùng `manifest.json` — cờ gộp của AGP có tác dụng (PAD-Q5 giữ nguyên) |
| `bundletool build-apks` (theo máy) | Pack thành `asset-slices/audio_bundled-master.apk`; `get-size total`: SDK 24–28 ≈ 21,3–21,9 MB |
| Gradle khi chưa có `audio_bundled/src/main/assets/` | **Lỗi** ở `:app:assetPackDebugPreBundleTask` → sửa: `audio_bundled/build.gradle` tạo thư mục lúc cấu hình (không dùng `.gitkeep` vì file đó lọt vào pack); kiểm lại: build được |

Phần chạy — **chưa làm**: máy dev không chạy được giả lập Android (Docker trên Windows không có KVM). Còn phải thử
`install-apks` lên giả lập / máy API 24 và API 35–36, phát `new Audio('/audio/<giọng>/<file>.m4a')` ở chế độ máy bay, phát
lại nhanh nhiều lần. Cần máy có Android SDK + giả lập hoặc máy thật (**[SDK]**). Việc 2–4 làm trước trên giả định (b) chạy;
nếu phần chạy thất bại thì dừng và hỏi lại PAD-Q3 như trên.

## 4. Kiểm dung lượng (PAD-Q6)

Viết lại `apps/game/scripts/check-app-size.mjs` (giữ tên lệnh `app:size`, giữ mã thoát 0/1/2):

- Đọc **End of Central Directory** + **central directory** của ZIP bằng `node:fs` (không thư viện; ZIP64 khi file > 4 GB hoặc
  > 65.535 mục — phải đọc ZIP64 EOCD vì tầng sau có thể vượt 65.535 file).
- Gom `compressedSize` theo thư mục đầu của tên mục: `base/`, `<pack>/`; bỏ `BundleConfig.pb`, `BUNDLE-METADATA/`,
  `META-INF/`.
- Kiểu giao của pack đọc từ `<pack>/manifest/AndroidManifest.xml` (XML nhị phân proto trong AAB) — phức tạp; thay vào đó so
  với danh sách pack khai trong một hằng (`audio_bundled: install-time`) ở chính script, test canh hằng này khớp
  `audio_bundled/build.gradle`.
- Luật: base ≤ ngưỡng (mặc định 150 MB, tham số thứ hai đổi được); mỗi pack ≤ 1,5 GB; base + pack install-time ≤ 4 GB; mỗi
  pack khai phải có mặt; `base/assets/public/audio/` không có file âm thanh.
- In bảng: module, kiểu giao, MB. Mã thoát: 0 đạt, 1 vượt / thiếu, 2 đầu vào sai.
- Đây là kích thước nén trong AAB, gần với con số Google tính nhưng không trùng hẳn (Google tính trên APK sinh cho từng máy).
  CI in thêm `bundletool get-size total` để so, không chặn. Số chính thức: Play Console → App bundle explorer.

## 5. Bundletool (PAD-Q4)

- Tải `bundletool-all-<phiên bản>.jar` từ GitHub Releases của `google/bundletool`, ghim phiên bản và SHA-256 trong workflow
  (biến môi trường), cache theo phiên bản.
- Dùng cho: APK universal ở PR (PAD-Q5), `get-size` (mục 4), `build-apks --local-testing` trên máy có SDK (PAD-Q10).
- Không vào app, không vào `package.json`.

## 6. CI (`.github/workflows/android.yml`)

| Sự kiện | Bước |
|---|---|
| PR | Tạo bộ âm thanh giả (PAD-Q9: vài `.m4a` mẫu commit trong `apps/game/scripts/fixtures/` + manifest mẫu chép vào `public/audio`) → `build:app` → `./gradlew bundleDebug` → `app:size` trên AAB debug → `bundletool build-apks --mode=universal` (ký bằng keystore debug) → kiểm APK universal có `assets/public/audio/<giọng>/…` → artifact `app-debug-universal-apk` |
| Chạy tay / tag `android-v*` | Tải bộ âm thanh thật (PAD-Q8: tài sản GitHub Release, kiểm SHA-256) → giải vào `apps/game/public/audio/` → `build:app` → `bundleRelease` → `app:size` (chặn) + `get-size` (log) → artifact AAB |

- Bộ âm thanh giả: file `.m4a` vài KB, đủ để kiểm đường gói và phát; không phải giọng thật. Không dùng ở workflow phát hành.
- Workflow phát hành báo lỗi khi manifest sau khi giải còn rỗng (Yêu cầu 4.4).
- Tên bộ âm thanh + SHA-256 ghi ở một file nhỏ trong repo (vd. `apps/game/audio-release.json`, PAD-Q8), đổi bộ âm thanh là
  một commit, biết bản AAB nào dùng bộ nào.
- Sửa workflow kích hoạt: thêm `apps/game/android/audio_bundled/**` vào `paths` (đã có `apps/game/**`, nên đủ).

## 7. Test

| Phần | Test | Kiểu |
|---|---|---|
| `split-audio-pack.mjs` | Chuyển đúng file theo giọng; `manifest.json` ở lại; manifest rỗng → không làm gì; thiếu file của manifest → thoát 1; file lạ → thoát 1; dọn file cũ ở đích; không file nào ở cả hai nơi | Vitest `scripts/split-audio-pack.test.ts` (fs giả hoặc thư mục tạm) |
| `check-app-size.mjs` | ZIP mẫu nhỏ dựng trong test (dùng `node:zlib` + tự ghi header) có `base/` + `audio_bundled/`: đạt, base vượt, pack vượt 1,5 GB (kích thước giả trong central directory), tổng vượt 4 GB, thiếu pack, base còn `.m4a`, ZIP64, file hỏng → 2, tham số ngưỡng | Vitest `scripts/check-app-size.test.ts` (sửa test có sẵn, không xoá case cũ còn đúng nghĩa) |
| Hằng pack ↔ Gradle | Hằng `audio_bundled: install-time` khớp `audio_bundled/build.gradle` và `assetPacks` của `app/build.gradle` | Vitest đọc file Gradle bằng regex |
| `bundleAudio` / `pickBundledVoices` | Không đổi; test hiện có phải xanh | Vitest |
| `clipSource`, `speaker`, `audio/index` | Không đổi (PAD-Q3 b); test hiện có phải xanh | Vitest |
| Web | `pnpm build`, `pnpm e2e` (gồm `offline.spec.ts`) không đổi | Playwright |
| AAB | CI: `app:size` xanh; APK universal có file âm thanh; base không có | CI |
| Máy thật / giả lập | `bundletool --local-testing`: chế độ máy bay trước lần mở đầu → có tiếng 3 ngôn ngữ, phát lại được; internal app sharing: như trên + cập nhật versionCode mới vẫn có tiếng (PAD-Q10) | Tay, ghi vào DoD |

100% dòng cho file đổi (`pnpm coverage:changed`). Phần dòng lệnh của script (`if (import.meta.url === …)`) theo mẫu
`check-app-size.mjs` hiện có.

Cần **Android SDK** (không làm được trên máy dev hiện tại): `./gradlew`, `bundletool build-apks --local-testing`,
`install-apks`, giả lập. Cần **máy Android thật / Play Console**: internal app sharing, kiểm cập nhật. Phần còn lại (script,
test Vitest, workflow YAML) làm được trên máy dev, kiểm thật trên CI.

## 8. Tài liệu

- `docs/mobile-app.md`: mục 3 (build có pack, `split-audio-pack`), mục 6 (CI mới), mục 9 (viết lại: PAD install-time, ngưỡng
  theo module, bundletool, App bundle explorer), mục 10 (thêm bước `--local-testing`, internal app sharing, cập nhật).
- `docs/audio.md` mục 4 (phần app): giọng đóng gói nằm trong pack `audio_bundled`, URL không đổi; cách đưa bộ âm thanh lên
  GitHub Release cho CI (PAD-Q8).
- `AGENTS.md` mục 4 nếu đổi lệnh; `docs/feature-checklist.md`; `docs/ai/` nếu lệch.
- Spec `mvp-android` Yêu cầu 2.5 và `content-sources` 13.3: người dùng tự cập nhật kịch bản / checklist (ngoài phạm vi sửa của
  việc viết spec này); việc 7 của `tasks.md` nhắc khi code xong.

## 9. Rủi ro

| Rủi ro | Cách giảm |
|---|---|
| Capacitor không phục vụ được asset của split pack | Việc 1 thử trước; không được thì hỏi lại PAD-Q3 |
| AGP không đặt cờ gộp cho pack → APK universal không có âm thanh | Việc 1 kiểm; không được thì hỏi lại PAD-Q5 |
| Máy hết chỗ khi cài (cần gấp đôi phần pack) | Play tự báo; ghi vào mô tả cửa hàng dung lượng cần |
| `cap sync` / `cap update` sinh lại file Gradle | Chỉ sửa `settings.gradle`, `app/build.gradle` (không bị sinh lại); test canh hằng ↔ Gradle |
| Tầng sau vượt 65.535 file trong ZIP | Đọc ZIP64 trong `check-app-size` |
