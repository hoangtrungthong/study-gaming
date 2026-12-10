# Tài liệu yêu cầu — Âm thanh app Android qua Play Asset Delivery (play-asset-delivery)

> Viết ngày 2026-12-09. Phạm vi: đưa âm thanh tạo sẵn của **bản app Android** ra khỏi module gốc (base) của AAB, vào asset
> pack của Google Play Asset Delivery (PAD), mà vẫn chơi được khi không có mạng ngay lần mở đầu. **Chỉ là tài liệu**, chưa
> code. **Không** gồm: bản web (giữ như cũ), màn tải gói giọng thêm (CC-9 của `mvp-android`, spec riêng), tải dữ liệu theo
> tầng (CS-Q18, đợt 3), bản iOS.

## Giới thiệu

Âm thanh tầng đầu ước 170–250 MB (≈ 13.000 đoạn, AAC 48 kbps mono; `.kiro/specs/content-sources/design.md:68-80`). Ngưỡng
AAB của dự án là 150 MB (`docs/mobile-app.md:187-191`). Chủ sản phẩm đã chốt: viết spec PAD `install-time` trước khi phát
hành tầng đầu trên Android, giữ AAC 48 kbps, không nâng ngưỡng (CS-Q19). Nguyên tắc số 1 của dự án: chơi được khi không có
mạng sau lần mở đầu (`AGENTS.md` mục 2).

### Hiện trạng đã rà trong code (2026-12-09, `main` cf35e9e)

- **Lọc giọng lúc build app:** `apps/game/vite.config.ts:14-39` có plugin `bundleAudio` (chỉ chạy khi build), ở
  `closeBundle` đọc `dist/audio/manifest.json`, gọi `pickBundledVoices`, xoá thư mục giọng bị bỏ, ghi lại manifest. Plugin chỉ
  bật ở mode `capacitor` (`vite.config.ts:59`); mode đó tắt service worker (`vite.config.ts:61`).
- **Luật chọn giọng đóng gói:** `apps/game/src/audio/bundle.ts:16-31` giữ giọng đứng đầu mỗi ngôn ngữ, đánh `bundled: true`.
  `missingBundledClips` (`bundle.ts:37-51`) báo câu cố định thiếu file trong giọng đóng gói. Giọng đóng gói hiện là
  `vi-vieneu-1`, `en-kokoro-emma` (UK, CS-Q21), `ja-voicevox-3` (`tools/tts/voices.json:3-48`, giọng `enabled: true` đứng đầu).
- **Đường phát:** `apps/game/src/audio/clipSource.ts:18-22` (`resolveClipUrl`): bản web, hoặc bản app với giọng `bundled`, trả
  `base + path` (vd. `/audio/en-kokoro-emma/<băm>.m4a`). Bản app với giọng tải thêm đọc Cache Storage `tomo-audio-v1`, phát
  bằng URL `blob:` (`clipSource.ts:24-33`). Cờ `bundled` khai ở `apps/game/src/audio/speaker.ts:15-16`; kiểu
  `ClipUrlResolver` ở `speaker.ts:63`.
- **Nạp manifest:** `apps/game/src/audio/index.ts:13` tải `audio/manifest.json`; bản app không chạy `warmAudioCache`
  (`index.ts:17-18`); bộ giải URL gắn ở `index.ts:34`.
- **Máy chủ nội bộ của Capacitor:** `webDir: 'dist'`, scheme `https` (`apps/game/capacitor.config.ts:9,11`). `cap sync` chép
  `dist/` vào `android/app/src/main/assets/public/`; `https://localhost/x` đọc asset `public/x` qua `AssetManager`
  (`WebViewLocalServer.java`, link ở mục tra cứu).
- **Kiểm dung lượng:** `apps/game/scripts/check-app-size.mjs:10` ngưỡng mặc định 150 MB; `checkAppSize` (`:18-37`) đo **cả
  file** `.aab` bằng `stat`. Có PAD thì file AAB vẫn chứa pack, nên cách đo này sẽ luôn vượt ngưỡng.
