# Ba trò chữ cái: Tô Chữ, Tìm Chữ, Chữ và Hình (alphabet việc 4)

Ngày 2026-12-10, feature. Nguồn: spec `.kiro/specs/alphabet/` (AB-3, AB-4, AB-Q2, AB-Q4, AB-Q5 (a), AB-Q7; design §7,
§9.2; tasks 4.1–4.5). Nhánh `feat/alphabet-games` từ `feat/alphabet-strokes` (PR #36), một commit.

## Đã làm

- `games/trace/TraceGame.ts`: luật tô chung (từ `KanaTrace`), thêm đếm sai liên tiếp từng nét; `KanaTrace` là lớp con
  rỗng. `games/trace/TraceBoard.vue`: bảng tô tách từ `KanaView.vue` (khung SVG, chấm xanh, mũi tên, nét mẫu, hoạt ảnh,
  nút ẩn "Tô giúp nét"), chỉ nhận nét của một ngón (ngón thứ hai / bàn tay chạm vào không chen điểm); `KanaView` dùng lại,
  `data-testid` `kana-*` giữ nguyên.
- Tô Chữ (`trace/TraceView.vue`, `TRACE_CONFIG`, Hạt ngưỡng 0,25): mỗi chữ tô hoa rồi thường; xong hoa đọc tên chữ +
  "Giờ tô chữ thường nhé"; xong thường hiện hình từ ví dụ và đọc "A … apple … quả táo", đọc xong mới sang chữ sau; sai
  thì nhắc, sai 2 lần một nét thì nét mẫu tự nháy; không Đèn Pin.
- Tìm Chữ và Chữ và Hình (`find/LetterChoiceGame.ts`, `find/LetterChoiceView.vue`, vỏ `FindView` / `PictureView`,
  `FIND_CONFIG` / `PICTURE_CONFIG`): mỗi chữ hỏi 2 lượt, chữ nhiễu từ chữ đã học (`learnedLetters`), 2 lựa chọn ở nhóm
  đầu rồi 3; lượt chữ thường hiện chữ thường; "Find B" / "B is for ball" + dòng dịch; sai 2 lần thì ô đúng sáng lên; đúng
  thì đọc "B … ball" rồi tự sang lượt sau; "Nghe lại" khoá khi đang khen.
- Kết quả theo id `en-letter-<chữ>`, sao `starsByMistakes`, `usedHint: false`.
- `registry.ts` thêm 3 trò; `gamesFor` (Chơi tự do) bỏ 3 trò chữ cái. Bỏ ngoại lệ tạm ở `IslandView.test.ts`.
- `@study/content`: `letterSegments`, `letterIntroSegments`, `letterNameSegment`, `FIND`, `IS_FOR`, `learnedLetters`; câu
  `traceIntro`, `traceWrong`, `traceLower`, `findIntro`, `pictureIntro`.
- Tài liệu: design §7.2 (luật chung), tasks 4, 4.1–4.5 `[x]` + ghi chú.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | 4.1: `KanaTrace.test.ts`, `KanaView.test.ts` giữ nguyên (thêm `pointerId` vào một lần huỷ nét), `TraceGame.test.ts`; 4.2: `TraceView.test.ts`; 4.3 / 4.4: `LetterChoiceGame.test.ts` (`seededRng`), `FindView.test.ts`; 4.5: `shared.test.ts`, `IslandView.test.ts`. Góc chữ cái (lối vào) ở việc 5 |
| 2 | Test xanh | Đạt | content `563 passed`; game `901 passed`. Không thêm skip / todo |
| 2a | Độ phủ 100% file bị đổi | Đạt | `coverage-changed feat/alphabet-strokes`: mọi file 100%, chạy lại sau bản sửa review (`LetterChoiceView.vue`, `TraceBoard.vue`, `TraceGame.ts`, `LetterChoiceGame.ts`, `KanaView.vue`, `registry.ts`, `alphabet.ts`, `phrases.ts`…) |
| 2b | Lint, typecheck | Đạt | `pnpm lint`, `pnpm typecheck`, `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Đạt | Ba trò là chunk JS lazy trong precache như mọi trò; nét chữ (`letter-strokes.json`) nạp lazy trong chunk; E2E `offline.spec.ts` xanh |
| 4 | Song ngữ, giọng đọc | Đạt | Lời mời tiếng Anh + dòng dịch tiếng Việt (AB-Q7); câu mới trong `phrases` nên vào `pnpm speech-list`. Tên chữ, từ ví dụ, "is for", "Find" chưa gom vào danh sách tạo sẵn (việc 6.2), đang dùng giọng của máy |
| 5 | Nhóm tuổi | Đạt | `TRACE_CONFIG` / `FIND_CONFIG` / `PICTURE_CONFIG` đủ 4 nhóm, Hạt ngưỡng tô dễ hơn Mầm, tối đa 3 lựa chọn (`shared.test.ts`); Cây chỉ hiện mũi tên sau khi sai (`TraceView.test.ts`); không đồng hồ |
| 6 | Nội dung bài học | Không đổi | Không đổi dữ liệu |
| 7 | Quảng cáo, mua bán | Đạt | Ba trò dùng `ResultPanel` chung; luật quảng cáo từ chối Hạt / Mầm (`ads/rules.ts`); `pnpm ads:check` sạch |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Chỉ phát `LevelResult` như các trò khác; xem mục 14 |
| 9 | Cấu hình, build | Đạt | Không biến mới; `pnpm build` xanh |
| 10 | Chạy thật, E2E | Đạt | `CI=1 pnpm exec playwright test` sau bản sửa review: `114 passed, 8 skipped` (5.5m), gồm Vẽ Kana trên bảng tô mới, khổ máy tính + điện thoại; E2E riêng ba trò ở việc 7 (xem "Còn lại") |
| 11 | Tài liệu | Đạt | design §7.2, tasks việc 4 |
| 12 | Self review | Đạt | Tự sửa 2 chỗ: kiểu `TraceGame<TraceChar>` ở `TraceView`, chờ ✓ ít nhất `FEEDBACK_MS` kể cả khi tắt tiếng |
| 13 | Review + phản biện | Đạt | 1 vòng, không Critical / High; 2 Medium, 4 Low đã sửa (bảng dưới) |
| 14 | Bảo mật | Đạt | Lượt riêng: 0 finding (1 ghi chú: `letterById(u)!` văng khi file nội dung có chữ lạ, nội dung đóng gói đã qua `validateAlphabet`) |
| 15 | CI xanh | Chưa đạt | Chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 (đúng sai, test, UX, hiệu năng) | `feat/alphabet-strokes` + chưa commit | 0 | 0 | 2 | 6 | 0 |
| 1 (bảo mật) | như trên | 0 | 0 | 0 | 0 | 0 |

Đã sửa: Tô Chữ chờ đọc xong "A … apple" (và ít nhất 1,6 giây) mới sang hình sau, có chặn khi rời màn; bảng tô chỉ nhận một
ngón; chữ cuối cũng hiện hình và được khen trước bảng kết quả; nút xem thứ tự nét khoá khi đang khen; "Nghe lại" khoá khi
đang khen; test Chơi tự do kiểm cả 3 trò ở mọi đảo. Không sửa: mỗi `pointermove` vẽ lại bảng (đã nhẹ hơn trước vì chỉ bảng
vẽ lại, không cả màn; tối ưu khi thử trên máy yếu); màn 2 lựa chọn không bao giờ tới "sáng ô đúng" (sai một lần chỉ còn ô
đúng, không cần).

## Còn lại

- E2E riêng ba trò (Tô Chữ bằng nút ẩn + một nét chuột, Tìm Chữ sai rồi đúng, Chữ và Hình) ở việc 7, sau khi có góc chữ
  cái (việc 5) làm lối vào. Hiện người chơi chưa vào được ba trò (file chữ cái `draft`, chưa có lối vào).
- Gom tên chữ, từ ví dụ, "is for", "Find" vào danh sách âm thanh và chạy `tools/tts` (việc 6).
