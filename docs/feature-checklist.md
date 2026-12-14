# Đối chiếu kịch bản game với code

Nguồn yêu cầu: [game-design.md](game-design.md). Cập nhật khi xong một tính năng (cùng commit với code).

Trạng thái: ✅ đã làm · ⚠️ làm một phần · ⏳ chưa làm (ghi giai đoạn dự kiến theo mục 11 của kịch bản).

## Trò chơi (kịch bản mục 5)

| Mã | Trò | Trạng thái | Nơi triển khai |
|---|---|---|---|
| G1 | Ghép Đôi | ✅ | `apps/game/src/games/match/` (`MatchGame.ts`, `MatchView.vue`) |
| G2 | Hứng Sao | ✅ | `apps/game/src/games/star/` (`StarGame.ts`, `StarView.vue`, `StarScene.ts`) |
| G3 | Xếp Câu | ✅ | `apps/game/src/games/sentence/` (`SentenceGame.ts`, `SentenceView.vue`, kéo-thả `games/drag.ts`) |
| G4 | Nghe Chọn | ✅ | `apps/game/src/games/listen/` (`ListenGame.ts`, `ListenView.vue`) |
| G5 | Lật Thẻ Nhớ | ✅ | `apps/game/src/games/memory/` (`MemoryGame.ts`, `MemoryView.vue`) |
| G6 | Ai Nói Gì (`dialog`, phase-2 việc 14.3) | ⚠️ trò + lời thoại bản nháp AI soạn (`draft`: en 13, ja 9), chưa màn nào dùng nên chưa hiện ở Chơi tự do (B-4); chờ chủ sản phẩm duyệt lời thoại, chọn chỗ đặt màn, giọng nhân vật, lời thoại IT | `apps/game/src/games/dialog/` (`DialogGame.ts`, `DialogView.vue`); lời thoại `packages/content/data/dialogues/{en,ja}.json`, nạp + kiểm ở `packages/content/src/dialogue.ts` (`dialogueFiles`, `levelDialogues`, `validateDialogueFile`, `validateDialogueLevels`); bảng duyệt "lời thoại" (`tools/content-sources/src/reviewSheet.ts`) |
| G7 | Đúng / Sai Siêu Tốc | ⚠️ trò chơi được ở Chơi tự do cả ba đảo; chưa có ở màn vùng: `build-tiers` đã biết xoay trò vào vùng draft (phase-2 việc 14.8, P2-Q23), chưa chạy lên dữ liệu thật vì lô `r3…r5` đang duyệt, giọng tạo sẵn cho câu hướng dẫn mới chờ việc tạo âm thanh | `apps/game/src/games/truefalse/` (`TrueFalseGame.ts`, `TrueFalseView.vue`, vuốt Pointer Events `swipe.ts` + hai nút ✓ / ✗) |
| G8 | Điền Chỗ Trống | ⚠️ có trò, chưa có màn trong dữ liệu vùng (chưa hiện ở Chơi tự do) | `apps/game/src/games/blank/` (`BlankGame.ts`, `BlankView.vue`); dùng câu Xếp Câu của màn (`level.sentences`), en và ja; chọn khối bằng chạm (không kéo); cấu hình `BLANK_CONFIG` (phase-2 việc 12.3) |
| W1 | Viết Lại Từ | ✅ (chế độ nghe viết có sẵn trong luật, chưa gắn nhóm tuổi) | `apps/game/src/games/write/` (`WriteGame.ts`, `WriteView.vue`); nối sau màn có từ mới ở `App.vue`. Mầm xong chặng QWERTY gõ bằng QWERTY trên màn (phase-2 việc 5.2, `games/keyboardMode.ts`); phụ huynh tắt được ở Cài đặt, phần sau cổng (công tắc "QWERTY cho Mầm", việc 5.3) |
| W2 | Mưa Chữ (3 chế độ: từ gốc / nghĩa / chỉ nghe) | ✅ | `apps/game/src/games/rain/` (`RainGame.ts`, `RainView.vue`, `RainScene.ts`). Mầm xong chặng QWERTY gõ bằng QWERTY trên màn, vùng mưa co theo chỗ còn lại (phase-2 việc 5.2, E2E `e2e/little-keyboard.spec.ts`); phụ huynh tắt được ở Cài đặt (việc 5.3) |
| J1 | Vẽ Kana | ✅ | `apps/game/src/games/kana/` (`KanaTrace.ts`, `strokeMatch.ts`, `KanaView.vue` dùng `trace/TraceBoard.vue`); nét `packages/content/data/kana-strokes.json` |
| J2 | Tiệm Bánh Ông Haru | ⏳ giai đoạn 2 | |
| J3 | Ghép Bộ Kanji | ⚠️ có trò, bảng ghép còn `draft` (chờ chủ sản phẩm duyệt), chưa có màn trong dữ liệu vùng (chưa hiện ở Chơi tự do) | `apps/game/src/games/kanji/` (`KanjiGame.ts`, `KanjiView.vue`); bảng ghép 21 kanji N5 `packages/content/data/kanji-parts/ja.json` (`src/kanjiParts.ts`); cấu hình `KANJI_CONFIG` (phase-2 việc 14.7) |
| E1–E2 | Thư Viện Bay, Đọc Theo Tomo | ⏳ giai đoạn 2 (E2 chấm phát âm: chờ Q-7) | |
| E3 | Truyện Nghe Chọn Nhánh (`story`, phase-2 việc 14.6) | ⚠️ trò + 3 truyện nháp (`draft`, vùng 3–5) chờ chủ sản phẩm duyệt; chưa vùng nào có màn truyện, chưa hiện ở Chơi tự do (B-4) | `apps/game/src/games/story/` (`StoryGame.ts`, `StoryView.vue`); truyện `packages/content/data/stories/en.json`, nạp + kiểm (kể cả "chỉ dùng từ đã học") ở `packages/content/src/stories.ts`; bảng duyệt truyện (`tools/content-sources/src/storyReview.ts`) |
| E4 | Tô Chữ (spec `alphabet`) | ⚠️ chỉ bản xem trước (file chữ cái `draft`) | `apps/game/src/games/trace/` (`TraceGame.ts`, `TraceView.vue`, bảng tô `TraceBoard.vue` dùng chung với Vẽ Kana); nét `packages/content/data/letter-strokes.json` (`pnpm letter-strokes`) |
| E5–E6 | Tìm Chữ, Chữ và Hình (spec `alphabet`) | ⚠️ chỉ bản xem trước (file chữ cái `draft`) | Luật chung `apps/game/src/games/find/LetterChoiceGame.ts`, màn chung `find/LetterChoiceView.vue` (`FindView.vue`, `picture/PictureView.vue` là vỏ mỏng); màn ở `packages/content/data/alphabet/en.json`, không có trong Chơi tự do (`gamesFor`) |
| I1 | Đưa Bit Về Nhà (khối lệnh) | ✅ | `apps/game/src/games/maze/` (`MazeGame.ts`, `MazeView.vue`, `MazeProgram.vue`); chạy `packages/content/src/maze.ts` |
| I2 | Đèn Nhị Phân (phase-2 việc 12.1) | ⚠️ chơi được ở Chơi tự do của đảo IT; chưa có màn vùng (chờ chủ sản phẩm chọn cách vào, việc 14.8), lời đọc mới chưa có giọng tạo sẵn | `apps/game/src/games/binary/` (`BinaryGame.ts`, `BinaryView.vue`), số bóng theo tuổi `BINARY_CONFIG` (`ageConfig.ts`); E2E `e2e/binary.spec.ts` |
| I3 | Săn Bọ (`bug`, phase-2 việc 14.5) | ⚠️ khuôn trò + file mẫu Python (`draft`), chưa màn nào dùng: nội dung chờ tầng IT sau (P2-Q17), chưa hiện ở Chơi tự do (B-4) | `apps/game/src/games/bug/` (`BugGame.ts`, `BugView.vue`); đoạn code `packages/content/data/bugs/it.json`, nạp + kiểm ở `packages/content/src/bugs.ts` (`bugFile`, `levelSnippets`, `validateBugFile`); bảng duyệt "đoạn code" (`tools/content-sources/src/reviewSheet.ts`) |
| I4 | Phòng Lắp Máy | ⚠️ có trò, file hình máy còn `draft` chờ duyệt, chưa có màn trong dữ liệu vùng (chưa hiện ở Chơi tự do), giọng tạo sẵn cho câu mới chờ việc tạo âm thanh | `apps/game/src/games/assemble/` (`AssembleGame.ts`, `AssembleView.vue`); hình máy `packages/content/data/assembly/it.json` (`validateAssembly`); kéo linh kiện vào ô hoặc chạm linh kiện rồi chạm ô; cấu hình `ASSEMBLE_CONFIG` (phase-2 việc 14.2) |
| I5 | Dọn Kho Của Byte | ⚠️ chơi được ở Chơi tự do của đảo IT (trò từ vựng, chia theo nhóm `topic` AI gắn, chờ duyệt); chưa có màn vùng (P2-Q23), giọng tạo sẵn cho câu mới chờ việc tạo âm thanh | `apps/game/src/games/sort/` (`SortGame.ts`, `SortView.vue`); kéo thẻ vào giỏ (`useDrag`), chạm thẻ rồi chạm giỏ, bàn phím; cấu hình `SORT_CONFIG` (phase-2 việc 13.2) |
| I6 | Gửi Thư Qua Mạng (`network`, phase-2 việc 14.4) | ⚠️ khuôn trò xong, nội dung chờ tầng IT sau (P2-Q17): chỉ có file mẫu `draft`, chưa vùng nào có màn, không có ở Chơi tự do (B-4) | `apps/game/src/games/network/` (`NetworkGame.ts`, `NetworkView.vue`), cấu hình `NETWORK_CONFIG`; bản đồ `packages/content/data/networks/it.json` + `packages/content/src/network.ts` (`levelNetwork`, `validateNetworkFile`, `validateNetworkLevels`); bảng duyệt loại `mạng` (`tools/content-sources/src/reviewSheet.ts`) |
| I7 | Từ Điển IT | ⏳ giai đoạn 2 | |
| I8–I9 | Xây Thành Phố Mây, Phòng Thi Thử (chứng chỉ đám mây) | ⏳ chờ Q-30 | |
| — | Màn trùm cuối vùng | ⚠️ có màn chơi, chưa có màn 7 trong dữ liệu vùng (phase-2 việc 15.4), chưa mở khoá theo B-3 (15.2), chưa có cảnh kết đảo (15.5) | Khuôn vùng cho màn 7 (`validate.ts`, việc 15.1); `apps/game/src/games/boss/` (`BossGame.ts` kế hoạch đợt theo tuổi, `BossView.vue`), `BOSS_CONFIG`; Đèn Pin tối đa 3 mỗi trận từ kho chung; thua đợt mưa thì chơi lại ngay đợt đó (việc 15.3) |
| P2-A | Luyện Gõ (góc riêng, Mầm trở lên; phase-2) | ⚠️ 18 bài chơi được; tốc độ xong (việc 4: Chồi công tắc "Đếm giờ" + kỷ lục giờ của bài, Cây "Thử thách tốc độ" 60 giây, từ / phút, độ chính xác, kỷ lục `typingBest`); Mầm xong chặng QWERTY dùng QWERTY ở W1, W2 (việc 5). Còn: giọng tạo sẵn cho câu mới (việc 6, chờ alphabet 6.2–6.3 và chủ sản phẩm nghe duyệt). Câu chờ chủ sản phẩm: kịch bản mục 12.2 số 8, 9 | Góc `apps/game/src/views/TypingHomeView.vue` (nút trên trang chủ, ẩn với Hạt), màn `games/typing/TypingView.vue` + luật `TypingGame.ts`, Thử thách tốc độ `games/typing/TypingSpeedView.vue` + luật `TypingSpeed.ts`, bài `packages/content/src/typing.ts`, bàn phím `components/QwertyKeyboard.vue` + `components/qwerty.ts`, bàn phím của Mầm `games/keyboardMode.ts`, số lượt `TYPING_CONFIG` (`games/ageConfig.ts`), kỷ lục `recordTypingBest` (`packages/content/src/progress/merge.ts`); E2E `e2e/typing.spec.ts` (Mầm bài 1, sai một lần, Hạt không có nút, ảnh 390 px, Chồi đếm giờ, Cây Thử thách tốc độ), `e2e/little-keyboard.spec.ts`, mất mạng `e2e/offline.spec.ts`. Thiết kế đã làm: phase-2 design §2.7; báo cáo nhóm `docs/dod/phase-2-typing_2026-12-13.md` |

