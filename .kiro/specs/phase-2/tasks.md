# Kế hoạch triển khai — Giai đoạn 2 "Mở rộng" (phase-2)

Mỗi nhóm một hoặc nhiều nhánh từ `main` mới nhất (AGENTS mục 8), mỗi trò một PR nhỏ. Thứ tự theo P2-Q40 (a): P2-A trước; P2-C
song song ngay; rồi P2-B → P2-E → P2-D; P2-F song song khi có tài khoản Apple và bản Android đã lên Google Play.

Mỗi việc kèm test; file code bị đổi đạt 100% dòng (`pnpm -r test:coverage` rồi `pnpm coverage:changed`). E2E chạy khổ điện thoại
(390 × 844) và máy tính (1280 × 800). Lint, format, typecheck, build, test sạch, không cảnh báo. Không thêm thư viện, trừ hai thư
viện của P2-F sau khi chủ sản phẩm xác nhận (design §12, X-1).

Ký hiệu nơi làm: **[dev]** làm được trên máy dev (Docker); **[CI]** kiểm trên workflow; **[mac]** cần máy macOS / Xcode (CI
macOS); **[máy thật]** cần điện thoại / iPhone thật, Play Console hoặc App Store Connect; **chờ chủ sản phẩm** khi cần duyệt nội
dung, hình hoặc một điểm ở design §12.

Việc **bắt đầu ngay, song song được**: 0, 1, 2.1, 2.2, 10.1, 10.2 (P2-C chỉ dữ liệu), 20.1 (chuẩn bị tài khoản Apple). Việc đụng
`GameKind`, `registry.ts`, `ageConfig.ts`, `App.vue` (2.4 trở đi) rẽ nhánh sau khi alphabet việc 6–8 và ui-redesign việc 2–3 đã
merge, hoặc rebase theo chúng.

- [x] 0. Hỏi chủ sản phẩm các điểm "đề xuất" ở design §12. Xong 2026-12-11: chốt cả 15 điểm theo đề xuất, ghi ở
      `requirements.md` (P2-3) và `docs/game-design.md` mục 12.1; design không đổi. X-1 vẫn hỏi lại trước khi thêm thư viện

## P2-A — Luyện gõ bàn phím (nhánh `feat/typing-*`)

- [x] 1. Gói `schema: 4` (design §3) — **[dev]**, sau việc 0 (X-2)
  - [x] 1.1 `progress/types.ts`: `PROGRESS_SCHEMA = 4`, `ProgressDocV4` (`typingBest`, `decor`), `schemaOf` trả 4;
        `migrate.ts` đọc 1…4; `merge.ts` luật `typingBest` (max), `decor.bonus` (hợp), `decor.room` (sửa sau cùng). Test
        `migrate.test.ts`, `merge.test.ts`: gói 2 / 3 lên 4, gói 5 `'newer'`, gộp giao hoán / kết hợp / chạy lại
  - [x] 1.2 `apps/game/src/settings.ts`: `playLimit?`, `playExtra?`, `littleQwerty?` (kiểm giá trị theo nhóm, thiếu = mặc định).
        Test `settings.test.ts`
  - [x] 1.3 Máy chủ: không đổi code; `apps/server/test/sync.e2e.test.ts` thêm ca gói 4 lưu được, gói 5 giữ nguyên (`pnpm
        test:api`, **[CI]**). Ghi vào `docs/deploy.md`: lên máy chủ trước app. Xong 2026-12-11
        (`docs/dod/progress-schema4_2026-12-11.md`). Theo P2-4 máy chủ có một thay đổi: gói < 4 gửi lên thì giữ trường cài
        đặt gói 4 theo dòng đang lưu (`keepNewSettings`)
- [x] 2. Bài và bàn phím (luật thuần, không đụng file danh sách trò) — **[dev]**
  - [x] 2.1 `packages/content/src/typing.ts`: `TYPING_LESSONS` (theo A-1), `FINGER_OF`, `keysUpTo`, `typingWords`,
        `qwertyDone`. Test `typing.test.ts`: phím tích luỹ, từ chỉ gồm phím đã học, chỉ từ vùng đã duyệt, mã bài chỉ thêm cuối.
        Làm ngay được (A-1 chỉ đổi bảng)
  - [x] 2.2 `components/QwertyKeyboard.vue` + `keyFromCode` (design §2.3): ba hàng, gờ F / J, màu ngón, cỡ theo khổ màn.
        Test `QwertyKeyboard.test.ts`: phím thật theo `event.code`, bỏ Ctrl / Alt / lặp, chạm phím, ⌫
  - [x] 2.3 `games/typing/TypingGame.ts` (design §2.4): lượt, sai không trừ, `mistakes`, sao, Đèn Pin. Test `TypingGame.test.ts`
        với `seededRng`
  - [x] 2.4 `GameKind` + `'typing'`, `gameNamesVi`, `registry.ts`, `isCornerGame`, `gamesFor` bỏ trò, `validateRegions` báo lỗi màn
        vùng dùng `typing`, `TYPING_CONFIG`. Test `games.test.ts`, `regions.test.ts`. Alphabet việc 1–5 đã ở `main` (`88002c6`); rebase theo alphabet 6–8 (cùng `gameNamesVi`, `phrases.ts`)
