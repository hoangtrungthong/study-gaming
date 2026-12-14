# G6 Ai Nói Gì (`dialog`) + lời thoại bản nháp

2026-12-13, feature. Spec `.kiro/specs/phase-2/` việc 14.3 (design §4.1–§4.3, B-1, B-4; kịch bản `docs/game-design.md` mục 5.1
G6). Nhánh `feat/game-dialog` cắt từ `origin/main` d1d5e8b; thay đổi chưa commit (phiên chính commit).

## Đã làm

- Trò Ai Nói Gì (`apps/game/src/games/dialog/`): luật `DialogGame.ts` (mỗi lượt một lời thoại, không lặp; câu đáp = câu đúng +
  câu sai lấy ngẫu nhiên tới `choices`; chọn sai loại câu đó, tính lỗi; Đèn Pin loại một câu sai), màn `DialogView.vue`
  (`GameHud`, thẻ `UiCard` lời nhân vật có tên + hình tạm, `AnswerTile` câu đáp, `ResultPanel`, `starsByMistakes`, `finish`
  với `firstTry` / `wrong` theo id lời thoại; id này không tạo thẻ ôn vì không phải `LearnItem`). Nhân vật nói lời bằng ngôn ngữ
  đang học + dòng dịch; sai thì "Chưa đúng" + nghe lại lời; đúng thì đọc lại câu đáp + dịch. Tiếng Nhật hiện và đọc theo
  `reading` (かな). File lời thoại còn `draft` (người chơi thường) hoặc màn không có lời thoại: Tomo báo "Màn này chưa có lời thoại".
- `DIALOG_CONFIG` (`ageConfig.ts`, đề xuất): Mầm 4 lượt / 2 câu đáp / chỉ hình (design: "Mầm chọn bằng hình"), Chồi 5 / 3 /
  hình + chữ, Cây 6 / 4 / chỉ chữ. Registry, `gameNamesVi.dialog = 'Ai Nói Gì'`, `gameAllowed` cả ba đảo (design §4.2),
  `LEVEL_CONTENT.dialog` (cần `dialogues`), `mergeLevels` gộp `dialogues`.
- Nội dung: kiểu `Dialogue` / `DialogueChoice` / `DialogueFile`, `Level.dialogues` (design §4.3, thêm `reading` cho tiếng Nhật,
  `emoji` bắt buộc ở câu đáp, `subject` của file); `packages/content/src/dialogue.ts` (`dialogueFiles`, `DIALOGUE_SPEAKERS`,
  `dialoguesShown`, `levelDialogues`, `dialogueById`, đoạn đọc, `validateDialogueFile`, `validateDialogueLevels`). Lời thoại bản
  nháp AI soạn: `data/dialogues/en.json` (13, cô Lily, từ `en-r1`, `en-r2`), `ja.json` (9, ông Haru, từ `ja-r1`, `ja-r2`),
  `status: draft`. Vùng đã duyệt không dùng được file `draft`: `validateDialogueLevels` (test + `content.test.ts` của git hook) và
  `content-sources release`.
- Giọng: `phrases.dialogIntro`; `collectSpeech` nhận `dialogues` (lời, câu đáp đúng, dịch); `speech-list` gom cả file `draft`
  như file chữ cái.
- Bảng duyệt: loại "lời thoại", bảng riêng Màn / Trò / Mã / Lời nhân vật / Cách đọc / Dịch / Hình câu đúng / Câu đáp đúng / Dịch
  câu đáp / Câu đáp sai (dùng lại cột có sẵn, không thêm cột CSV).
