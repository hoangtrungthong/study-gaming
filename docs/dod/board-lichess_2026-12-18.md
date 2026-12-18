# Lọc câu đố Lichess cho đảo Cờ Vua (chess việc 10.1)

2026-12-18, feature. Spec `.kiro/specs/chess/` việc 10.1 (design §10.1, CH-Q25, CH-Q36). Nhánh `feat/board-lichess` từ
`origin/main` (`395ad27`), chưa commit.

## Đã làm

- `tools/content-sources/src/board/lichess.ts`: đọc `lichess_db_puzzle.csv.zst` theo luồng bằng `zlib.createZstdDecompress`
  (Node 22 của image là v22.23.5, có sẵn; không thêm thư viện), tách dòng, đọc bằng `csv.ts`; dừng đọc khi mọi vùng đủ câu.
  Kiểm dòng tiêu đề có đủ cột của kho Lichess.
- Lọc `Popularity ≥ 80`, `NbPlays ≥ 500`, 1–4 nước của bé, `Rating` + chủ đề / quân theo `REGION_THEMES` (10 vùng CH-Q9).
  Vùng học quân (1–6): bày quân theo FEN rồi đi lại các nước (có bắt tốt qua đường, nhập thành hai cánh, phong cấp) để biết
  quân nào đi ở từng nước của bé. Lấy cả câu Trắng giải và Đen giải (CH-Q36). Câu khớp nhiều vùng vào vùng đứng trước.
- Ra `BoardPuzzle` (design §3.3, kiểu chép tạm trong file, `TODO` đổi sang `@study/content` khi việc 1.1 merge): mã
  `<vùng>-lichess-<PuzzleId>`, `opponentFirst: true`, `explainVi` rỗng, `source` Lichess; `goal` suy từ chủ đề (đề xuất).
- Lệnh `pnpm content-sources lichess-puzzles [<csv.zst>] [--region chess-r7] [--per-region 40]` (`cli.ts`): thiếu đường dẫn thì
  đọc `.cache/` (nguồn `lichess-puzzles`, nhóm `board`, định dạng `zst` mới ở `sources.ts` / `read.ts`);
  nối câu mới vào `packages/content/data/board/chess/puzzles.json` (file mới có `status: 'draft'`), không đổi câu có sẵn,
  chạy lại không thêm trùng; tham số lạ thì báo lỗi; sinh lại `credits.json`.
- `credits.json`: thêm nguồn `lichess-puzzles` (CC0, https://database.lichess.org/#puzzles) qua `IN_APP_SOURCES`.
- File mẫu tự viết `tools/content-sources/fixtures/lichess-puzzles.csv` + bản nén `.csv.zst` (nén trong container bằng
  `zlib.zstdCompressSync`); `.gitattributes` thêm `*.zst binary`.
- Tài liệu: `docs/content-authoring.md` mục 10 (bảng nguồn + quy trình), `AGENTS.md` mục 4, `docs/ai/00-overview.md`,
  `tasks.md` 10.1 `[x]`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | design §10.1 từng điểm có test ở `src/board/lichess.test.ts` (luồng `.zst`, lọc, `REGION_THEMES`, cả hai bên giải) và `src/cli.test.ts` "lệnh lichess-puzzles" (lệnh, `puzzles.json`, `credits.json`) |
| 2 | Test xanh | Đạt | Trong container (`verify.sh blc blc`): `packages/content` 1094 passed; `tools/content-sources` 244 passed, 1 failed (`decompress.test.ts` bzip2: thiếu lệnh `bzip2` trong image, lỗi môi trường đã biết, không liên quan); `apps/game` 162 file, 1742 passed |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%." (gồm `board/lichess.ts`, `cli.ts`, `read.ts`, `sources.ts`, `examples.ts`) |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch; `pnpm -r typecheck` 5 gói Done; `pnpm format:check` "All matched files use Prettier code style!" |
| 3 | Chơi không cần mạng | Không đổi | Công cụ chạy tay trên máy nhóm, không vào app; `credits.json` đã nằm trong gói nội dung |
| 4 | Song ngữ, giọng đọc | Không đổi | Chưa có lời mới; `explainVi` để rỗng, việc 10.2 điền |
| 5 | Nhóm tuổi | Không đổi | Chưa có màn / trò; số câu theo nhóm tuổi thuộc §7.6 |
| 6 | Nội dung bài học | Đạt | Chưa ghi câu nào vào dữ liệu thật (chưa chạy trên kho thật); nguồn Lichess CC0, ghi công ở `credits.json`; file mẫu tự viết, không chép câu thật |
| 7 | Quảng cáo, mua bán | Không đổi | Không chạm |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Công cụ chỉ đọc file cục bộ, không gửi gì ra ngoài; `--region` kiểm theo danh sách |
| 9 | Cấu hình, build | Không đổi | Không biến môi trường mới; không đổi build app |
| 10 | Chạy thật, E2E | Không đổi | Không có thay đổi người dùng nhìn thấy ngoài một dòng ở màn Nguồn dữ liệu (đọc từ `credits.json`, đã có test `credits.test.ts`) |
| 11 | Tài liệu | Đạt | `tasks.md` 10.1, `docs/content-authoring.md` mục 10, `AGENTS.md`, `docs/ai/00-overview.md` |
| 12 | Self review | Đạt | Đọc lại diff, tự sửa 2 chỗ (`credits` bớt câu thừa, chữ tài liệu về `fetch --update`) |
| 13 | Review + phản biện | Đạt | 1 vòng, 1 reviewer gộp (đúng sai, test, hiệu năng, bảo mật): 0 Critical / High; sửa 3 Medium / Low (file mới thiếu `status`, tham số lạ, dòng tiêu đề); phần còn lại ghi ở "Còn lại" |
| 14 | Bảo mật | Đạt | Gộp vào lượt review trên (chiều bảo mật riêng trong lời nhắc): 0 Critical / High |
| 15 | CI xanh | Chưa đạt | Chưa commit / push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | diff so với `origin/main` + file mới | 0 | 0 | 2 | 8 | 0 (không có Critical / High để phản biện) |

## Còn lại

- **Chờ chủ sản phẩm** (đề xuất, chưa quyết):
  - Khoảng `Rating` từng vùng; chủ đề vùng 4 (đang lấy câu bé chỉ đi Vua) và vùng 8 (`castling`, `equality`).
  - Cách suy `goal`: `equality` → `draw` có thể sai (Lichess: "giữ hoà **hoặc** thế cân bằng"), `defensiveMove` → `escape`;
    còn lại `win-material`. Đề xuất: bỏ `equality` khỏi vùng 8 hoặc kiểm bằng `solve` (§5.5) trước khi nhận.
  - `pnpm content-sources fetch` không ghi nhóm giờ tải cả kho Lichess (≈ 250 MB); bản tháng sau báo `changed`. Đề xuất: giữ,
    hoặc bỏ nhóm `board` khỏi mặc định.
  - Màn Nguồn dữ liệu đã hiện Lichess dù chưa có câu Lichess phát hành (việc 13.2 làm màn).
- Lệnh chưa kiểm sha256 của file trong cache với `sources.lock.json` (đọc theo luồng); chưa chạy trên kho thật.
- Định dạng `puzzles.json` (`{ status, puzzles }`) đoán theo design §3.1, cần khớp khi việc 1.1 / 3.6 merge; khi đó đổi kiểu
  tạm sang `@study/content`.
- CI chưa chạy (chưa push).
