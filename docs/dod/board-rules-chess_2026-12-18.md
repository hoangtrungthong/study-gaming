# Luật cờ vua bọc chess.js, bàn nhỏ (chess việc 2)

Ngày 2026-12-18. Feature. Spec `chess` việc 2.1 và 2.2 (design §3.2, §4.1–§4.3, §15; CH-Q12, CH-Q15). Nhánh
`feat/board-rules-chess` từ `origin/main` `395ad27`. Chưa commit (`git log --oneline origin/main..HEAD` rỗng), mọi thay
đổi còn trong cây làm việc.

## Đã làm

1. **chess.js 1.4.0** (BSD-2, đã duyệt ở CH-Q12) vào `packages/content` (ghim đúng bản, không `^`), `pnpm-lock.yaml`
   cập nhật bằng pnpm trong container.
2. **`board/rules/types.ts`**: `Variant`, `Side`, `BoardMove`, `MoveInfo`, `GameEnd`, `BoardRules` theo design §4.1.
   `PieceCode`, `BoardSize`, `Piece` tạm khai báo ở đây (việc 1.1 sở hữu `board/types.ts`), chuyển khi việc 1.1 merge.
3. **`board/rules/chess.ts`**: `createChessRules(fen?)` bọc chess.js. `end()` xét chiếu hết trước (chiếu hết đúng nửa
   nước thứ 100 vẫn thắng), rồi hết nước, thiếu quân, lặp ba lần, 50 nước. Nước sai ném lỗi, thế cờ giữ nguyên; thiếu
   quân phong cấp hoặc có quân phong cấp ở nước thường đều là nước sai. `MoveInfo` có `castle`, `enPassant` cho bàn cờ.
4. **`board/rules/uci.ts`**: `uciToMove` / `moveToUci` (design §3.2, cả hàng 0 của cờ tướng).
5. **`board/rules/small.ts`**: bàn 4 × 4…6 × 6 — `parseSmallFen` / `smallFen` (FEN rút gọn: chỉ phần xếp quân),
   `smallMoves` (Xe, Tượng, Hậu, Vua, Mã, Tốt; quân cùng bên chặn, quân khác bên ăn được), `playSmall` (trả bàn mới).
6. **Test**: `chess.test.ts` (perft độ sâu 1–3 của thế mở đầu + 4 thế mẫu qua chính `BoardRules`; nhập thành, qua đường,
   phong cấp, 4 kiểu hoà, chiếu hết), `small.test.ts` (từng quân trên 4 × 4, 5 × 5, 6 × 6; chặn / ăn; FEN sai),
   `uci.test.ts`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | `tasks.md` 2.1 (perft, nhập thành, qua đường, phong cấp, 4 kiểu hoà, chiếu hết) và 2.2 (từng quân trên 4 × 4…6 × 6) đều có test ở `packages/content/src/board/rules/*.test.ts` |
