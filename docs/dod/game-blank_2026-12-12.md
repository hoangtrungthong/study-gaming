# G8 Điền Chỗ Trống `blank` (phase-2 việc 12.3)

- **Ngày:** 2026-12-12.
- **Loại:** feature (trò mới).
- **Nguồn:** spec `phase-2`, việc 12.3 (P2-B, design §4.2 dòng G8; B-1 chốt mã `blank`); kịch bản `docs/game-design.md` mục 5.1, G8.
- **Nhánh:** `feat/game-blank`, rebase lên `origin/main` 5dca7ad (đã có PR #59, việc 11). Chưa commit.

## Đã làm

- Luật `apps/game/src/games/blank/BlankGame.ts`: lấy câu Xếp Câu của màn (`level.sentences`), bỏ câu một khối (trừ khi màn chỉ
  có câu như vậy), che một khối ngẫu nhiên. Lựa chọn = khối đúng + nhiễu theo thứ tự ưu tiên: khối nhiễu soạn sẵn
  (`Sentence.distractors`, chỉ nhóm Cây), khối cùng vị trí của câu khác trong màn, rồi mọi khối của câu khác. Nhiễu không trùng
  nhau, không trùng khối đúng / khối đang hiện (so chữ không phân biệt hoa thường và so cách đọc かな), không điền thành đúng một
  câu khác của màn. Đèn Pin loại một lựa chọn sai. `firstTry` / `wrong` là id câu.
- Màn `BlankView.vue`: `GameHud` (tiến độ, Nghe lại, Đèn Pin), câu có ô trống, lựa chọn bằng `AnswerTile`. Đề đọc các khối đang
  hiện (từng khối, không đọc khối bị che) rồi nghĩa (`translationSegment`, ẩn tiếng Việt thì bỏ). Sai: "Chưa đúng, thử lại nhé!"
  + đọc lại đề. Đúng: đọc cả câu (`sentenceSegments`) rồi tự sang câu sau. Tiếng Nhật hiện かな dưới khối có kanji. Màn không có câu
  thì về lại, không ghi sao. `ResultPanel` với `starsByMistakes`.
- Đăng ký: `GameKind` `'blank'`, `gameNamesVi.blank`, `registry.ts`, `gameAllowed` (en, ja; không IT), dòng `blank` ở
  `LEVEL_CONTENT` (cần `sentences`), `BLANK_CONFIG` (Mầm 4 câu × 3 lựa chọn, Chồi 5 × 3, Cây 6 × 4 có khối nhiễu soạn sẵn),
  câu Tomo `phrases.blankIntro`.
- Chưa có màn `blank` trong dữ liệu vùng nên trò chưa hiện ở Chơi tự do (`freePlayHasContent`, B-4). Bảng duyệt không đổi: màn
  `blank` có `sentences` đã vào bảng câu.
- Tài liệu: `docs/feature-checklist.md` dòng G8, `docs/ai/00-overview.md` bảng trò, tasks 12.3 `[x]`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Design §4.2 G8: `BlankGame.test.ts` (khối đúng có trong lựa chọn, nhiễu không trùng, ưu tiên cùng vị trí, Cây dùng `distractors`, tiếng Nhật so かな, hoa thường, câu khác của màn, Đèn Pin, firstTry / wrong). Kịch bản ghi "Kéo từ vào chỗ trống"; bản này chọn bằng chạm theo design ("Lựa chọn"), xem câu hỏi chủ sản phẩm |
| 2 | Test xanh | Đạt | `packages/content`: 730 passed (36 file). `apps/game`: 1178 passed (113 file). Không thêm skip / todo |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: `BlankGame.ts` 47/47, `BlankView.vue` 49/49, `ageConfig.ts` 14/14, `registry.ts` 19/19, `phrases.ts` 2/2, `regions.ts` 48/48, `speech.ts` 47/47, `types.ts` 6/6, `validate.ts` 123/123 |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch; `pnpm -r typecheck` Done 5 gói; `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Đạt | Không thêm file tải về; câu đọc từ dữ liệu đóng gói sẵn. Chưa chạy E2E offline (trò chưa vào được từ giao diện) |
| 4 | Song ngữ, giọng đọc | Chưa đạt | Câu mới `phrases.blankIntro` và tên trò `Điền Chỗ Trống` có trong `collectSpeech` (test `speech-numbers.test.ts` duyệt mọi `gameNamesVi`). Chưa chạy `tools/tts`: hai câu này đang dùng giọng của máy. Khối câu, nghĩa, câu đầy đủ dùng âm thanh có sẵn của Xếp Câu |
| 5 | Nhóm tuổi | Đạt | `BLANK_CONFIG` bốn nhóm (Hạt chỉ để đủ kiểu, không vào bản đồ); không đếm giờ. Test Mầm (4 câu), Chồi (5 câu) trong `BlankView.test.ts`; Cây (khối nhiễu soạn sẵn, 4 lựa chọn) trong `BlankGame.test.ts` |
| 6 | Nội dung bài học | Không đổi | Không thêm nội dung; dùng câu Xếp Câu đã duyệt |
| 7 | Quảng cáo, mua bán | Đạt | `pnpm build` xanh, `pnpm ads:check`: "55 file trong apps/game/dist không có mã quảng cáo". Trò không có quảng cáo |
| 8 | Dữ liệu trẻ em, bảo mật | Không đổi | Không gửi gì ra ngoài; kết quả chỉ có id câu |
| 9 | Cấu hình, build | Đạt | Không biến mới. `pnpm build` xanh (admin 3.8 s, game 54.7 s) |
| 10 | Chạy thật, E2E | Chưa đạt | Chưa có màn `blank` trong dữ liệu vùng và Chơi tự do ẩn trò (B-4), nên chưa có lối vào để viết E2E / chụp ảnh. Làm khi có màn (P2-Q23) |
| 11 | Tài liệu | Đạt | `docs/feature-checklist.md` G8, `docs/ai/00-overview.md`, tasks 12.3 `[x]` |
| 12 | Self review | Đạt | Tự sửa 3 chỗ: bỏ chú thích thừa ở `types.ts` / `regions.ts` để ít đụng file chung, sửa 4 test đỏ lần đầu (giả định thứ tự xáo) |
| 13 | Review + phản biện | Đạt | 1 vòng, 0 Critical / High (không cần phản biện). Đã sửa: M2, L1, L2, L4. Còn M1, L3 thành câu hỏi / ghi chú |
| 14 | Bảo mật | Đạt | Chiều bảo mật trong cùng reviewer: không có finding |
| 15 | CI xanh | Chưa đạt | Chờ CI (chưa push) |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `origin/main` + `apps/game/src/games/blank/` | 0 | 0 | 2 | 4 | 0 |

- M1 (Mầm không nghe được lựa chọn trước khi chọn): chưa sửa, hỏi chủ sản phẩm.
- M2 (ẩn tiếng Việt thì nhiễu cùng vị trí có thể cũng đúng): bỏ nhiễu điền thành đúng một câu khác của màn. Vẫn còn trường hợp
  nhiễu hợp ngữ pháp mà không trùng câu nào ("The dog can swim").
- L1 tiếng "đúng" kêu hai lần: đã sửa. L2 so hoa thường: đã sửa. L4 màn trống ghi 3 sao: đã sửa (về lại, không `finish`).
- L3 khối nhiễu soạn sẵn của Cây được đưa vào dù ô trống không phải khối nó thay: chưa sửa (dữ liệu không ghi khối nhiễu thay khối
  nào).

## Còn lại

- Tạo âm thanh cho `phrases.blankIntro` và tên trò (`pnpm speech-list`, `tools/tts`).
- E2E + ảnh chụp khi có màn `blank` trong dữ liệu vùng.
- Câu hỏi chủ sản phẩm: lối vào trước khi có màn vùng; chạm hay kéo; Mầm nghe lựa chọn; số câu / lựa chọn theo tuổi.
