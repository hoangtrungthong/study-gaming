# Khung chung cho trò mới (phase-2 việc 11)

- **Ngày:** 2026-12-12.
- **Loại:** feature (khung, không thêm trò).
- **Nguồn:** spec `phase-2`, việc 11 (P2-B, design §4.1; B-1, B-4 chốt theo đề xuất ở requirements P2-3).
- **Nhánh:** `feat/game-framework`, rẽ từ `origin/main` e429725. Chưa commit (`git log --oneline origin/main..HEAD` rỗng).

## Đã làm

- Chơi tự do ẩn trò mà đảo chưa có nội dung (B-4):
  - `freePlayHasContent(subject, game, list?)` (`packages/content/src/regions.ts`): mở hết mọi màn người chơi thấy mà
    `freePlayContent` vẫn trả `null` thì trò không có nội dung.
  - `gamesFor` (`apps/game/src/games/registry.ts`) lọc thêm `freePlayHasContent`. Khác "trò hiện mà khoá" (chưa mở màn).
  - Dữ liệu hiện tại: không trò nào bị ẩn (mọi trò của mỗi đảo đều có màn hoặc có từ).
- Luật "màn có đủ nội dung" của `validateRegions` thành bảng `LEVEL_CONTENT` + `levelHasContent`
  (`packages/content/src/validate.ts`). Trò mới thêm một dòng; trò không có dòng cần `items`. Tra bảng bằng `Object.hasOwn`
  để mã trò lạ như `toString` không đọc lên prototype.
- Bảng duyệt (`tools/content-sources/src/reviewSheet.ts`):
  - `LEVEL_REVIEW_ROWS`: nội dung riêng của màn (kana, mê cung), mỗi loại một hàm.
  - `REVIEW_KINDS` và `REVIEW_TABLES`: mỗi bảng Markdown khai báo loại nội dung và cột của nó.
  - Kết quả giữ nguyên, trừ một chỗ: vùng không có thẻ thì trước bảng câu còn một dòng trống thay vì hai.
- Không khai báo trước `GameKind` của trò P2-B. Mỗi trò tự thêm mã ở PR của nó vì `gameNamesVi`, `registry.ts` và
  `ageConfig.ts` cần dữ liệu thật.
- Tài liệu đã cập nhật:
  - `docs/ai/00-overview.md` và `docs/ai/40-conventions.md` (dòng "Thêm một trò");
  - `docs/content-authoring.md` (luật `validateRegions` và bảng duyệt);
  - `docs/feature-checklist.md` (Chơi tự do);
  - tasks 11 `[x]`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | B-4: `shared.test.ts` "trò mà đảo chưa có nội dung…" và `regions.test.ts` khối "trò có nội dung ở Chơi tự do". Bảng `need`: `validate-mvp.test.ts` "màn đủ nội dung theo bảng LEVEL_CONTENT…". Cột theo loại nội dung: `reviewSheet.test.ts` khối "bảng theo loại nội dung" (3 ca). Test nằm ở file đã có test của hàm đó; tasks ghi tên file dự kiến `games.test.ts` / `validate.test.ts` |
| 2 | Test xanh | Chưa đạt | `packages/content`: 730 passed. `apps/game`: 1155 passed (111 file). `tools/content-sources`: 155 passed, 1 failed. Ca đỏ là `decompress.test.ts` (`bzip2`), lỗi môi trường đã biết của container, không do diff. Chờ CI |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: `registry.ts` 18/18, `regions.ts` 48/48, `validate.ts` 122/122, `reviewSheet.ts` 54/54 |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch; `pnpm -r typecheck` Done cả 5 gói; `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Không đổi | Không thêm file tải về; lọc chạy trên dữ liệu đóng gói sẵn |
| 4 | Song ngữ, giọng đọc | Không đổi | Không thêm chữ, câu đọc |
| 5 | Nhóm tuổi | Không đổi | Không đổi cấu hình tuổi (`ageConfig.ts` không chạm) |
| 6 | Nội dung bài học | Đạt | Không đổi dữ liệu; `pnpm content-check` chạy được (81 dòng cần xem, 5 phần thiếu nguồn, như trước) |
| 7 | Quảng cáo, mua bán | Không đổi | Không chạm |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không dữ liệu cá nhân, không gọi mạng, không secret |
| 9 | Cấu hình, build | Không đổi | Không biến mới, không đổi build |
| 10 | Chạy thật, E2E | Không đổi | Người chơi không thấy khác: không trò nào bị ẩn với dữ liệu hiện tại |
| 11 | Tài liệu | Đạt | Các file ở mục "Đã làm", tasks 11 `[x]` |
| 12 | Self review | Đạt | Tự sửa 2 chỗ: bỏ cách tính dòng trống thừa trong `renderReviewMarkdown`; xuống dòng comment dài |
| 13 | Review + phản biện | Đạt | 1 vòng, 1 reviewer (đúng sai, test, hiệu năng, thiết kế): 0 Critical / High, không cần phản biện. Đã sửa: tra `LEVEL_CONTENT` bằng `Object.hasOwn` (có test); ghi `ITEM_GAMES` vào dòng "Thêm một trò" |
| 14 | Bảo mật | Đạt | Cùng lượt review, phần bảo mật riêng: 0 Critical / High. CSV / Markdown vẫn thoát ký tự như trước. Tiêu đề vùng chưa thoát ký tự Markdown: Low, có từ trước |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff` so với e429725 (chưa commit) | 0 | 0 | 1 (tasks trỏ tới báo cáo DoD chưa có; đã viết) | 5 | 0 |

## Còn lại

- Cần chủ sản phẩm hoặc người làm việc 12.x quyết:
  - Trò sinh nội dung theo luật (I2 `binary`) chưa có màn nào trong vùng thì `freePlayContent` trả `null`, nên trò bị ẩn ở
    Chơi tự do. Việc 12.1 phải chọn một trong hai: thêm màn `binary` vào vùng IT, hoặc cho `freePlayContent` một nhánh
    "trò sinh nội dung".
  - Cột riêng của bảng duyệt cho từng loại nội dung mới (truyện, lời thoại, đơn bánh, bảng lắp máy…) chưa định. Khung chỉ
    cho phép thêm bảng; cột cụ thể chọn ở việc 13, 14.
- Đảo không còn trò nào có nội dung (mọi vùng đều draft, không xem trước) thì Chơi tự do hiện danh sách rỗng, không có lời
  nhắc. Trước đây các trò từ vựng hiện mà khoá. Với dữ liệu hiện tại không xảy ra.