- [x] 3. Màn — **[dev]**, sau 2
  - [x] 3.1 `games/typing/TypingView.vue`: `GameHud`, "Nghe lại", lời đọc (`letterNameSegment` + câu mới trong `phrases.ts`),
        `finish` với `firstTry` / `wrong` rỗng. Test `TypingView.test.ts`: thứ tự lời đọc, sai → phím đúng nhấp nháy, `finish`
  - [x] 3.2 `AppScreen` + `'typing'`, `AD_SCREEN.typing` (A-5), Back Android, nút trên `HomeView.vue` (ẩn với Hạt),
        `views/TypingHomeView.vue` (dải bài, mở bài kế, "Chơi"). Test `App.test`, `backButton.test`, `HomeView.test`,
        `TypingHomeView.test.ts`. Rebase theo ui-redesign việc 6 nếu đã merge (cùng `HomeView`, `App.vue`)
- [x] 4. Tốc độ (design §2.5) — **[dev]**, sau 1, 3 và việc 0 (A-3): Chồi công tắc đồng hồ; Cây "Thử thách tốc độ", từ / phút,
      độ chính xác, kỷ lục `typingBest`. Test luật đo tốc độ (đồng hồ giả), lưu / gộp kỷ lục. Xong 2026-12-12
      (`docs/dod/typing-speed_2026-12-12.md`): luật `TypingSpeed.ts` + `TypingGame.elapsedMs`, màn `TypingSpeedView.vue`,
      `recordTypingBest` (cùng luật gộp), mã `typing-speed` không ghi sao (`isStarLevel`). Chưa quyết (chờ chủ sản phẩm):
      công tắc và kỷ lục giờ của Chồi chỉ lưu trên máy (gói 4 không có trường, design §2.5 không nói chỗ lưu); Cây chưa xong
      bài nào thì nút Thử thách khoá (design "từ của mọi phím đã học"); thử thách không tự đọc từng từ (có "Nghe lại")
- [x] 5. Bàn phím của Mầm trong Mưa Chữ và Viết Lại Từ (P2-Q9, P2-Q10, design §2.6) — **[dev]**, sau 1.2, 2.2, 2.1
  - [x] 5.1 `games/keyboardMode.ts` `littleKeyboard`. Test bảng nhóm × xong chặng × công tắc
  - [x] 5.2 `RainView.vue`, `WriteView.vue` đổi thành phần theo `littleKeyboard`; vùng mưa không bị che. Test `RainView.test.ts`,
        `WriteView.test.ts` (Mầm chưa xong chặng giữ bàn phím chữ; xong chặng thấy QWERTY không sáng phím; tiếng Nhật gõ romaji
        trúng hạt); Chồi / Cây không đổi. Xong 2026-12-12 (`docs/dod/little-keyboard_2026-12-12.md`), thêm E2E
        `e2e/little-keyboard.spec.ts` (vùng mưa không bị che ở 390 × 844). Chưa quyết: từ có `-` / `'` / số (`T-shirt`, `o'clock`)
        không gõ được trên QWERTY; vùng đã phát hành chưa có từ như vậy (design §2.6 không nói, chờ chủ sản phẩm)
  - [x] 5.3 Công tắc "QWERTY cho Mầm" sau cổng trong Cài đặt (A-4). Test `SettingsView` qua cổng. Xong 2026-12-12
        (`SettingsView.vue` ô "Bàn phím" ở phần bố mẹ, `views.test.ts`, E2E `age.spec.ts`; `docs/dod/little-qwerty-setting_2026-12-12.md`).
        Chưa quyết: công tắc hiện với mọi nhóm tuổi (design §2.6 không nói chỉ hiện cho Mầm), chờ chủ sản phẩm
- [ ] 6. Giọng đọc — **[dev]**, sau alphabet việc 6.2–6.3 (âm thanh tên chữ): câu mới của Luyện gõ vào `pnpm speech-list` →
      `tools/tts`; chủ sản phẩm nghe duyệt (**chờ chủ sản phẩm**); bộ âm thanh phát hành có clip mới
- [x] 7. E2E — **[dev]**, sau 3, 4, 5: `e2e/typing.spec.ts` (hồ sơ Mầm vào Luyện Gõ, gõ bài 1 bằng `page.keyboard` và chạm phím
      trên màn, sai một lần vẫn 3 sao; Cây Thử thách tốc độ; Hạt không thấy nút); Mầm xong chặng QWERTY thấy QWERTY trong Mưa
      Chữ; `offline.spec.ts` một bài khi tắt mạng; ảnh `shot()` khổ 390 px (phím không tràn). Xong 2026-12-13
      (`docs/dod/typing-e2e_2026-12-13.md`): `typing.spec.ts` (Mầm bài 1 phím thật + chạm phím, sai một lần, Hạt không có nút,
      ảnh 390 px kiểm từng phím nằm trong màn), `offline.spec.ts` (Mầm một bài khi mất mạng, tải lại còn sao), hàm chung
      `typeLesson` trong `helpers.ts`. Cây Thử thách tốc độ (và Chồi đồng hồ) nằm ở PR việc 4 (`feat/typing-speed`); Mầm thấy
      QWERTY trong Mưa Chữ / Viết Lại Từ đã có ở `little-keyboard.spec.ts` (việc 5.2). Chưa quyết (chờ chủ sản phẩm): luật sao
      chung `starsByMistakes` cho sai một lần **2 sao**, không phải 3 như việc này ghi; test theo luật đang có
