# study-gaming: Quy ước viết code

> Viết ngày 2026-11-17 từ code hiện có. Thứ tự ưu tiên khi viết: file đang sửa → file cùng thư mục → tài liệu này →
> `50-stack-patterns.md`. Tool kiểm: ESLint + Prettier + vue-tsc + Vitest + Playwright, chạy trong CI (`.github/workflows/ci.yml`).

## 0. File để copy

| Muốn viết | Copy theo | Vì nó cho thấy |
|---|---|---|
| Luật một trò chơi | `apps/game/src/games/rain/RainGame.ts` | Class TS thuần, nhận `Rng` để test, `tick(dt)` trả sự kiện, không đụng DOM |
| Màn chơi Vue | `apps/game/src/games/match/MatchView.vue` | `<script setup lang="ts">` trước `<template>`, `speaker.say`, `settings`, `ResultPanel`, `data-testid` |
| Trò DOM có Đèn Pin và `finish` | `apps/game/src/games/listen/ListenView.vue` | Nhận `deck` + `level`, nút `*-hint` gọi `useHint()`, phát `finish` với `LevelResult` (`games/result.ts`) |
| Thanh đầu trò, phản hồi đúng / sai | `apps/game/src/components/GameHud.vue` + `games/feedback.ts` (`useFeedback`, `FeedbackMark.vue`) | Mọi trò dùng `GameHud` (← Đảo, thanh tiến độ, Đèn Pin ở slot `hint`, "🔊 Nghe lại" qua prop `replay`); ô đáp án nhận `fb.classOf(id)` + `<FeedbackMark>`, giữ ✓ / ✗ `FEEDBACK_MS`, không có chữ báo lỗi |
| Nút, thẻ, ô đáp án, lời Tomo | `apps/game/src/components/UiButton.vue`, `UiCard.vue`, `AnswerTile.vue`, `TomoBubble.vue` | Màn mới dùng các thành phần này thay vì tự viết nút / thẻ: `<UiButton variant="primary\|secondary\|ghost" big>` (nút tắt không mờ `opacity`); `<UiCard raised tag="form">`; `<AnswerTile :feedback="fb.of(id)" :state="…">` (`selected` / `right` / `done` / `out` / `hint`, cỡ bằng biến `--tile-min` trên khung chứa); `<TomoBubble :text>` (vẫn phải `speaker.say`). Lớp `.primary` / `.back` toàn cục còn cho chỗ chưa chuyển |
| Hiện emoji của bài học | `apps/game/src/components/EmojiIcon.vue` | `<EmojiIcon :char="item.emoji" />` vẽ SVG Twemoji đóng gói cỡ 1em (cỡ chữ cha), thiếu file thì emoji của máy; `label` tiếng Việt khi hình không nằm trong vùng `aria-hidden` |
| Bàn phím chữ trên màn | `apps/game/src/components/QwertyKeyboard.vue` + `components/qwerty.ts` | Chỉ vẽ và phát `press` / `backspace`; phím thật theo `event.code` trên `window` (`keyFromEvent` bỏ Ctrl / Alt / Meta, phím lặp, ô nhập đang soạn); cỡ phím là ngoại lệ UI-7 (P2-Q3) |
| Kéo-thả (chuột + ngón tay) | `apps/game/src/games/sentence/SentenceView.vue` + `games/drag.ts` | `useDrag`: Pointer Events, ô thả `data-drop`, chạm nhẹ = chọn, `touch-action: none` |
| Vẽ trên SVG / trò tô | `apps/game/src/games/trace/TraceBoard.vue` | Bảng tô dùng chung cho Vẽ Kana (`kana/KanaView.vue`) và Tô Chữ (`trace/TraceView.vue`): Pointer Events trên khung SVG 109×109, đo `getBoundingClientRect` một lần lúc đặt bút, bỏ ngón thứ hai, chạm một điểm vẫn thành nét (chấm i / j), nút ẩn `<prefix>-auto-stroke` cho bàn phím / E2E. Trò tô mới: nhận `TraceChar`, dùng luật `trace/TraceGame.ts` |
| Hai trò cùng luật, khác màn | `apps/game/src/games/find/LetterChoiceGame.ts` + `LetterChoiceView.vue` | Tìm Chữ / Chữ và Hình: một luật + một màn nhận prop `mode` (`find` / `picture`); `FindView.vue`, `picture/PictureView.vue` chỉ là vỏ mỏng để `registry.ts` có một component mỗi trò |
| Trò nhiều đợt (gắn màn của trò khác) | `apps/game/src/games/boss/BossView.vue` + `games/wave.ts` | Màn trùm gắn lần lượt `gameInfo(kind).view` với prop `wave` (trò tự thu nhỏ số lượt, ẩn hình, không đọc lời khen cuối màn), đổi đợt ngay trong handler `finish` để bảng kết quả của trò con không kịp hiện; test bằng `vi.mock('../registry')` với màn giả (`BossView.test.ts`). Trò mới muốn làm đợt: nhận `wave`, thêm vào `WAVE_GAMES` (`BossGame.ts`) |
| Thêm một trò | `apps/game/src/games/registry.ts` | Một dòng `GameInfo` với `defineAsyncComponent`; trò chỉ dùng cho một số môn thì sửa `gameAllowed` (`packages/content/src/regions.ts`). Trò dùng nội dung khác `items`: một dòng ở `LEVEL_CONTENT` (`packages/content/src/validate.ts`); loại nội dung mới vào bảng duyệt qua `LEVEL_REVIEW_ROWS` / `REVIEW_KINDS` / `REVIEW_TABLES` (`tools/content-sources/src/reviewSheet.ts`). Trò từ vựng (không có dòng ở `LEVEL_CONTENT`) thì thêm vào `ITEM_GAMES` (`regions.ts`) để Chơi tự do lấy từ của màn đã mở; Chơi tự do tự ẩn trò khi đảo chưa có nội dung (`freePlayHasContent`) |
| Cảnh Phaser | `apps/game/src/games/rain/RainScene.ts` | Chỉ vẽ theo trạng thái; canvas theo devicePixelRatio; `/* v8 ignore file -- lý do */` |
| Cấu hình theo nhóm tuổi | `apps/game/src/games/ageConfig.ts` | `Record<AgeGroup, …>` |
| Hàm nội dung dùng chung | `packages/content/src/answer.ts` | Hàm thuần, JSDoc tiếng Việt |
| Luật tiến độ (hàm thuần, dùng chung với máy chủ) | `packages/content/src/progress/record.ts` + `record.test.ts` | Nhận `now` / `today` làm tham số, không `Date.now()` / `Math.random()` bên trong; trả gói mới, không sửa gói cũ |
| Đọc / ghi SQLite | `apps/game/src/progress/repo.ts` + `src/db/` | Lớp `Db` (`all` / `get` / `run` / `transaction`), gói lưu dạng JSON; test bằng `memoryDb()` (`src/test/progress.ts`) |
| Màn dùng kho tiến độ | `apps/game/src/views/IslandView.vue` | Đọc `activeDoc` từ `progress/store.ts`, phát sự kiện cho `App.vue` điều hướng |
| Unit test logic | `apps/game/src/games/rain/RainGame.test.ts` | `seededRng`, tên test tiếng Việt mô tả hành vi |
| Test màn Vue | `apps/game/src/games/listen/ListenView.test.ts` | `vi.mock('../../audio')` bằng `test/audioMock.ts`, kiểm lời đọc, `finish`, Đèn Pin; trò có Phaser thì mock cảnh như `star/StarView.test.ts` |
| E2E | `apps/game/e2e/play.spec.ts` | `data-testid`, `muteSpeech`, ảnh chụp `shot()`, chạy khổ máy tính + điện thoại |
| E2E nội dung `draft` | `apps/game/e2e/alphabet.spec.ts` | Chạy ở bản xem trước (`DRAFTS_SPEC` trong `playwright.config.ts`, kho `tomo-draft-preview`); bảng tô dùng `drawStroke` + nút ẩn `*-auto-stroke`; ca Mầm thấy nhóm "ABC" trên bản đồ (AB-Q9) cũng ở đây |
| Endpoint máy chủ | `apps/server/src/sync/sync.controller.ts` + `sync.service.ts` | Controller mỏng: `ZodValidationPipe` cho thân, guard (`AuthGuard`, `OriginGuard`), `@Throttle`; service nhận `DB` / `ENV` / `Clock` qua `@Inject` (import giá trị, không `import type`), lỗi bằng `AppError(code, message, status)` |
| Bảng / migration máy chủ | `apps/server/src/db/schema.ts` + `migrations/` | Drizzle; `pnpm --filter @study/server db:generate` sinh SQL, thêm `COMMENT ON` tiếng Việt; quyền `tomo_app` ở `migrations/roles.sql` |
| Test API máy chủ | `apps/server/test/sync.e2e.test.ts` | `startApp()` (`test/app.ts`): app thật trên DB `tomo_test` (truncate), `t.clock` giả, `t.mail` bộ nhớ, `t.logs` để kiểm log không lộ dữ liệu |
| Tiền / webhook / quản trị máy chủ | `apps/server/src/billing/payment-recorder.ts` + `test/billing.e2e.test.ts` | Ghi tiền trong giao dịch, khoá dòng `.for('update')`, chống trùng bằng `unique` + `onConflictDoNothing`, audit cùng `tx`; test webhook bằng `fakeSepay` (`test/billing-helpers.ts`), Google Play bằng `FakeGooglePlay` truyền qua `startApp(env, { googlePlay })` |
| Mã chỉ cho một bản build (web / cửa hàng) | `apps/game/src/billing/BuyAdFree.vue` | Nhánh theo hằng `__STORE_BUILD__` + `import()` động; chữ riêng của luồng chuyển khoản để trong `transferPhrases`; `pnpm store:check` |
| Trang quản trị | `apps/admin/src/views/OrdersView.vue` + `views/views.test.ts` | `adminApi` (`src/api.ts`) không ném lỗi; thao tác đổi trạng thái qua `ConfirmDialog` (ghi chú bắt buộc, hai bước); test bằng `server()` giả (`src/test/server.ts`) |
| Unit test máy chủ | `apps/server/src/common/common.test.ts` | Không cần DB, chạy trong `pnpm test` |
| Gọi API từ game | `apps/game/src/account/sync.ts` + `session.test.ts` | `apiFetch` không ném lỗi (`offline` / mã lỗi); test bằng máy chủ giả `vi.stubGlobal('fetch', …)` và `memoryDb()` |
| E2E cần máy chủ | `apps/game/e2e/account.spec.ts` | `test.skip(!process.env.E2E_API)`, mã OTP đọc từ API Mailpit, Google giả gắn sẵn `window.google` |
| Test Python | `tools/tts/test_generate.py` | `unittest`, thư mục tạm, `mock.patch` cho ffmpeg |