## Học và giọng đọc (mục 4, 6)

| Yêu cầu | Trạng thái | Nơi triển khai |
|---|---|---|
| Bốn nhóm tuổi (tốc độ, số lượng, cỡ chữ, trẻ nhỏ không đồng hồ); Hạt 3–4 tuổi (spec `alphabet`) | ⚠️ | `packages/content/src/ages.ts` (`AGE_GROUPS`, `isLittle`), `apps/game/src/games/ageConfig.ts`, `settings.ts`. Hạt: chọn được, gói `schema: 3` (nay mọi hồ sơ `schema: 4`, phase-2 việc 1), không quảng cáo, 15 phút / ngày; góc chữ cái + ba trò Tô Chữ / Tìm Chữ / Chữ và Hình chơi được ở bản xem trước (`VITE_SHOW_DRAFTS=1`), lời đọc gom vào `pnpm speech-list` (kèm chữ đọc thay `say`), E2E `e2e/alphabet.spec.ts` (2026-12-10); nhóm "ABC" đầu `en-r1` trên bản đồ của Mầm (AB-Q9, việc 5.5, 2026-12-12), cũng chỉ ở bản xem trước. Còn: tạo + nghe duyệt âm thanh (6.3), duyệt nội dung để bật cho mọi người (9) |
| Thẻ kiến thức song ngữ, đọc to, phụ đề tô sáng | ✅ | `apps/game/src/components/KnowledgeCard.vue`, `cardSegments` (`packages/content/src/speech.ts`) |
| Ẩn tiếng Việt (chỉ bỏ dòng dịch, lời Tomo vẫn đọc) | ✅ | `translationSegment`, `Speaker` (`skipTranslations`) |
| Chọn giọng theo ngôn ngữ, tốc độ đọc | ✅ | `apps/game/src/views/SettingsView.vue` |
| Gõ tiếng Nhật bằng bộ gõ hoặc romaji (Hepburn và `nn`) | ✅ | `packages/content/src/answer.ts` |
| Kanji kèm cách đọc và âm Hán Việt | ✅ | `packages/content/data/ja.json`, `validateDeck` |
| Âm thanh tạo sẵn (VieNeu, VOICEVOX, Kokoro) | ⚠️ | Công cụ xong (`tools/tts/`); **chưa tạo file** (cần ~5 GB trống) — đang dùng giọng của máy |
| Giọng tiếng Anh: VieNeu hay Kokoro | ⏳ đã chốt Kokoro UK `bf_emma` (Q-17, 2026-12-02), chờ tạo âm thanh | |
| Giọng tiếng Anh Anh (UK, mặc định) / Mỹ (US) | ✅ | `settings.englishAccent`, `resolveClip`, `pickVoice`, nút ở `SettingsView.vue` (spec `english-accent`); file giọng Anh `en-kokoro-emma` chưa tạo (cùng việc tạo âm thanh) |
| Âm thanh hiệu ứng CC0 (ui-redesign UI-10) | ⚠️ | `apps/game/src/audio/sfx.ts` (Web Audio, nhỏ lại khi Tomo nói), file `apps/game/public/sfx/` (Kenney, CC0, precache), công tắc "Tiếng đúng, sai và sao" trong Cài đặt, ghi công ở màn Nguồn dữ liệu. Đã gắn: đúng / sai ở các trò dùng `useFeedback` và câu đúng của Xếp Câu, sao + đủ 3 sao ở `ResultPanel`. Chưa có: tiếng chạm nút, tiếng trong trò Phaser / Vẽ Kana / Tô Chữ, nhạc nền bản đồ ([audio.md](audio.md) mục 6) |
| Ghi công giọng VOICEVOX | ✅ | Màn Cài đặt; [voicevox-voices.md](voicevox-voices.md) |
| Karaoke tô sáng từng chữ | ⏳ | Hiện tô theo đoạn; cần mốc thời gian từ bộ đọc |

