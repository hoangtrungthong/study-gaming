# Câu ví dụ thứ hai (engagement việc 2.4)

Sửa 2026-12-17: sửa theo review vòng 1, chủ sản phẩm chốt Q1–Q3 (mỗi lô vùng một file).

Ngày 2026-12-16, feature, spec `.kiro/specs/engagement/` (Yêu cầu 2.4, design §4 "Câu ví dụ thứ hai", việc 2.4; EN-Q24 (a)).
Nhánh `feat/engage-examples2` từ `origin/main` 3707e4f, chưa commit (chờ duyệt). Chủ sản phẩm chốt 2026-12-16: làm code và
AI soạn bản nháp câu cho vùng đầu mỗi đảo, để `draft` tới khi duyệt; 2026-12-17: Q1 câu IT tiếng Anh ngắn + dịch, Q2 từ chưa có
câu thứ nhất vẫn chỉ có câu thứ hai, Q3 mỗi lô vùng một file.

## Đã làm

- Dữ liệu: mỗi lô vùng một file `packages/content/data/examples2/<lô>.json` (`en-r1.json`, `ja-r1.json`, `it-r1.json`; lô sau
  là file mới, vd. `en-r2-r5.json`), dạng `{ status, subject, examples[{ itemId, text, reading?, textVi }] }`, mỗi file `status`
  riêng. Kiểu `Example2`, `Example2Entry`, `Examples2File`, `LearnItem.examples2?` (`types.ts`).
- `validateDeck` báo lỗi khi file bộ từ có `examples2` (chặn đường lọt bản nháp qua cửa duyệt).
- `packages/content/src/examples2.ts`: `examples2Files` (khoá = tên lô), `examples2Shown`, `secondExample` (file chứa câu đã
  duyệt hoặc xem trước, và từ thuộc vùng người chơi thấy như `playableDeck`), `withSecondExample` (gắn `examples2` khi
  `ivl` ≥ `MASTERED_IVL`), `examples2Speech`, `validateExamples2File` (tên lô bắt đầu bằng môn, thẻ có thật, không trùng,
  ≤ 60 ký tự, dùng từ đang học, khác câu thứ nhất, tiếng Nhật có `reading` かな), `validateExamples2Files` (mọi lô, mỗi thẻ chỉ ở
  một file).
- `speech.ts`: `example2Segments`; `cardSegments` đọc câu thứ hai sau câu thứ nhất, trước giải thích (tiếng Nhật đọc theo
  `reading`); `collectSpeech` nhận `extra.examples2`; `pnpm speech-list` gom cả file `draft` (12277 đoạn).
- `KnowledgeCard.vue`: đọc `ivl` của thẻ ôn lúc thẻ hiện (mỗi từ một lần), hiện khối `second-example` (câu; dòng cách đọc chỉ
  khi `reading` khác câu; dịch, tắt tiếng Việt thì ẩn), tô sáng khi đọc.
- Bản nháp câu: en 18, ja 20, it 16 (vùng `en-r1`, `ja-r1`, `it-r1`), tự soạn; đã đổi 10 câu / dịch theo review vòng 1. Bảng
  duyệt: `docs/requirements/engagement-examples2-r1-review.md`.
- E2E: `e2e/second-example.spec.ts` (bản thường: file `draft` nên từ đã thuộc vẫn không có câu),
  `e2e/second-example-draft.spec.ts` (bản xem trước: có câu + dịch, ảnh chụp); `playwright.config.ts` thêm spec vào
  `DRAFTS_SPEC`; helper `openMasteredMatch`.
