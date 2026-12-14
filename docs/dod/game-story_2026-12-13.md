# E3 Truyện Nghe Chọn Nhánh (`story`): trò + 3 truyện nháp

2026-12-13, feature. Spec `.kiro/specs/phase-2/` việc 14.6 (design §4.1–§4.3, P2-Q14 (a), B-4). Nhánh `feat/game-story` cắt
từ `origin/main` d1d5e8b; thay đổi chưa commit (phiên chính commit).

## Đã làm

- Trò Truyện (`apps/game/src/games/story/`): luật `StoryGame.ts` (đi từ đoạn đầu; ở chỗ rẽ chọn 1 trong 2, xáo theo `rng`;
  sai thì lựa chọn mờ, tính lỗi, quay về chỗ rẽ; đúng thì sang đoạn kế; Đèn Pin chỉ lựa chọn đúng, không dùng được sau khi đã
  sai), màn `StoryView.vue` (`GameHud`, trang truyện có `lang="en"` + dòng dịch theo `showVietnamese`, `TomoBubble` câu Tomo hỏi,
  `AnswerTile` trong `role="group"`, `UiButton` Tiếp / Xong, `ResultPanel`, `starsByMistakes` theo số chỗ rẽ, `finish` với id
  `<truyện>/<đoạn>`, focus sang nút Tiếp rồi sang ô đầu của chỗ rẽ mới).
- Giọng: mở truyện đọc `storyIntro` + tên + đoạn đầu (câu tiếng Anh, dòng dịch `translationSegment`, câu hỏi `viSegment`);
  sai đọc `storyWrong` + đọc lại đoạn (nhân vật hỏi lại); đúng đọc lựa chọn; đoạn kết thêm `storyEnd`. `collectSpeech` nhận
  `stories`; `speech-list` gom cả file `draft` (như file chữ cái).
- `STORY_CONFIG`: Mầm chọn bằng hình (ô chỉ có emoji, `aria-label` là nghĩa tiếng Việt), Chồi / Cây chọn bằng câu tiếng Anh.
  Registry, `gameNamesVi.story`, `gameAllowed` chỉ tiếng Anh, `LEVEL_CONTENT.story`, `mergeLevels` giữ `story`.
- Nội dung: kiểu `Story` / `StoryNode` / `StoryChoice` / `StoryFile`, `Level.story`; `data/stories/en.json` (`status: draft`,
  3 truyện tự soạn cho `en-r3`…`en-r5`); `src/stories.ts`: `storyFile`, `levelStory` (file `draft` chỉ ở bản xem trước),
  `validateStoryFile` (khuôn 4–6 đoạn, 2 lựa chọn, sai quay về chỗ rẽ, đường truyện qua mọi đoạn, **chỉ dùng từ đã dạy tới hết
  vùng** + `STORY_FREE_WORDS` đề xuất), `validateStoryLevels` (vùng đã duyệt không dùng file `draft`).
