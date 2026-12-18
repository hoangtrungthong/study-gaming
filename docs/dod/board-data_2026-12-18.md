# Dữ liệu đảo cờ: nạp, tra cứu, tên quân (chess việc 5.1)

Ngày 2026-12-18. Feature. Spec `chess` việc 5.1, design §1, §3.1–§3.5, §8, §9.4–§9.5. Nhánh `feat/board-content-format`, rẽ
từ `feat/board-islands-types` (`b2fbce1`, PR #130 chưa merge). Chưa commit: mọi thay đổi còn trong cây làm việc. Mở PR sau khi
PR #130 merge (rebase lên `main`).

## Đã làm

- **Dữ liệu mẫu rỗng, `draft`** (`packages/content/data/board/`): mỗi đảo 5 file `regions.json` (`{ island, status,
  regions }`), `lessons.json`, `drills.json`, `puzzles.json`, `duels.json` (`{ status, <danh sách> }`); `hat.json`
  (`{ status, chess, xiangqi }`). Khuôn `{ status, puzzles }` trùng với file công cụ Lichess (việc 10.1, PR #132) ghi.
- **Kiểu file** (`board/types.ts`): `BoardLessonsFile`, `BoardDrillsFile`, `BoardPuzzlesFile`, `BoardDuelsFile`,
  `BoardHatLevel`, `BoardHatFile`.
- **`regions.ts`:**
  - tự đọc hai `regions.json` (`boardIslandFiles`), vì máy chủ nhập `regions.ts` mà không được nhập `board/` (design §1);
  - `boardRegions` lấy từ file qua `boardFileRegions`. File gốc còn `draft` thì mọi vùng coi là `draft`, để vùng quên ghi
    `status` không lộ ra.
- **`board/data.ts`** (mới):
  - `boardData` gồm 5 file của mỗi đảo, `boardHat`;
  - tra theo id: `boardLesson`, `boardDrill`, `boardPuzzle`, `boardDuel`, `boardLevelContent` (mọi id cờ của một màn);
  - góc Hạt: `hatLevels` (ẩn file / màn `draft` trừ khi xem trước), `findHatLevel`.
- **`board/pieces.ts`** (mới): tên quân theo bảng §3.5. Gồm `CHESS_PIECE_NAMES` và `XIANGQI_PIECE_NAMES` (tiếng Việt, tiếng
  Anh, tiếng Nhật chữ + kana theo bên, chữ mặt quân Đỏ / Đen). Tên tiếng Anh / tiếng Nhật của cờ tướng là **nháp**
  (`XIANGQI_FOREIGN_NAMES_STATUS = 'draft'`). Có thêm `pieceName`, `pieceReading`, `pieceLabel` (cờ tướng đọc "Xe – Chariot",
  CH-Q6) và `xiangqiGlyph`.
- **`BOARD_ISLAND_META`** (`islands.ts`, `status: 'draft'`): tên đảo, tên ngoại ngữ, biểu tượng, nhân vật (🦉 Cú Kỳ, 🐲 Rồng
  Pháo) cùng một câu chào nháp mỗi nhân vật. `PieceLang` đặt ở `types.ts`.
- Người chơi thấy app như cũ: mọi dữ liệu rỗng, `draft`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Mỗi điểm của 5.1 có code và test: `board/data.test.ts` (file rỗng `draft`, `boardRegions` từ file, trạng thái gốc, tra id, góc Hạt, chặn máy chủ nhập `board/`), `board/pieces.test.ts` (đủ tên §3.5, chữ mặt quân, nhãn đọc, lỗi mã quân sai), `islands.test.ts` (`BOARD_ISLAND_META`) |
| 2 | Test xanh | Đạt | `packages/content` 1126 passed; `apps/game` 162 files, 1742 passed; `tools/content-sources` 219 passed, 1 failed (`decompress.test.ts`, bzip2 không có trong container, lỗi môi trường đã biết, không liên quan) |
| 2a | Độ phủ 100% file bị đổi | Đạt | `coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%." |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch; `pnpm -r typecheck` Done cả 5 gói; `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Đạt | Dữ liệu là JSON nhập tĩnh, nằm trong bundle như `mazes.json`; không thêm hình, âm thanh, phông |
| 4 | Song ngữ, giọng đọc | Không đổi | Chưa có câu đọc mới vào `speech-list`: tên quân và lời nhân vật nối vào giọng đọc ở việc 12.1; `cardSegments` / `phrases` không đổi |
| 5 | Nhóm tuổi | Không đổi | Không đổi luật theo nhóm |
| 6 | Nội dung bài học | Đạt | File dữ liệu rỗng; `content.test.ts` xanh. Kiểm nội dung cờ (`validate.ts`) là việc 5.2 |
| 7 | Quảng cáo, mua bán | Không đổi | Không chạm quảng cáo / mua bán |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không dữ liệu cá nhân, không log, không secret; reviewer không có finding bảo mật |
| 9 | Cấu hình, build | Đạt | Không thêm biến môi trường. `pnpm --filter @study/content build` xanh, ra `dist/src/board/{data,pieces,types}.js`. Chưa chạy `pnpm build` toàn repo (typecheck cả app xanh) |
| 10 | Chạy thật, E2E | Không đổi | Không đổi giao diện người dùng thấy (dữ liệu rỗng, chưa có màn cờ nào dùng) |
| 11 | Tài liệu | Đạt | `tasks.md` 5.1 `[x]` kèm ghi chú |
| 12 | Self review | Đạt | 1 chỗ tự sửa: `findHatLevel` dùng `BOARD_ISLANDS` thay mảng viết tay |
| 13 | Review + phản biện | Đạt | 1 vòng, 0 Critical / High, không cần phản biện; 2 Medium đã sửa |
| 14 | Bảo mật | Đạt | Cùng reviewer, có chiều bảo mật riêng trong yêu cầu: 0 finding. Không chạy reviewer bảo mật tách riêng vì diff chỉ có dữ liệu tĩnh rỗng và hằng |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI (sau khi PR #130 merge) |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff b2fbce1` + file mới | 0 | 0 | 2 | 5 | 0 |

- **Medium, đã sửa:**
  - `status` ở gốc `regions.json` không được dùng. Đã thêm `boardFileRegions` và test.
  - Test chặn nhập `board/` bỏ sót `export … from`, `import '…'` và `import('…')`. Đã mở rộng, có test cho chính các mẫu chặn.
- **Low, để việc sau:**
  - Emoji của `BOARD_ISLAND_META` chưa vào `EmojiSources`.
  - Báo cáo DoD chưa có lúc review. Đã viết (file này).
  - Ba điểm chuyển cho 5.2 (`validate.ts`):
    - `boardLevelContent` bỏ qua id thiếu mà không báo;
    - `findHatLevel` không kiểm tiền tố mã theo đúng dải;
    - `"island"` trong `regions.json` chưa được kiểm khớp thư mục.

## Còn lại

- **Đường nhập `board/` cho `apps/game`:** `exports` của gói chỉ có `"."`, nên app chưa nhập được `board/data.ts`,
  `board/pieces.ts`. Cần thêm đường nhập (vd. `"./board/*"`) ở PR đầu tiên dùng tới chúng. PR luật (#131) cũng sửa
  `package.json`, nên tránh thêm hai lần.
- **Emoji:** 🦉, 🐲, ♞ thêm vào `EmojiSources` + `pnpm twemoji` khi đảo cờ hiện cho người chơi (việc 8.1).
- **Chờ chủ sản phẩm duyệt** (việc 5.3, CH-Q29):
  - tên tiếng Anh / tiếng Nhật quân cờ tướng (cần người biết tiếng Nhật);
  - tên đảo, tên ngoại ngữ của đảo, biểu tượng;
  - tên và câu chào của nhân vật.
- **Khuôn `hat.json`:** `{ status, chess: BoardHatLevel[], xiangqi: BoardHatLevel[] }` là đề xuất. Design §8 chỉ nói mỗi loại cờ
  một dải màn.
- **Công cụ Lichess (PR #132):** khuôn khớp, file mặc định của nó là `{ status: 'draft', puzzles: [] }`, giữ các khoá khác. Nó
  vẫn khai báo lại `BoardPuzzle` / `PuzzleFile` riêng (có TODO), nên khi rebase thì dùng `BoardPuzzle` / `BoardPuzzlesFile` của
  `board/types.ts`. Nếu PR #132 commit `data/board/chess/puzzles.json` (nhánh hiện chưa có file này), PR merge sau sẽ xung đột ở đó: giữ bản có dữ
  liệu.
- **CI:** chờ push.
