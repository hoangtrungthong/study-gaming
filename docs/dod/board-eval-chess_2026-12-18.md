# Hàm đánh giá cờ vua cho máy đối thủ (chess việc 4.2, nửa cờ vua)

Ngày 2026-12-18. Feature. Spec `chess` việc 4.2, phần cờ vua (design §5.2; CH-Q12). Nhánh `feat/board-ai-eval` từ
`origin/main` `44c32b6`. Chưa commit (`git log --oneline origin/main..HEAD` rỗng), mọi thay đổi còn trong cây làm việc.
`evalXiangqi.ts` chưa làm (cần việc 3.2).

## Đã làm

1. **`packages/content/src/board/ai/evalChess.ts`**: `evalChess(rules: BoardRules): number`, centipawn số nguyên theo phía
   bên tới lượt (dương là tốt cho bên tới lượt), khớp kiểu `Evaluate = (rules: BoardRules) => number` của việc 4.1. Chỉ
   chấm giá quân + PST cho thế chưa kết thúc; chiếu hết / hoà và đổi dấu do `search.ts` xử. Đọc bàn từ phần xếp quân của
   `rules.fen()` (một lần gọi), không đổi thế cờ. Loại cờ khác `chess` thì ném lỗi.
2. **Giá quân + 7 bảng PST tự soạn** (Tốt, Mã, Tượng, Xe, Hậu, Vua trung cuộc, Vua tàn cuộc), nguồn ghi ở đầu file: thang
   giá quân của sách cờ (100 / 310 / 330 / 500 / 900), mỗi bảng viết tay theo nguyên tắc ghi ngay trên bảng. Bảng Vua trộn
   trung / tàn cuộc theo lượng quân lớn (Mã / Tượng 1, Xe 2, Hậu 4, đủ là 24; thừa do phong cấp thì chặn ở 24), làm tròn
   đối xứng quanh 0. Xuất `CHESS_PIECE_VALUES` để 4.1 dùng cho MVV-LVA nếu cần.
3. **`evalChess.test.ts`**: điểm tĩnh (thế mở đầu 0 cả hai lượt, đổi lượt đổi dấu, đối xứng màu kể cả ca làm tròn .5, Mã
   giữa > Mã góc, Tốt hàng 7 > hàng 2, Vua trung / tàn cuộc, chặn độ trung cuộc, ném lỗi loại cờ khác, không đổi thế) và
   negamax alpha-beta 1–3 nửa nước viết riêng trong file test (không tạo `search.ts`): ra quân hợp lý, chiếu hết 1 nước
   (cả Trắng / Đen), chiếu hết 2 nước (hai Xe dồn Vua, độ sâu 3, ~0,6 s), ăn Mã treo, không lấy Xe ăn Tốt có bảo vệ.
4. **`.kiro/specs/chess/tasks.md`** 4.2: ghi "Xong nửa cờ vua", để ô `[ ]` vì còn `evalXiangqi.ts`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | design §5.2 (giá quân + PST tự soạn, số nguyên centipawn) và `tasks.md` 4.2 (chiếu hết 1 / 2 nước, ăn quân treo) có test ở `evalChess.test.ts`. Nửa cờ tướng chưa làm, ghi ở `tasks.md` |
| 2 | Test xanh | Đạt | `sh verify.sh bev bev`: `packages/content` 1169 passed; `apps/game` 162 files, 1748 passed; `tools/content-sources` 244 passed, 1 failed là `decompress.test.ts` (thiếu `bzip2` trong container, lỗi môi trường đã biết, không liên quan) |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%." (`evalChess.ts` 100% dòng / nhánh) |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch; `pnpm -r typecheck` 5 gói Done; `pnpm format:check` "All matched files use Prettier code style!" |
| 3 | Chơi không cần mạng | Không đổi | Hàm thuần, chưa có màn nào nạp; đóng gói cùng worker ở việc 4.4 |
| 4 | Song ngữ, giọng đọc | Không đổi | Không có chữ giao diện / câu đọc mới |
| 5 | Nhóm tuổi | Không đổi | Mức máy theo tuổi ở `levels.ts` (việc 4.1) |
| 6 | Nội dung bài học | Không đổi | Không đổi dữ liệu bài học. Bảng PST tự soạn, reviewer bảo mật đối chiếu: không trùng Simplified Evaluation Function hay PeSTO |
| 7 | Quảng cáo, mua bán | Không đổi | Không chạm |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không gọi mạng, không log, không secret (review bảo mật vòng 1) |
| 9 | Cấu hình, build | Đạt | Không biến môi trường mới, không thư viện mới. `pnpm --filter @study/content build` xanh; verify `install=0` |
| 10 | Chạy thật, E2E | Không đổi | Chưa có thay đổi người dùng thấy; đo ms / nước ở việc 4.4 |
| 11 | Tài liệu | Đạt | `tasks.md` 4.2 ghi phần đã xong + phần còn. `docs/feature-checklist.md`, `docs/ai/` cập nhật ở việc 13.3 |
| 12 | Self review | Đạt | Tự sửa 2 chỗ: thêm `// prettier-ignore` cho bảng để giữ dạng 8 × 8; bỏ đoạn thừa trong test Vua |
| 13 | Review + phản biện | Đạt | 1 vòng, 0 Critical / High (bảng Review) |
| 14 | Bảo mật | Đạt | Reviewer riêng: 0 Critical / High / Medium, 1 Low giữ nguyên (xem Review) |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `origin/main` + cây làm việc (đúng sai, test, hiệu năng, thiết kế) | 0 | 0 | 1 | 3 | 0 |
| 1 | Bảo mật | 0 | 0 | 0 | 1 | 0 |

- Medium đã sửa: test "thừa Hậu sau phong cấp" không chạm tới chỗ chặn độ trung cuộc ở 24 (4 Hậu chỉ là 16). Thay bằng
  thế có độ trung cuộc 26 và kiểm chênh lệch Vua e1 → g1 đúng bằng bảng trung cuộc.
- Low đã sửa: `Math.round` đẩy .5 về phía dương nên thế và thế lật màu lệch 1 cp (`3qk2r/K7/…` −28 so với −29); đổi sang
  làm tròn đối xứng, thêm ca vào test đối xứng.
- Low đã sửa: `tasks.md` trỏ tới báo cáo DoD chưa có (nay đã có file này).
- Low giữ nguyên: kiểu `Evaluate` chưa có trong repo (nằm ở nhánh 4.1) — so lại khi 4.1 merge.
- Low giữ nguyên (bảo mật): hàm không tự kiểm FEN; `BoardRules` giả trả FEN rác thì ra lỗi / `NaN`. Lớp bọc chess.js luôn
  trả FEN sạch nên không ảnh hưởng thật.
- Hiệu năng: đo ~5 µs / lần `evalChess`, so với ~820 µs / lần `moves()`; sinh nước mới là nút thắt (design §5.1, việc 4.4).

## Còn lại

- `evalXiangqi.ts` (nửa cờ tướng của 4.2), sau việc 3.2.
- Khớp chữ ký với `search.ts` / `Evaluate` khi việc 4.1 merge.
- Số trong bảng chỉnh khi chơi thử (việc 4.5).
