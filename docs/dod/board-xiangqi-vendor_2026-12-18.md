# Cờ tướng: chép xiangqi.js và ví dụ luật AXF (chess 3.1, 3.4)

Ngày 2026-12-18. Feature, spec `.kiro/specs/chess/` việc 3.1 (chép thư viện cờ tướng, CH-Q33) và 3.4 (chép mọi ví dụ của
bản luật AXF thành ca test, design §4.4). Nhánh `feat/board-rules-xiangqi-vendor` từ `395ad27`; **chưa commit** (chờ người
dùng duyệt).

## Đã làm

- `packages/content/vendor/xiangqi/`: `xiangqi.js` + `LICENSE` của https://github.com/lengyanyu258/xiangqi.js commit
  `f9019ac2303d4b80ef0b82fd0515bfb55a80a62b` (BSD-2), sửa một chỗ (thêm `export { Xiangqi };` để nhập dạng ES module);
  `xiangqi.d.ts` tự viết; `VENDOR.md` ghi URL, commit, ngày, chỗ sửa, lỗi đã biết, cách cập nhật.
- Lỗi của thư viện tìm được khi test: `perft()` đếm sai (thế mở đầu độ sâu 3 ra 79 446, đúng 79 666) vì xét chiếu nhầm bên;
  `moves()` đúng. Test đếm perft bằng `moves()`, khớp 11 thế mẫu của Chess Programming Wiki ở độ sâu 1–3.
- `eslint.config.js`, `.prettierignore` bỏ qua `vendor/xiangqi/xiangqi.js` (+ `LICENSE` với Prettier); `vitest.config.ts`
  ghi rõ `vendor/` không đo độ phủ.
- `src/board/rules/xiangqiVendor.test.ts`: perft, cản chân Mã, ngòi Pháo, Tượng không qua sông / bị cản mắt, Sĩ / Tướng
  trong cung, Tốt trước / sau sông, lộ mặt tướng, chiếu, chiếu hết, hết nước, đi / ăn / lùi, nước dạng chuỗi, đặt / bỏ quân.
- `src/board/rules/axf.cases.ts`: **107 ca** = 104 hình (mục 6–40) + 3 "Additional illustrations" của sách AXF "Rules of
  Xiangqi" bản tiếng Anh 5/12/1996 (https://asianxiangqi.org/English/AXF_rules_Eng.pdf). Mỗi ca: FEN, nước UCI, chuỗi
  nước nguyên văn, kết luận (`draw` 48, `red-loses` 54, `black-loses` 5), lời bình nguyên văn, chỗ sửa lỗi in, chỗ chưa
  rõ. 10 ca có chuỗi in ra dừng trước khi lặp thế (`repeats: false`). Chỉ là dữ liệu, chưa có `rules/axf.ts` (việc 3.5).
- `src/board/rules/axf.cases.test.ts`: đủ 107 mã, mục luật đúng thứ tự, kết luận khớp lý do, mọi FEN hợp lệ, bên không tới
  lượt không bị chiếu, mọi nước đi được trên thư viện chép về, cờ `repeats` khớp chuỗi.
- Câu mới CH-Q45…CH-Q48 ở `requirements.md` mục "Chờ chốt" (bản luật chuẩn, ca dừng trước khi lặp, kết luận thiếu /
  mâu thuẫn, chỗ đọc ảnh quét chưa chắc), trỏ ở `docs/game-design.md` 12.2 số 18; design §4.4 ghi nguồn; `tasks.md` đánh
  dấu 3.1, 3.4.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | 3.1: LICENSE, VENDOR.md (URL + commit + ngày), lint / format / coverage bỏ qua mã thư viện, test perft + luật đi. 3.4: 107 / 107 ví dụ của sách, câu hỏi CH-Q45…CH-Q48 cho chỗ không rõ |
