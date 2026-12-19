# Câu đọc của đảo cờ (chess việc 12.1)

Ngày 2026-12-19. Feature. Spec `chess` việc 12.1, design §11 (giọng đọc), §1 (máy chủ không nhập `board/`), §3.5 (tên quân).
Nhánh `feat/board-speech`, rẽ từ `feat/board-content-format` (`2cc927b`, PR #135 chưa merge). Chưa commit: mọi thay đổi còn
trong cây làm việc. Không tạo âm thanh, không chạy `tools/tts` (việc 12.2, chờ chủ sản phẩm duyệt lời).

## Đã làm

- **`phrases.ts`:** 22 câu `board…` theo bảng design §11, ghi chú là câu nháp chờ chủ sản phẩm duyệt trước khi tạo âm thanh.
  - `boardPromote` giữ đúng khoá, chữ và dòng ghi chú của nhánh `feat/board-view` (`2b4d098`), để hai nhánh gộp không lệch.
  - Bốn lý do hoà design không đặt tên khoá; đặt là `boardDrawStalemate`, `boardDrawRepetition`, `boardDrawFiftyMoves`,
    `boardDrawMaterial`.
  - `boardThinking` không có câu, vì design ghi "không đọc; chỉ hình".
- **`board/speech.ts`** (mới):
  - `pieceSegments`: đọc tên quân theo `pieceLabel`. Cờ vua chỉ đọc tên ngoại ngữ; cờ tướng đọc tên Việt rồi tên ngoại ngữ.
    Tiếng Nhật đọc theo kana.
  - `pieceNameSpeech`: tên vi / en / ja của 13 quân, tiếng Nhật cả hai bên (帥 すい / 将 しょう, 兵 へい / 卒 そつ).
  - `boardDataSpeech`: lấy lời trong dữ liệu cờ: tên vùng, `sayVi`, `explainVi`, `introVi`. Gom cả file còn `draft`.
  - `boardSpeech`: ghép hai phần trên.
- **`speech.ts`:** thêm `ExtraSpeech.board`. `collectSpeech` nhận các đoạn đã gom sẵn, vì file này không được nhập `board/`.
- **`scripts/export-speech-list.ts`:** truyền `board: boardSpeech()`. `pnpm speech-list` ra 12.356 đoạn, có `en|Chariot`,
  `ja|しょう`, `ja|ルーク`, `vi|Pháo`, `vi|Chạm vào quân`.
- **Test** `speech-board.test.ts`: tên quân đọc theo từng loại cờ, đủ tên vi / en / ja, lời của dữ liệu mẫu, mọi lời trong file
  đóng gói, câu §11 vào danh sách đọc, script truyền `boardSpeech()`.
- **Tài liệu:** `docs/audio.md` mục 3 (đảo cờ trong `speech-list`, số đoạn), `tasks.md` 12.1 `[x]`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Mỗi điểm của 12.1 có code và test trong `speech-board.test.ts`: câu §11, tên quân en / ja / vi, lời dữ liệu cờ, script nối `boardSpeech()`. `pnpm speech-list` chạy thật, có tên quân và câu mới |
| 2 | Test xanh | Đạt | `packages/content` 1178 passed; `apps/game` 162 files, 1748 passed; `tools/content-sources` 244 passed, 1 failed (`decompress.test.ts`: không có bzip2 trong container, lỗi môi trường đã biết, không liên quan) |
| 2a | Độ phủ 100% file bị đổi | Đạt | `coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%." |
| 2b | Lint, typecheck | Đạt | `pnpm -r typecheck` Done cả 5 gói; `pnpm format:check` sạch; `pnpm lint` sạch (lần verify cuối) |
| 3 | Chơi không cần mạng | Không đổi | Chỉ thêm chữ vào danh sách đọc; chưa có file âm thanh mới |
| 4 | Song ngữ, giọng đọc | Đạt | Câu mới và tên quân có trong `pnpm speech-list` (12.356 đoạn). **Chưa chạy `tools/tts`**: câu nháp chờ chủ sản phẩm duyệt (12.2), tới lúc đó dùng giọng của máy. Tên tiếng Nhật đọc theo kana |
| 5 | Nhóm tuổi | Không đổi | Không đổi luật theo nhóm |
| 6 | Nội dung bài học | Không đổi | Không đổi dữ liệu; file `data/board/` (từ PR #135) vẫn rỗng |
| 7 | Quảng cáo, mua bán | Không đổi | Không chạm |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Chỉ chuỗi tĩnh; không dữ liệu cá nhân, không log, không secret |
| 9 | Cấu hình, build | Đạt | Không thêm biến. `pnpm --filter @study/content build` xanh. Bước tạo âm thanh đã có ở `docs/audio.md` |
| 10 | Chạy thật, E2E | Không đổi | Không đổi giao diện; chưa có màn cờ dùng các câu này |
| 11 | Tài liệu | Đạt | `tasks.md` 12.1 `[x]`, `docs/audio.md` mục 3. `docs/feature-checklist.md` chưa có dòng cho đảo cờ (thêm ở việc 13 / 14) |
| 12 | Self review | Đạt | 1 chỗ tự sửa: hai file bị ghi CRLF khi sửa bằng script, đã đổi lại LF |
| 13 | Review + phản biện | Đạt | 1 vòng, 0 Critical / High; 2 Medium (1 đã sửa, 1 thành câu hỏi chờ chốt), 4 Low (3 đã sửa) |
| 14 | Bảo mật | Đạt | Cùng reviewer, có phần bảo mật riêng trong yêu cầu: 0 finding. Không chạy reviewer bảo mật riêng vì diff chỉ có chuỗi tĩnh |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI (sau khi PR #135 merge) |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff HEAD` + file mới | 0 | 0 | 2 | 4 | 0 |

- **Medium, chưa sửa, chờ chốt:** tên đảo cờ, tên nhân vật và câu chào (`BOARD_ISLAND_META`) chưa vào danh sách đọc, vì design
  §11 không liệt kê. Xem "Còn lại".
- **Medium, đã sửa:** test "dữ liệu đóng gói còn rỗng" sẽ đỏ khi soạn nội dung (11.1). Nay test so mọi lời có trong file.
- **Low, đã sửa:**
  - Test khoá `board…` so đúng thứ tự, nên nhánh khác thêm câu là vỡ. Nay chỉ kiểm có đủ khoá của §11.
  - Regex kiểm script quá chặt. Đã nới.
  - `docs/audio.md` còn ghi số đoạn cũ. Đã thêm số đoạn mới.
- **Low, ghi lại:** câu ngoài bảng §11 (kết quả Ván tự do §9.3, nút Hạt §8) sẽ thêm cùng việc giao diện tương ứng.

## Còn lại

- 12.2: chủ sản phẩm duyệt lời 22 câu và tên quân cờ tướng (en / ja còn nháp), rồi tạo âm thanh.
- Chờ chốt: có đưa `BOARD_ISLAND_META` (tên đảo vi / en / ja, tên nhân vật, câu chào) vào danh sách đọc không. Đề xuất: có,
  vì Mầm nghe tên đảo khi chạm, như `deck.titleVi`.
- Gộp với `feat/board-view`: cả hai nhánh thêm `boardPromote` ở cuối `phrases`. Khi gộp, git có thể báo xung đột nhỏ; giữ bản
  của nhánh này (đã gồm dòng của BoardView).
