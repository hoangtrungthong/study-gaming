# `build-tiers` xoay trò mới vào vùng draft (phase-2 việc 14.8)

- **Ngày:** 2026-12-13.
- **Loại:** feature (công cụ soạn nội dung).
- **Nguồn:** spec `phase-2`, việc 14.8; requirements P2-Q23 (a); design §4.4.
- **Nhánh:** `feat/tiers-new-games`, rẽ từ `origin/main` 372e57a. Chưa commit.

## Đã làm

- `tools/content-sources/src/buildTiers.ts`:
  - `NEW_GAMES`: bảng trò mới theo môn, hiện `truefalse` cho en, ja, it. Thêm trò khi PR của trò đó đã vào `main`.
  - `newGamesFor`: chỉ giữ trò hợp môn (`gameAllowed`) và chỉ cần `items` của màn dạy. Bị bỏ: trò có dòng trong `LEVEL_CONTENT`
    (vd. `blank` cần câu), trò sẵn có (5 trò từ vựng, `write`, `sentence`, `kana`, `maze`), trò của góc riêng (chữ cái, `typing`).
  - `pickNewGame`: vùng số `order` nhận trò thứ `order % số trò`, nên các vùng liền nhau nhận trò khác nhau. Màn dạy bị thay
    cũng xoay theo `order`. Trò mới không vào màn đầu khi trùng trò màn cuối vùng trước. Vùng đã có trò ngoài nhóm sẵn có thì
    không thêm (tối đa 1 trò mới mỗi vùng, kể cả trò soạn tay).
  - `planGames` nhận `newGames`: vùng mới dựng có 1 trò mới ở một trong 4 màn dạy. `LEVEL_SIZE.truefalse = 8`.
  - `withNewGame`: vùng `draft` đã có trong file tầng đổi `game` của một màn dạy (màn có từ mới, trò từ vựng, không phải màn
    cuối). Mã màn, `items`, `newWords` giữ nguyên.
  - Trả lại đúng object cũ, không đổi gì, khi vùng thuộc một trong các trường hợp sau: vùng `reviewed`, vùng không có
    `status`, vùng có mã màn trong `released-level-ids.json`.
  - `buildTier`: xoay trò cho vùng draft của tầng theo thứ tự đảo, rồi mới dựng vùng mới. Trả `newGameChanges`, ghi từng màn
    đổi trò.
- `cli.ts`, lệnh `build-tiers`:
  - đọc `released-level-ids.json`;
  - in `~ en-r3-l4: listen → truefalse` cho từng màn đổi;
  - `--dry-run` chỉ in, không ghi file tầng hay bộ từ.
- Tài liệu:
  - `docs/content-authoring.md` mục "Soạn một tầng", ý "Trò mới";
  - `docs/ai/00-overview.md`;
  - `docs/feature-checklist.md` dòng G7;
  - tasks 14.8 `[x]`, có ghi chú chưa chạy lên dữ liệu thật.
