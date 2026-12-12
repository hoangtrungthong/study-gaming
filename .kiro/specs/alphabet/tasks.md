# Kế hoạch triển khai — Bảng chữ cái tiếng Anh và nhóm tuổi Hạt (alphabet)

Nhánh `feat/alphabet` từ `main` mới nhất. Thứ tự theo phụ thuộc: hỏi chờ chốt → mô hình nội dung → nhóm tuổi, nâng gói,
máy chủ → dữ liệu chữ cái + nét → ba trò → điều hướng của Hạt → giọng đọc → E2E → tài liệu → DoD.

Mỗi việc kèm test; file code bị đổi đạt 100% dòng (`pnpm -r test:coverage` rồi `pnpm coverage:changed`). E2E chạy khổ
điện thoại (390 × 844) và máy tính (1280 × 800). Không thêm thư viện. Lint, format, typecheck, build, test sạch, không
cảnh báo. AB-Q1…AB-Q15 đã chốt (a) hết ngày 2026-12-10.

- [x] 0. Hỏi chủ sản phẩm AB-Q1…AB-Q15 (`requirements.md`, mục "Chờ chốt"); ghi câu trả lời vào `docs/game-design.md`
      mục 12.1 (chưa chốt thì 12.2), chuyển điểm đã chốt sang "Quyết định đã thống nhất" của spec, sửa design các mục
      ghi "đề xuất" nếu chủ sản phẩm chọn khác. Chặn: 1.3 (AB-Q2…Q4), 2 (AB-Q10, Q12, Q14), 3 (AB-Q8, Q11, Q15), 4
      (AB-Q2, Q4, Q5, Q7), 5 (AB-Q1, Q5, Q6, Q9, Q13), 6 (AB-Q7, Q15).
- [x] 1. Mô hình nội dung (`packages/content`)
  - [x] 1.1 `types.ts`: `GameKind` thêm `trace` / `find` / `picture`, `Level.letters`, `TraceChar`, `AlphabetLetter`,
        `AlphabetFile`; `KanaStrokes` dựa trên `TraceChar`; `gameNamesVi` + 3 tên; `gameAllowed` 3 trò chỉ `en`. Test:
        `pnpm typecheck`, test khớp `gameNamesVi` ↔ `registry` (giữ), `gameAllowed` từng môn
  - [x] 1.2 `validate.ts`: `validateAlphabet` (design §4.5), `validateRegions` báo lỗi khi màn vùng dùng trò chữ cái;
        `validateRegionShape` / `gameOrderErrors` không đổi. Test từng lỗi bằng file mẫu nhỏ. Xong 2026-12-10 (PR
        `feat/alphabet-content`; `validateLetterStrokes` ở việc 3.1; registry chưa có 3 trò tới việc 4.5)
  - [x] 1.3 `alphabet.ts`: nạp `data/alphabet/en.json` (khung rỗng, `status: draft`), `letterById`, `alphabetLevels`,
        `findPlayableLevel` tìm cả màn chữ cái (bỏ khi `draft`, trừ xem trước); `released.test.ts` tính màn chữ cái khi
        `reviewed`. Test: file `draft` không hiện, không phát hành; bản xem trước thấy
  - [x] 1.4 `progress/alphabet.ts`: `alphabetStates`, `nextAlphabetLevel`, `islandNext` (theo AB-Q9). Test: chuỗi mở;
        gói có `en-r1-l1…l3` xong vẫn "Chơi tiếp" vào màn từ; **mọi test `unlock.test.ts` cũ chạy lại không đổi**; gói
        mẫu có `en-r1` xong hết vẫn `done`, `en-r2` vẫn mở
