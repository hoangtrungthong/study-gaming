# Giải câu đố và kiểm lời giải duy nhất (chess việc 4.3)

Ngày 2026-12-19, feature. Nguồn: spec `chess` (`.kiro/specs/chess/design.md` §5.5, §3.3, §3.6 điểm 4, §7.2;
`tasks.md` việc 4.3). Nhánh `feat/board-ai-solve`, rẽ từ `feat/board-ai-search` (PR #134, chưa merge; commit nền
`c5b243f`). Thay đổi của việc này chưa commit (`git log --oneline main..HEAD` chỉ có commit của các nhánh nền).

## Đã làm

- `packages/content/src/board/ai/solve.ts`:
  - `solve(rules, goal, plies, opts?)`: tìm vét cạn (AND / OR) mọi nước của bên tới lượt đạt mục tiêu trong `plies` nửa
    nước, đối phương chọn nước tệ nhất cho bên giải. Chỉ qua `BoardRules`, nên dùng chung cho cờ vua và cờ tướng. Không cần
    hàm đánh giá: thắng / thua / hoà xét bằng `end()`, mục tiêu khác đếm quân theo `GOAL_VALUE` + ăn đổi ở lá (sâu
    `QUIESCENCE_DEPTH`, nước ăn làm hết ván chấm theo `end()`, có bắt tốt qua đường). Ở lá, đối phương có nước chiếu hết
    ngay thì không đạt.
  - Cắt tỉa: nước cuối của bên giải ở cờ vua mà không chiếu và lãi chưa đủ thì khỏi gọi `end()`; nước ăn / phong cấp thử
    trước. Trần số nút `maxNodes` (mặc định 200.000 mỗi lần `solve`) → `SolveLimitError`.
  - `verifyPuzzle(rules, { moves, opponentFirst, goal }, opts?)`: đi theo dữ liệu, mỗi nước của người chơi gọi `solve` với
    số nửa nước còn lại; trả `illegal` / `not-reached` / `not-unique` / `no-player-move` / `too-deep`, kèm các nước đạt (UCI)
    cho `--suggest` của `board-verify` (việc 10.3). `mate` ở nước cuối được nhiều nước chiếu hết (§7.2).
  - Thế cờ luôn trả như cũ (`undo` trong `finally`, cả khi ném lỗi).
- `solve.test.ts` (27 ca): chiếu hết 1 / 2 nước (một và hai lời giải), chiếu hết sớm hơn, hơn quân (bắt lại, ngưỡng, hoà
  thiếu quân, để bị chiếu hết hàng cuối), phong cấp, thoát (cả bắt tốt qua đường), hoà, trần số nút; `verifyPuzzle`: câu
  đúng, dạng Lichess (đối phương đi trước), lời giải không duy nhất bị loại, lời giải sai bị loại, nước sai dạng / không
  hợp lệ, quá sâu, lỗi khác đi lên người gọi; luật giả cho nhánh cờ tướng (hết nước = thua, luật cấm AXF, giá quân cờ
  tướng). Mọi thế cờ vua ít quân, cả file chạy ~5 s.
- Spec: `tasks.md` 4.3 `[x]`; design §5.5 ghi chữ ký, nghĩa mục tiêu (**đề xuất**), `verifyPuzzle`, cắt tỉa, trần số nút;
  `requirements.md` "Chờ chốt" thêm 5 điểm của việc 4.3.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | §5.5: `solve(rules, goal, plies)` trả danh sách nước đạt — ca "chiếu hết 1 / 2 nước", "hơn quân", "phong cấp", "thoát", "hoà". §3.6 điểm 4: mỗi nước của người chơi duy nhất, `mate` nước cuối chiếu hết — ca `verifyPuzzle` "không duy nhất bị loại", "lời giải sai bị loại". §15 dòng `ai/solve.ts`: câu duy nhất / không duy nhất. Chạy qua `BoardRules` cho cả hai loại cờ (luật giả `xiangqi`) |
