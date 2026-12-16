# Câu ví dụ thứ hai (engagement việc 2.4, phần dev)

Ngày 2026-12-16, feature, spec `.kiro/specs/engagement/` (Yêu cầu 2.4, design §4 "Câu ví dụ thứ hai", EN-Q24 chốt (a)). Nhánh
`feat/engage-examples2` từ `origin/main` 6bebc7f, chưa commit. Việc 2.4 **chưa đánh dấu xong**: câu do AI soạn còn `draft`,
chờ chủ sản phẩm duyệt; các điểm đặt dữ liệu ghi ở "Chờ chủ sản phẩm".

## Đã làm

- Kiểu `Example2` / `Example2Entry` / `Examples2File` (`packages/content/src/types.ts`). Dữ liệu ở file riêng
  `data/examples2/{en,ja}.json` có `status` theo file như `dialogues/` (**tạm**: design ghi `LearnItem.examples2`, nhưng bộ từ
  không có `status` mà từ vùng 1–2 đã phát hành; xem câu hỏi 1).
- `packages/content/src/examples2.ts`: `examples2Files`, `examples2Shown` (file đã duyệt hoặc bản xem trước), `example2Of`,
  `masteredExample2` (thẻ ôn `ivl ≥ MASTERED_IVL`), `example2Segments` (tiếng Nhật đọc theo `reading`, rồi dòng dịch),
  `validateExamples2File` (status, subject, thẻ có thật và có câu thứ nhất, mỗi thẻ một câu, ≤ 60 ký tự, có từ đang học,
  khác câu thứ nhất, `textVi` có và khác nghĩa / dịch câu thứ nhất, kanji phải có `reading` かな). Kiểm trong `content.test.ts`
  (git hook).
- `speech.ts`: `cardSegments(deck, item, example2?)` đọc câu thứ hai sau dịch câu thứ nhất; `collectSpeech` nhận
  `examples2`; `scripts/export-speech-list.ts` gom cả file `draft` (như lời thoại, để chủ sản phẩm nghe khi duyệt).
- `apps/game/src/components/KnowledgeCard.vue`: hiện khung câu thứ hai (dịch theo công tắc tiếng Việt), Tomo đọc trong lượt
  đọc thẻ, nút 🔁 đọc lại cả thẻ như câu thứ nhất. Câu lấy một lần khi đổi từ (không theo dõi thẻ ôn: tránh câu hiện / mất
  khi kết quả màn ghi thẻ ôn lúc thẻ cuối còn mở).
- Dữ liệu nháp: 79 câu AI soạn (en 40, ja 39) cho mọi từ có câu ví dụ thứ nhất của vùng 1–2; đã rà một vòng bằng reviewer
  nội dung và sửa 24 câu. IT chưa có (thẻ IT chưa có câu thứ nhất), `ja-konnichiwa` chưa có (chưa có câu thứ nhất).
