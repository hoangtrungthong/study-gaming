# Luật cờ tướng: lớp bọc xiangqi.js và `createRules` (chess việc 3.2)

Ngày 2026-12-19, feature. Nguồn: `.kiro/specs/chess/` (design §4.1, §4.2, §4.4; tasks 3.2; CH-Q13, CH-Q33). Nhánh
`feat/board-rules-xiangqi`, rẽ từ `feat/board-rules-xiangqi-vendor` (`59d1887`, việc 3.1 + 3.4, chưa merge), nhánh đó rẽ từ
`main` `44c32b6`. Chưa commit: phiên chính commit và mở PR. Ngoài phạm vi: luật châu Á `axf.ts` (việc 3.5, chờ CH-Q45…Q48),
bàn nhỏ cờ tướng (việc 3.3).

## Đã làm

- `packages/content/src/board/rules/xiangqi.ts`: `createXiangqiRules(fen?)` bọc xiangqi.js chép về sau `BoardRules`.
  - FEN ra ghi Đỏ là `w` (thư viện ghi `r`); nhận FEN `w` hoặc `r`.
  - FEN sai thì ném lỗi kèm lý do của thư viện (trích tối đa 100 ký tự FEN). Thêm kiểm mà thư viện thiếu: bên vừa đi đang
    bị chiếu (kể cả hai Tướng nhìn nhau) là thế không thể có, ném lỗi.
  - `piece` luôn chữ thường (thư viện viết hoa theo lượt lúc gọi, VENDOR.md).
  - `play` có `promotion` hoặc nước sai thì ném lỗi, thế cờ giữ nguyên.
  - `end()`: hết nước đi là thua — bị chiếu thì `mate`, không bị chiếu thì `no-moves` (CH-Q13). Không gọi `in_draw`,
    `in_threefold_repetition`, `insufficient_material`, `game_over` của thư viện.
  - Chỗ nối việc 3.5: `repetitionEnd()` (hiện trả `null`) gọi từ `end()`, và comment ở `moves()` cho phần lọc nước của máy.
