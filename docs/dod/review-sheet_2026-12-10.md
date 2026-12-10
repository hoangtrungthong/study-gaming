# Bảng duyệt vùng draft và sửa nội dung CS-31

Ngày 2026-12-10. Feature, thuộc content-sources việc 11.4 (chủ sản phẩm duyệt vùng `draft`). Nhánh `feat/review-sheet`,
chưa commit.

## Đã làm

- Lệnh mới `pnpm content-sources review-sheet [en|ja|it]` (`tools/content-sources/src/reviewSheet.ts`, `cli.ts`).
  Lệnh sinh `docs/content-review/draft-<môn>.md` và `.csv` cho mọi vùng `draft`:
  - thẻ ở màn dạy thẻ đó lần đầu;
  - câu ở màn dùng câu đó lần đầu, kèm khối nhiễu. Câu đã dùng ở vùng đã duyệt đứng trước thì bỏ;
  - kana và mê cung;
  - cột Duyệt / Ghi chú để trống.
- Định dạng file:
  - CSV có BOM và CRLF. Ô bắt đầu bằng ký tự công thức được thêm `'` ở đầu.
  - Markdown thoát các ký tự `| < > [ ] \``.
  - Môn không còn vùng draft thì bảng cũ của môn đó bị xoá.
- Bảng đã sinh:
  - en: 50 vùng, 1487 dòng;
  - ja: 32 vùng, 871 dòng;
  - it: 4 vùng, 71 dòng;
  - thêm `docs/content-review/2026-12-10.md` (content-check, 202 dòng) và `flagged-2026-12-10.md` (các dòng gắn cờ).
- Áp dụng sửa nội dung CS-31 (`.kiro/specs/content-sources/requirements.md`):
  - chuyển 6 câu ja khỏi `ja-r4-l6`, thêm `en-s-read-book` vào `en-r23-l6`;
  - sửa nghĩa 6 thẻ ja và 2 thẻ en (`en-fun` "thú vị", `en-lot` "rất nhiều", chốt sau review);
  - sửa `pos` của 13 thẻ en, rồi `tag-levels` đặt lại `cefr`.
- Google Sheet khung duyệt có 4 tab và cột Duyệt dạng danh sách chọn. Người dùng tự Import CSV vào.
- Tài liệu: `AGENTS.md`, `docs/content-authoring.md` bước 4, `.gitignore` (thêm `.claude/worktrees/`).

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | 11.4: bảng duyệt theo vùng / màn có test `reviewSheet.test.ts` (7), `cli.test.ts` (3 test review-sheet) |
| 2 | Test xanh | Đạt | `tools/content-sources`: 138 passed. `packages/content`: 442 passed |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: `reviewSheet.ts` 41/41. `cli.ts` 100% dòng (vitest coverage) |
| 2b | Lint, typecheck | Đạt | `pnpm lint` 0, `pnpm typecheck` 0, `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Không đổi | Chỉ có lệnh dev và dữ liệu JSON đã bundle, không có file tài nguyên mới |
| 4 | Song ngữ, giọng đọc | Đạt | Nghĩa mới chỉ có tiếng Việt, đọc bằng `cardSegments` như cũ. Chưa có audio thật, đang dùng giọng của máy |
| 5 | Nhóm tuổi | Không đổi | Không đổi cấu hình trò chơi |
| 6 | Nội dung bài học | Đạt | content tests 442 passed (gồm `validateDeck`). Câu và nghĩa tự soạn |
| 7 | Quảng cáo, mua bán | Không đổi | Không chạm |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Bảng chỉ có nội dung bài học, không có dữ liệu người dùng hay secret |
| 9 | Cấu hình, build | Đạt | Không có biến mới. `pnpm build` 0 (lần chạy trước bản sửa review; bản sửa chỉ chạm tool dev) |
| 10 | Chạy thật, E2E | Không đổi | Không đổi màn hình. Dữ liệu màn đổi đã được content tests kiểm |
| 11 | Tài liệu | Đạt | CS-31 trong spec, `AGENTS.md`, `docs/content-authoring.md` |
| 12 | Self review | Đạt | Tự sửa 1 chỗ (Low 8: tóm tắt đếm sai loại dòng) |
| 13 | Review + phản biện | Đạt | 1 vòng, 0 Critical / High. Đã sửa hết: Medium 2, Low 3–6 (code); Medium 1, Low 7 (nghĩa `en-lot`, `en-fun`, chủ sản phẩm chọn theo đề xuất) |
| 14 | Bảo mật | Đạt | 1 lượt riêng, 0 Critical / High. Đã sửa: chặn công thức trong CSV, kiểm tên môn trước khi ghi file |
| 15 | CI xanh | Chưa đạt | Chờ CI sau khi push |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `origin/main` + file chưa commit (đúng sai, nội dung) | 0 | 0 | 2 | 7 | 0 |
| 1 | Bảo mật | 0 | 0 | 0 | 1 | 0 |

## Còn lại

- `en-fun` và `en-interesting` cùng nghĩa "thú vị" nhưng không chung màn nào (`en-r41`, `en-r43`, `en-r44`);
  `content-check` không báo thêm dòng.
- Chủ sản phẩm duyệt bảng (11.4), rồi đánh dấu vùng `reviewed` và cập nhật released-level-ids.
- Người dùng Import 3 file CSV vào Google Sheet khung.
