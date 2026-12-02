# App Android cho MVP (spec mvp-android)

Ngày 2026-11-30 (sửa 2026-12-01: CC-21, CC-22 đã chốt, làm CC-22, chạy lại cổng). Feature theo spec `.kiro/specs/mvp-android/` (Yêu cầu 1–12, CC-1…CC-20) và
kịch bản `docs/game-design.md` mục 10.1, 10.6, 11. Nhánh `feat/mvp-android` cắt từ `f3bba15` (mvp-progress, PR #7 chưa merge),
chưa commit (người dùng commit khi duyệt).

## Đã làm

- **Capacitor 8**: `apps/game/capacitor.config.ts` (`com.trungthong.tomo`, `Tomo`, `androidScheme: 'https'`, SystemBars
  `css`/`LIGHT`, splash không tự ẩn), project `apps/game/android/` sinh bằng `cap add android` (không cần SDK), sửa tay
  `AndroidManifest.xml` (dọc, `adjustResize`, chỉ `INTERNET`), `MainActivity` (`EdgeToEdge.enable`), `app/build.gradle` (ký
  bằng biến môi trường, `versionCode` / `versionName` từ CI), splash Android 12+ màu `#f3f7fa`.
- **Build**: mode `capacitor` tắt `vite-plugin-pwa`; plugin `bundleAudio` giữ giọng mặc định mỗi ngôn ngữ
  (`src/audio/bundle.ts`); lệnh `build:app`, `app:android`, `app:icons`, `app:size` (`scripts/check-app-size.mjs`, ngưỡng 150 MB).
- **Một điểm "trong app?"**: `src/platform.ts`; khởi động `src/bootstrap.ts` (web: service worker; app: `setupNative`, không
  banner "Đã có bản mới").
- **SQLite gốc**: `src/db/capacitor.ts` (`@capacitor-community/sqlite`), `database()` chọn driver; bản app không gộp file của tab
  khác (`progress/store.ts`).
- **Âm thanh**: `Speaker` giải URL clip qua `src/audio/clipSource.ts` (giọng tải thêm → URL `blob:` từ Cache Storage, thu hồi sau
  khi phát); app không `warmAudioCache`; test CC-10 kiểm câu cố định có file trong giọng mặc định khi manifest có âm thanh.
- **Vòng đời**: `src/lifecycle.ts` (ẩn / hiện, nút Back); app / tab ẩn giữa Mưa Chữ, Hứng Sao → dừng đọc, trò đứng yên, hộp
  "Chơi tiếp" (`components/GameHoldDialog.vue`, `games/pause.ts`), Tomo đọc lời nhắc khi hiện lại.
- **Nút Back (CC-11)**: `src/native/backButton.ts` + `App.vue`: đóng hộp thoại (kể cả cổng phụ huynh trong Cài đặt) → giữa ván hỏi
  "Thoát ván này?" (đọc to) → ván xong về đảo → Đảo / Cài đặt về trang chủ → trang chủ thoát app. Màn hồ sơ / cảnh mở đầu theo
  CC-21 (chốt 2026-12-01).
- **Link ra ngoài app ở Cài đặt (CC-22, chốt 2026-12-01)**: link KanjiVG / CC BY-SA chỉ mở sau cổng phụ huynh
  (`views/SettingsView.vue`), có unit test (`views.test.ts`) và E2E (`play.spec.ts`).
- **Bộ gõ (Yêu cầu 4.3, 4.4)**: chỉ tiếng Nhật chờ bộ gõ soạn xong (`games/rain/composition.ts`); tiếng Anh / IT chấm ngay khi
  Gboard còn đang soạn; trúng lúc soạn thì kết thúc phiên soạn rồi xoá ô.
- **Lỗi bắt được khi làm**: v-model của Vue không cập nhật khi đang soạn chữ, nên tiếng Anh với Gboard không bao giờ được chấm
  trước dấu cách (E2E đỏ → `RainView.vue` đọc thẳng giá trị ô); ô gõ không được xoá sau khi trúng lúc đang soạn (E2E đỏ → xoá
  thẳng giá trị ô). Cả hai có test chặn tái phát.
- **Vùng an toàn**: `style.css` (`--safe-*` = max(env(), --safe-area-inset-*)), Mưa Chữ / Hứng Sao trừ vùng an toàn.
- **Icon / splash**: ảnh nguồn `apps/game/resources/` sinh từ `public/icon.svg`; `app:icons` sinh 74 ảnh vào `android/…/res`.
- **CI**: `.github/workflows/android.yml` (APK debug trên PR, AAB ký khi chạy tay / tag `android-v*`, keystore chỉ ở
  `$RUNNER_TEMP`, `permissions: contents: read`).
- **Tài liệu**: `docs/mobile-app.md` (mới), `AGENTS.md` mục 4 / 8, `README.md`, `docs/README.md`, `docs/ai/00`, `docs/ai/50`,
  `docs/audio.md`, `docs/feature-checklist.md`, `docs/game-design.md` 12.1 / 12.2, spec (design sửa theo thực tế, CC-21, CC-22).

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt (phần code) | Yêu cầu 1–9, 12 có code + test; `tasks.md` 1–9, 11, SQLite đánh dấu xong. Yêu cầu 10 (chạy CI), 11 (Google Play) và mọi bước máy thật chưa làm — xem "Còn lại" |
| 2 | Test xanh | Đạt | `pnpm -r test:coverage`: content 328 passed, game 565 passed, 0 đỏ, không `skip` / `todo` |
| 2a | Độ phủ 100% file bị đổi | Đạt | `pnpm coverage:changed`: "Đạt: mọi file bị đổi phủ 100%" |
| 2b | Lint, typecheck | Đạt | `pnpm lint` 0 lỗi; `pnpm typecheck` sạch; `pnpm format:check` sạch; không cảnh báo Vue / stderr trong log test |
| 3 | Chơi không cần mạng | Đạt (web) / Chưa đạt (app) | Web: `offline.spec.ts` xanh. App: build mode `capacitor` không có `sw.js`, `audio/manifest.json` có trong `dist`; chưa thử chế độ máy bay trên máy thật |
| 4 | Song ngữ, giọng đọc | Đạt | Câu mới (`quitAsk`, `resumeAsk`, `buttonStay`, `buttonQuit`, `buttonResume`) trong `phrases.ts` → `pnpm speech-list`. **Âm thanh thật chưa tạo**: trong app (không có giọng của máy) hiện sẽ im lặng |
| 5 | Nhóm tuổi | Không đổi | Không đổi luật theo nhóm tuổi; Mầm dùng bàn phím ảo nên không qua nhánh bộ gõ |
| 6 | Nội dung bài học | Không đổi | Không đổi dữ liệu bài học |
| 7 | Quảng cáo, mua bán | Không đổi | Không có quảng cáo / mua bán; app không nhắc chuyển khoản |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Chỉ quyền `INTERNET`; không gửi dữ liệu đi; SQLite trong bộ nhớ riêng của app; không secret trong code (keystore chỉ qua GitHub Secrets) |
| 9 | Cấu hình, build | Đạt | `pnpm build` xanh, có `sw.js`, precache 303 mục; `build:app` xanh (vite + `cap sync`, 3 plugin). Không biến `.env` mới; biến ký app ghi ở `docs/mobile-app.md` |
| 10 | Chạy thật, E2E | Chưa đạt | `pnpm e2e` (cổng 4391 vì cổng 4173 đang bị worktree khác dùng): 58 passed (máy tính + điện thoại), gồm link qua cổng phụ huynh (`play.spec.ts`), `app-lifecycle.spec.ts` (Gboard tiếng Anh, ẩn tab → "Chơi tiếp") có ảnh `rain-resume-*`. **Chưa thử trên máy / emulator Android** (không có SDK) |
| 11 | Tài liệu | Đạt | Danh sách ở "Đã làm" |
| 12 | Self review | Đạt | Tự sửa 4 chỗ: SystemBars `DARK` → `LIGHT`, chữ ký `blocksWhileComposing` (mọi chế độ gõ ngôn ngữ bộ bài), Speaker giữ phát đồng bộ khi không phải đọc cache, build cảnh báo import thiếu đuôi `.ts` |
| 13 | Review + phản biện | Đạt | 1 vòng, reviewer đúng sai: 0 Critical / High, 2 Medium + 4 Low; đã sửa 2 Medium + 2 Low (xem "Còn lại") |
| 14 | Bảo mật | Đạt | Reviewer riêng: 0 Critical / High; 1 Medium (link ra ngoài trong Cài đặt — đã sửa theo CC-22), 4 Low (đã thêm `permissions`, còn lại ghi ở "Còn lại") |
| 15 | CI xanh | Chưa đạt | Chưa push — chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff HEAD` + file mới (đúng sai) | 0 | 0 | 2 | 4 | — |
| 1 | `git diff HEAD` + file mới (bảo mật, dữ liệu trẻ em) | 0 | 0 | 1 | 4 | — |

Đã sửa: focus về ô gõ sau "Chơi tiếp" / "Ở lại"; Back đóng cổng phụ huynh trong Cài đặt; bảng kết quả trò chính không còn tính
là giữa ván; splash luôn ẩn khi nối plugin lỗi; workflow `permissions: contents: read`. Không có finding Critical / High nên
không cần phản biện.

## Còn lại

- **Chờ máy thật** (checklist `docs/mobile-app.md` mục 10): build Gradle lần đầu (`EdgeToEdge`, ký, `androidx.activity`), máy bay
  lần mở đầu, tự đọc, `speechSynthesis` vắng, bàn phím che ô gõ (CC-6, có thể cần `@capacitor/keyboard`), Gboard かな / romaji /
  tiếng Anh / Telex (gồm rủi ro thời điểm `compositionend` khi xoá ô — finding Low 5), xoay, Back, vào nền, splash, tiến độ SQLite
  còn sau khi tắt app / cài đè, TalkBack, quyền trong manifest đã gộp.
- **Chờ CI**: PR chạy job APK debug; chạy tay ra AAB ký (`jarsigner -verify`); PR chỉ đổi `docs/**` không chạy job.
- **Chờ chủ sản phẩm** (task 10): tài khoản Play Console, upload key + 4 GitHub Secrets, internal testing, hồ sơ cửa hàng, ảnh tính
  năng 1024×500, IARC, Data safety, trang `privacy.html` (nội dung chờ Q-5 / `mvp-accounts` CC-12).
- **Âm thanh thật chưa tạo** (`tools/tts`, cần ~5 GB): test CC-10 hiện không kiểm gì vì manifest rỗng; app build lúc này không có
  tiếng.
- Review Low chưa sửa: giới hạn sao lưu (`dataExtractionRules`) — xem lại ở `mvp-accounts`; ghim action theo SHA và đặt 4 secret
  vào GitHub Environment có người duyệt — việc của chủ repo.