- **Project Android:** `apps/game/android/settings.gradle:1-5` chỉ có `:app` và `:capacitor-cordova-android-plugins`;
  `app/build.gradle` không có `assetPacks` (`:3-43`), có `aaptOptions.ignoreAssetsPattern` (`:15-19`).
  `app/capacitor.build.gradle:1` là file sinh ra ("DO NOT EDIT"). AGP 8.13.0 (`android/build.gradle:10`), đủ cho PAD (cần ≥ 4.0).
  `.gitignore:36-38` bỏ `android/app/build/`, `android/.gradle/`, `android/build/`.
- **CI:** `.github/workflows/android.yml:45-48` PR build APK debug (`assembleDebug`); `:63-74` chạy tay / tag build AAB
  (`bundleRelease`); `:75-77` kiểm `app:size` trên cả file AAB. Không có bundletool.
- **Nguồn file âm thanh:** chỉ `apps/game/public/audio/manifest.json` (đang rỗng) nằm trong git; file `.m4a` tạo trên máy
  nhóm bằng `tools/tts` (`tools/tts/generate.py:4`) và chép tay lên máy ảo trước khi build web (`docs/deploy.md:104`). CI
  Android hiện **không có** file âm thanh nào để đóng gói. `tools/tts` chưa chạy cho tầng đầu (content-sources việc 13.2).
- **Tài liệu:** `docs/mobile-app.md:187-191` (mục 9) ghi: vượt ngưỡng thì chuyển âm thanh sang PAD `install-time`, phải làm spec
  riêng. `docs/audio.md:85-94` mô tả âm thanh trong app.
- **Máy dev:** chưa có Android SDK; ổ C còn khoảng 3,8 GB (2026-12-09). Build APK / AAB hiện chỉ làm trên CI.

### Kết quả tra cứu bên ngoài (2026-12-09)