- `packages/content/src/board/rules/index.ts`: `createRules(variant, fen?)` cho cờ vua và cờ tướng (design §4.1, gợi ý
  của PR #131). `types.ts` chỉ giữ kiểu; design §4.1 ghi chỗ đặt hàm.
- Bản build Node: `build` của `@study/content` chạy thêm `scripts/copy-vendor.mjs` sau `tsc`, chép nguyên văn
  `vendor/xiangqi/xiangqi.js` + `LICENSE` vào `dist/vendor/xiangqi/` (VENDOR.md "Bản build cho Node" sửa theo).
- Test `xiangqi.test.ts` (25 ca): perft độ sâu 1–3 qua `moves()` (thế mở đầu + 4 thế công bố), cản mã (cả nước đi lẫn
  chiếu), ngòi pháo, Tượng không qua sông / cản mắt, Tốt, cung, lộ mặt tướng, chiếu hết hai bên, hết nước = thua hai bên,
  luật lặp thế / 120 nửa nước của thư viện đã tắt (có đối chiếu thư viện báo hoà ở cùng thế), UCI hàng 0, FEN sau nước,
  `createRules`.
- Tài liệu: `tasks.md` 3.2 `[x]`, `VENDOR.md`, design §4.1, comment đầu `types.ts`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Mỗi ý của việc 3.2 và design §4.2 / §15 (`rules/xiangqi.ts`) có test trong `xiangqi.test.ts`: perft, cản mã, ngòi pháo, sông, cung, lộ mặt tướng, hết nước = thua, tắt lặp thế / số nước; `createRules` có test |
| 2 | Test xanh | Đạt | `packages/content` (`vitest run --coverage --maxWorkers=1`, Docker): `1312 passed`, 0 đỏ, không `skip`; riêng `xiangqi.test.ts` 25 passed. Ngoài gói: content-sources 1 đỏ là `decompress.test.ts` (bzip2 của máy, lỗi môi trường đã biết); `apps/game` `162 files, 1748 passed`. Lần chạy trước đó `WriteView.test.ts` (ca kanji) đỏ một lần, chạy lại xanh, nhánh không đụng `apps/game` |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%." (`xiangqi.ts`, `index.ts`; `types.ts` chỉ đổi comment) |
| 2b | Lint, typecheck | Đạt | `pnpm lint`, `pnpm -r typecheck` (5 gói Done), `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Không đổi | Chưa màn nào nhập luật cờ tướng; khi nhập, Vite gói `xiangqi.js` vào bundle như mã nguồn (đi qua điều kiện `source`) |
| 4 | Song ngữ, giọng đọc | Không đổi | Không có chữ / câu đọc mới |
| 5 | Nhóm tuổi | Không đổi | Luật thuần, chưa gắn trò |
| 6 | Nội dung bài học | Không đổi | Không sửa dữ liệu bài học. Giấy phép BSD-2 của xiangqi.js: `LICENSE` đi kèm cả trong `dist/` |
| 7 | Quảng cáo, mua bán | Không đổi | Không đụng |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không mạng, không log, không secret; lượt review bảo mật dưới |
| 9 | Cấu hình, build | Đạt | `pnpm --filter @study/content build` xanh, `dist/vendor/xiangqi/{xiangqi.js,LICENSE}` có mặt; Node nhập `dist/src/board/rules/xiangqi.js` và `index.js`, đi `h0g2` ra FEN đúng, 43 nước cho Đen, `createRules('chess')` chạy. Không biến môi trường mới. Chưa chạy `pnpm build` của game (chưa màn nào nhập file mới) |
| 10 | Chạy thật, E2E | Không đổi | Không có thay đổi người dùng nhìn thấy |
| 11 | Tài liệu | Đạt | `tasks.md` 3.2 "Xong 2026-12-19"; `VENDOR.md`; design §4.1; `docs/feature-checklist.md` / `docs/ai/` chưa nhắc luật cờ nên không đổi |
| 12 | Self review | Đạt | Tự sửa 2 chỗ: FEN test có Sĩ ở ô ngoài cung (thư viện từ chối), comment test rối ở ca Pháo ăn chiếu |
| 13 | Review + phản biện | Đạt | 1 vòng, không có Critical / High, không cần phản biện. Đã sửa Medium và các Low về test (bảng dưới) |
| 14 | Bảo mật | Đạt | Reviewer riêng: 0 Critical / High / Medium, 2 Low; đã sửa Low 1 (cắt FEN trong lời báo lỗi) |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff HEAD` + file mới (đúng sai, test, thiết kế, build) | 0 | 0 | 1 | 4 | 0 |
| 1 | bảo mật | 0 | 0 | 0 | 2 | 0 |

- Medium (đã sửa): FEN có bên vừa đi đang bị chiếu vẫn nạp được, rồi ăn được Tướng → constructor ném lỗi, có test.
- Low (đã sửa): test "luật thư viện đã tắt" giờ kiểm thư viện báo hoà ở cùng thế; thêm test FEN sau nước, Đen chiếu hết;
  cắt FEN trong lời báo lỗi.
- Low (ghi lại, không sửa): `play()` + `end()` sinh lại nước nhiều lần mỗi nút — đo ở việc 4.4 (AI); `dist/` không được
  dọn trước khi build (có từ trước); `xiangqi.js` chép về chưa có mã băm kiểm toàn vẹn (đề xuất ở "Còn lại").

## Còn lại

- Việc 3.5 (`axf.ts`) nối vào `repetitionEnd()` và `moves()`; chờ CH-Q45…CH-Q48.
- Đề xuất (chờ chủ sản phẩm quyết): ghi SHA-256 của `vendor/xiangqi/xiangqi.js` vào `VENDOR.md` và kiểm trong test.
- Nhánh rẽ từ nhánh việc 3.1 chưa merge; `origin/main` đã tới `6178d22` (PR #135), cần rebase khi mở PR.
- CI: chờ push.