- [ ] 8. Tài liệu + DoD nhóm P2-A: design §13 phần Luyện gõ, `docs/feature-checklist.md`; skill `dod-report` →
      `docs/dod/phase-2-typing_<ngày>.md`
  - Ghi chú việc 8 (2026-12-13, nhánh `docs/typing-group-dod`): phần tài liệu đã làm. Design §2.7 (đã làm, lệch so với
    thiết kế) và §13; `docs/game-design.md` mục 5.7 (Luyện gõ), 12.1 (dòng P2-Q1…P2-Q10), 12.2 số 9 (câu chờ chủ sản phẩm);
    `docs/feature-checklist.md` dòng P2-A; `docs/ai/` đã khớp code, không sửa. Báo cáo nhóm
    `docs/dod/phase-2-typing_2026-12-13.md`. Chưa đánh dấu vì nhóm chưa đạt DoD: việc 6 chưa làm (việc 7 đã merge ở PR #71, ca `RainView.test.ts` chập chờn
    đã sửa ở PR #85). Xong 6 thì sửa dòng P2-A và báo cáo nhóm rồi đánh dấu

## P2-C — Vùng mới (nhánh `content/regions-batch-1`, song song ngay)

- [ ] 10. Lô 3 vùng mỗi đảo (P2-Q21, P2-Q22) — **[dev]** + **chờ chủ sản phẩm**
  - [x] 10.1 Rà nội dung `en-r3…r5`, `ja-r3…r5`, `it-r3…r5` (AI soạn phần thiếu theo `docs/content-authoring.md` mục 10);
        `pnpm --filter @study/content test`, `pnpm content-check` không lỗi mới. Làm ngay được; nên xong Q-31 trước khi duyệt.
        Xong 2026-12-15 (nhánh `content/regions-r3-r5-review`): 5 chỗ sửa, câu hỏi cho chủ sản phẩm ở
        `docs/content-review/regions-r3-r5_2026-12-15.md`, `docs/dod/regions-r3-r5-review_2026-12-15.md`
  - [x] 10.2 `review-sheet --regions` và lệnh `content-sources release` (C-1). Test `reviewSheet.test.ts`, `cli.test.ts` với file
        mẫu. Không đồng ý C-1 thì làm tay như hiện nay. Xong 2026-12-12 (`src/release.ts`, nhánh `feat/review-sheet-regions`,
        `docs/dod/review-sheet-regions_2026-12-12.md`)
  - [ ] 10.3 Chủ sản phẩm duyệt bảng (**chờ chủ sản phẩm**); đổi `status: 'reviewed'`, nối mã màn cuối
        `released-level-ids.json`; `released.test.ts` xanh; vùng `r1`, `r2` không đổi
  - [ ] 10.4 Âm thanh vùng mới: `pnpm speech-list` → `tools/tts`, nghe duyệt (**chờ chủ sản phẩm**); bộ âm thanh phát hành mới
        (`scripts/release-audio.mjs`); đo `app:size` (**[CI]**, phần đo trên máy thật theo play-asset-delivery việc 6)
  - [ ] 10.5 Tài liệu: `docs/content-authoring.md:316` (D-3 → duyệt theo lô), `docs/feature-checklist.md`; E2E `progress.spec.ts`
        hồ sơ có tiến độ `r2` thấy `r3` mở
        Phần tài liệu xong 2026-12-16 (nhánh `docs/batch-review-wording`): `docs/content-authoring.md` mục 10 bước 4,
        `docs/game-design.md` mục 4, spec `content-sources` ghi duyệt theo lô; `feature-checklist.md` đã đúng. Còn E2E, sau 10.3

## P2-B — Khuôn trò mới (sau P2-A việc 2.4; mỗi trò một nhánh `feat/game-<kind>`)

- [x] 11. Khung chung — **[dev]**, sau việc 0 (B-1): `gamesFor` lọc trò chưa có nội dung (B-4); bảng `need` của
      `validateRegions` nhận trò mới; mẫu `reviewSheet` có cột theo loại nội dung. Test `games.test.ts`, `validate.test.ts`.
      Xong 2026-12-12 (`docs/dod/game-framework_2026-12-12.md`): `freePlayHasContent` (`regions.ts`) cho `gamesFor`; bảng
      `LEVEL_CONTENT` + `levelHasContent` (`validate.ts`); `LEVEL_REVIEW_ROWS`, `REVIEW_KINDS`, `REVIEW_TABLES`
      (`reviewSheet.ts`). Test ở `shared.test.ts` (chỗ có test `gamesFor`), `regions.test.ts`, `validate-mvp.test.ts`,
      `reviewSheet.test.ts`. Chưa khai báo trước `GameKind` của trò P2-B: mỗi trò tự thêm ở PR của nó (việc 12, 14)
- [x] 12. Trò không cần nội dung mới (P2-Q12), làm lần lượt hoặc song song từng PR — **[dev]**
  - [x] 12.1 I2 Đèn Nhị Phân `binary`. Test luật (số trong khoảng theo tuổi, Đèn Pin), màn. Xong 2026-12-12 (nhánh
        `feat/game-binary`, `apps/game/src/games/binary/`, `docs/dod/game-binary_2026-12-12.md`); vào từ Chơi tự do đảo IT, chưa
        có màn vùng
  - [x] 12.2 G7 Đúng / Sai `truefalse`: vuốt + hai nút. Test luật (tỉ lệ đúng / sai, không lặp), vuốt bằng Pointer Events.
        Xong 2026-12-12 (`docs/dod/game-truefalse_2026-12-12.md`): chơi được ở Chơi tự do (trò từ vựng, `ITEM_GAMES`); chưa
        vào màn vùng (việc 11 / P2-Q23)
  - [x] 12.3 G8 Điền Chỗ Trống `blank` (en, ja). Test luật (khối đúng có trong lựa chọn, nhiễu không trùng)
        Xong 2026-12-12 (PR #63, `docs/dod/game-blank_2026-12-12.md`): chọn khối bằng chạm; chưa có màn vùng nên chưa hiện ở
        Chơi tự do (B-4), chưa có E2E
- [ ] 13. Nhóm chủ đề `topic` (P2-Q13) — **[dev]** + **chờ chủ sản phẩm**: `LearnItem.topic`, `TOPICS`, kiểm mã trong
      `validate.ts`; AI gắn cho từ của vùng đã duyệt và lô P2-C; cột trong bảng duyệt; chủ sản phẩm duyệt. Test validate
      Phần dev xong 2026-12-13 (`docs/dod/topic-groups_2026-12-13.md`): 23 mã `TOPICS`, 278 từ vùng 1–5 đã gắn (AI nháp),
      cột Chủ đề ở bảng duyệt, test `validate-topic.test.ts`. Còn: chủ sản phẩm duyệt nhóm (**chờ chủ sản phẩm**)
  - [x] 13.1 E1 Thư Viện Bay `library` (sau 13). Test luật + màn
        Xong 2026-12-13 (`docs/dod/game-library_2026-12-13.md`): chơi được ở Chơi tự do đảo tiếng Anh (trò từ vựng, `ITEM_GAMES`,
        cần từ của ít nhất 2 nhóm); chưa vào màn vùng (P2-Q23)
  - [x] 13.2 I5 Dọn Kho `sort` (sau 13). Test luật + kéo-thả. Xong 2026-12-13 (`docs/dod/game-sort_2026-12-13.md`): chơi được
        ở Chơi tự do đảo IT (trò từ vựng, `ITEM_GAMES`, cần từ của ≥ 2 nhóm); chưa vào màn vùng (P2-Q23)
- [ ] 14. Trò cần loại nội dung mới (sau 11) — **[dev]** + **chờ chủ sản phẩm** (duyệt nội dung từng trò)
  - [x] 14.1 J2 Tiệm Bánh `bakery` + `data/bakery/ja.json` (P2-Q15); câu khách vào danh sách âm thanh. Phần dev xong
        2026-12-13 (`docs/dod/game-bakery_2026-12-13.md`): `games/bakery/` (`BakeryGame.ts`, `BakeryView.vue`),
        `BAKERY_CONFIG`; `BakeryFile`, `src/bakery.ts` (`bakeryShop`, `bakerySpeech`, `validateBakeryFile`,
        `validateBakeryLevels`), thực đơn `data/bakery/ja.json` AI soạn (`draft`, 6 món × 9 số đếm); bảng duyệt loại
        `tiệm bánh`; `release` chặn lô có màn Tiệm Bánh khi thực đơn còn `draft`. **Còn chờ chủ sản phẩm**: duyệt thực đơn +
        nghe câu khách, thẻ とお, chọn vùng đặt màn (14.8)
  - [x] 14.2 I4 Phòng Lắp Máy `assemble` + `data/assembly/it.json`. Xong 2026-12-13 (`docs/dod/game-assemble_2026-12-13.md`):
        file hình máy còn `draft` chờ chủ sản phẩm duyệt; chưa có màn vùng (việc 14.8 / P2-Q23)
  - [ ] 14.3 G6 Ai Nói Gì `dialog` + `data/dialogues/<môn>.json` — **[dev] xong 2026-12-13** (`docs/dod/game-dialog_2026-12-13.md`),
        **chờ chủ sản phẩm** duyệt nội dung: luật `games/dialog/DialogGame.ts`, màn `DialogView.vue`, `DIALOG_CONFIG`; kiểu
        `Dialogue` / `DialogueFile`, `Level.dialogues`; lời thoại bản nháp `data/dialogues/en.json` (13), `ja.json` (9)
        (`status: draft`), nạp + kiểm ở `packages/content/src/dialogue.ts`; vùng đã duyệt không dùng được file `draft`
        (`validateDialogueLevels`, `release`); bảng duyệt "lời thoại"; âm thanh gom cả file `draft`. Chưa màn nào dùng nên chưa
        hiện ở Chơi tự do (B-4). Chờ chủ sản phẩm: duyệt lời thoại, đặt màn `dialog` vào vùng nào, giọng riêng nhân vật, lời
        thoại IT, số lượt / số câu đáp theo tuổi
  - [x] 14.4 I6 Gửi Thư Qua Mạng `network`: khuôn + file mẫu, nội dung chờ tầng IT sau (P2-Q17). Xong 2026-12-12
        (`docs/dod/game-network_2026-12-12.md`): `games/network/` (`NetworkGame.ts`, `NetworkView.vue`), `NETWORK_CONFIG`;
        `NetworkMap` / `NetworkFile`, `Level.network`, file mẫu `data/networks/it.json` (`draft`), `src/network.ts`
        (`levelNetwork`, `validateNetworkFile`, `validateNetworkLevels`); bảng duyệt loại `mạng`. Chưa vùng nào có màn
        `network` (chờ tầng IT sau, 14.8)
  - [x] 14.5 I3 Săn Bọ `bug`: khuôn + file mẫu Python, nội dung chờ tầng IT sau (P2-Q17). Xong 2026-12-12
        (`docs/dod/game-bug_2026-12-12.md`): luật `games/bug/BugGame.ts`, màn `BugView.vue`, `BUG_CONFIG`; kiểu `BugSnippet` /
        `BugFile`, `Level.snippets`; file mẫu `data/bugs/it.json` (`status: draft`, 5 đoạn `it-bug-sample-*`), nạp + kiểm ở
        `packages/content/src/bugs.ts`; vùng đã duyệt không dùng được file còn `draft` (`validateRegions`, `release`); bảng
        duyệt "đoạn code". Chưa màn nào dùng nên chưa hiện ở Chơi tự do (B-4). Chờ chủ sản phẩm: nhóm tuổi chơi, số đoạn mỗi
        lượt, Đèn Pin, giới hạn 32 ký tự / dòng, cột bảng duyệt, có thêm dòng sửa đúng, cách mở trò khi chưa có tầng IT sau
  - [x] 14.6 E3 Truyện `story` + `data/stories/en.json` (P2-Q14), kiểm từ đã học theo vùng. Phần dev xong 2026-12-13
        (`docs/dod/game-story_2026-12-13.md`): luật `games/story/StoryGame.ts`, màn `StoryView.vue`, `STORY_CONFIG`; kiểu
        `Story` / `StoryNode` / `StoryChoice` / `StoryFile`, `Level.story`; 3 truyện nháp `data/stories/en.json` (`status: draft`,
        vùng `en-r3`…`en-r5`), nạp + kiểm ở `packages/content/src/stories.ts` (kiểm "chỉ dùng từ đã học tới vùng" + danh sách
        `STORY_FREE_WORDS` đề xuất); file `draft` chỉ hiện ở bản xem trước, vùng đã duyệt không dùng được (`validateStoryLevels`);
        bảng duyệt truyện theo vùng (`REGION_REVIEW_ROWS`); câu truyện vào danh sách âm thanh. **Chờ chủ sản phẩm:** duyệt nội
        dung 3 truyện; cách đặt truyện vào vùng (chưa vùng nào có màn `story`); các điểm đề xuất ở báo cáo DoD
  - [x] 14.7 J3 Ghép Bộ Kanji `kanji` + `data/kanji-parts/ja.json` (P2-Q16)
        Xong 2026-12-13 (`docs/dod/game-kanji_2026-12-13.md`): trò + bảng ghép 21 chữ `draft`; chờ chủ sản phẩm duyệt bảng,
        chưa vào màn vùng (14.8 / P2-Q23)
  - Mỗi trò: kiểu + kiểm trong `validate.ts` (test lỗi bằng file mẫu nhỏ), luật + test `seededRng`, màn + test lời đọc / `finish`,
    tên trong `gameNamesVi`, `gameAllowed`, cấu hình tuổi, âm thanh mới (`collectSpeech`)
  - [x] 14.8 `build-tiers` xoay trò mới cho vùng draft, tối đa 1 trò mới / vùng (P2-Q23). Test `buildTiers.test.ts`: vùng
        `reviewed` không đổi byte. Xong code 2026-12-13 (`NEW_GAMES`, `withNewGame`, `--dry-run`; nhánh `feat/tiers-new-games`,
        `docs/dod/tiers-new-games_2026-12-13.md`). Trò trong bảng: `truefalse`; trò cần nội dung riêng thêm khi công cụ soạn
        được. **Chưa chạy lên dữ liệu thật** (sẽ đổi cả `r3…r5` đang duyệt ở 10.1): chờ chủ sản phẩm
- [ ] 15. Màn trùm (P2-Q18…P2-Q20) — **[dev]**, sau 12–14 (cần đủ trò), sau P2-C 10.3 (không đổi vùng đang duyệt), sau việc 0 (B-2,
      B-3)
  - [x] 15.1 `validate.ts`: 7 màn khi màn 7 là trùm; bỏ lỗi "không có màn trùm"; trùm không vào luật khác trò. Test
        (2026-12-13: `GameKind` thêm `boss`, `gameNamesVi.boss`; trùm không bắt buộc, vùng 6 màn không đổi; chưa có trong
        registry tới 15.3; `docs/dod/boss-validate_2026-12-13.md`)
  - [x] 15.2 `unlock.ts`: trùm không tính "vùng xong", không là cổng, `nextLevelId` theo B-3. Test: mọi test `unlock.test.ts` cũ
        không đổi; gói mẫu có `en-r1` xong vẫn `done`, `en-r2` vẫn mở. Xong 2026-12-13: `isBossLevel`, `LevelStateInfo.boss`;
        `levelAfter` ("Màn tiếp") cũng bỏ qua trùm; `docs/dod/boss-unlock_2026-12-13.md`
  - [x] 15.3 `games/boss/BossGame.ts` + `BossView.vue`: kế hoạch đợt theo tuổi, 3 Đèn Pin từ kho chung, thua chơi lại. Test
        (2026-12-13: `boss` vào `registry.ts` (16 trò), không ở Chơi tự do; trò làm đợt nhận prop `wave` (`games/wave.ts`):
        match, star, listen, memory, sentence, truefalse, blank; Mưa Chữ nhận `wave.seconds`, phát `lose`; giới hạn Đèn Pin của
        trận là `hintLimit` trong `hints.ts` (thay cho `BossGame.hintsLeft` ở design §5.2); số đợt / lượt / giây là đề xuất;
        `docs/dod/boss-game_2026-12-13.md`)
  - [ ] 15.4 Dữ liệu: thêm `<vùng>-l7` cho mọi vùng đã duyệt, nối mã cuối `released-level-ids.json` (**chờ chủ sản phẩm** chơi
        thử); nút trùm trên bản đồ (sau ui-redesign việc 7)
  - [x] 15.5 Cảnh kết đảo `IslandEndView.vue` (P2-Q20), câu thoại + âm thanh. Test — luật `progress/islandEnd.ts`
        (`ISLAND_END_REGION` vùng 5, `islandEndDue(levelId, gói trước khi ghi)`, "đã xem" = `levels[<vùng 5>-l7]`, không đổi gói),
        màn `islandEnd` của `App.vue` (`openIslandEnd`), 7 câu `phrases.islandEnd*` (bản nháp, kịch bản 12.2 P2-E1).
        Nối vào kết quả màn trùm (2026-12-15): `complete` của `App.vue` tính `islandEndDue` trên gói trước khi ghi; rời màn trò
        bằng "Về đảo", "Màn tiếp" hay Back thì mở cảnh ("Màn tiếp" không vào màn sau), "Chơi lại" giữ cảnh chờ, hộp nhắc
        Safari hiện sau cảnh. Test `App.test.ts`; chưa có E2E vì dữ liệu thật chưa có `-l7` (15.4, 15.6);
        `docs/dod/island-end-wire_2026-12-15.md`
  - [ ] 15.6 E2E `boss.spec.ts`: thắng, thua chơi lại, hồ sơ có tiến độ cũ không bị khoá; `offline.spec.ts`
- [ ] 17. Tài liệu + DoD nhóm P2-B: design §13, `docs/feature-checklist.md` (dòng G6–G8, E1, E3, J2, J3, I2–I6, màn trùm),
      `docs/content-authoring.md`; `docs/dod/phase-2-games_<ngày>.md`
  - Ghi chú việc 17 (2026-12-15, nhánh `docs/phase2-games-dod`): phần tài liệu đã làm. Design §4.5 (trò mới), §5.5 (màn trùm):
    đã làm, lệch so với thiết kế; §13 phần P2-B. `docs/feature-checklist.md` dòng G6–G8, E1, E3, J2, J3, I2–I6, màn trùm, cảnh
    kết đảo, nhóm chủ đề (mỗi dòng trỏ tới báo cáo DoD). `docs/content-authoring.md` mục 6, 10. `docs/ai/` đã khớp code, không
    sửa. Báo cáo nhóm `docs/dod/phase-2-games_2026-12-15.md`. Đánh dấu việc 12 (12.1–12.3 đã xong). Chưa đánh dấu việc 17 vì nhóm
    chưa đạt DoD: 13 và 14.1–14.7 còn chờ chủ sản phẩm duyệt nội dung; 14.8 chưa chạy lên dữ liệu thật; 15.4 (dữ liệu `-l7`)
    và 15.6 (E2E màn trùm) chờ chủ sản phẩm; phần nối của 15.5 đã merge (PR #102); chưa trò mới nào có màn vùng. Xong các việc đó
    thì sửa các dòng trên và báo cáo nhóm rồi đánh dấu

## P2-E — Góc phụ huynh (sau P2-B; cần ui-redesign việc 6; phần tài khoản chờ Q-5)

- [x] 18. Góc phụ huynh — **[dev]**
  - [x] 18.1 `progress/report.ts` `parentReport` (design §8.2). Test `report.test.ts` với gói mẫu (phút 7 / 30 ngày, chuỗi,
        `srsSummary`, sao mỗi đảo, bài gõ, Hạt)
  - [x] 18.2 `playTime.ts` nhận giới hạn của hồ sơ (P2-Q31), dùng `settings.playLimit` / `playExtra` của việc 1.2. Test
        `playTime.test.ts` bảng nhóm × giá trị; mặc định không đổi
  - [x] 18.3 `switchNeedsGate` + cổng ở `ProfilePickerView.vue:39, 44` (P2-Q33). Test `ProfilePickerView.test.ts`
  - [x] 18.4 `AppScreen` + `'parent'`, `views/ParentCornerView.vue` bốn thẻ, nút trong lớp sau cổng (UI-8). Test màn, không quảng
        cáo (`ads-off`)
  - [x] 18.5 E2E `parent.spec.ts`: vào qua cổng, đặt giới hạn 10 phút cho Mầm (đồng hồ giả), hết giờ ra cổng; Mầm đổi sang hồ
        sơ Cây phải qua cổng; Mầm ↔ Hạt không
  - [x] 18.6 Tài liệu + DoD: `docs/feature-checklist.md`, `docs/game-design.md` mục 4, 9; `docs/dod/phase-2-parent_<ngày>.md`

## P2-D — Nhà của Tomo (sau P2-E và màn trùm 15; hình chờ hoạ sĩ)

- [ ] 19. Nhà của Tomo — **[dev]**, sau việc 0 (D-1), 1, 15
  - [x] 19.1 `data/decor.json` (đồ mỗi vùng, ô, emoji tạm) + kiểm trong `validate.ts`; `progress/decor.ts` `ownedDecor`,
        `placeDecor`. Test: đồ suy từ `levels`, gộp không mất đồ, bày đồ đổi ô. Xong 2026-12-14: 7 ô, 45 đồ
        `<vùng>-<nguồn>` cho `*-r1…r5` (emoji bản nháp chờ duyệt), `validateDecor`; thêm `placedDecor`, `grantBonusDecor`
        (D-1: việc 19.2 gọi cho Mầm khi xong vùng), `regionDecor`. Không nâng `schema` (gói 4 đã có `decor`, việc 1), máy
        chủ không đổi (`docs/dod/tomo-house-data_2026-12-13.md`)
  - [x] 19.2 `views/TomoHouseView.vue` + nút trang chủ (ẩn với Hạt); màn nhận đồ cuối vùng. Test màn, vùng chạm theo tuổi.
        Xong 2026-12-14: màn `house` (7 ô, dải đồ, "Cất đi", Mầm chỉ hình + giọng, nền quảng cáo `home`), màn `decorReward`
        `views/DecorRewardView.vue` (so `ownedDecor` trước / sau lượt; Mầm nhận luôn đồ thưởng, D-1; mời màn trùm; nền
        `region-reward`, chỗ đặt lời mời 19.3), `placeActiveDecor` / `grantActiveBonusDecor`, `regionBonusDue`, 13 SVG Twemoji,
        14 câu `phrases.house*` / `decorReward*` (bản nháp). Đề xuất chờ chốt: Mầm nhận bù đồ thưởng khi mở Nhà
        (`docs/dod/tomo-house-view_2026-12-14.md`)
  - [x] 19.3 Nhân đôi: `ads/rewards.ts` cộng `decor.bonus`; người đã mua nhận ngay. Test `rewards.test.ts`; sau ui-redesign việc 8
        Xong 2026-12-15: `rewards.grant(kind, id, target)` nhánh `doubleDecor` (mã vùng = `matchId` của lời mời, thiếu thì lỗi)
        → `grantActiveRegionBonus`; `RewardOffer` thêm `doubleDecor` (3 câu bản nháp); `DecorRewardView` mời sau khi đọc xong
        (prop `bonusOffer`, sự kiện `doubled`), `App.vue` `decorBonusOffer` (vùng vừa xong, không mời trẻ nhỏ). Đề xuất chờ
        chốt P2-D2 (game-design 12.2): chỉ mời một lần ngay sau khi xong vùng, không trần riêng, bản không có quảng cáo có
        thưởng thì Chồi / Cây không có đồ thưởng (`docs/dod/tomo-house-double_2026-12-15.md`)
  - [ ] 19.4 Hình hoạ sĩ thay emoji (**chờ chủ sản phẩm**: thuê hoạ sĩ, UI-2), ghi nguồn trong màn Nguồn dữ liệu
  - [x] 19.5 E2E `house.spec.ts`: xong vùng nhận đồ, bày, tải lại còn; `offline.spec.ts`. Xong 2026-12-15: ghi sẵn 5 màn
        thường của `en-r1` (`editSavedDocs`), chơi màn 1 → "Nhận đồ mới" → màn nhận đồ → "Bày ngay" → bày, tải lại còn, "Cất
        đi"; "Để sau" về đảo; đồ khoá + lời Tomo; nút trang chủ ẩn với Hạt, có với Mầm / Chồi / Cây; mất mạng: Nhà mở được, hình
        mọi món đồ của vùng đang chơi trong precache (`docs/dod/house-e2e_2026-12-15.md`)
  - [ ] 19.6 Tài liệu + DoD: `docs/ads.md` (nhân đôi), `docs/feature-checklist.md`; `docs/dod/phase-2-house_<ngày>.md`
        Làm 2026-12-16 (chưa đánh dấu xong): `docs/ads.md` mục 4 viết lại phần nhân đôi theo code, có `file:dòng`, ghi chỗ lệch
        với design §7.3 (bản build không bật quảng cáo thì người đã mua cũng không nhận được đồ thưởng); dòng Nhà của Tomo ở
        `docs/feature-checklist.md` sang ⚠️; sửa lời đồ chưa có ở `docs/ai/00-overview.md`; báo cáo nhóm
        `docs/dod/phase-2-house_2026-12-16.md`. Giữ `[ ]` vì báo cáo nhóm còn dòng Chưa đạt và phải sửa lại sau 19.4 (hình hoạ
        sĩ) và sau khi chủ sản phẩm chốt P2-D2 (`docs/game-design.md` 12.2 mục 14)

## P2-F — Bản iOS (song song khi có tài khoản Apple và Android đã lên Google Play; chờ Q-5 trước khi nộp)

- [ ] 20. iOS
  - [ ] 20.1 Tài khoản Apple Developer cùng loại với Google Play, Small Business Program, chứng chỉ ký, App ID
        `com.trungthong.tomo` (P2-Q39). **chờ chủ sản phẩm**. Làm ngay được
  - [ ] 20.2 `@capacitor/ios`, `apps/game/ios/`, lệnh `build:ios` (design §9.1), khoá dọc, vùng an toàn. Sau X-1. **[mac]**
  - [ ] 20.3 `ios.yml` trên máy macOS: build, ký, xuất `.ipa` (P2-Q37), action ghim SHA; chạy tay / theo tag. **[CI]**
  - [ ] 20.4 "Đăng nhập với Apple": `account/appleNative.ts`, `POST /auth/apple` kiểm token bằng `node:crypto`, migration
        `auth_identities.provider` + `'apple'`. Test unit + `auth-apple.e2e.test.ts` (token sai / hết hạn, log không lộ token).
        Phần máy chủ **[dev]**, phần app **[mac]**
    - [x] Phần máy chủ (2026-12-15): `auth/apple.verifier.ts`, `POST /auth/apple`, migration `0002_apple_sign_in`, biến
          `APPLE_CLIENT_IDS`; test `apple.verifier.test.ts` + `auth-apple.e2e.test.ts`; điểm đề xuất F-2…F-5 (design §12);
          `docs/dod/apple-signin-server_2026-12-15.md`
    - [ ] Phần app `account/appleNative.ts` (nút chỉ trên iOS, gửi `client: 'android'` như mọi bản app gốc). **[mac]** chờ máy Mac
  - [ ] 20.5 Mua qua App Store: `billing/appStore.ts`, `POST /billing/apple/verify`, `POST /billing/apple/notifications`,
        migration `store_purchases.store` / `entitlement_grants.source` + `'app_store'`, `FakeAppStore`. Test
        `billing-apple.e2e.test.ts` (xác minh, chống trùng, hoàn tiền thu hồi); `pnpm store:check` bản iOS. Sau X-1, F-1.
        Phần máy chủ **[dev]**
    - [x] Phần máy chủ (2026-12-15): `billing/app-store.client.ts`, `app-store.service.ts`, hai endpoint, migration
          `0003_app_store`, `FakeAppStore`, `billing-apple.e2e.test.ts`, `pnpm store:check --ios` (design §9.4 "Đã làm")
    - [ ] Phần app **[mac]**: `apps/game/src/billing/appStore.ts`, nút "Khôi phục giao dịch", thử plugin (`appAccountToken`)
          trên máy Mac; `store:check --ios` trên thư mục `ios/App/App/public` sau `build:ios`
  - [ ] 20.6 Thử máy thật: TestFlight trên iPhone + iPad; chế độ máy bay từ lần mở đầu vẫn có tiếng (P2-Q38); mua sandbox,
        khôi phục giao dịch, hoàn tiền thử; đo dung lượng. **[máy thật]**
  - [ ] 20.7 Khai báo App Store: tuổi, quyền riêng tư (chờ Q-5), không Kids Category (P2-Q34); nộp duyệt. **chờ chủ sản phẩm**
  - [ ] 20.8 Tài liệu + DoD: `docs/mobile-app.md` (iOS), `docs/deploy.md` (biến môi trường Apple), `AGENTS.md` mục 4
        (`build:ios`), `docs/feature-checklist.md`; `docs/dod/phase-2-ios_<ngày>.md`

## Kết thúc giai đoạn

- [ ] 21. Rà chung: `docs/game-design.md` mục 11, 12; `docs/feature-checklist.md` hết dòng "⏳ giai đoạn 2" trừ trò bị chặn bởi
      Q-7, Q-13, Q-30; đánh dấu `- [x]` trong file này; mở PR vào `main` khi người dùng bảo