| 2 | Test xanh | Đạt | `sh verify.sh brc brc`: `packages/content` 1138 passed; `apps/game` 162 files, 1742 passed; `tools/content-sources` 219 passed, 1 failed là `decompress.test.ts` (thiếu `bzip2` trong container, lỗi môi trường đã biết, không liên quan) |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%." (`chess.ts`, `small.ts`, `types.ts`, `uci.ts`) |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch; `pnpm -r typecheck` 5 gói Done; `pnpm format:check` "All matched files use Prettier code style!"; `pnpm --filter @study/content build` xanh |
| 3 | Chơi không cần mạng | Không đổi | Chưa có màn nào nạp luật; chess.js là mã JS đóng gói cùng app khi được nhập (việc 6–8) |
| 4 | Song ngữ, giọng đọc | Không đổi | Không có chữ giao diện / câu đọc mới; chỉ thông báo lỗi cho người soạn dữ liệu |
| 5 | Nhóm tuổi | Không đổi | Luật thuần; cấu hình tuổi ở việc 7 |
| 6 | Nội dung bài học | Không đổi | Không đổi dữ liệu bài học. Giấy phép chess.js BSD-2-Clause (`node_modules/chess.js/package.json`), ghi công ở màn Nguồn dữ liệu là việc 13.2 |
| 7 | Quảng cáo, mua bán | Không đổi | Không chạm |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không gọi mạng, không log, không secret (review bảo mật vòng 1) |
| 9 | Cấu hình, build | Đạt | Không biến môi trường mới. `pnpm install --frozen-lockfile` trong verify: `install=0`. chess.js không có script cài đặt, không phụ thuộc con |
| 10 | Chạy thật, E2E | Không đổi | Chưa có thay đổi người dùng thấy; E2E bàn cờ ở việc 13.1 |
| 11 | Tài liệu | Đạt | `.kiro/specs/chess/tasks.md` 2, 2.1, 2.2 đánh `[x]` "Xong 2026-12-18" kèm ghi chú. `docs/feature-checklist.md`, `docs/ai/` cập nhật ở việc 13.3 (chưa có tính năng người dùng thấy) |
| 12 | Self review | Đạt | Tự sửa 4 chỗ: FEN thế perft 3 sai (thiếu Vua Đen), ca "ăn quân cuối thành thiếu quân" không ăn quân, thứ tự hoà trong comment `end()`, kiểu ép trong test |
| 13 | Review + phản biện | Đạt | Vòng 1 xem bảng Review. Finding High duy nhất (tốc độ cho AI) không phải lỗi của việc 2, xem "Còn lại" |
| 14 | Bảo mật | Đạt | Reviewer riêng: 0 Critical / High / Medium, 1 Low (ô sai cho `NaN` làm vòng quét không dừng) đã sửa + có test |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `origin/main` + cây làm việc (đúng sai, test, thiết kế, hiệu năng) | 0 | 1 | 0 | 6 | 0 |
| 1 | Bảo mật | 0 | 0 | 0 | 1 | 0 |

- High (hiệu năng): `moves()` / `play()` dùng nước dạng đầy đủ của chess.js (mỗi nước tính SAN + FEN trước / sau), đo
  ~4,3 ms / lần gọi `moves()` ở Kiwipete, chậm ~30 lần so với `perft()` gốc của thư viện. Không chạy phản biện vì chính
  tôi đo lại được (Kiwipete perft 3: 9 s qua lớp bọc, 0,18 s qua `perft()` của thư viện) — finding đứng. Không sửa ở việc 2:
  API công khai của chess.js không có đường nhanh hơn; design §5.1 và việc 4.4 đã dự trù bộ sinh nước 0x88 riêng cho AI.
- Low đã sửa: thế K + R sai luật trong test; ca Tượng ăn quân không thật sự ăn; `play` nhận `promotion` ở nước thường;
  thông báo lỗi FEN bàn nhỏ với chữ số 0 / > cỡ bàn; ô sai cho `NaN` (bảo mật). Low giữ nguyên: perft chậm (cho mỗi ca
  60 s), `createRules` chưa có (việc 3.2), `history()` chép mảng nhưng dùng chung đối tượng `MoveInfo`.

## Còn lại

- Hiệu năng AI (High ở trên): việc 4.1–4.4 phải đo sớm; nhiều khả năng cần bộ sinh nước riêng cho mức 4–6.
- `createRules(variant, fen?)` của design §4.1 chưa có; gộp ở việc 3.2 khi có `xiangqi.ts`.
- Kiểu `Side` / `PieceCode` / `BoardSize` / `Piece` chuyển sang `board/types.ts` khi việc 1.1 merge; chưa xuất ra
  `src/index.ts` (tránh trùng tên với việc 1.1).
- Cần chủ sản phẩm chốt (ghi trong báo cáo việc): Tốt trên bàn nhỏ đi một hay hai ô từ hàng đầu; cách biểu diễn "ô sao có
  quân" (đang dùng quân khác bên trên bàn); bài tập đi trên bàn đầy đủ không có Vua thì chess.js không nạp được.