- **Không chạy lên dữ liệu thật.** Lệnh sẽ đổi cả `en/ja/it-r3…r5`: lô 1 đang chờ chủ sản phẩm duyệt (việc 10.1). Bảng duyệt
  `docs/content-review/draft-*` có cột Trò nên sẽ lệch. Kết quả lệnh sẽ cho ở mục "Còn lại".

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | P2-Q23 (a), design §4.4: `buildTiers.test.ts` khối "trò mới vào vùng draft (P2-Q23)", 10 ca. Ca dữ liệu thật en A1, ja N5, it kids: vùng `reviewed` giống từng byte qua `formatJson`, mỗi vùng draft đúng 1 trò mới, `shapeErrors` rỗng, mã màn / `items` / `newWords` không đổi. `cli.test.ts`: `--dry-run` không ghi; vùng có mã đã phát hành không đổi |
| 2 | Test xanh | Chưa đạt | `tools/content-sources`: 166 passed, 1 failed. Ca đỏ là `decompress.test.ts` cần `bzip2`; container không có `bzip2`, lỗi môi trường đã biết. `packages/content`: 738 passed. `apps/game`: 1234 passed, 1 failed (`tokens.test.ts`); chạy lại riêng thì 8 / 8 passed, diff không chạm game |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: `buildTiers.ts` 143/143, `cli.ts` 156/156 |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch; `pnpm -r typecheck` Done cả 5 gói; `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Không đổi | Chỉ công cụ chạy tay |
| 4 | Song ngữ, giọng đọc | Không đổi | Không thêm câu đọc. Câu hướng dẫn của `truefalse` có sẵn, cần giọng khi vùng có màn này được phát hành |
| 5 | Nhóm tuổi | Không đổi | `TRUEFALSE_CONFIG` có sẵn (Mầm 6, Chồi 8, Cây 10 câu) |
| 6 | Nội dung bài học | Không đổi | Không đổi file dữ liệu (`git status` chỉ có code + tài liệu). `pnpm content-check` chạy được; file báo cáo sinh ra đã xoá |
| 7 | Quảng cáo, mua bán | Không đổi | Không chạm |
| 8 | Dữ liệu trẻ em, bảo mật | Không đổi | Lệnh chỉ in mã màn, mã trò |
| 9 | Cấu hình, build | Không đổi | Không biến mới, không thư viện mới |
| 10 | Chạy thật, E2E | Không đổi | Người chơi chưa thấy gì mới (chưa đổi dữ liệu). Đã chạy thử trên dữ liệu thật bằng test: 86 màn sẽ đổi, xem "Còn lại" |
| 11 | Tài liệu | Đạt | `content-authoring.md`, `00-overview.md`, `feature-checklist.md`, tasks 14.8. Không sửa `AGENTS.md` vì sửa dòng lệnh làm Prettier căn lại cả bảng; cờ mới ghi ở `content-authoring.md` và `--help` |
| 12 | Self review | Đạt | Sửa ký tự xuống dòng CRLF do công cụ sửa file gây ra; bỏ dòng in tạm trong test |
| 13 | Review + phản biện | Chưa đạt | 1 vòng reviewer subagent về đúng / sai: 0 Critical / High, 2 Medium, 3 Low. Đã sửa 2 Medium và 2 Low. Không có finding cần phản biện |
| 14 | Bảo mật | Không đổi | Không đường dẫn mới từ người dùng; `--dry-run` chỉ bớt việc ghi |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff origin/main` (chưa commit) | 0 | 0 | 2 | 3 | 0 |

Đã sửa:

- **Trò mới soạn tay không được đếm.** Trước, "vùng đã có trò mới" chỉ xét trò trong `NEW_GAMES`. Một vùng có `blank` soạn tay,
  hoặc một trò đã bỏ khỏi bảng, sẽ nhận thêm trò thứ hai. Sửa: mọi trò ngoài `BASE_GAMES` đều tính là trò mới. Có test.
- **Trò chữ cái lọt qua `newGamesFor`.** Sửa: bỏ trò của góc riêng (`isCornerGame`). Có test.
- **Màn cuối của vùng soạn tay có thể bị thay.** Nếu bị thay, màn đầu vùng sau có thể trùng trò. Sửa: `withNewGame` không thay
  màn cuối, tối đa 4 màn dạy. Có test.
- **Test `--dry-run` chưa kiểm bộ từ.** Sửa: test kiểm thêm `it.json` không đổi.

Không sửa: Low "chỉ còn màn đầu mà trò trùng màn cuối vùng trước thì không thử trò mới khác". Hiện chỉ có 1 trò mới, nên vùng
đó chỉ không nhận trò mới.

## Còn lại

- Kết quả `build-tiers` nếu chạy lên dữ liệu thật (tính bằng test, chưa ghi file): **86 màn draft** đổi sang `truefalse`, mỗi
  vùng draft một màn.
  - en: 50 vùng, `en-r3…r52`.
  - ja: 32 vùng, `ja-r3…r34`.
  - it: 4 vùng, `it-r3…r6`.
  - Lô 1 bị đổi: `en-r3-l4` listen, `en-r4-l1` rain, `en-r5-l2` listen, `ja-r3-l5` listen, `ja-r4-l1` rain, `ja-r5-l3` listen,
    `it-r3-l5` listen, `it-r4-l1` rain, `it-r5-l2` listen.
- Trò chưa vào bảng `NEW_GAMES`:
  - `blank`: cần câu soạn riêng, không dạy từ mới được.
  - `binary` (#65), `network` (#66), `bug` (#68), `kanji` (#72), `assemble` (#73), `dialog`, `story`, `bakery`, `library`,
    `sort`: chưa có trên `main`. Thêm khi PR vào `main` và công cụ soạn được nội dung của trò.
- Câu hỏi cho chủ sản phẩm: xem mô tả PR.