| 2 | Test xanh | Đạt | `verify.sh bsv bsv`: `packages/content` 1220 passed; `apps/game` 162 file, 1748 passed; `tools/content-sources` 244 passed, 1 failed (`decompress.test.ts`, thiếu `bzip2` trong container — lỗi môi trường đã biết). Không `skip` / `todo` |
| 2a | Độ phủ 100% file bị đổi | Đạt | `solve.ts` 100 % dòng; `verify.sh`: "Đạt: mọi file bị đổi phủ 100%." |
| 2b | Lint, typecheck | Đạt | `verify.sh bsv bsv`: `eslint .` sạch, `pnpm -r typecheck` Done cả 5 gói, `format:check` sạch (lần chạy cuối, sau `prettier --write` 2 file mới) |
| 3 | Chơi không cần mạng | Không đổi | Hàm cho công cụ nội dung, không chạy trong app |
| 4 | Song ngữ, giọng đọc | Không đổi | Không có chữ / câu đọc cho người chơi |
| 5 | Nhóm tuổi | Không đổi | Không đụng trò / cấu hình tuổi |
| 6 | Nội dung bài học | Không đổi | Không đổi dữ liệu; `verifyPuzzle` sẽ được `validate.ts` (việc 5.2) dùng |
| 7 | Quảng cáo, mua bán | Không đổi | Không đụng |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Hàm thuần trên thế cờ, không mạng, không log, không lưu (reviewer bảo mật) |
| 9 | Cấu hình, build | Đạt | Không biến mới, không thư viện mới; `pnpm --filter @study/content build` xanh |
| 10 | Chạy thật, E2E | Không đổi | Không có gì người dùng thấy |
| 11 | Tài liệu | Đạt | `tasks.md` 4.3 `[x]` "Xong 2026-12-19"; design §5.5; `requirements.md` "Chờ chốt" (nghĩa mục tiêu, ngưỡng / bảng giá, nhiều nước đạt ở nước cuối, `draw` khi thắng được, trần số nút) |
| 12 | Self review | Đạt | Tự sửa 4 chỗ trước review: nhánh `left === 0` thừa trong ăn đổi, ca thoát có thế thành hoà thiếu quân, ca ăn Hậu thành hoà thiếu quân (thêm Tốt), ca mong `too-deep` ở nước cuối |
| 13 | Review + phản biện | Đạt | 2 vòng. Vòng 1: 3 High, 3 Medium, 4 Low; 3 High được nhận và sửa ngay (không đưa phản biện vì đã tái hiện được bằng test đỏ → xanh). Vòng 2: 0 Critical, 0 High; Medium / Low đã sửa (thứ tự `keeps` trước `opponentWinsNow`, đếm nút nước thử ở lá, `name` của lỗi, ca cờ tướng ở lá, ca `too-deep` so cả danh sách) hoặc ghi vào tài liệu (hoà ép không chiếu ở lá) |
| 14 | Bảo mật | Đạt | Reviewer riêng: 0 Critical, 0 High, 1 Low (câu dài làm treo công cụ) — đã sửa bằng trần số nút |
| 15 | CI xanh | Chưa đạt | Chưa push (không được giao commit / push), chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `solve.ts`, `solve.test.ts`, spec (chưa commit) — đúng sai, hiệu năng, test, thiết kế | 0 | 3 | 3 | 4 | 0 (3 High nhận, có test tái hiện: ăn đổi không xét hết ván, lá không thấy chiếu hết ngay, không có trần số nút) |
| 1 | cùng phạm vi — bảo mật | 0 | 0 | 0 | 1 | 0 |
| 2 | phần sửa của vòng 1 và chỗ gọi | 0 | 0 | 2 | 2 | 0 |

## Còn lại

- Nghĩa của `win-material` / `promote` / `escape` / `draw`, ngưỡng 200, bảng `GOAL_VALUE`, cách xử câu không phải chiếu
  hết có nhiều nước đạt ở nước cuối, trần số nút: **đề xuất**, chờ chủ sản phẩm (`requirements.md` "Chờ chốt").
- Hạn chế đã biết: ở lá chỉ thấy nước ăn và chiếu hết ngay của đối phương (đe doạ khác, hoà ép không chiếu không thấy);
  `draw` không thấy chiếu dai chưa lặp đủ ba lần; nước đối phương trong dữ liệu chỉ cần hợp lệ.
- Hiệu năng trên câu Lichess thật (chiếu hết 3 nước trở lên, thế đông quân) chưa đo: chưa có bảng hoán vị, mỗi nút gọi
  `end()` + `moves()` của chess.js. Đo khi làm việc 10.3 / 5.2.
- Chưa thử với cờ tướng thật (lớp bọc `xiangqi.ts`, việc 3.2, đang làm song song).
- Lệch với `search.ts` (không sửa): `endScore` và giá quân `ORDER_VALUE` không xuất ra nên `solve.ts` có bảng giá / xét
  thắng thua riêng; có thể gộp với giá của `evalChess` (việc 4.2) sau.
- CI: chờ push.
