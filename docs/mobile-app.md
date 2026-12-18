# App Android (Capacitor)

> Spec: [.kiro/specs/mvp-android/](../.kiro/specs/mvp-android/). Một code web (`apps/game`) đóng gói thành app bằng
> Capacitor 8. Bản app không có service worker; mọi file game nằm trong app, chơi được khi không có mạng ngay lần mở đầu.

## 1. Thông tin app

| Mục | Giá trị | Nguồn |
|---|---|---|
| Mã app (`appId` / `applicationId`) | `com.trungthong.tomo` — **không đổi được sau khi lên Google Play** | CC-1, `apps/game/capacitor.config.ts` |
| Tên dưới icon / tên cửa hàng | `Tomo` / `Tomo và Quần đảo Tri Thức` | CC-2 |
| Android thấp nhất / đích | `minSdkVersion 24` (Android 7.0) / `compileSdk`, `targetSdk` 36 (Google Play bắt buộc từ 31/8/2026) | CC-4, `android/variables.gradle` |
| Xoay màn | Khoá dọc trên điện thoại (`AndroidManifest.xml`); Android 16 tự bỏ khoá trên màn ≥ 600 dp | CC-5 |
| Bàn phím | `windowSoftInputMode="adjustResize"` + SystemBars `insetsHandling: 'css'` | CC-6 |
| Quyền | Chỉ `INTERNET` | Yêu cầu 1.4 |
| Phiên bản | `versionName` = `version` của `apps/game/package.json`; `versionCode` = 1000 + số lần chạy workflow | CC-14 |
| Lưu tiến độ | SQLite gốc (`@capacitor-community/sqlite`, file `tomo-progressSQLite.db` trong bộ nhớ riêng của app) | `src/db/capacitor.ts` |

Thư viện thêm (CC-3): `@capacitor/core`, `@capacitor/android`, `@capacitor/app`, `@capacitor/splash-screen`,
`@capacitor-community/sqlite`; chỉ dev: `@capacitor/cli`, `@capacitor/assets`. Chưa thêm `@capacitor/keyboard`,
`@capacitor/screen-orientation` (chỉ thêm khi kiểm máy thật thấy cần, phải hỏi trước).

## 2. Cài công cụ

Máy dev chỉ cần Node 22 + pnpm 11 để sửa code và build web cho app. Build APK / AAB cần Android SDK (vài GB):

- **Cách 1 — chỉ dùng CI** (máy dev hết chỗ): mở PR có đổi `apps/game/**` thì workflow `Android` build APK debug, tải ở
  tab Actions → artifact `app-debug-apk` (giữ 7 ngày).
- **Cách 2 — trên máy**: Android Studio ≥ 2025.2.1 (Otter), dùng JDK đi kèm (JDK 21). Mở SDK Manager, cài Android SDK
  Platform 36 và Build-Tools mới nhất.

## 3. Build

Chạy ở gốc repo:

```bash
pnpm install
pnpm --filter @study/game build:app      # vue-tsc + vite build --mode capacitor + split-audio-pack + cap sync android
pnpm --filter @study/game app:android    # mở project trong Android Studio (máy có cài)
```

Trong `apps/game/android` (máy có SDK, hoặc CI):

```bash
./gradlew bundleDebug      # AAB debug: app/build/outputs/bundle/debug/app-debug.aab (không cần khoá ký)
./gradlew assembleDebug    # APK debug của base, KHÔNG có âm thanh (âm thanh nằm trong asset pack, chỉ có trong AAB)
./gradlew bundleRelease    # AAB phát hành: cần biến ký ở mục 5 (không có thì ra AAB chưa ký)
```

Mode `capacitor` (`apps/game/vite.config.ts`): tắt `vite-plugin-pwa` (không `sw.js`, không `manifest.webmanifest`), plugin
`bundleAudio` giữ âm thanh của giọng mặc định mỗi ngôn ngữ trong `dist/audio`, ghi `bundled: true` vào manifest
(chi tiết: [audio.md](audio.md) mục 4).