- Tài liệu: `docs/content-authoring.md` mục 9g, `docs/ai/00-overview.md`, `docs/feature-checklist.md`, design §4 (ghi cách
  làm tạm), tasks.md 2.4 (ghi chú phần dev xong, ô vẫn trống).

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt (phần dev) | Yêu cầu 2.4: `examples2.test.ts` (10 test), `KnowledgeCard.test.ts` (5 test), `content.test.ts` (file thật hợp lệ), `e2e/draft-preview.spec.ts` (hồ sơ đã thuộc, bản xem trước thấy câu 2). Phần duyệt câu thuộc chủ sản phẩm |
| 2 | Test xanh | Đạt | Docker `verify.sh`: `packages/content` 974 passed; `apps/game` 151 file, 1549 passed; `tools/content-sources` 183 passed, 1 đỏ `decompress.test.ts` (bzip2 không có trong container, lỗi môi trường, không liên quan) |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%" |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch, `pnpm -r typecheck` 5 gói Done, `pnpm format:check` sạch (sau khi chạy prettier cho 2 file test) |
| 3 | Chơi không cần mạng | Đạt | Không có file tĩnh mới; câu nằm trong bundle JS (import JSON), tính trên máy từ gói tiến độ |
| 4 | Song ngữ, giọng đọc | Đạt | Mỗi câu có `textVi` (dòng dịch `translation: true`); `pnpm speech-list` gom câu + dịch (`examples2.test.ts` "speech-list gom câu thứ hai"). Chưa tạo file giọng: đọc bằng giọng máy tới lần chạy `tools/tts` sau. Câu có kanji có `reading` (kiểm ở `validateExamples2File`) |
| 5 | Nhóm tuổi | Không đổi | Thẻ kiến thức dùng chung mọi nhóm, không đổi tốc độ / số lượng / cỡ chữ. Câu chỉ hiện khi từ đã thuộc (≥ 30 ngày) |
| 6 | Nội dung bài học | Đạt | `validateDeck` và `validateExamples2File` sạch (`content.test.ts`); câu tự soạn, không lấy từ nguồn có giấy phép; còn `draft` chờ duyệt |
| 7 | Quảng cáo, mua bán | Không đổi | Diff không chạm quảng cáo / mua bán |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Chỉ đọc `srs` của gói tiến độ trên máy, không gửi gì ra ngoài, không log; lượt review bảo mật không có finding Critical / High / Medium |
| 9 | Cấu hình, build | Đạt | Không có biến môi trường mới. Bản build xem trước (`vite build`, `VITE_SHOW_DRAFTS=1`) xanh trong E2E; `pnpm build` đầy đủ để CI chạy (máy thiếu bộ nhớ) |
| 10 | Chạy thật, E2E | Đạt | `e2e/draft-preview.spec.ts` (`--workers=1`): drafts-desktop 2 passed, drafts-phone 2 passed (lần chạy trước đỏ vì `ENOMEM` của web server, chạy lại xanh). Ảnh `example2-card` ở cả hai khổ. Bản thường không thấy câu nháp: unit test (`KnowledgeCard.test.ts`), không thêm E2E vì luồng giống hệt, chỉ khác cờ build |
| 11 | Tài liệu | Đạt | content-authoring 9g, ai/00-overview, feature-checklist, design §4, tasks.md (2.4 chưa đánh dấu, có ghi chú) |
| 12 | Self review | Đạt | Tự đọc lại diff, sửa 1 chỗ (bỏ phép `.map(replace)` thừa trong test) |
| 13 | Review + phản biện | Đạt | 1 vòng, 2 reviewer (code: đúng sai + test + thiết kế + hiệu năng + offline; nội dung câu). Không finding Critical; 1 High nội dung (câu `ja-arigatou` quá suồng sã với thầy cô) đã sửa theo đề xuất, không cần phản biện vì sửa luôn. Medium đã sửa: câu hiện / mất khi thẻ ôn đổi lúc thẻ đang mở; 14 câu gần trùng câu thứ nhất / dịch chưa tự nhiên |
| 14 | Bảo mật | Đạt | Reviewer riêng: 0 Critical / High / Medium; 2 Low (câu nháp nằm trong bundle phát hành như lời thoại; speech-list gom câu nháp) ghi ở "Còn lại" |
| 15 | CI xanh | Chưa đạt | Chưa push (không được commit / push trong việc này), chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `origin/main` + file mới (code) | 0 | 0 | 1 (đã sửa) | 4 (2 đã sửa: kiểm nguyên từ, `textVi` trùng dòng trước) | 0 |
| 1 | Nội dung 79 câu | 0 | 1 (đã sửa) | 9 (đã sửa) | ~20 (sửa 14) | 0 |
| 1 | Bảo mật | 0 | 0 | 0 | 2 | 0 |

## Chờ chủ sản phẩm

1. **Nơi đặt câu.** Design §4 ghi `LearnItem.examples2` "trong dữ liệu đảo", `status` theo file. Bộ từ (`en.json`…) không có
   `status`, từ vùng 1–2 đã phát hành, nên đang để **tạm** ở file riêng `data/examples2/<môn>.json` (như `dialogues/`).
   Đề xuất: giữ file riêng (duyệt cả lô một lần, không đụng bộ từ đã phát hành). Khác: thêm trường vào `LearnItem` kèm
   `status` từng câu.
2. **Duyệt 79 câu** ở `data/examples2/{en,ja}.json`, xong đổi `status` thành `reviewed`. Đề xuất duyệt bằng bảng: hiện
   `review-sheet` chưa có bảng cho câu thứ hai (làm thêm nếu cần). Bản xem trước chỉ thấy câu khi hồ sơ có thẻ ôn ≥ 30
   ngày, khó thử tay.
3. **Âm thanh câu nháp.** `speech-list` gom cả câu còn `draft` (như lời thoại, chữ cái) để nghe khi duyệt; Săn Bọ thì không.
   Đề xuất: giữ như lời thoại.
4. **Phạm vi lô sau:** vùng 3–5 và tầng sau có làm câu thứ hai không; IT chưa có câu thứ nhất nên chưa có câu thứ hai;
   `ja-konnichiwa` chưa có câu thứ nhất.
5. **Từ của ngày** (trang chủ) đọc thẻ kiến thức nhưng chưa đọc câu thứ hai khi đã thuộc. Đề xuất: thêm (một dòng ở
   `WordOfDay.vue`), chờ đồng ý.
6. Cách xưng hô trong dịch "Cho tôi …" (câu thứ nhất cũng vậy): đổi cả bộ sang "Cho con xin … ạ" hay giữ.

## Còn lại

- Chủ sản phẩm duyệt câu và trả lời mục "Chờ chủ sản phẩm"; xong thì đánh dấu 2.4.
- Test `examples2.test.ts` ("còn draft") và `KnowledgeCard.test.ts` ("bản thường … còn draft") gắn với trạng thái file thật
  như test lời thoại: khi đổi sang `reviewed` phải sửa các test này cùng lúc.
- Câu nháp nằm trong bundle JS phát hành (không hiện, không đọc), như lời thoại nháp.
- Chưa tạo âm thanh cho câu mới (`tools/tts`).