## Nội dung (mục 7)

| Yêu cầu | Trạng thái | Ghi chú |
|---|---|---|
| Bộ mẫu 3 đảo | ✅ | en 45, ja 40, it 41 từ; câu en 24, ja 28; 6 mê cung (bản nháp AI, chờ chủ dự án duyệt — CC-3) |
| 2 vùng × 6 màn mỗi đảo (MVP) | ✅ | `packages/content/data/regions/`; vào chơi tạm theo đảo (CC-25) cho tới `mvp-progress` |
| Đủ vùng 1–8 mỗi đảo | ⚠️ | Q-4 đã chốt: vùng theo tầng CEFR / JLPT / IT. Spec `content-sources` đợt 2: khuôn theo tầng, "mỗi màn một trò khác", `build-tiers`, `examples` đã code; nội dung nháp (`draft`, chưa hiện cho người chơi): IT trẻ em đủ tầng (it-r3…r6), en A1 2 / ≈ 54 vùng (en-r3, en-r4), ja N5 2 / ≈ 34 vùng (ja-r3, ja-r4); chờ soạn tiếp và chủ sản phẩm duyệt cả tầng |
| Màn "Nguồn dữ liệu" | ✅ | `CreditsView.vue` mở từ Cài đặt, đọc `credits.json` (CEFR-J, Waller, GDPT, KanjiVG, Twemoji, ghi công từng câu Tatoeba có ô tìm), offline (spec `content-sources` CS-Q17) |
| Emoji bài học giống nhau mọi máy, offline (ui-redesign UI-4, UI-15) | ⚠️ | SVG Twemoji 17.0.3 (CC-BY 4.0) cho emoji người chơi thấy ở `apps/game/public/emoji/` (precache), `components/EmojiIcon.vue` ở 9 chỗ hiện emoji bài học (DOM); `pnpm twemoji`, `packages/content/src/emoji.test.ts` báo thiếu / thừa. Chưa: nhãn "nghĩa" của Mưa Chữ (vẽ bằng Phaser) vẫn dùng emoji của máy; emoji giao diện (Tomo, đảo, avatar) chờ hình hoạ sĩ (việc 9) |
| Gắn cấp CEFR / JLPT cho từ, đối chiếu nguồn mở | ⚠️ | `tools/content-sources/` (`pnpm content-sources`, `pnpm content-check`), báo cáo `docs/content-review/`; chờ chủ sản phẩm duyệt báo cáo (spec `content-sources` đợt 1, việc 4) |
| Nhóm chủ đề của từ (`topic`, phase-2 P2-Q13) | ⚠️ AI gắn, chờ chủ sản phẩm duyệt | `LearnItem.topic`, `TOPICS` (`packages/content/src/types.ts`), kiểm mã ở `validateDeck`; 278 từ của vùng 1–5 mỗi đảo đã gắn (en 100, ja 100, it 78); cột Chủ đề ở bảng duyệt (`reviewSheet.ts`). I5 Dọn Kho dùng nhóm (việc 13.2); E1 chưa làm |
| Nhánh chứng chỉ AWS / Google Cloud (vùng 9, 10) | ⏳ chờ Q-30 | 4 thẻ đám mây mẫu trong `it.json` |

