# Máy đối thủ: tìm kiếm và bảng mức (chess việc 4.1)

Ngày 2026-12-18, feature. Nguồn: spec `chess` (`.kiro/specs/chess/design.md` §5.1, §5.3; `requirements.md` Yêu cầu 5.3, 5.4;
`tasks.md` việc 4.1). Nhánh `feat/board-ai-search`, rẽ từ `feat/board-rules-chess` (PR #131, chưa merge; commit nền
`e8dc99a`). Thay đổi của việc này chưa commit (`git log --oneline main..HEAD` hiện chỉ có `e8dc99a` của nhánh nền).

## Đã làm

- `packages/content/src/board/ai/search.ts`:
  - `search(rules, opts)`: negamax alpha-beta (fail-soft), đào sâu dần tới `depth`, tìm yên tĩnh chỉ nước ăn sâu tối đa 4
    (`QUIESCENCE_DEPTH`), sắp nước (dòng nước chính vòng trước ở mọi tầng, ăn quân MVV-LVA, phong cấp, chiếu nếu nước mang
    gợi ý), điểm chiếu hết theo số nửa nước, dừng đào sâu khi đã thấy chiếu hết.
  - Đồng hồ là tham số `clock` (không gọi `Date.now` / `performance.now` bên trong). Hết giờ giữa vòng trả kết quả vòng đã
    xong; hết giờ ngay vòng 1 thì nước tốt nhất trong các nước gốc đã xong, chưa xong nước nào thì nước đầu theo thứ tự sắp.
    Mỗi tầng `undo` trong `finally`, nên thế cờ luôn trả như cũ.
  - `evaluate` là tham số (việc 4.2), quy ước điểm theo bên tới lượt.
  - `think(rules, { level, seed, clock, evaluate, timeMs })`: áp mức. Sơ ý = rút ngẫu nhiên nước không để bị chiếu hết /
    thua ngay; nhiễu ±`noiseCp` cộng vào điểm đúng của nước gốc (cửa sổ gốc hạ thêm `rootMargin = 2 × noiseCp`, nước ngoài
    biên không thể thắng sau nhiễu nên chỉ cần cận trên). Bước sơ ý tính vào ngân sách thời gian.
- `packages/content/src/board/ai/levels.ts`: bảng `AI_LEVELS` đúng §5.3, `aiTimeMs` (mặc định 1.000 ms, trần 2.000 ms,
  NaN / vô hạn → mặc định), `seededRng` (mulberry32, cùng thuật toán `apps/game/src/games/random.ts`), `rngInt`,
  `hashString` (FNV-1a, trộn hạt giống của ván với FEN).
- Test: `search.test.ts` (32 ca, luật giả dựng cây ván `TreeRules` + 1 ca trên chess.js thật thế nhỏ), `levels.test.ts`
  (6 ca).