## 1. Đặt tên và bố cục

- File Vue: `PascalCase.vue`, đuôi `View` cho màn (`HomeView.vue`, `MatchView.vue`).
- File TS: `camelCase.ts`; class luật trò chơi `PascalCase.ts` (`MatchGame.ts`). Test đặt cạnh file: `*.test.ts`.
- Mỗi trò một thư mục `apps/game/src/games/<trò>/` gồm luật (`<Trò>Game.ts`), màn (`<Trò>View.vue`), (cảnh Phaser `<Trò>Scene.ts`),
  test đặt cạnh. Tên thư mục là `GameKind` (`star`, `maze`…).
- Mã bài học: `<môn>-<slug>` (`ja-mizu`, `it-cpu`).
- Tên file, thư mục, route / URL, nhánh, slug: tiếng Anh, `kebab-case` cho tài liệu và thư mục (`docs/content-authoring.md`,
  `.kiro/specs/mvp-games/`), không dùng tiếng Việt kể cả không dấu (`AGENTS.md` mục 6). Slug từ tiếng Nhật giữ romaji (`ja-mizu`).

## 2. TypeScript

- Strict, `noUncheckedIndexedAccess`, `verbatimModuleSyntax` (`tsconfig.base.json`): import kiểu bằng `import type`/`type`.
- Không `any`. Dùng `!` chỉ khi đã chắc (chủ yếu trong test).
- Kiểu dùng chung giữa game, công cụ và máy chủ đặt ở `packages/content/src/types.ts`.

