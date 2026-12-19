# xiangqi.js — luật cờ tướng chép về

- **Nguồn:** https://github.com/lengyanyu258/xiangqi.js (không có trên npm, CH-Q33).
- **Commit:** `f9019ac2303d4b80ef0b82fd0515bfb55a80a62b` (2025-08-17, "fix(validate_fen): handle empty string cases in
  move number and half move counter validation (#13)"), bản `0.5.2-dev`.
- **Ngày chép:** 2026-12-18, bằng `git clone`, lấy blob của commit trên (đầu dòng LF như trong repo gốc).
- **Giấy phép:** BSD-2-Clause, bản đầy đủ ở [LICENSE](LICENSE) (Copyright (c) 2017 Jeff Hlywa; 2019-2023 lengyanyu258).
  Phải ghi ở màn Nguồn dữ liệu (việc 13.2).

## File

| File           | Gốc                          | Ghi chú                              |
| -------------- | ---------------------------- | ------------------------------------ |
| `xiangqi.js`   | `xiangqi.js` của commit trên | sửa một chỗ, xem dưới                |
| `LICENSE`      | `LICENSE` của commit trên    | không sửa                            |
| `xiangqi.d.ts` | tự viết                      | khai báo kiểu cho phần API repo dùng |

Không chép `xiangqi.min.js`, `README.md`, test Jest của repo gốc.

## Chỗ đã sửa

1. Cuối `xiangqi.js` thêm `export { Xiangqi };` (kèm comment): bản gốc chỉ xuất kiểu CommonJS / AMD (`exports`,
   `define`), mà `packages/content` là `"type": "module"`, nên Vite / Vitest không nhập được nếu không sửa. Hai dòng xuất
   cũ vẫn giữ (có `typeof` nên không lỗi khi chạy dạng ES module).

So với gốc: `git diff --no-index <bản clone>/xiangqi.js xiangqi.js` chỉ ra đúng 4 dòng thêm ở cuối.

## Lỗi đã biết của thư viện

- **`perft()` của thư viện đếm sai** (vd. thế mở đầu độ sâu 3 cho 79 446, đúng là 79 666; thế có quân chiếu sai ngay độ
  sâu 1): hàm kiểm tướng bị chiếu sau khi đi xét nhầm bên. Sinh nước hợp lệ `moves()` thì đúng: đếm perft bằng `moves()`
  khớp số đã công bố của 11 thế mẫu ở độ sâu 1–3 (test `src/board/rules/xiangqiVendor.test.ts`). Không dùng `perft()`.
- Lặp thế (`in_threefold_repetition`), luật 120 nửa nước (`in_draw`, `game_over`) của thư viện **không dùng**: cờ tướng
  xử lặp thế theo AXF (`rules/axf.ts`, design §4.4).
- `fen()` / `turn()` trả `r` cho Đỏ (FEN nạp vào nhận cả `w`), còn `rules/types.ts` dùng `w` → lớp bọc phải đổi.
- `piece` trong nước dạng đầy đủ viết hoa theo lượt lúc gọi, không theo bên đi (sai một bên trong `history({ verbose: true })`).
- Phần PGN (`load_pgn`, `pgn({ newline_char })`) có regex chạy chậm với chuỗi dài và dựng RegExp từ tham số không thoát
  ký tự: lớp bọc chỉ đưa vào FEN đã soạn và nước lấy từ `moves()`, không mở PGN cho dữ liệu ngoài.

## Bản build cho Node

`tsconfig.build.json` chỉ dịch `src/` và không bật `allowJs`, nên `dist/src/board/rules/xiangqi.js` trỏ tới
`dist/vendor/xiangqi/xiangqi.js` mà tsc không sinh ra. Lệnh `build` của gói chạy thêm `scripts/copy-vendor.mjs` sau `tsc`:
chép nguyên văn `xiangqi.js` + `LICENSE` vào `dist/vendor/xiangqi/` (việc 3.2). Không bật `allowJs` vì tsc sẽ dịch lại mã
chép về (bản trong `dist/` không còn nguyên văn) và phải tách `xiangqi.d.ts` tự viết khỏi bản khai báo tsc sinh ra.
Game và Vitest đọc nguồn qua điều kiện `source` của `exports`, Vite tự gói file `.js` nên không cần bước này. Máy chủ hiện
không nhập `board/` (design §1).

## Kiểm

`xiangqi.js` và `LICENSE` không qua lint / format (`eslint.config.js`, `.prettierignore`); `vendor/` không bị đo độ phủ
(`vitest.config.ts` chỉ đo `src/`). `VENDOR.md` và `xiangqi.d.ts` vẫn qua Prettier. Test riêng chạy trên mã chép về: `packages/content/src/board/rules/xiangqiVendor.test.ts` (perft, luật đi từng quân, chiếu,
chiếu hết, hết nước) và `axf.cases.test.ts` (thế + nước của ví dụ AXF hợp lệ). Lớp bọc `rules/xiangqi.ts` có test riêng
`xiangqi.test.ts`.

## Cập nhật lên commit mới

Clone repo gốc, chép `xiangqi.js` + `LICENSE` của commit mới, thêm lại dòng `export` ở cuối, sửa commit / ngày ở file này,
chạy test của `packages/content`.