- Tài liệu: spec `design.md` §4 viết lại theo thiết kế thật, `docs/content-authoring.md` mục 9g, `docs/game-design.md` 12.1
  (dòng "Câu ví dụ thứ hai", Q1–Q3 đã chốt), `docs/feature-checklist.md`, `docs/ai/00-overview.md` mục 5, `tasks.md` việc 2.4
  (ghi chú, để `[ ]` vì còn chờ duyệt câu).

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Yêu cầu 2.4: hiện khi đã thuộc + file duyệt (`examples2.test.ts`, `components.test.ts` 7 test câu thứ hai, gồm "file đã duyệt, bản thường"), `draft` tới khi duyệt, duyệt theo lô (`validateExamples2Files`, test lô reviewed + lô draft), câu đọc (`examples2Speech`, `cardSegments`); `e2e/second-example*.spec.ts` |
| 2 | Test xanh | Chưa đạt | Chạy từng phần (bộ `apps/game` đầy đủ OOM trên máy này): `packages/content` 57 file, 1025 passed; `tools/content-sources` 23 file, 184 passed; `apps/game` `src/components` 17 file 155 passed + `src/audio`, `src/games/{match,listen,truefalse}` 13 file 127 passed. Chờ CI cho phần còn lại |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs 3707e4f packages/content/ apps/game/`: `KnowledgeCard.vue` 18/18, `examples2.ts` 35/35, `speech.ts` 54/54, `types.ts` 8/8, `validate.ts` 189/189, `index.ts` 0/0 |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch, `pnpm typecheck` 5 gói Done, không cảnh báo; `prettier --check` các file đổi sạch |
| 3 | Chơi không cần mạng | Đạt | Câu nằm trong bundle JSON của `@study/content` như dữ liệu cũ, không có file tĩnh mới, không cần sửa precache; `offline.spec.ts` không chạy lại (không có đường tải mới) |
| 4 | Song ngữ, giọng đọc | Đạt | Mỗi câu có `textVi` (dòng dịch `translationSegment`); câu vào `pnpm speech-list` (đã chạy: 12277 đoạn). Chưa chạy `tools/tts`: câu đọc bằng giọng của máy tới lần tạo âm thanh sau. Tiếng Nhật có `reading` cả câu |
| 5 | Nhóm tuổi | Không đổi | Thẻ kiến thức dùng chung mọi nhóm; không đổi tốc độ, số lượng, cỡ chữ |
| 6 | Nội dung bài học | Đạt | `validateDeck` + `validateExamples2Files` sạch (`content.test.ts`); câu tự soạn, không lấy Tatoeba / đề thi, không cần ghi công; câu IT không bảo trẻ tự cắm điện |
| 7 | Quảng cáo, mua bán | Không đổi | Không chạm quảng cáo / mua bán |
| 8 | Dữ liệu trẻ em, bảo mật | Không đổi | Chỉ đọc lịch ôn trên máy, không gửi gì thêm |
| 9 | Cấu hình, build | Đạt | Không biến môi trường mới; `vite build` bản thường (`VITE_SHOW_DRAFTS=0`) và bản xem trước (`VITE_SHOW_DRAFTS=1`) exit 0, gồm PWA; chưa chạy `pnpm build` cả repo |
| 10 | Chạy thật, E2E | Đạt | Sau bản sửa 2026-12-17: `second-example.spec.ts` desktop + phone, `second-example-draft.spec.ts` drafts-desktop + drafts-phone: 4 passed. Chạy bằng config tạm (đã xoá) trên bản build riêng ở cổng 4187 / 4188, vì 4173 / 4176 bị tiến trình khác chiếm; spec và project giống `playwright.config.ts`. Ảnh `second-example-drafts-{desktop,phone}.png` đã xem (lượt 2026-12-16): câu thứ hai nằm dưới câu thứ nhất, không tràn. Chưa chạy lại cả bộ `pnpm e2e` |
| 11 | Tài liệu | Đạt | Xem "Đã làm" |
| 12 | Self review | Đạt | Đọc lại diff, tự sửa 3 chỗ: thẻ đang mở không tự thêm / bớt câu khi lịch ôn đổi lúc ghi kết quả (đọc `ivl` một lần mỗi từ, thêm test); thêm luật vùng `draft` vào `secondExample`; sửa một dòng dịch tiếng Nhật |
| 13 | Review + phản biện | Đạt | 2 vòng (bảng dưới), không vòng nào có Critical / High nên không cần phản biện. Đã sửa mọi Medium; Low của vòng 2: sửa 5 (số dòng `docs/ai`, hai câu chữ ở `content-authoring` §9g / design §4, câu dịch en-sun, en-one, xưng "Tôi" và "a charger" ở it-r1), để lại 3 (xem "Còn lại") |
| 14 | Bảo mật | Đạt | Lượt bảo mật riêng (sau vòng 2): 0 Critical / High / Medium, 2 Low theo mẫu sẵn có của file nháp (câu nháp nằm trong bundle, âm thanh câu nháp nếu tạo) |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | Đúng sai (`3707e4f` + thay đổi chưa commit) | 0 | 0 | 2 | 4 | 0 |
| 1 | Nội dung + bảo mật (cùng phạm vi) | 0 | 0 | 4 | 6 | 0 |
| 2 | Phần sửa của vòng 1 + chỗ gọi tới | 0 | 0 | 0 | 7 | 0 |
| — | Bảo mật riêng (toàn bộ diff) | 0 | 0 | 0 | 2 | 0 |

Vòng 1 có 2 reviewer. Đã sửa: spec design §4 lệch code (M); `examples2` ghi vào bộ từ lọt qua cửa duyệt, nay `validateDeck` báo
lỗi + test (M); dòng cách đọc lặp khi câu toàn かな (L); thêm test "file đã duyệt, bản thường" (L); 10 câu / dịch (ja `先生`,
`みかん`, `ありがとう`, `食べます`; IT `CPU`, `charger`, `printer`; en `sun`, `one`).

## Còn lại

- Low vòng 2 để lại: bước kiểm chưa bắt từ phải thuộc đúng lô ghi trên tên file (không gây lộ nháp); E2E bản thường chỉ kiểm "không có" (phần có câu phủ ở bản xem trước); thẻ đang mở không thấy câu nếu hồ sơ nạp chậm (cố ý).
- Bảo mật Low: câu nháp nằm sẵn trong bundle bản thường, như các file nháp khác; trước khi phát hành âm thanh có câu nháp, kiểm lại câu.

- Chủ sản phẩm duyệt 54 câu (`docs/requirements/engagement-examples2-r1-review.md`). Duyệt xong: đổi `status` của file lô thành
  `reviewed`, cập nhật `e2e/second-example.spec.ts` (đang khẳng định `en-r1` còn `draft`) và đánh dấu việc 2.4.
- "Từ của ngày" ở trang chủ đọc `cardSegments` của thẻ gốc, chưa đọc câu thứ hai (spec chỉ nói thẻ kiến thức).
- Chưa tạo âm thanh cho câu mới (giọng máy).
- Các vùng sau vùng đầu chưa có câu (lô sau là file mới).