## 3. Vue

- `<script setup lang="ts">`, sau đó `<template>`, rồi `<style scoped>`.
- Trạng thái game không phản ứng (class) để trong `shallowRef`, bản sao phản ứng cho giao diện (xem `RainView.vue`, biến `hud`).
- Mọi phần tử test cần chọn có `data-testid`.
- Màu, chữ, bo góc, khoảng cách, độ sâu, chuyển động dùng token trong `apps/game/src/theme/tokens.css` (`--ink`, `--paper`,
  `--primary`, `--radius-card`, `--space-4`, `--e1`, `--dur-press`…); không viết mã màu cứng trong `.vue` (test
  `theme/tokens.test.ts` chặn). Cảnh Phaser lấy màu từ `COLOR` của `theme/tokens.ts` (`phaserColor`), hai bản phải khớp.
- Vùng chạm / cỡ chữ theo nhóm tuổi: `var(--touch)` (Hạt, Mầm 80 px / Chồi 64 px / Cây 48 px) và `var(--type-scale)`, đặt bởi
  `<html data-age>` (`theme/density.ts`, UI-7). Nút nhỏ phụ (← quay lại) tối thiểu 44 px.
- Phông: `var(--font-body)` Nunito, tiêu đề `h1`–`h3` Baloo 2 (`--font-display`), `:lang(ja)` M PLUS Rounded 1c, chữ tiếng Anh
  của Hạt / Mầm Andika. Nạp ở `theme/fonts.ts` (chỉ cỡ và bộ chữ cần); thêm cỡ / phông thì sửa `fonts.ts`, `FONT_CREDITS` và
  `fonts.test.ts`.