- [x] 2. Nhóm tuổi Hạt + nâng gói + máy chủ
  - [x] 2.1 `ages.ts`: `AGE_GROUPS`, `isLittle`; `AgeGroup` thêm `hat`; bỏ hai danh sách viết tay (`settings.ts:21`,
        `migrate.ts:23`). Test `ages.test.ts`
  - [x] 2.2 `progress/types.ts` + `migrate.ts` + `merge.ts` + `record.ts`: `PROGRESS_SCHEMA = 3`, `schemaOf` (theo
        AB-Q12), đọc gói 1 / 2 / 3, `readProfile` nhận `hat`, mọi chỗ trả gói mới gán `schemaOf`. Test: bảng design §12
        dòng "Gói" (giao hoán / kết hợp / chạy lại với gói Hạt, đổi Hạt ↔ Mầm, gói 4 `'newer'`, id `en-letter-*` không
        tạo thẻ ôn)
  - [x] 2.3 `apps/game`: mọi chỗ ở bảng design §2.2 (`ageOptions`, `phrases.profileAgeHat`, `DEFAULT_RATE`, 9 bảng
        `ageConfig`, `WRITE_ROUNDS`, `REVIEW_*`, `PLAY_LIMIT_MINUTES` theo AB-Q10, `ads/rules.ts:122`,
        `AccountView.vue:34-37`, các `=== 'mam'` → `isLittle`). Test `littleAges.test.ts` (bảng mọi luật × 4 nhóm), sửa
        test hiện có nếu chỉ liệt kê 3 nhóm (không xoá test); `ProfileFormView.test` chọn Hạt không cần cổng;
        `SettingsView` đổi sang Hạt qua cổng
  - [x] 2.4 `repo.ts` / `store.ts`: gói Hạt lưu / đọc SQLite; gói `schema: 3` trong SQLite của máy mới đọc được; nhận từ
        máy chủ. Test bằng `memoryDb()`
  - [x] 2.5 Máy chủ: không đổi code; `apps/server/test/sync.e2e.test.ts` thêm ca design §3.4 (`pnpm test:api`). Ghi vào
        `.kiro/specs/mvp-accounts/design.md` và `docs/deploy.md`: lên máy chủ trước app. Xong 2026-12-10 (PR
        `feat/alphabet-age-group`; test máy chủ cần PostgreSQL, chạy ở CI)
- [x] 3. Dữ liệu chữ cái và nét (sau việc 0, 1)
  - [x] 3.1 Nét: tách phần đọc SVG chung khỏi `kanjivg.ts`; `letterStrokes.ts` + `scripts/build-letter-strokes.ts` +
        lệnh `pnpm letter-strokes`; `validateLetterStrokes` (đủ 52 hình, điểm trong khung, nét chấm chỉ ở `i` / `j`).
        Test với 2–3 SVG mẫu trong `fixtures/`; `pnpm kana-strokes` sinh lại `kana-strokes.json` không đổi byte
  - [x] 3.2 `strokeMatch.ts`: nét chấm (`DOT_MAX`, design §6.3). Test chạm đúng / lệch; mọi nét kana dài hơn `DOT_MAX`
  - [x] 3.3 Vẽ 52 SVG ở `packages/content/art/letters/` theo AB-Q11; sinh `data/letter-strokes.json`; kiểm bằng
        `VITE_SHOW_DRAFTS=1 pnpm dev` (tô thử từng chữ). Xong 2026-12-10 (nhánh `feat/alphabet-strokes`; ảnh 52 hình tự
        kiểm; tô thử trong trò khi có Tô Chữ ở việc 4)
  - [x] 3.4 Soạn `data/alphabet/en.json`: 26 chữ, từ ví dụ theo AB-Q8, màn theo AB-Q2…Q4 (`status: draft`). Test
        `validateAlphabet` trên dữ liệu thật; `pnpm content-check` không lỗi mới
- [x] 4. Ba trò (`apps/game/src/games/`, sau việc 1, 3.1, 3.2)
  - [x] 4.1 `trace/TraceGame.ts` tách từ `KanaTrace`; `trace/TraceBoard.vue` tách từ `KanaView.vue`; `KanaView` dùng
        lại. Test: `KanaTrace.test.ts`, `KanaView.test.ts` giữ nguyên và xanh; `TraceGame.test.ts` (hình hoa → thường,
        nét chấm)
  - [x] 4.2 Tô Chữ `trace/TraceView.vue` + `TRACE_CONFIG`; đọc chữ khi xong (§9.2); `finish` với id `en-letter-*`. Test
        `TraceView.test.ts` (lời đọc theo thứ tự, sai → nhắc, sai 2 lần → nét mẫu nháy theo AB-Q5, `finish`)
  - [x] 4.3 Tìm Chữ `find/FindGame.ts` + `FindView.vue` + `FIND_CONFIG` (số lựa chọn AB-Q2, hoa / thường AB-Q4). Test
        luật với `seededRng` (lựa chọn có chữ đúng, không trùng, chữ nhiễu đã học, sai 2 lần → reveal, sao) và màn
        ("Nghe lại", ✓ / ✗)
  - [x] 4.4 Chữ và Hình `picture/PictureGame.ts` + `PictureView.vue` + `PICTURE_CONFIG`. Test như 4.3
  - [x] 4.5 `registry.ts` 3 dòng; `gamesFor` bỏ 3 trò chữ cái khỏi Chơi tự do. Test `games.test.ts`
  - Ghi chú việc 4 (xong 2026-12-10, nhánh `feat/alphabet-games`): Tìm Chữ và Chữ và Hình dùng chung luật
    `find/LetterChoiceGame.ts` và màn `find/LetterChoiceView.vue` (`FindView` / `PictureView` là vỏ mỏng); `letterSegments`,
    `letterIntroSegments` và câu `traceIntro`, `traceWrong`, `traceLower`, `findIntro`, `pictureIntro` của việc 6.1 làm
    trước vì ba trò cần (test thứ tự đoạn ở `alphabet.test.ts`); gom vào danh sách âm thanh vẫn ở việc 6.2. E2E ba trò ở
    việc 7 (chưa có lối vào trước góc chữ cái việc 5)