## Tiến độ và phần thưởng (mục 9)

| Yêu cầu | Trạng thái |
|---|---|
| Sao 1–3 mỗi màn | ✅ (cả 12 trò; dùng Đèn Pin thì tối đa 2 sao) |
| Đèn Pin (gợi ý) trong mọi trò | ✅ | Nút và hành vi từng trò (`games/hints.ts`); kho lưu theo hồ sơ (`packages/content/src/progress/hints.ts`), Mầm và Hạt được tặng 1 / ngày học (`progress/record.ts`, `isLittle`). Ba trò chữ cái không có Đèn Pin (AB-Q5: sai 2 lần thì Tomo chỉ chữ đúng). Quà của Hạt là tạm (AB-Q5), phải bỏ khi bật góc chữ cái cho mọi người; code chưa bỏ |
| Hồ sơ (tối đa 4), nhóm tuổi theo hồ sơ, cảnh mở đầu | ✅ | `ProfilePickerView`, `ProfileFormView`, `IntroView`, `progress/store.ts`. Rời hồ sơ Hạt / Mầm sang hồ sơ Chồi / Cây qua cổng phụ huynh (phase-2 P2-Q33, `switchNeedsGate` ở `packages/content/src/ages.ts`) |
| Bản đồ đảo → tầng → vùng → màn, luật mở màn | ✅ | `IslandView.vue`, `packages/content/src/progress/unlock.ts`; MVP một tầng mỗi đảo. Từ 2026-12-11 (spec `ui-redesign` việc 7, UI-6) là đường đi cuộn dọc: không còn tab tầng, điểm "Bạn ở đây" + nút "Về chỗ của mình", điểm "Ôn" trên đường (`views/mapPath.ts`, E2E `e2e/map.spec.ts`). Chưa: nhạc nền bản đồ (chờ chọn bản nhạc CC0), hình Tomo / đảo của hoạ sĩ (việc 9), đo trên Android yếu (việc 10) |
| Lưu sao, chuỗi ngày + vé nghỉ, nhiệm vụ hôm nay | ✅ | `progress/record.ts`, `streak.ts`, `mission.ts`; `MissionCard`, `StreakBadge`; lưu SQLite (`src/db/`) |
| Chơi tự do (trò chưa mở thì khoá; trò mà đảo chưa có nội dung thì ẩn, phase-2 B-4) | ✅ | `freePlayContent`, `freePlayHasContent` (`gamesFor`), `IslandView.vue` (CC-22, CC-24) |
| Thời gian chơi (Chồi nhắc 30 phút, Mầm cổng phụ huynh 20 phút, Hạt 15 phút; qua cổng thêm 20 / 15 phút) | ✅ | `progress/playTime.ts`, `components/ParentGate.vue`. Phase-2 việc 18.2 (P2-Q31): luật đọc giới hạn của hồ sơ (`settings.playLimit` / `playExtra` trong gói; `limitMinutes`, `extraMinutes`), chưa đặt thì như trên; Cây bật nhắc 45 / 60 / 90 phút. Phụ huynh đặt ở Góc phụ huynh |
| Hợp đồng đồng bộ cho máy chủ (`mergeProgress`, `SyncRequestV1`) | ✅ | `packages/content/src/progress/`; gọi mạng thuộc `mvp-accounts` |
| Ôn tập lặp lại ngắt quãng | ✅ | Spec `review-srs` (2026-12-02): lịch 1-3-7-14-30 ngày (`progress/srs.ts`), lượt ôn 1–2 phần xoay trò (`progress/review.ts`, `App.vue`), nút "Ôn" trên bản đồ (`ReviewButton.vue`), task ôn của nhiệm vụ, gói tiến độ `schema: 2` (nay `schema: 4`, phase-2 việc 1). Máy chủ đồng bộ gói bản 2 (`SyncService`, trần `SYNC_MAX_SRS_CARDS`). Góc phụ huynh dùng `srsSummary` sau |
| Nhà của Tomo, bộ sưu tập, huy hiệu | ⏳ giai đoạn 2 |
| Góc phụ huynh | ✅ | Phase-2 P2-E (việc 18): màn `views/ParentCornerView.vue` (`AppScreen` `'parent'`, không quảng cáo) mở từ lớp sau cổng của Cài đặt; báo cáo `parentReport` (`packages/content/src/progress/report.ts`, chỉ trên máy), giới hạn giờ theo hồ sơ, cổng khi đổi hồ sơ. E2E `e2e/parent.spec.ts`. Chưa: phần tài khoản / đồng ý của phụ huynh (chờ Q-5) |