| Điểm | Thực tế | Nguồn |
|---|---|---|
| Ba kiểu giao | `install-time`: cài cùng app, dùng được **ngay lần mở đầu**, tính vào dung lượng trên cửa hàng, người dùng không xoá được, cập nhật cùng app. `fast-follow`: tự tải ngay sau khi cài, **không chắc có ở lần mở đầu**. `on-demand`: app gọi mới tải. Hai kiểu sau cần mạng lần đầu, sau đó dùng offline | [asset-delivery](https://developer.android.com/guide/playcore/asset-delivery) |
| Giới hạn (nén, lúc tải) | Module gốc 500 MB; mỗi asset pack 1,5 GB; module + pack install-time cộng lại 4 GB; fast-follow + on-demand 30 GB; tối đa 100 pack. App > 200 MB: Play hiện hộp thoại (không chặn) khi cài bằng dữ liệu di động | [size limits](https://support.google.com/googleplay/android-developer/answer/9859372) |
| Chỗ trống khi cài | Cần trống ít nhất **gấp đôi** tổng dung lượng các pack install-time | [asset-delivery](https://developer.android.com/guide/playcore/asset-delivery) |
| Khai báo pack | Thư mục pack ngang hàng `app/` (tên chỉ chữ, số, `_`); `build.gradle` của pack: `plugins { id 'com.android.asset-pack' }`, `assetPack { packName = "…"; dynamicDelivery { deliveryType = "install-time" } }`; `settings.gradle`: `include ':<pack>'`; `app/build.gradle`: `android { assetPacks = [":<pack>"] }`; file ở `<pack>/src/main/assets/…`. AGP ≥ 4.0 | [integrate-java](https://developer.android.com/guide/playcore/asset-delivery/integrate-java) |
| Đọc pack install-time | Gộp vào asset của app, đọc bằng `AssetManager` như asset thường; **không cần thư viện Play**. Chỉ có khi chạy dưới dạng app bundle (APK thường từ `assembleDebug` không có pack) | [integrate-java](https://developer.android.com/guide/playcore/asset-delivery/integrate-java) |
| Đọc pack fast-follow / on-demand | Cần `com.google.android.play:asset-delivery` (`AssetPackManager`, `getPackLocation`, trạng thái tải, chờ Wi‑Fi khi > 200 MB). Thư viện **không mã nguồn mở**, theo Play Core SDK Terms of Service | [integrate-java](https://developer.android.com/guide/playcore/asset-delivery/integrate-java), [Play Core license](https://developer.android.com/guide/playcore#license) |
| Capacitor phục vụ file | Máy chủ nội bộ đọc `context.getAssets().open("public" + path)`; asset ngoài `public/` không có URL. File trong bộ nhớ app phát qua `/_capacitor_file_/` (`Capacitor.convertFileSrc`); từ 8.6.3 (2026-11-25) đường này chỉ cho `filesDir`, `cacheDir` và bộ nhớ ngoài của app. Yêu cầu `Range` được trả 206 nhưng thân luôn bắt đầu từ byte 0 (đọc mã, chưa thử) | [WebViewLocalServer.java](https://github.com/ionic-team/capacitor/blob/main/android/capacitor/src/main/java/com/getcapacitor/WebViewLocalServer.java), [Bridge.java](https://github.com/ionic-team/capacitor/blob/main/android/capacitor/src/main/java/com/getcapacitor/Bridge.java), [convertFileSrc](https://capacitorjs.com/docs/core-apis/web#convertfilesrc) |
| Pack install-time đặt dưới `assets/public/` | Suy từ mã: `AssetManager` của app gồm asset của split APK, nên file ở `<pack>/src/main/assets/public/audio/…` có URL `https://localhost/audio/…`, **không cần plugin**. Chưa tìm thấy tài liệu Capacitor xác nhận; plugin Cordova `cordova-plugin-assetpack` làm đúng cách này (`assets/www/…`). **Phải thử trên máy** | [cordova-plugin-assetpack](https://github.com/biodiv/cordova-plugin-assetpack) |
| Plugin có sẵn | Capacitor: **chưa có plugin PAD** nào. Cordova: `cordova-plugin-assetpack` (MIT, v0.2.0 ngày 2025-04-10, 1 sao, chỉ install-time, gần như bỏ). Tham khảo khác: `expo-play-asset-delivery` (MIT, 2024-01, cũ) | [cordova-plugin-assetpack](https://github.com/biodiv/cordova-plugin-assetpack), [expo-play-asset-delivery](https://github.com/one-am-it/expo-play-asset-delivery) |
| Thử cục bộ | `bundletool build-apks --bundle=app.aab --output=app.apks --local-testing` rồi `bundletool install-apks --apks=app.apks` (cần `adb` + máy / giả lập). Pack install-time cài cùng app; fast-follow chạy như on-demand; không thử được cập nhật, lỗi mạng | [asset-delivery/test](https://developer.android.com/guide/playcore/asset-delivery/test), [bundletool](https://developer.android.com/tools/bundletool) |
| Đo dung lượng | `bundletool get-size total --apks=app.apks` ước dung lượng tải nén (cách tính pack chưa rõ trong tài liệu). Play Console → App bundle explorer cho số chính thức | [bundletool](https://developer.android.com/tools/bundletool), [size limits](https://support.google.com/googleplay/android-developer/answer/9859372) |
| Internal app sharing | Tải AAB lên, nhận link cài, hành vi **giống hệt** người dùng thật (pack giao qua Play) | [internal app sharing](https://support.google.com/googleplay/android-developer/answer/9303479) |
| APK cài ngoài Play | `bundletool build-apks --mode=universal` gộp module và **chỉ pack install-time** có `<dist:fusing dist:include="true"/>` (AGP có đặt cờ này cho pack không thì chưa rõ). Pack fast-follow / on-demand không bao giờ có trong APK universal | [BuildApksManager.java](https://github.com/google/bundletool/blob/master/src/main/java/com/android/tools/build/bundletool/commands/BuildApksManager.java), [standalone APKs](https://support.google.com/googleplay/android-developer/answer/9844279) |

Ghi chú: giới hạn module gốc của Google Play nay là 500 MB, nhưng ngưỡng 150 MB là của dự án và đã chốt không nâng (CS-Q19).

### Quyết định đã thống nhất (ràng buộc đầu vào)

Chỉ gồm điều đã chốt, có nguồn:

1. **Viết spec PAD trước khi phát hành tầng đầu trên Android; giữ AAC 48 kbps; không nâng ngưỡng 150 MB** (content-sources
   CS-Q19, 2026-12-02, `.kiro/specs/content-sources/requirements.md:236-237`). Kiểu giao `install-time` xác nhận ở PAD-Q1.
2. **App mang sẵn âm thanh giọng mặc định mỗi ngôn ngữ; giọng 2–3 tải thêm** (mvp-android CC-7, CC-9;
   `.kiro/specs/mvp-android/requirements.md:119-133`). CC-7 ghi chuyển PAD khi AAB > 150 MB.
3. **Giọng tiếng Anh tạo và đóng gói: chỉ `en-kokoro-emma` (UK)** (CS-Q21, chốt luôn Q-17 kịch bản).
4. **Chưa tải dữ liệu theo tầng; làm khi có tầng thứ hai** (CS-Q18). Content-sources việc 17 ghi "asset pack Play Asset
   Delivery theo tầng" (`.kiro/specs/content-sources/tasks.md:125`).
5. **Đóng gói toàn bộ, chơi offline ngay; bản Android dùng PAD** (CS-14, `content-sources/requirements.md:162-163`).
6. **Chơi được khi không có mạng sau lần mở đầu** (`AGENTS.md` mục 2.1).
7. **Bản web tải âm thanh tầng đầu bằng `warmAudioCache`, xin lưu lâu dài** (CS-Q20, CS-16) — spec này không đổi phần đó.
8. **CI chỉ build và lưu AAB; tải lên Play Console bằng tay** (mvp-android CC-20). **Build AAB trên CI** vì máy dev hết chỗ
   (CC-8).
9. **Thêm thư viện phải hỏi trước** (`AGENTS.md` mục 6).

**Chốt ngày 2026-12-09** (chủ sản phẩm chọn đúng phương án đã đề xuất cho cả PAD-Q1 … PAD-Q10; phần phương án khác và lý do
giữ lại để biết vì sao):

10. **PAD-Q1 — Kiểu giao: `install-time`.** Các phương án khác: không có pack (hiện trạng), `fast-follow`, `on-demand`. Lý
    do: chỉ kiểu này có file ngay lần mở đầu khi máy chưa có mạng; đọc như asset thường, không cần thư viện Play, không màn
    tải. Đổi lại: người dùng tải ~200–270 MB lúc cài, máy cần trống gấp đôi phần pack.
11. **PAD-Q2 — Một pack `audio_bundled`** (thư mục `apps/game/android/audio_bundled/`) cho mọi giọng đóng gói; chia theo tầng
    để lại content-sources việc 17. Các phương án khác: mỗi ngôn ngữ một pack, mỗi tầng một pack. Lý do: pack `install-time`
    cài cùng lúc nên chia không lợi gì; manifest chưa có thông tin tầng (CS-Q18); còn xa giới hạn 1,5 GB / pack.
12. **PAD-Q3 — WebView đọc file qua máy chủ nội bộ của Capacitor:** file trong pack đặt ở `src/main/assets/public/audio/<giọng>/…`,
    cùng URL `https://localhost/audio/…`, không plugin, không đổi TS. Thử trước ở việc 1; không chạy thì dừng và hỏi lại giữa
    plugin native riêng và chép ra `filesDir`. Các phương án khác: plugin bên thứ ba (Capacitor chưa có; `cordova-plugin-assetpack`
    gần như bỏ), plugin native riêng, chép ra `filesDir` + `convertFileSrc`.
13. **PAD-Q4 — Không thêm thư viện vào app; chỉ thêm bundletool** (Google, mã nguồn mở) làm công cụ trên CI / máy có SDK, ghim
    phiên bản + SHA-256. Các phương án khác: `com.google.android.play:asset-delivery` (không mã nguồn mở), `cordova-plugin-assetpack`.
14. **PAD-Q5 — APK thử ở PR:** `bundleDebug` rồi `bundletool build-apks --mode=universal`, CI kiểm APK có
    `assets/public/audio/…`. Nếu AGP không đặt cờ gộp cho pack thì dừng và hỏi lại (phương án giữ âm thanh trong base cho APK
    debug). Phương án khác: giữ `assembleDebug` (mất tiếng), tách pack chỉ khi phát hành.
15. **PAD-Q6 — Đo dung lượng theo module** bằng đọc danh mục ZIP của AAB bằng Node thuần: base ≤ 150 MB (CS-Q19), mỗi pack
    ≤ 1,5 GB, base + pack install-time ≤ 4 GB; in thêm `bundletool get-size total` ra log, không chặn. Phương án khác: đo cả
    file (hiện trạng), chỉ dùng `get-size`.
16. **PAD-Q7 — Bản web giữ nguyên** (`dist/audio` đủ giọng, `warmAudioCache`, CS-Q20); mọi thay đổi chỉ chạy ở mode
    `capacitor` / Gradle.
17. **PAD-Q8 — CI lấy âm thanh thật từ tài sản của một GitHub Release** (tệp nén, tag kiểu `audio-<ngày>`), tải bằng
    `gh release download` với `GITHUB_TOKEN`, kiểm SHA-256 ghi trong repo. Các phương án khác: build trên máy có SDK (hiện
    trạng), commit vào git, Git LFS, R2. Giới hạn tài sản Release:
    [about releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases).
18. **PAD-Q9 — Làm ngay với bộ âm thanh giả** (vài `.m4a` nhỏ + manifest mẫu) cho toàn bộ đường build; đo số thật và thử máy
    thật với bộ đủ sau content-sources 13.2. Phương án khác: chờ 13.2.
19. **PAD-Q10 — Cách thử:** `bundletool --local-testing` trên giả lập / máy API 24 và API 35–36 qua máy có SDK, cộng **internal
    app sharing** trên ≥ 1 máy thật trước khi phát hành. **Chưa có trả lời:** ai thử và trên điện thoại nào (tasks việc 6). Máy
    dev hiện không có SDK, ổ C còn ~3,8 GB.

### Chờ chốt

Không còn câu nào. Chốt thêm 2026-12-10 (theo đề xuất): PAD-Q11 — chạy checklist ngay khi CI của PR xanh, việc 6 dùng một
điện thoại Android 13+ và máy ảo API 24; PAD-Q12 — GitHub Release âm thanh tạo sau khi có âm thanh thật; PAD-Q13 — ghim GitHub
Action theo SHA ở một PR `ci/` riêng; PAD-Q14 — mở PR ngay, review độc lập làm song song.

## Thuật ngữ

- **PAD (Play Asset Delivery):** cách Google Play giao tài nguyên lớn của app tách khỏi module gốc.
- **Asset pack:** module Gradle chỉ chứa tài nguyên (`com.android.asset-pack`), nằm trong AAB.
- **Base (module gốc):** phần app chính trong AAB (`base/` trong file ZIP), gồm `assets/public/` do `cap sync` chép.
- **install-time / fast-follow / on-demand:** ba kiểu giao pack (bảng tra cứu).
- **bundletool:** công cụ của Google sinh APK từ AAB, thử cục bộ, đo dung lượng.
- **APK universal:** một APK duy nhất sinh từ AAB, cài tay được, gồm pack install-time (nếu có cờ gộp).
- **Internal app sharing:** link cài thử do Play Console tạo, giao app như người dùng thật.
- **Giọng đóng gói:** giọng đứng đầu mỗi ngôn ngữ, `bundled: true` (`bundle.ts:16-31`).

## Yêu cầu

Các tiêu chí ghi "(PAD-Qn)" làm theo quyết định PAD-Qn (mục "Quyết định đã thống nhất", chốt 2026-12-09).

### Yêu cầu 1 — Base không còn âm thanh đóng gói

**User story:** Là dev, tôi muốn module gốc của AAB không chứa file âm thanh, để base ở dưới ngưỡng 150 MB khi âm thanh lớn dần.

1. Sau `pnpm --filter @study/game build:app`, `android/app/src/main/assets/public/audio/` chỉ còn `manifest.json`; không có
   file `.m4a|.ogg|.mp3|.wav`.
2. File âm thanh của mọi giọng đóng gói nằm trong module pack (PAD-Q2) ở `src/main/assets/public/audio/<giọng>/` (PAD-Q3),
   cùng đường tương đối như trước.
3. `manifest.json` của bản app không đổi nội dung so với hiện nay (giọng đóng gói, `bundled: true`, cùng đường file).
4. Một file không được nằm cả ở base và pack (kiểm bằng test của bước tách).
5. Thư mục asset sinh ra của pack không vào git (thêm vào `.gitignore`); `build.gradle` của pack thì commit (CC-15).

### Yêu cầu 2 — Chơi offline ngay lần mở đầu

**User story:** Là người chơi, tôi cài app từ Google Play, bật chế độ máy bay rồi mở lần đầu vẫn nghe được giọng đọc.

1. Pack có kiểu giao theo PAD-Q1; với `install-time`, file có ngay lần mở đầu, không màn tải, không cần mạng.
2. `resolveClipUrl` trả cùng URL `/audio/<giọng>/<file>` cho giọng đóng gói và URL đó phát được trong WebView (PAD-Q3).
3. Giọng tải thêm (CC-9) vẫn phát từ Cache Storage như cũ (`clipSource.ts:24-33`).
4. Thử bằng `bundletool --local-testing` và internal app sharing (PAD-Q10): chế độ máy bay trước lần mở đầu → tự đọc, phát
   lại được một đoạn, đủ 3 ngôn ngữ.
5. Cập nhật app (versionCode mới, pack đổi file) vẫn có tiếng sau cập nhật (kiểm qua internal app sharing; local testing không
   thử được cập nhật).

### Yêu cầu 3 — Kiểm dung lượng theo module

**User story:** Là dev, tôi muốn CI báo đỏ khi base vượt 150 MB hoặc pack vượt giới hạn của Google, để không tải lên bản bị từ chối.

1. Lệnh `pnpm --filter @study/game app:size <aab>` đo theo PAD-Q6: base ≤ 150 MB, mỗi pack ≤ 1,5 GB, base + pack
   install-time ≤ 4 GB (nén).
2. Thoát 0 khi đạt, 1 khi vượt (ghi rõ module nào, bao nhiêu MB), 2 khi đầu vào sai — giữ mã thoát như hiện nay.
3. Báo lỗi nếu AAB thiếu pack đã khai (vd. quên `assetPacks`), hoặc base vẫn còn file âm thanh.
4. Đổi ngưỡng base bằng tham số như hiện nay (`check-app-size.mjs:4`).

### Yêu cầu 4 — Build và CI

**User story:** Là dev, tôi muốn CI tạo AAB có pack và một APK thử có tiếng, không cần Android SDK trên máy dev.

1. Một lệnh (`build:app`) vẫn đủ để chuẩn bị project Android: build web mode `capacitor`, tách âm thanh vào pack, `cap sync`.
2. PR: APK thử theo PAD-Q5 có âm thanh (với bộ âm thanh giả, PAD-Q9), lưu làm artifact.
3. Chạy tay / tag `android-v*`: AAB phát hành có pack, chạy kiểm Yêu cầu 3, lưu artifact (CC-20 giữ tải lên tay).
4. AAB phát hành lấy bộ âm thanh thật theo PAD-Q8; thiếu âm thanh thì workflow phát hành báo lỗi, không ra AAB im lặng.
5. Bản web: `pnpm build`, `pnpm test`, `pnpm e2e` không đổi hành vi (PAD-Q7).

### Yêu cầu 5 — Tài liệu

**User story:** Là người vận hành, tôi muốn có bước rõ ràng để build, kiểm và thử bản có PAD.

1. `docs/mobile-app.md` mục 3, 6, 9, 10: cách build có pack, bundletool (local testing, APK universal, get-size), internal
   app sharing, ngưỡng mới, checklist máy thật có bước PAD.
2. `docs/audio.md` mục 4 (phần app): file giọng đóng gói nằm trong pack, URL không đổi.
3. Cách đưa bộ âm thanh cho CI (PAD-Q8) ghi ở `docs/audio.md` hoặc `docs/mobile-app.md`.
4. `AGENTS.md` mục 4 nếu thêm / đổi lệnh; `docs/feature-checklist.md`; `docs/ai/` nếu lệch code.