- `tasks.md`: đánh dấu 4.1 xong.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | §5.1: alpha-beta, đào sâu dần, yên tĩnh ≤ 4, sắp nước, `clock` truyền vào — ca "độ sâu 2 thấy nước đáp trả", "cắt tỉa", "tìm yên tĩnh", "sắp nước", "đồng hồ". §5.3: bảng khớp (ca "khớp bảng của design"), PRNG có hạt giống. YC 5.3: hết giờ trả nước vòng đã xong (đồng hồ giả). YC 5.4: cùng thế + mức + hạt giống → cùng nước. §15: ăn hết thắng độ sâu 1, chiếu hết 1 / 2 nước, sơ ý mức 1 đúng 35 % ± 5 % trên 1.000 hạt giống |
| 2 | Test xanh | Đạt | `verify.sh bai bai`: `packages/content` 1176 passed; `apps/game` 162 file, 1742 passed; `tools/content-sources` 219 passed, 1 failed (`decompress.test.ts`, thiếu `bzip2` trong container — lỗi môi trường đã biết, không liên quan). Riêng `src/board/ai`: 38 passed. Không `skip` / `todo` |
| 2a | Độ phủ 100% file bị đổi | Đạt | `search.ts` 100 % dòng, `levels.ts` 100 % dòng; `coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%" |
| 2b | Lint, typecheck | Đạt | `verify.sh bai bai`: lint, `pnpm -r typecheck`, `format:check` sạch |
| 3 | Chơi không cần mạng | Không đổi | Hàm thuần trong `packages/content`, chưa nối vào app; Worker và precache là việc 4.4 |
| 4 | Song ngữ, giọng đọc | Không đổi | Không có chữ / câu đọc cho người chơi |
| 5 | Nhóm tuổi | Không đổi | Khoảng mức theo nhóm (YC 5.2) áp ở trò / màn (việc 7.x); ở đây chỉ bảng mức |
| 6 | Nội dung bài học | Không đổi | Không đổi dữ liệu |
| 7 | Quảng cáo, mua bán | Không đổi | Không đụng |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Hàm thuần, không mạng, không log, không lưu; review bảo mật không có Critical / High |
| 9 | Cấu hình, build | Đạt | Không biến mới, không thư viện mới; `pnpm --filter @study/content build` xanh. `package.json` lệch `main` là của nhánh nền (chess.js, PR #131) |
| 10 | Chạy thật, E2E | Không đổi | Chưa có gì người dùng thấy; đo ms / nước với CPU chậm 4× là việc 4.4 |
| 11 | Tài liệu | Đạt | `tasks.md` 4.1 `[x]` kèm ghi chú quy ước. Design §5.1 không đổi: đề xuất hook ở "Còn lại" chờ chủ sản phẩm / việc 4.4 |
| 12 | Self review | Đạt | Tự sửa 3 chỗ trước review: ô không hợp lệ `x1` trong test, điểm -0 ở gốc (`0 - x`), kỳ vọng thứ tự `rootScores` |
| 13 | Review + phản biện | Đạt | 1 vòng, reviewer gộp chiều đúng sai / hiệu năng / test / thiết kế: 0 Critical, 0 High, 4 Medium, 8 Low. Đã sửa: gốc cửa sổ đầy đủ ở mức 5 (→ `rootMargin`), bước sơ ý ngoài ngân sách giờ, test nhiễu qua được cả khi bỏ nhiễu (→ mức 5, kiểm `!blunder`), comment tìm yên tĩnh, comment test. Medium còn lại (gọi `end()` mỗi nút) ghi ở "Còn lại" |
| 14 | Bảo mật | Đạt | Reviewer riêng: 0 Critical, 0 High, 1 Medium (`timeMs` NaN → không dừng; đã sửa ở `aiTimeMs`, có test), 3 Low (ghi ở "Còn lại") |
| 15 | CI xanh | Chưa đạt | Chưa push (không được giao commit / push), chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `packages/content/src/board/ai/*` (chưa commit) — đúng sai, hiệu năng, test, thiết kế | 0 | 0 | 4 | 8 | 0 (không có Critical / High cần phản biện) |
| 1 | cùng phạm vi — bảo mật | 0 | 0 | 1 | 3 | 0 |

Ghi chú: vòng 1 gộp các chiều đúng sai / hiệu năng / test / thiết kế vào một reviewer (diff nhỏ, chỉ hàm thuần; không có
nội dung bài học, offline, giao diện).

## Còn lại

- **Đề xuất hook cho lớp bọc (chưa làm, không sửa `rules/*`):**
  1. `moves()` gắn gợi ý `captured` và `check` lên từng nước (`MoveHint` ở `search.ts`). chess.js `Move` đã có sẵn
     `captured` và `san` (`+` / `#`), không tốn thêm. Không có thì sắp nước "chiếu" (§5.1) không bao giờ bật với chess.js, và
     bắt tốt qua đường không được tìm yên tĩnh coi là nước ăn.
  2. Mỗi nút gọi `end()` rồi `moves()`: với chess.js, `end()` tự sinh nước (`isCheckmate`, `isStalemate`) nên mỗi nút sinh
     nước 2–3 lần. Đề xuất thêm vào `BoardRules` một hàm rẻ kiểu `drawEnd(): GameEnd | null` (chỉ lặp thế / 50 nước / thiếu
     quân / AXF) để tìm kiếm gọi `moves()` trước, chỉ gọi `end()` khi hết nước. Bộ sinh nước 0x88 (việc 4.4) cũng nên có hàm
     này.
- Quy ước `Evaluate` theo bên tới lượt (việc 4.2 làm theo).
- Hạt giống của ván trộn với FEN (`seed ^ hashString(fen)`), để mỗi nước rút số khác nhau. Cùng hạt giống chỉ ra cùng nước khi
  không bị cắt giờ; mức 5–6 với đồng hồ thật có thể khác theo tải máy — test Worker (việc 4.4) không nên khẳng định nước khi
  dùng đồng hồ thật.
- `search()` không xét `end()` ở gốc: thế đã hoà (lặp thế…) mà còn nước thì vẫn trả nước; người gọi (Worker) kiểm `end()`
  trước.
- `think()` không kiểm `level` ngoài 1–6 (kiểu TS đã chặn; tin nhắn Worker nên kiểm ở việc 4.4). `search()` dùng `depth` /
  `timeMs` như truyền vào; chỉ `think()` cắt trần.
- Nút lá (độ sâu 0 có tìm yên tĩnh) được đếm 2 lần trong `nodes`.
- `seededRng` chép lại từ `apps/game` (gói `content` không nhập được app): có thể cho app nhập bản ở `content` sau.
- CI: chờ push.