- [x] 5. Điều hướng của Hạt (sau việc 2, 4)
  - [x] 5.1 `AppScreen` + `'abc'`, `AD_SCREEN.abc`, `homeScreen()`, `firstScreen` cho Hạt, Back Android. Test `App.test`
        / `backButton.test`. Thay `homeScreen()` bằng một watcher `[screen, hatCorner]` trong `App.vue` (mọi lệnh gán
        `screen` đều đi qua); góc chữ cái chỉ bật khi màn chữ cái đã hiện (file duyệt hoặc bản xem trước)
  - [x] 5.2 `views/AlphabetHomeView.vue` theo AB-Q1: nút "Chơi" → `nextAlphabetLevel`, dải 26 chữ, đọc tên nút
        (`readLabel`), hết màn theo AB-Q6. Test `AlphabetHomeView.test.ts`
  - [x] 5.3 Hạt không vào Home / Island / Chơi tự do / ôn / nhiệm vụ / chuỗi (AB-Q5); mã màn khác với hồ sơ Hạt về
        `'abc'`; bảng kết quả "Màn tiếp" / "Về" cho Hạt, không `RewardOffer`. Test
  - [x] 5.4 Cài đặt của Hạt theo AB-Q13 (cổng cả màn hoặc lớp bé UI-8). Test
  - [x] 5.5 Bản đồ của nhóm khác theo AB-Q9 (a) (nhóm "ABC" đầu `en-r1` cho Mầm, `islandNext`, tổng sao
        `HomeView.vue:30-39`). Test `IslandView.test`, `HomeView.test`. Xong 2026-12-12 (nhánh `feat/alphabet-mam-map`):
        `mapAlphabetStates` / `mapAlphabetLevelIds` (`progress/alphabet.ts`, chỉ Mầm, rỗng khi file chưa hiện);
        `islandAbc` / `islandHere` (`apps/game/src/progress/map.ts`); `buildPath(tiers, next, abc)` dựng khúc "Chữ cái ·
        ABC" ngay trước khúc `en-r1`, số màn đếm riêng; "Bạn ở đây" theo `islandNext`; trang chủ cộng sao màn chữ cái cho
        Mầm. E2E Mầm trong `alphabet.spec.ts` (bản xem trước). Nhiệm vụ hôm nay (`makeMission`) không đổi
- [ ] 6. Giọng đọc (sau việc 3.4, 5)
  - [x] 6.1 `phrases.ts` câu mới (design §9.1) theo AB-Q7; `letterSegments`, `letterIntroSegments`. Test thứ tự đoạn, có
        / không `phoneme`, tắt tiếng Việt thì bỏ dòng dịch. Xong 2026-12-10: `letterNameSegment` / `letterSegments` /
        `letterIntroSegments` / `IS_FOR` / `FIND` chuyển từ `alphabet.ts` sang `speech.ts` (đúng design §1, tránh vòng import);
        test `speech-alphabet.test.ts`
  - [x] 6.2 `SpeechSegment.say`; `collectSpeech` gom chữ cái (design §9.4); `export-speech-list` ghi `say` theo giọng;
        `tools/tts/generate.py` dùng `say`. Test `speech-alphabet.test.ts`, `python -m unittest`. Xong 2026-12-10: `say` là
        `SpokenAs` (`{ uk?, us? }`, theo giọng như `AlphabetLetter.say`) thay vì một chuỗi; `generate.py` đưa `say[accent]`
        cho bộ đọc, tên file thêm chữ đọc thay khi khác `text` (sửa `say` thì tạo lại, đoạn khác giữ tên); `pnpm speech-list`
        11.521 đoạn
  - [ ] 6.3 `pnpm speech-list` → `cd tools/tts && python generate.py` (UK + US); chủ sản phẩm nghe duyệt theo AB-Q15,
        ghi `say` cho chữ sai, tạo lại. Bộ âm thanh phát hành (`scripts/release-audio.mjs`) có clip mới; ghi bước vào
        `docs/audio.md`