| 2 | Test xanh | Đạt | `verify.sh bxv bxv`: `packages/content` 1226 passed, `apps/game` 1742 passed (162 file), `tools/content-sources` 219 passed + 1 đỏ đã biết của môi trường (`decompress.test.ts`, thiếu `bzip2` trong container, không liên quan); không thêm `skip` / `todo` |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%" (`axf.cases.ts` 2 / 2 câu lệnh); `vendor/` không thuộc phạm vi đo |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch, `pnpm -r typecheck` 5 gói Done, `pnpm format:check` sạch; `tsc -p tsconfig.build.json` xanh |
| 3 | Chơi không cần mạng | Không đổi | Chưa có màn nào dùng thư viện; chỉ test nhập |
| 4 | Song ngữ, giọng đọc | Không đổi | Không có chữ giao diện / câu đọc mới |
| 5 | Nhóm tuổi | Không đổi | Không có trò / màn mới |
| 6 | Nội dung bài học | Không đổi | Không đổi bộ từ; ca AXF là dữ liệu test, trích sách luật có ghi nguồn |
| 7 | Quảng cáo, mua bán | Không đổi | Không chạm |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Review bảo mật: không mạng, không `eval`, không secret; email trong LICENSE là ghi công bắt buộc |
| 9 | Cấu hình, build | Đạt | `pnpm --filter @study/content build` xanh; không có biến mới. Ghi chú bản build Node cho việc 3.2 ở `VENDOR.md` |
| 10 | Chạy thật, E2E | Không đổi | Không có thay đổi người dùng thấy |
| 11 | Tài liệu | Đạt | `tasks.md` 3.1 / 3.4 `[x]`, `requirements.md`, `design.md` §4.4 + §17, `docs/game-design.md` 12.2, `VENDOR.md`. Màn Nguồn dữ liệu ghi xiangqi.js ở việc 13.2 |
| 12 | Self review | Đạt | Tự sửa 9 chỗ: 6 thế test sai luật (Tượng ở e4, hai tướng đối mặt, 6 Tốt…), 2 FEN đọc nhầm (hình 8, 11), dòng chữ mã hoá hỏng trong một ca |
| 13 | Review + phản biện | Đạt | Xem bảng Review. High duy nhất (perft quá 5 s khi đo độ phủ) tái hiện được bằng lệnh, đã sửa (`timeout` 60 s) và chạy lại có `--coverage`: 132 passed; không chạy 3 phản biện vì lỗi đã tái hiện và sửa |
| 14 | Bảo mật | Đạt | Reviewer riêng: 0 Critical / High / Medium, 3 Low (PGN regex chậm, `__proto__` vô hại, ignore rộng), ignore đã thu hẹp, PGN ghi ở `VENDOR.md` |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | diff so với `395ad27` (chung) | 0 | 1 (đã sửa) | 2 | 6 | 0 |
| 1 | diff so với `395ad27` (bảo mật) | 0 | 0 | 0 | 3 | 0 |

Medium: (1) bản build Node sẽ thiếu `dist/vendor/...` khi file không phải test nhập thư viện → ghi ở `VENDOR.md`, xử ở
việc 3.2; (2) `requirements.md` xung đột với `origin/main` mới (`44c32b6`) ở dòng "Chờ chốt" → xử khi rebase. Low đã sửa:
thu hẹp ignore, comment `vitest.config.ts`, comment `xiangqi.d.ts` (`piece`, `r` / `w`), test bên không tới lượt không bị
chiếu, test nước dạng chuỗi / `put` / `remove` / `board` / `history`.

## Còn lại

- CH-Q45…CH-Q48 chờ chủ sản phẩm, chặn việc 3.5.
- Ca AXF chép tay từ ảnh quét: nước đi được máy kiểm (hợp lệ + lặp thế), quân đứng yên chỉ kiểm bằng mắt (tự kiểm hình 1–15,
  soát lại hình 50 của phần còn lại; reviewer soát hình 1, 2); danh sách nghi ngờ ở CH-Q48.
- Nhánh dựa trên `395ad27`, `origin/main` đã tới `44c32b6` (có `rules/types.ts`, `chess.ts`, phông): rebase trước khi mở
  PR, sửa xung đột ở `requirements.md` mục "Chờ chốt".
- Lớp bọc `rules/xiangqi.ts` (3.2) phải đổi `r` ↔ `w`, không dùng `perft()`, lặp thế, PGN của thư viện.