**Âm thanh nằm trong asset pack `audio_bundled`** (spec `play-asset-delivery`, giao `install-time`: Google Play cài cùng app,
offline ngay lần mở đầu). Bước `scripts/split-audio-pack.mjs` chuyển `dist/audio/<giọng>/*` sang
`android/audio_bundled/src/main/assets/public/audio/<giọng>/*` (không commit); `manifest.json` ở lại base. URL lúc chạy không
đổi (`https://localhost/audio/<giọng>/<file>`). Module: `android/audio_bundled/build.gradle`, `include ':audio_bundled'` ở
`settings.gradle`, `assetPacks = [":audio_bundled"]` ở `app/build.gradle` (hai file này `cap sync` không sinh lại). Tên và kiểu
giao pack khai một chỗ ở `scripts/asset-packs.mjs` (test canh khớp với Gradle).

Muốn cài thử một file trên máy: dựng APK universal từ AAB bằng [bundletool](https://github.com/google/bundletool)
(`java -jar bundletool-all-1.18.3.jar build-apks --bundle=app-debug.aab --output=app.apks --mode=universal`, rồi giải nén
`universal.apk`) — file này có cả âm thanh của pack. Hoặc tải artifact `app-debug-universal-apk` của PR (mục 6).

### Icon và splash

Ảnh nguồn ở `apps/game/resources/` (CC-13, tạm sinh từ `public/icon.svg`; thay khi có hình chính thức — Q-6):
`icon-only.png` (1024), `icon-foreground.png` (1024, nền trong, hình nằm trong vùng an toàn giữa), `icon-background.png`
(1024, màu `#2f6f8f`), `splash.png` / `splash-dark.png` (2732, nền `#f3f7fa`, icon ở giữa). Đổi ảnh nguồn rồi chạy:

```bash
pnpm --filter @study/game app:icons      # capacitor-assets: ghi icon tròn / adaptive / splash mọi mật độ vào android/app/src/main/res
```

Splash tự ẩn khi màn đầu đã vẽ (`src/native/splash.ts`); Android 12+ dùng màu `windowSplashScreenBackground` `#f3f7fa`
(`android/app/src/main/res/values/styles.xml`).

### Kiểm quyền trong manifest đã gộp

Sau `./gradlew assembleDebug`:

```bash
grep -h "uses-permission" app/build/intermediates/merged_manifests/debug/processDebugManifest/AndroidManifest.xml
```

Chỉ được có `android.permission.INTERNET` (và quyền nội bộ `*.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` của AndroidX).
Có quyền vị trí, danh bạ hay `AD_ID` là lỗi. Riêng bản bật quảng cáo (`ADS_ENABLED=true` lúc `build:app`) có thêm
`android.permission.ACCESS_NETWORK_STATE` của SDK AdMob và vẫn **không** có `AD_ID` (spec `mvp-ads`, [ads.md](ads.md) mục 7).

**Plugin native và `includePlugins`:** `capacitor.config.ts` liệt kê tường minh plugin được `cap sync` đưa vào app
(`NATIVE_PLUGINS`); plugin AdMob chỉ thêm khi `ADS_ENABLED=true`. Cài plugin Capacitor mới thì thêm tên vào
`NATIVE_PLUGINS`, không thì app không có plugin đó (`scripts/capacitor-config.test.ts` báo lỗi khi danh sách lệch
`package.json`).

## 4. Chạy trên máy thật / giả lập

1. Điện thoại: Cài đặt → Thông tin điện thoại → bấm 7 lần "Số hiệu bản dựng" → Tuỳ chọn nhà phát triển → bật
   "Gỡ lỗi USB". Cắm cáp, chấp nhận máy tính.
2. Android Studio: chọn máy ở thanh trên, Run → Edit Configurations → Deploy: **APK from app bundle**, rồi bấm Run. Cấu hình
   mặc định (APK thường), `assembleDebug` và `cap run android` **không có âm thanh** vì âm thanh nằm trong asset pack
   `audio_bundled` (mục 3): app vẫn chạy nhưng im lặng, không báo lỗi. Hoặc cài APK universal từ CI (artifact
   `app-debug-universal-apk`, có âm thanh giả của CI): `adb install -r universal.apk`.
   Luôn build bằng `build:app`; chạy `cap sync` ngay sau `vite build` mà bỏ bước tách thì âm thanh nằm cả ở base lẫn pack
   (`app:size` báo lỗi). Ngoài Google Play (APK `assembleRelease`, cửa hàng khác) app không có âm thanh mang sẵn.
3. Xem log WebView: Chrome trên máy tính → `chrome://inspect` → chọn WebView của `com.trungthong.tomo`.

## 5. Khoá ký (CC-8)

Google giữ **khoá ký app** (Play App Signing, mặc định cho app mới). Mình chỉ giữ **upload key**.

1. Chủ sản phẩm tạo upload key một lần, **ngoài repo**:
   `keytool -genkeypair -v -keystore tomo-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000`
2. Cất file + mật khẩu ở trình quản lý mật khẩu và một bản sao ngoại tuyến. Không bao giờ commit (`.gitignore` đã chặn
   `*.jks`, `*.keystore`; git hook chặn file bí mật).
3. GitHub → Settings → Secrets and variables → Actions, thêm:

   | Secret | Giá trị |
   |---|---|
   | `ANDROID_KEYSTORE_BASE64` | `base64 -w0 tomo-upload.jks` |
   | `ANDROID_KEYSTORE_PASSWORD` | mật khẩu keystore |
   | `ANDROID_KEY_ALIAS` | `upload` |
   | `ANDROID_KEY_PASSWORD` | mật khẩu khoá |

4. `apps/game/android/app/build.gradle` đọc `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`,
   `ANDROID_KEY_PASSWORD`; không có `ANDROID_KEYSTORE_PATH` thì không ký (bản debug vẫn build được).

**Mất upload key:** tạo khoá mới (bước 1), xuất chứng chỉ PEM
(`keytool -export -rfc -keystore tomo-upload-moi.jks -alias upload -file upload_certificate.pem`), Play Console →
Kiểm tra và phát hành → Thiết lập → Tính toàn vẹn của ứng dụng → "Yêu cầu đặt lại khoá tải lên", gửi file PEM. Google xử lý
trong vài ngày; sau đó thay 4 secret ở bước 3.

## 6. CI (`.github/workflows/android.yml`)

| Khi | Việc | Artifact |
|---|---|---|
| PR đổi `apps/game/**`, `packages/content/**`, `pnpm-lock.yaml` hoặc workflow | Chép bộ âm thanh giả (`apps/game/scripts/fixtures/audio`) → `build:app` → `bundleDebug` → `app:size` → bundletool `build-apks --mode=universal`, kiểm APK có ≥ 3 file âm thanh → `get-size total` (log) | `app-debug-universal-apk`, 7 ngày |
| Chạy tay (Actions → Android → Run workflow) hoặc đẩy tag `android-v*` | Tải bộ âm thanh thật theo `apps/game/audio-release.json` (`gh release download`) → kiểm SHA-256 → giải vào `public/audio` → kiểm manifest (`release-audio.mjs check`) → `build:app` → giải keystore vào `$RUNNER_TEMP` → `bundleRelease` → `app:size` → `get-size total` (log) | `app-release-aab`, 30 ngày |

bundletool ghim phiên bản + SHA-256 ở `env` của workflow (`BUNDLETOOL_VERSION`, `BUNDLETOOL_SHA256`); đổi phiên bản thì cập
nhật cả SHA-256. Bộ âm thanh thật cho bản phát hành: cách tạo và tải lên GitHub Release ở [audio.md](audio.md) mục 4.
`audio-release.json` còn `"tag": null` (chưa tải bộ nào) thì job phát hành **dừng** ở bước "Bộ âm thanh thật", không ra AAB
im lặng.

PR chỉ đổi `docs/**` không chạy job này. Keystore xoá ở bước cuối (`always()`); PR từ fork không có secrets nên không build
bản phát hành.

## 7. Phát bản mới

1. Tăng `version` trong `apps/game/package.json` (ví dụ `0.1.0` → `0.2.0`), commit qua PR như thường.
2. Sau khi merge: `git tag android-v0.2.0 && git push origin android-v0.2.0` (hoặc chạy tay workflow).
3. Tải `app-release-aab` từ tab Actions, tải lên Play Console (mục 8). MVP tải tay (CC-20).

Cài đè bản mới (cùng `appId`, cùng khoá ký của Google) giữ nguyên tiến độ (SQLite) và giọng đã tải (Cache Storage).
Trong app không có banner "Đã có bản mới": Google Play tự cập nhật (CC-12).

## 8. Google Play Console (chủ sản phẩm làm)

### 8.1. Tạo app và internal testing (CC-16, CC-17)

1. Tài khoản Play Console: **tổ chức** nếu có pháp nhân (số D-U-N-S); không thì cá nhân — tài khoản cá nhân tạo sau
   13/11/2023 phải chạy closed test ≥ 12 người liên tục ≥ 14 ngày trước khi xin production.
2. Tạo app: tên "Tomo và Quần đảo Tri Thức", ngôn ngữ mặc định tiếng Việt, Trò chơi, Miễn phí.
3. Kiểm thử → Kiểm thử nội bộ → Tạo bản phát hành → tải AAB đầu tiên (Play App Signing tự bật, Google tạo khoá ký app).
4. Người thử: tạo một Google Group (10–20 người: phụ huynh có con 5–14 tuổi, người học tiếng Nhật dùng Gboard / bộ gõ
   Nhật), thêm địa chỉ group vào danh sách người thử, gửi link mời "Tham gia trên web".

### 8.2. Hồ sơ cửa hàng

| Mục | Nội dung |
|---|---|
| Tên (≤ 30) | Tomo và Quần đảo Tri Thức |
| Mô tả ngắn (≤ 80) | Học tiếng Anh, tiếng Nhật và IT qua trò chơi, chơi được khi không có mạng |
| Mô tả dài (≤ 4000) | Tiếng Việt; cuối mô tả ghi công mọi giọng VOICEVOX trong manifest âm thanh (`VOICEVOX:<tên>`, [voicevox-voices.md](voicevox-voices.md)) |
| Icon 512×512 | Xuất từ `apps/game/resources/icon-only.png` |
| Ảnh tính năng 1024×500 | Chưa có — cần làm (nền `#2f6f8f`, Tomo + tên game) |
| Ảnh chụp điện thoại (≥ 2) | `pnpm e2e` lưu ảnh khổ Pixel 7 ở `apps/game/test-results/` (vd. `home-phone.png`, `rain-en-phone.png`), hoặc chụp máy thật |
| Phân loại nội dung | Bảng IARC: không bạo lực, không nội dung người lớn, không mua bán ngoài (mua trong app khai khi `mvp-purchases` xong) |
| Nhóm tuổi (CC-18) | 5 trở xuống, 6–8, 9–12, 13–15, 16–17, 18+ → áp chính sách Gia đình cho cả app |
| Chính sách quyền riêng tư (CC-19) | Trang tĩnh `https://<tên-miền>/privacy.html` (bản nháp phiên bản 2026-12-01, spec mvp-accounts; chờ người có chuyên môn pháp lý duyệt) |

### 8.3. Data safety (bản nháp cho bản app của spec này)

Bắt buộc từ closed test trở lên, kể cả khi không thu dữ liệu.

| Câu hỏi | Trả lời cho bản app hiện tại |
|---|---|
| App có thu thập / chia sẻ dữ liệu người dùng? | Không. Hồ sơ, biệt danh, tiến độ chỉ lưu trên máy (SQLite); app không gửi đi đâu. `android:allowBackup="true"`: sao lưu Google của chính người dùng có thể chép dữ liệu app (design §3); chưa giới hạn bằng `dataExtractionRules` — xem lại khi `mvp-accounts` lưu token |
| Mã hoá khi truyền | Không truyền dữ liệu người dùng |
| Cho phép yêu cầu xoá dữ liệu | Xoá hồ sơ trong app (Cài đặt, sau cổng phụ huynh) hoặc gỡ app |

Phần thêm khi bật tài khoản (`mvp-accounts`, mục 11), khai trong Play Console khi bản có đăng nhập lên closed test:

| Câu hỏi | Trả lời |
|---|---|
| Loại dữ liệu thu | **Thông tin cá nhân → Email** (của người lớn đăng nhập); **Hoạt động trong app → tương tác khác** (tiến độ học: màn, sao, từ cần ôn; không có biệt danh / ngày sinh của trẻ) |
| Mục đích | Chức năng app, quản lý tài khoản (đăng nhập, đồng bộ tiến độ giữa các máy). Không quảng cáo, không phân tích |
| Chia sẻ | Không chia sẻ cho bên thứ ba (Google, Resend xử lý thay mặt app: đăng nhập, gửi mã) |
| Bắt buộc hay tuỳ chọn | Tuỳ chọn — chơi khách được, đăng nhập chỉ để giữ / chuyển tiến độ |
| Mã hoá khi truyền | Có (HTTPS) |
| Yêu cầu xoá dữ liệu | Trong app: Cài đặt → Tài khoản → Xoá tài khoản (cổng phụ huynh); trên web: `https://<tên-miền>/delete-account.html` (link này khai ở mục "Data deletion" của Play Console) |

`mvp-ads` (AdMob), `mvp-purchases` (Google Play Billing) vào app thì thêm vào bảng theo spec của chúng, kể cả dữ liệu do SDK thu.
AdMob đã có trong code (2026-12-11) nhưng **chưa khai** ở bảng này: chỉ cần khai khi bản phát hành build với
`ADS_ENABLED=true` (SDK Google Mobile Ads thu dữ liệu thiết bị / chẩn đoán, xem hướng dẫn Data safety của AdMob); chủ sản phẩm
điền trước khi gửi bản có quảng cáo.

### 8.4. Ràng buộc chính sách Gia đình cho các spec khác

| Spec | Ràng buộc |
|---|---|
| `mvp-ads` | Chỉ SDK quảng cáo tự chứng nhận cho Families (AdMob có); trẻ / chưa rõ tuổi: không cá nhân hoá, `tagForChildDirectedTreatment` / `maxAdContentRating`; không quảng cáo toàn màn hình lúc mở app; không gửi AAID của trẻ: manifest bản quảng cáo bỏ quyền `AD_ID` ([ads.md](ads.md) mục 7) |
| `mvp-accounts` | Dịch vụ đăng nhập cho phép dùng với trẻ em; không gửi định danh máy; có xoá tài khoản trong app **và** link web |
| `mvp-purchases` | Nút mua ở Góc phụ huynh; khai "có mua trong app" |
| Spec này | Không xin quyền vị trí / danh bạ; nội dung nằm trong app (không phải WebView bọc website) |

Kiểm bảng này trước khi gửi closed test / production.

## 9. Dung lượng và Play Asset Delivery

Âm thanh đã nằm trong asset pack `install-time` `audio_bundled` (spec `play-asset-delivery`, mục 3). Ngưỡng đo **theo module**
(PAD-Q6): base ≤ **150 MB**, mỗi asset pack ≤ **1,5 GB**, base + mọi pack `install-time` ≤ **4 GB**.

```bash
pnpm --filter @study/game app:size <aab> [ngưỡng base MB]
```

`apps/game/scripts/check-app-size.mjs` đọc central directory của AAB (ZIP, cả ZIP64) bằng Node thuần, cộng kích thước nén theo
thư mục đầu (`base/`, `audio_bundled/`), in bảng module / kiểu giao / MB. Báo lỗi (thoát 1) khi vượt ngưỡng, thiếu pack khai
ở `scripts/asset-packs.mjs`, có module chưa khai, hoặc base còn file âm thanh (`build:app` chưa tách). Đây là kích thước nén
trong AAB, gần với số Google tính nhưng không trùng (Google tính trên APK sinh cho từng máy): CI in thêm
`bundletool get-size total`; số chính thức xem ở Play Console → App bundle explorer.

Dòng **phần cờ (trong base)** cộng riêng file của cờ vua / cờ tướng (spec `chess` design §12): hiện là phông chữ Hán
`fonts/tomo-xiangqi.woff2` + giấy phép và phông ký hiệu `assets/noto-sans-symbols-2-…` (mẫu tên ở `BOARD_FILE`). Vượt
**2 MB** (đề xuất, chờ chốt) thì báo lỗi. Code luật, AI, dữ liệu cờ thêm mẫu tên của mình vào `BOARD_FILE` khi có.

## 10. Checklist thử máy thật

Chạy trên: Android 7 (hoặc giả lập API 24), 13, 15, 16; một máy tính bảng hoặc giả lập ≥ 600 dp. Ghi kết quả vào báo cáo
DoD của `mvp-android`.

- [ ] Cài từ link internal testing; bật chế độ máy bay **trước** lần mở đầu: vào được, chơi được, có tiếng.
- [ ] Âm thanh từ asset pack (spec `play-asset-delivery` việc 1, 6): trước khi lên Play, cài bằng
      `bundletool build-apks --local-testing --bundle=<aab> --output=app.apks` rồi `bundletool install-apks --apks=app.apks`
      trên giả lập / máy API 24 và API 35–36; chế độ máy bay → có tiếng đủ vi / en (UK) / ja, phát lại nhanh nhiều lần không lỗi.
      Sau đó internal app sharing trên ≥ 1 máy thật; cài bản `versionCode` mới đè lên → vẫn có tiếng.
- [ ] Tự đọc khi vào màn, không cần chạm (`autoRead`); file `.m4a` phát được, phát lại một đoạn được.
- [ ] Xác nhận WebView không có `speechSynthesis` (`chrome://inspect` → console: `'speechSynthesis' in window`); đoạn không
      có file thì im lặng, không treo lượt đọc. Ghi kết quả vào spec (CC-10).
- [ ] Mưa Chữ: bàn phím mở thì ô gõ và vùng mưa nằm trên bàn phím (Android 7, 13, 15, 16). Bị che trên 15/16 → báo lại để
      hỏi thêm `@capacitor/keyboard` (CC-6).
- [ ] Gboard tiếng Nhật: gõ かな và romaji đều chấm đúng; không chấm khi chữ còn gạch chân.
- [ ] Gboard tiếng Anh / IT: từ đúng được chấm ngay khi gõ xong chữ cuối; ô gõ xoá sạch, bộ gõ không chèn lại chữ cũ.
- [ ] Telex tiếng Việt trong ô gõ không làm lỗi.
- [ ] Thanh trạng thái / điều hướng không che tiêu đề, ô gõ, banner (edge-to-edge); chữ trên thanh trạng thái đọc được.
- [ ] Điện thoại khoá dọc; máy tính bảng xoay ngang được, bố cục không vỡ, xoay không mất ván đang chơi.
- [ ] Nút Back: Mưa Chữ / Ghép Đôi giữa ván hỏi "Thoát ván này?" (Ở lại / Thoát); ván xong về đảo; Đảo, Cài đặt về trang
      chủ; trang chủ thoát app; đang mở hộp thoại thì Back đóng hộp thoại.
- [ ] Bấm Home / khoá màn / có cuộc gọi giữa Mưa Chữ: dừng đọc, mưa dừng; quay lại thấy "Chơi tiếp", không tự chơi.
- [ ] Splash: không chớp trắng giữa splash và màn đầu; icon tròn / vuông đúng; tên dưới icon "Tomo".
- [ ] Tắt hẳn app rồi mở lại: hồ sơ, sao, Đèn Pin còn nguyên. Cài đè bản mới: vẫn còn.
- [ ] TalkBack đọc được các nút chính.

## 11. Đăng nhập Google và tài khoản (spec mvp-accounts)

- Plugin (CC-11, CC-29, đã duyệt): `@capgo/capacitor-social-login` 8.x (đăng nhập Google gốc bằng Credential Manager) và
  `capacitor-secure-storage-plugin` 0.14.x (mã phiên trong Android Keystore). Bản 9 / 0.15 của hai gói đòi Capacitor 9 nên giữ
  dải 8.x / 0.14.x tới khi app lên Capacitor 9. Import tĩnh trong `src/account/googleNative.ts`, `src/account/tokenStore.ts`
  (`registerPlugin` chỉ nạp phần web khi gọi; bản web không gọi). Sau khi đổi plugin: `pnpm --filter @study/game build:app`
  (chạy `cap sync android`) rồi kiểm quyền trong manifest đã gộp (mục 3). Plugin đăng nhập khai quyền cũ `USE_CREDENTIALS`
  (Credential Manager không cần): `AndroidManifest.xml` bỏ nó bằng `tools:node="remove"` để giữ "chỉ INTERNET" — kiểm lại bằng
  manifest đã gộp trên máy có Android SDK.
- App gửi ID token có `aud` = **Web client ID** (`VITE_GOOGLE_WEB_CLIENT_ID` lúc build, cùng giá trị `GOOGLE_WEB_CLIENT_ID` của máy
  chủ). Không dùng Android client ID ở đây.
- Google Cloud Console → Credentials: tạo thêm **OAuth client loại Android**: package `com.trungthong.tomo` + **SHA-1** của
  từng khoá ký: khoá debug (`cd apps/game/android && ./gradlew signingReport`), khoá upload (mục 5), và **chứng chỉ ký ứng dụng
  của Google Play** (Play Console → Kiểm tra và phát hành → Thiết lập → Ký ứng dụng). Thiếu SHA-1 nào thì bản ký bằng khoá đó báo
  lỗi đăng nhập (Logcat lọc `GoogleProvider` in package / SHA-1 đang dùng).
- Màn đồng ý OAuth ở chế độ Testing: thêm tài khoản thử vào Test users. Không xin scope ngoài `email` / `profile` mặc định
  (MainActivity gốc của Capacitor không nhận scope thêm).
- App gọi API ở `${VITE_WEB_ORIGIN}/api` bằng `Authorization: Bearer`; máy chủ phải có `https://localhost` trong `CORS_ORIGINS`
  (origin của Capacitor). Đăng nhập cần mạng; đã đăng nhập thì chơi offline, có mạng lại tự đồng bộ.
- Sao lưu Google (`allowBackup`): mã phiên mã hoá bằng khoá Keystore, khoá không theo bản sao lưu nên máy mới không dùng được mã
  cũ → app về khách, báo "Đăng nhập lại để đồng bộ"; tiến độ trên máy giữ nguyên.
- Thử máy thật: đăng nhập Google, đăng nhập email + mã, đồng bộ hai máy, mất mạng rồi có mạng lại, đăng xuất, xoá tài khoản, nút
  Back trên màn Tài khoản (quay lại màn đã mở nó).