- Bảng duyệt: hook theo vùng `REGION_REVIEW_ROWS`, bảng "truyện / lựa chọn" (`storyReview.ts`).
- Tài liệu: `feature-checklist.md` (E3), `docs/ai/00-overview.md`, `content-authoring.md` mục 7a, `tasks.md` 14.6.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | P2-Q14 (a): 4–6 đoạn, 2 lựa chọn, chỉ từ đã học, có dòng dịch, sai quay về chỗ rẽ, một truyện mỗi vùng từ vùng 3, Mầm hình / Chồi–Cây câu; design §4.1 (luật + màn + tuổi + Đèn Pin + tên + registry + `gameAllowed` + kiểm + bảng duyệt), §4.3 (`StoryNode`, `Story`, `Level.story`, kiểm từ, âm thanh). Test `StoryGame.test.ts`, `StoryView.test.ts`, `stories.test.ts`, `storyReview.test.ts` |
| 2 | Test xanh | Đạt | Docker, `--maxWorkers=1`: `packages/content` 761/761; `tools/content-sources` 157/158 (đỏ `decompress.test.ts` bzip2: lỗi môi trường container đã biết); `apps/game` 1224/1225, đỏ 1 test Mưa Chữ (flaky đã biết), chạy lại `src/games/rain` 23/23; lượt cả bộ trước đó 1225/1225 |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%" (14 file, gồm `StoryView.vue` 56/56, `StoryGame.ts` 31/31, `stories.ts` 64/64, `validate.ts` 123/123, `regions.ts` 49/49, `speech.ts` 52/52, `reviewSheet.ts` 57/57, `storyReview.ts` 8/8) |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch; `pnpm -r typecheck` 5/5 Done; `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Đạt | Không thêm loại file mới; trò là một chunk JS (precache như mọi trò); truyện là JSON trong bundle |
| 4 | Song ngữ, giọng đọc | Đạt | Mọi câu đọc qua `speaker.say` (tiếng Anh + `translationSegment` + `viSegment`); câu mới trong `phrases` và `collectSpeech` (test). Chưa chạy `tools/tts` cho câu mới: đang dùng giọng của máy |
| 5 | Nhóm tuổi | Đạt | `STORY_CONFIG` theo 4 nhóm, test Chồi (câu) và Mầm (hình, class `little`, phông Andika); không đếm giờ; ô `--touch`, chữ nhân `--type-scale` |
| 6 | Nội dung bài học | Đạt | `validateStoryFile(storyFile, decks.en, regions.en)` sạch (test + `content.test.ts` cho git hook); 3 truyện tự soạn, không nhân vật / truyện có bản quyền. Nội dung chờ chủ sản phẩm duyệt (`draft`) |
| 7 | Quảng cáo, mua bán | Không đổi | Không đụng quảng cáo / mua bán. `pnpm ads:check` Đạt (56 file không có mã quảng cáo) |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không gửi dữ liệu ra ngoài; chữ truyện hiện bằng `{{ }}`, không `v-html`; ô CSV / Markdown dùng hàm thoát có sẵn |
| 9 | Cấu hình, build | Đạt | Không biến mới. `pnpm build` thoát 0, không cảnh báo; `pnpm content-check` chạy được (81 dòng cần xem, file ngày đã xoá) |
| 10 | Chạy thật, E2E | Chưa đạt | Chưa vùng nào có màn `story` (cách đặt truyện vào vùng chờ chủ sản phẩm) nên không có đường vào để viết E2E / chụp ảnh 390 px; chỉ có test màn Vue (jsdom) |
| 11 | Tài liệu | Đạt | `feature-checklist.md`, `docs/ai/00-overview.md`, `content-authoring.md` 7a, `tasks.md` 14.6 |
| 12 | Self review | Đạt | Tự đọc diff: sửa 4 chỗ (file bị đổi sang CRLF khi sửa bằng script, kiểm từ khi vùng sai đảo, chữ lẻ của cụm đã dạy "ice cream", lint biến thừa trong test) |
| 13 | Review + phản biện | Đạt | 1 vòng, 1 reviewer gộp các chiều (máy thiếu RAM): 0 Critical, 0 High, 8 Medium, 8 Low. Đã sửa: Đèn Pin sau khi chọn sai, `mergeLevels` mất `story`, nhận `'s` sở hữu để câu tự nhiên, từ `news` / `hers` lọt kiểm, nội dung (gia đình vịt mâu thuẫn, "Hello" làm lời chào tạm biệt, It / He, "bạn gái" → "cô bé", câu "That is…", hình lựa chọn), focus sau nút Tiếp, `role="group"`, `stars` không phản ứng. Để lại thành câu hỏi: `release` chưa gọi kiểm truyện, `status` theo file, dòng dịch ở chỗ rẽ, nhánh lệch `origin/main` |
| 14 | Bảo mật | Đạt | Gộp trong lượt review trên (chữ hiện dạng text, thoát CSV / Markdown, file `draft` không ra người chơi): 0 Critical / High |
| 15 | CI xanh | Chưa đạt | Chờ CI (chưa push) |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | diff chưa commit so với `origin/main` (d1d5e8b) | 0 | 0 | 8 | 8 | 0 (không có Critical / High để phản biện) |

## Còn lại

- Rebase lên `origin/main` mới (PR #63 `blank` đã vào): xung đột ở `GameKind`, registry, `ageConfig`, `gameAllowed`,
  `LEVEL_CONTENT`, `phrases`, `gameNamesVi`, `shared.test.ts` (số trò), `validate-mvp.test.ts` (khoá `LEVEL_CONTENT`), tài liệu.
- E2E và ảnh chụp 390 px / máy tính khi có đường vào trò (mục 10).
- Âm thanh tạo sẵn cho câu mới (`pnpm speech-list` → `tools/tts`); emoji truyện đóng gói Twemoji khi duyệt (`playerEmoji`).
- `content-sources release` chưa gọi `validateStoryLevels` / `validateStoryFile` (chỉ test và git hook chặn).
- Câu hỏi chờ chủ sản phẩm: xem mô tả PR.