## Nền tảng (mục 10)

| Yêu cầu | Trạng thái | Nơi triển khai |
|---|---|---|
| Web PWA, chơi offline | ✅ | `apps/game/vite.config.ts`, `e2e/offline.spec.ts` |
| Âm thanh offline trên Safari (Range) | ⚠️ | Đã làm (`runtimeCaching` + `offlineCache.ts`); chưa thử trên iPhone thật |
| Thông báo có bản mới | ✅ | `apps/game/src/pwa.ts` |
| App Android / iOS (Capacitor) | ⚠️ Android: code + project + CI xong, chưa build / thử trên máy thật, chưa lên Google Play; âm thanh tách asset pack `audio_bundled` (spec `play-asset-delivery`): phần build + CI PR xong, chưa thử chạy trên máy, bản phát hành chưa mang âm thanh thật (việc 5); iOS giai đoạn 2 | `apps/game/capacitor.config.ts`, `apps/game/android/`, `src/native/`, `.github/workflows/android.yml`, [mobile-app.md](mobile-app.md) |
| Quảng cáo 2 tầng công tắc, theo nhóm tuổi | ⚠️ | Spec `mvp-ads`: bộ luật, cấu hình từ xa, công tắc build (`pnpm ads:check`), web AdSense, hồi chậu hoa Mưa Chữ, banner bản đồ, toàn màn hình (chỉ khi bấm "Màn tiếp", `ui-redesign` UI-12) / khối tổng kết (`src/ads/`, [ads.md](ads.md)). AdMob cho app (`@capacitor-community/admob` 8.5.1, `providers/admob.ts`, plugin chỉ vào app khi `ADS_ENABLED=true`; task 7.1–7.3, 2026-12-11). Chưa: thử AdMob trên máy Android thật (task 7.4), chỗ hiện lời mời +3 Đèn Pin, nhân đôi đồ trang trí (chưa có đồ trang trí) |
| Gói bỏ quảng cáo (Google Play, chuyển khoản web) | ⚠️ code + test xong (spec `mvp-purchases`); chờ khoá SePay, tài khoản ngân hàng, tài khoản dịch vụ Google, sản phẩm trên Play Console; chưa quét QR bằng app ngân hàng thật, chưa thử Google Play trên máy thật (12.4) | Máy chủ `apps/server/src/billing/` (đơn, VietQR, webhook SePay, duyệt tay, Google Play, Voided Purchases, doanh thu); game `apps/game/src/billing/` (quyền trong SQLite, màn mua, cổng phụ huynh, `pnpm store:check`); quản trị `apps/admin`; [deploy.md](deploy.md) mục 7a; `e2e/purchases.spec.ts` |
| Tài khoản: Google + email OTP (Resend) | ✅ (chờ client ID Google, khoá Resend, tên miền thật) | `apps/server/src/auth/`, `apps/game/src/account/`, `views/AccountView.vue`, `e2e/account.spec.ts` |
| Đồng bộ tiến độ giữa các máy (gộp, xoá hồ sơ không sống lại) | ✅ | `apps/server/src/sync/`, `apps/game/src/account/sync.ts` |
| Xoá tài khoản (trong app + trang web cho Google Play) | ✅ | `DELETE /api/me`, `AccountView.vue`, `public/delete-account.html` (bản nháp) |
| Chính sách quyền riêng tư | ⚠️ bản nháp | `public/privacy.html`, chờ người có chuyên môn pháp lý xem |
| Đăng nhập số điện thoại (Zalo ZNS) | ⏳ sau MVP | |
| Máy chủ NestJS + PostgreSQL | ✅ (chưa lên máy ảo thật: chờ CC-21 tên miền, CC-22 máy ảo) | `apps/server`, `docker-compose*.yml`, `docs/deploy.md` |
| Token giao diện hướng A, ba mật độ theo tuổi, giảm chuyển động cả trong Phaser, phông UI-5 (spec `ui-redesign` việc 2) | ✅ | `apps/game/src/theme/` (`tokens.css` + `tokens.ts`, `density.ts` đặt `<html data-age>`, `motion.ts` cho cảnh Phaser, `fonts.ts` nạp Nunito / Baloo 2 / Andika / M PLUS Rounded 1c qua `@fontsource`, ghi công OFL ở `CreditsView.vue`); test `tokens.test.ts` chặn mã màu cứng trong `.vue` / `*Scene.ts`, `fonts.test.ts` kiểm đủ dấu tiếng Việt và kanji |
| Thành phần dùng chung hướng A (spec `ui-redesign` việc 3) | ✅ | `apps/game/src/components/`: `UiButton.vue` (chính / phụ / chữ), `UiCard.vue` (thẻ giấy viền `--edge`), `AnswerTile.vue` (ô đáp án có ✓ / ✗, dùng ở Nghe Chọn, Ghép Đôi, Tìm Chữ / Chọn Hình), `TomoBubble.vue` (lời báo lưu / đồng bộ, Tài khoản), `ResultPanel.vue` thành lớp phủ kết quả; test `components/ui.test.ts`, E2E `e2e/ui-components.spec.ts`. Chưa chuyển: các nút `.primary` / `.back` còn lại, thẻ Lật Thẻ Nhớ / Xếp Câu, lời Tomo ở bản đồ (việc 7) và trang chủ (việc 6); tiếng chạm nút chưa có file |
| Theo tuổi: trang chủ Mầm, Cài đặt hai lớp + nút giữ 2 giây, chuỗi ngày Mầm ở phần của bố mẹ (spec `ui-redesign` việc 6, UI-7…UI-9) | ✅ | `views/HomeView.vue` (bố cục `.home-mam`, `MissionCard` `big`), `views/SettingsView.vue` (lớp bé / phần bố mẹ, ô chuỗi ngày của Mầm tính từ `activeDays` có sẵn, không lưu thêm), `components/ParentHoldButton.vue`, `App.vue` (`parentUnlocked`); Hạt mở thẳng lớp bé (thay AB-Q13 (a)); `e2e/age.spec.ts`. Câu `parentHold` chưa có file giọng tạo sẵn (đọc bằng giọng máy tới lần tạo âm thanh sau) |
