# Phông bàn cờ (cờ vua, cờ tướng)

Ngày 2026-12-18, feature, việc 6.4 của spec `.kiro/specs/chess/` (design §12, CH-Q32, CH-Q34). Nhánh `feat/board-fonts`
từ `origin/main` 395ad27, chưa commit (`git log --oneline main..HEAD` rỗng).

## Đã làm

- Thêm `@fontsource/noto-sans-symbols-2` 5.3.1 (OFL-1.1). `apps/game/src/theme/fonts.ts` nhập nguyên phần `symbols`
  (`symbols-400.css`, woff2 382.424 byte, không cắt) cho ký hiệu cờ vua ♔…♟.
- Cắt Noto Sans TC Bold 2.004 (repo chính thức `notofonts/noto-cjk`, tag `Sans2.004`) thành
  `apps/game/public/fonts/tomo-xiangqi.woff2` (4.300 byte, đúng 18 chữ: 帥仕相俥傌炮兵將士象車馬砲卒楚河漢界) +
  `apps/game/public/fonts/OFL-NotoSansTC.txt`. Lệnh cắt (`pyftsubset`, fonttools 4.61.1 trong container bỏ đi), URL, phiên
  bản, SHA-256 ghi ở `docs/ui-ux/board-fonts.md`. fonttools không vào phụ thuộc dự án.
- `fonts.ts`: `XIANGQI_FONT_FAMILY` ("Tomo Xiangqi"), `XIANGQI_CHARS`, `xiangqiFontFace(base)` (nét 700, `unicode-range` 18
  chữ, `font-display: block`), `installXiangqiFont` gắn `<style>` một lần theo `BASE_URL`. Ghi công thêm Noto Sans Symbols 2,
  Noto Sans TC ở màn "Nguồn dữ liệu" (`FONT_CREDITS`).
- `fonts.test.ts`: đọc bảng `cmap` của WOFF2 bằng Node thuần (`zlib.brotliDecompressSync`), không thêm thư viện: file cắt có
  đúng 18 chữ, không thừa; phần `symbols` có đủ 12 ký hiệu U+2654…U+265F; có giấy phép, tài liệu ghi đúng chuỗi cắt.
- `apps/game/scripts/check-app-size.mjs`: dòng "phần cờ (trong base)" (`isBoardFile`, `BOARD_LIMIT_MB` = 2, **đề xuất, chờ
  chốt**), test ở `check-app-size.test.ts`; ghi ở `docs/mobile-app.md` mục 9.
- Tài liệu: `docs/ui-ux/board-fonts.md` (mới), `docs/README.md`, `tasks.md` 6.4 `[x]`, `requirements.md` "Chờ chốt" (ngưỡng).

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | CH-Q34: nhập `symbols-400.css`, test `cmap` ♔…♟. CH-Q32: file cắt 18 chữ + OFL, test so `cmap` với `XIANGQI_CHARS`; lệnh cắt + nguồn ở `docs/ui-ux/board-fonts.md`; ngưỡng `check-app-size` có test |
| 2 | Test xanh | Đạt | `verify.sh bfn bfn`: game 162 file, 1748 passed; content 1094 passed; content-sources 219 passed, 1 failed — 1 đỏ là `decompress.test.ts` (bzip2 của môi trường container, lỗi đã biết, không liên quan) |
| 2a | Độ phủ 100% file bị đổi | Đạt | `coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%." |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch; `pnpm -r typecheck` 5 gói Done; `pnpm format:check` "All matched files use Prettier code style!" |
| 3 | Chơi không cần mạng | Đạt | `vite build`: `sw.js` precache có `fonts/tomo-xiangqi.woff2` và `assets/noto-sans-symbols-2-symbols-400-normal-*.woff2` (`globPatterns` có `woff2`). E2E offline cho bàn cờ thuộc việc của `BoardView` (6.x), chưa có bàn cờ để kiểm |
| 4 | Song ngữ, giọng đọc | Không đổi | Chỉ thêm phông, không có chữ / lời đọc mới |
| 5 | Nhóm tuổi | Không đổi | Không đổi cấu hình nhóm tuổi |
| 6 | Nội dung bài học | Đạt | Không đổi bài học. Phông OFL-1.1 dùng thương mại được; bản 2.004 không có Reserved Font Name; giấy phép đi kèm file |
| 7 | Quảng cáo, mua bán | Đạt | Không đổi quảng cáo; `pnpm ads:check`: "Đạt: 72 file trong apps/game/dist không có mã quảng cáo." |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Phông cùng nguồn (`'self'`), không gọi dịch vụ ngoài; CSP `style-src 'unsafe-inline'`, `font-src 'self'` cho phép (`docker/caddy/Caddyfile:24`) |
| 9 | Cấu hình, build | Đạt | Không biến môi trường mới. `pnpm --filter @study/game build`: built in 25.55s, precache 506 mục (7998.65 KiB) |
| 10 | Chạy thật, E2E | Không đổi | Chưa có màn dùng phông (bàn cờ ở 6.1–6.3); E2E bàn cờ + offline đi cùng `BoardView` |
| 11 | Tài liệu | Đạt | `tasks.md` 6.4 `[x]`; `docs/ui-ux/board-fonts.md`; `docs/README.md`; `docs/mobile-app.md` mục 9; `requirements.md` "Chờ chốt" |
| 12 | Self review | Đạt | Tự đọc diff: 2 chỗ sửa (README cạnh phông sẽ bị chép vào bản build → chuyển sang `docs/ui-ux/`; thư mục `.pnpm-store/` thừa do lần cài đầu → xoá) |
| 13 | Review + phản biện | Đạt | 1 vòng, xem bảng dưới; không có Critical / High nên không cần phản biện |
| 14 | Bảo mật | Đạt | Reviewer riêng: 0 finding |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff HEAD` + file mới (chung) | 0 | 0 | 1 | 4 | 0 |
| 1 | Bảo mật | 0 | 0 | 0 | 0 | 0 |

- Medium (đã sửa): `fonts.test.ts` dòng dài quá `printWidth` → `prettier --write`.
- Low (đã sửa): ngưỡng 2 MB chưa chốt mà chưa ghi "Chờ chốt" → thêm vào `requirements.md`; `installXiangqiFont` chạy lúc
  import khi không có `document` → thêm `typeof document` (cùng lời khuyên của reviewer bảo mật: ghi SHA-256 file cắt → đã ghi).
- Low (để lại): bản `.woff` dự phòng 290.812 byte của Fontsource vào bản build (không precache) — muốn bỏ thì tự khai
  `@font-face` chỉ woff2; test chỉ kiểm `cmap`, chưa kiểm glyph có nét.

## Còn lại

- Chờ chủ sản phẩm chốt ngưỡng `BOARD_LIMIT_MB` (đề xuất 2 MB) — `requirements.md` "Chờ chốt".
- `app:size` cần file AAB thật (cần Android SDK), chưa chạy được ở đây; logic có unit test. CI chạy `app:size` trên `bundleDebug`.
- `BoardView` (6.1) phải đặt `"Tomo Xiangqi"` đứng đầu `font-family` quân cờ tướng và `"Noto Sans Symbols 2"` cho quân cờ vua.
- Màn Nguồn dữ liệu (§12) còn chess.js, thư viện cờ tướng, Lichess: thuộc các việc sau.