- Tài liệu: `docs/feature-checklist.md` (G6), `docs/ai/00-overview.md`, `docs/content-authoring.md` mục 9d, `tasks.md` 14.3.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Design §4.1 (luật + màn + tuổi + Đèn Pin + `gameNamesVi` + registry + `gameAllowed` + kiểm + bảng duyệt), §4.2 G6 (cả ba đảo, âm thanh tạo sẵn, Mầm chọn bằng hình), §4.3 `Dialogue`, B-4 (chưa màn nào dùng nên ẩn ở Chơi tự do). Test `DialogGame.test.ts`, `DialogView.test.ts`, `dialogue.test.ts`, `reviewSheetDialog.test.ts`, `releaseDialog.test.ts` |
| 2 | Test xanh | Đạt | Docker, `--maxWorkers=1 --testTimeout=60000`, có độ phủ: `packages/content` 748/748; `apps/game` 1225/1225 (117 file); `tools/content-sources` 158/159, đỏ `decompress.test.ts` bzip2 (lỗi môi trường container đã biết), chạy lại bỏ file đó 154/154 |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%" (13 file, gồm `DialogView.vue` 53/53, `DialogGame.ts` 30/30, `dialogue.ts` 47/47, `speech.ts` 48/48, `regions.ts` 49/49, `validate.ts` 123/123, `reviewSheet.ts` 60/60, `release.ts` 28/28) |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch; `pnpm -r typecheck` 5/5 Done; `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Đạt | Không thêm loại file mới; trò là một chunk JS (precache như mọi trò), lời thoại JSON đóng trong bundle; emoji thiếu SVG đóng gói thì `EmojiIcon` dùng emoji của máy |
| 4 | Song ngữ, giọng đọc | Đạt | Lời nhân vật / câu đáp có ngôn ngữ đang học + `textVi` / `lineVi` (dòng dịch `translation`); lời dặn trong `phrases`; mọi đoạn vào `speech-list` (test `collectSpeech`). Chưa chạy `tools/tts` (giọng của máy tới lượt tạo âm thanh); câu tiếng Nhật có kanji có `reading` (kiểm ở `validateDialogueFile`) |
| 5 | Nhóm tuổi | Đạt | `DIALOG_CONFIG` Record 4 nhóm; test Mầm (2 câu đáp, chỉ hình, 4 lượt, nhãn đọc tiếng Việt), Chồi (3, hình + chữ, 5), Cây (chữ, 6); không đếm giờ; ô chạm `--tile-min`, chữ nhân `--type-scale` |
| 6 | Nội dung bài học | Đạt | `validateDialogueFile` sạch cho en, ja (test + `content.test.ts`); lời thoại tự soạn, dùng từ của vùng đã duyệt; còn `draft` chờ chủ sản phẩm duyệt. `pnpm content-check` chạy được (81 dòng cần xem, 5 phần thiếu nguồn, không do thay đổi này; file ngày đã xoá) |
| 7 | Quảng cáo, mua bán | Không đổi | Không đụng quảng cáo / mua bán. `pnpm ads:check` Đạt (56 file không có mã quảng cáo) |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không gửi dữ liệu ra ngoài; chữ lời thoại hiện bằng nội suy `{{ }}` (không `v-html`); ô bảng duyệt đi qua `mdCell` / `csvCell` có sẵn |
| 9 | Cấu hình, build | Đạt | Không biến mới; `pnpm build` thoát 0 |
| 10 | Chạy thật, E2E | Chưa đạt | Chưa màn nào dùng Ai Nói Gì (lời thoại còn `draft`, không thêm màn vào vùng theo yêu cầu) nên không có đường vào để viết E2E / chụp ảnh 390 px; chỉ có test màn Vue (jsdom). Cần chủ sản phẩm chọn chỗ đặt màn |
| 11 | Tài liệu | Đạt | `feature-checklist.md`, `docs/ai/00-overview.md`, `content-authoring.md` 9c, `tasks.md` 14.3 (phần dev; duyệt nội dung còn mở) |
| 12 | Self review | Đạt | Tự đọc diff: sửa 3 chỗ (vòng import `speech.ts` ↔ `dialogue.ts` bằng dòng dịch viết tại chỗ; `start()` không cần `async`; tìm câu đáp trong test theo nhãn chính xác thay vì `endsWith`) |
| 13 | Review + phản biện | Chưa đạt | Chưa chạy lượt review subagent (phiên này là agent con, máy thiếu RAM); phiên chính chạy trước khi mở PR |
| 14 | Bảo mật | Chưa đạt | Như mục 13 |
| 15 | CI xanh | Chưa đạt | Chờ CI (chưa push) |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| — | Chưa chạy | — | — | — | — | — |

## Còn lại

- Chủ sản phẩm duyệt `data/dialogues/en.json`, `ja.json` (đổi `status` sang `reviewed` khi xong).
- Đặt màn `dialog` vào vùng (vùng draft lô sau hoặc `build-tiers` việc 14.8), rồi E2E + ảnh chụp 390 px / máy tính.
- Âm thanh tạo sẵn cho `dialogIntro` và lời thoại (`pnpm speech-list` → `tools/tts`); giọng riêng nhân vật chưa có.
- Emoji của lời thoại chưa vào `playerEmoji` (`pnpm twemoji` chưa tải SVG cho chúng): khi phát hành thì thêm.
- Câu hỏi chờ chủ sản phẩm: xem mô tả PR.