- Chữ ngoại ngữ có thuộc tính `lang` (`:lang="deck.termLang"`, `lang="ja"`).

## 4. Giọng đọc

- Không gọi `speechSynthesis` hay `new Audio` trực tiếp trong màn: luôn qua `speaker.say([...])` (`src/audio/index.ts`).
- Lời hướng dẫn / phản hồi của Tomo: `viSegment(phrases.x)`; dòng dịch nội dung: `translationSegment(...)`; từ đang học: `termSegment(deck, item)`.
- Câu cố định mới thêm vào `packages/content/src/phrases.ts` để công cụ tạo sẵn âm thanh.
- Gỡ một component đang đọc thì `speaker.stop()` trong `onBeforeUnmount`; câu đọc ngay sau khi đổi màn phải chờ `nextTick`
  (thẻ cũ gỡ sẽ gọi stop).

## 4a. Quảng cáo

- Màn hình không gọi SDK / script quảng cáo trực tiếp: luôn qua `adService` (`src/ads/adService.ts`), mọi quyết định qua
  `decide()` (`src/ads/rules.ts`). Màn mới có chỗ không được có quảng cáo thì chồng lớp màn bằng `useAdScreen(...)`.
- Mã chỉ dùng khi bật quảng cáo nằm sau hằng `__ADS_ENABLED__` (thay lúc build) để bản tắt không chứa nó; `pnpm ads:check`.
- Nhà cung cấp nhận SDK / plugin qua tham số (`createAdmobProvider(env, plugin)`, `createAdsenseProvider(env)`) để unit test
  bằng bản giả; mã đơn vị chỉ đến từ biến build, chỉ mã thử công khai của Google được viết trong code.

## 5. Comment và chữ

- Comment tiếng Việt, chỉ ghi ràng buộc / lý do code không tự nói được. Không kể lại thay đổi.
- Chữ giao diện tiếng Việt, câu ngắn. Lời giải thích không quá khoảng 15 giây đọc.

## 6. Test

- Vitest (jsdom) cho `apps/game`, Vitest (node) cho `packages/content` và `tools/content-sources` (file mẫu nhỏ ở `fixtures/`, không tải mạng), `unittest` cho `tools/tts`, Playwright cho E2E.
- Độ phủ: `pnpm -r test:coverage`; file bị đổi phải 100% dòng.
- Tên test tiếng Việt, mô tả hành vi ("gõ đúng từ trên hạt mưa thì được điểm").
- Test thứ tự đọc dùng `mock.invocationCallOrder` (xem `games.test.ts`).

## 7. Format và lint

- Prettier (`.prettierrc.json`): nháy đơn, 120 cột, dấu phẩy cuối. `pnpm format`.
- ESLint flat config (`eslint.config.js`): `eslint-plugin-vue` essential + `@vue/eslint-config-typescript` recommended.
- Thư mục cấu hình AI (`.agents`, `.claude`, `.cursor`, `.kiro`, `.github/agents|skills|hooks`, `.codex`) không lint, không format.
- GitHub Actions trong `.github/workflows/*.yml` ghim theo SHA commit kèm phiên bản ở chú thích
  (`uses: actions/checkout@<sha> # v4.4.0`), không dùng tag trôi như `@v4`. Nâng phiên bản: lấy SHA của tag mới
  (`gh api repos/<owner>/<repo>/commits/<tag> --jq .sha`), sửa cả SHA lẫn chú thích.

## 8. Git

Xem `AGENTS.md` mục 8 và [docs/workflow.md](../workflow.md).