- [x] 7. E2E (khổ máy tính + điện thoại)
  - [x] 7.1 `apps/game/e2e/alphabet.spec.ts`: tạo hồ sơ Hạt (không cổng) → góc chữ cái → Tô Chữ (nút ẩn "Tô giúp nét" +
        một nét bằng chuột) → Tìm Chữ (sai một lần rồi đúng) → Chữ và Hình → sao, "Màn tiếp"; không có phần tử quảng
        cáo; đổi nhóm ở Cài đặt qua cổng; ảnh `shot()`
  - [x] 7.2 Hồ sơ Mầm có sẵn tiến độ `en-r1` (nạp gói mẫu): không mất sao, `en-r1-l1` vẫn mở, "Chơi tiếp" như cũ; nhóm
        ABC theo AB-Q9
  - [x] 7.3 `offline.spec.ts`: hồ sơ Hạt tắt mạng chơi đủ ba trò, tải lại giữ sao; `ads-off.spec.ts` chạy cả Hạt;
        `helpers.ts` `profile-age-hat`
  - Ghi chú việc 7 (xong 2026-12-10): file chữ cái còn `draft` nên `alphabet.spec.ts` chạy ở bản xem trước (`DRAFTS_SPEC`,
    cổng 4176, kho `tomo-draft-preview`); ca Hạt mất mạng nằm trong `alphabet.spec.ts` (bản thường chưa có góc chữ cái);
    `ads-off.spec.ts` đã có Hạt từ việc 2. Nhóm ABC của Mầm (AB-Q9): ca Mầm thêm ở việc 5.5 (2026-12-12). Việc 9 đổi `reviewed` thì
    chuyển spec về bản thường. `helpers.ts`: `startHatProfile`, `abcHeading`, `goOffline`, `drawStroke` (chuyển từ
    `offline.spec.ts` / `mvp-games.spec.ts`)
- [x] 8. Tài liệu (cùng commit): design §13 — `AGENTS.md` mục 2.4 + mục 4 (`pnpm letter-strokes`), `docs/game-design.md`
      mục 4, 5.4, 7.1, 12.1 / 12.2, `.kiro/specs/ui-redesign/requirements.md` (UI-11 được AB-2 sửa), `docs/ads.md` mục
      4, `docs/content-authoring.md` mục "Chữ cái", `docs/feature-checklist.md`, `docs/ai/00-overview.md`,
      `docs/ai/40-conventions.md`, `.kiro/specs/mvp-accounts/design.md`, `docs/deploy.md` (thứ tự máy chủ trước app),
      spec này (đánh dấu `- [x]`)
  - Ghi chú việc 8 (xong 2026-12-11, nhánh `docs/alphabet-docs`): PR trước đã làm `AGENTS.md` mục 4, `game-design.md`
    mục 12.1, UI-11, `ads.md` dòng Hạt, `content-authoring.md` mục 9a (file, trường, soạn SVG, `pnpm letter-strokes`),
    dòng nhóm tuổi của `feature-checklist.md`, `mvp-accounts/design.md`, `deploy.md`. PR này: `AGENTS.md` mục 2.4 theo
    code (góc chữ cái bật khi file duyệt hoặc xem trước); `game-design.md` mục 4 (bỏ "chưa có góc chữ cái"), 5.4 (E4–E6),
    7.1 (màn chữ cái đầu `en-r1`), 12.2 (AB-Q không còn chờ); `ads.md` mục 4 (màn `abc`); `content-authoring.md` mục 9a
    thêm `say` / `phoneme` / `status` và bước duyệt; `feature-checklist.md` dòng E4–E6, Đèn Pin; `docs/ai/00-overview.md`
    (luồng Hạt, màn góc chữ cái, ba trò, dữ liệu chữ cái); `docs/ai/40-conventions.md` (`TraceBoard`, `LetterChoiceView`).
    Khi làm 5.5, 6.3, 9 thì sửa lại các câu "chưa làm" / "chỉ bản xem trước" ở các file trên
- [ ] 9. Duyệt nội dung: chủ sản phẩm chơi thử bản xem trước (`VITE_SHOW_DRAFTS=1`), duyệt 26 chữ, từ ví dụ, nét, âm
      thanh; đổi `status` sang `reviewed`, nối mã màn `en-r1-abc*` vào cuối `released-level-ids.json`;
      `released.test.ts` xanh
- [ ] 10. DoD: lint, format, typecheck, test, `coverage:changed`, `test:api`, build, `ads:check`, `store:check`, E2E đều
      sạch không cảnh báo; skill `dod-report`, báo cáo `docs/dod/alphabet_<ngày>.md`; mở PR vào `main` khi người dùng
      bảo
