# Bàn cờ BoardView (chess 6.1–6.3)

Ngày 2026-12-18, feature theo spec `.kiro/specs/chess/` (design §6, §6.1–6.3; CH-Q14, CH-Q15, CH-Q27, CH-Q36, CH-Q38), việc
6.1, 6.2, 6.3 trong `tasks.md`. Nhánh `feat/board-view`, rẽ từ `feat/board-islands-types` (PR #130, chưa merge). Chưa commit
(chờ người dùng duyệt); `git log --oneline main..HEAD` chỉ có commit của việc 1 (`b2fbce1`).

## Đã làm

- `apps/game/src/board/geometry.ts`: đọc phần xếp quân của FEN (cờ vua, cờ tướng hàng 0–9, FEN rút gọn bàn nhỏ), ô ↔ vị trí
  trên màn, lật bàn, `cellSize` (bàn rộng hết chiều ngang điện thoại, tối đa 560 px trên máy tính, ô bàn nhỏ tối đa 100 px),
  `sideToMove`, `puzzleSide` (CH-Q36). Kiểu `Side`, `BoardMove`, `PieceCode`… đặt tạm ở đây tới khi việc 2.1 / 5.1 merge.
- `glyphs.ts`: ký hiệu đặc ♚♛♜♝♞♟ + U+FE0E cho cả hai bên, chữ Hán bộ truyền thống Đỏ / Đen, chữ sông.
- `BoardView.vue`: một thành phần cho cờ vua / cờ tướng (SVG đường kẻ, sông 楚河 漢界, cung) / bàn nhỏ; nhận `fen`, `moves`,
  `orientation`, `player`, `highlights`, `lastMove`, `checkSquare`, `interactive`; phát `move`, `tap`. Chạm chọn / đi, chạm ô
  sai chỉ bỏ chọn; kéo thả bằng `useDrag`; dấu có hình: chấm (đi được), vòng nét đứt (ăn được), vòng + nền vàng (đang chọn),
  khung nét đứt (nước vừa đi), răng cưa + rung (bị chiếu, tắt khi giảm chuyển động), góc tô (ô bài học). Phông: "Noto Sans
  Symbols 2" / "Tomo Xiangqi" đứng đầu (tên của việc 6.4), rồi phông máy.
- `PromotionPicker.vue`: 4 quân lớn (≥ `--touch`), Tomo đọc `boardPromote` + tên quân khi hiện bảng và tên quân khi chọn;
  chỉ hiện quân có trong `moves`; bàn phím mũi tên (2 cột) + Enter, Esc / "Thôi" huỷ.
- `boardA11y.ts`: nhãn ô tiếng Việt ("c3, Mã trắng, đang chọn", "hàng 3 cột 2, Pháo đỏ"), câu `aria-live` ("Máy đi Tượng tới
  f5, ăn Tốt, chiếu", có bắt tốt qua đường, phong cấp), màu bàn chọn từ token (`BOARD_TOKENS`) + hàm tương phản.
- `boardKeys.ts`: mũi tên theo vị trí trên màn (bàn lật vẫn đúng), Home / End, Enter / Space, Esc; phím bảng phong cấp.
- `packages/content/src/phrases.ts`: câu nháp `boardPromote` "Bạn muốn Tốt thành quân nào?" (design §11).

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | design §6.1–6.3 có code + test: vẽ 3 loại bàn, lật bàn, cỡ theo khổ, chạm / kéo, dấu có hình, phong cấp, nhãn, phím, `aria-live` (`BoardView.test.ts`, `geometry.test.ts`, `boardA11y.test.ts`, `boardKeys.test.ts`) |
| 2 | Test xanh | Đạt | `apps/game`: 166 file, 1819 passed; `packages/content`: 1111 passed; `tools/content-sources`: 219 passed, 1 đỏ `decompress.test.ts` (bzip2 không có trong container, lỗi môi trường đã biết, không liên quan). Riêng `src/board`: 77 passed |
| 2a | Độ phủ 100% file bị đổi | Đạt | `src/board/**` 100% dòng; `verify.sh`: "Đạt: mọi file bị đổi phủ 100%" |
| 2b | Lint, typecheck | Đạt | `pnpm lint`, `pnpm -r typecheck`, `pnpm format:check` sạch (`verify.sh`) |
| 3 | Chơi không cần mạng | Không đổi | Không thêm file tĩnh; phông quân thêm ở việc 6.4. Bàn chưa gắn vào màn nào (việc 7) |
| 4 | Song ngữ, giọng đọc | Đạt | Câu mới `boardPromote` trong `phrases` nên vào `collectSpeech` / `pnpm speech-list`; câu nháp, chưa tạo âm thanh (chờ duyệt ở việc 12.2), lúc này đọc bằng giọng máy. Tên quân ngoại ngữ do trò truyền qua `pieceSpeech` |
| 5 | Nhóm tuổi | Đạt | Nút phong cấp ≥ `var(--touch)` theo nhóm; bàn nhỏ ô lớn (CH-Q15); bàn không đếm giờ. Cấu hình theo nhóm của từng trò ở việc 7 |
| 6 | Nội dung bài học | Không đổi | Không đổi dữ liệu bài học |
| 7 | Quảng cáo, mua bán | Không đổi | Bàn không nhập `adService` (design §13) |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không lưu, không gửi mạng; review bảo mật 0 finding |
| 9 | Cấu hình, build | Đạt | Không biến mới; `pnpm --filter @study/game build`: built in 21.89 s, precache 504 mục, không cảnh báo |
| 10 | Chạy thật, E2E | Chưa đạt | Bàn chưa có màn nào mở được nên chưa có E2E (`board.spec.ts`, việc 13.1). Đã xem ảnh chụp bằng trang xem thử tạm (đã xoá) ở 390 × 844 và 1280 × 800: cờ vua, lật bàn + chiếu, cờ tướng, bàn nhỏ 5 × 5, bảng phong cấp, quân đang kéo |
| 11 | Tài liệu | Đạt | `tasks.md` 6.1–6.3 `[x]` "Xong 2026-12-18". `docs/ai/`, `feature-checklist.md` cập nhật ở việc 13.3 |
| 12 | Self review | Đạt | Tự sửa 3 chỗ: hàng FEN dài quá bị bỏ qua (nay báo lỗi), thả nhanh trước khi chọn quân không đi, vòng chọn cờ tướng bị đĩa quân che |
| 13 | Review + phản biện | Đạt | 1 vòng, xem bảng dưới; 2 High đều đã sửa kèm test |
| 14 | Bảo mật | Đạt | Reviewer riêng: 0 finding |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | thay đổi chưa commit trên `feat/board-view` | 0 | 2 | 4 | 6 | 0 (không chạy phản biện: cả 2 High đã sửa thẳng) |
| Bảo mật | như trên | 0 | 0 | 0 | 0 | — |

Đã sửa: Enter ở nút "Thôi" chọn quân (High); kéo quân vẽ lại cả bàn mỗi `pointermove` (High: trạng thái ô tính một lần trong
`cells`, quân nổi đặt `style` thẳng); ô có tiêu điểm mất khi đổi cỡ / loại / hướng bàn; watcher `aria-live` parse thế cũ bằng
khung mới; tiêu điểm rơi sau khi chọn quân phong cấp; hàng `display: contents`; phím bảng 2 × 2, `aria-modal`; ngón thứ hai
làm đi hai nước; gỡ bàn cắt lời của trò; quân phong cấp ngoài `moves`; bắt tốt qua đường không báo ăn. Chưa sửa (Low): ô
trống / quân đối phương nhận chạm lúc `pointerdown` còn quân mình lúc nhả; bảng phong cấp chưa bẫy tiêu điểm Tab.

## Còn lại

- E2E và ảnh chụp trong app: khi trò đầu tiên (việc 7) gắn `BoardView`, và `board.spec.ts` (việc 13.1).
- Bàn mảnh cờ tướng (bàn nhỏ có sông / cung) chờ định dạng của việc 3.3; `boardShape('xiangqi', size)` đang báo lỗi.
- Bàn nhỏ 5 × 5 / 6 × 6 trên điện thoại 390 px không đủ ô ≥ 80 px (5 × 5 ra 74 px); câu hỏi cho chủ sản phẩm.
- Kiểu tạm ở `geometry.ts` đổi sang nhập từ `@study/content` khi việc 2.1 và 5.1 merge.
- Câu `boardPromote` chờ duyệt lời + tạo âm thanh (việc 12.2).
