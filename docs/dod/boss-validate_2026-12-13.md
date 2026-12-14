# Kiểm màn trùm trong khuôn vùng (`validate.ts`)

- **Ngày:** 2026-12-13.
- **Loại:** feature.
- **Nguồn:** spec `phase-2`, việc 15.1 (P2-Q18…P2-Q20, design §5.1).
- **Nhánh:** `feat/boss-validate`, rẽ từ `origin/main` 6064ec0. Chưa commit.

## Đã làm

- `types.ts`: `GameKind` thêm `'boss'` (design §1); chú thích `Level.kind` theo P2-Q18.
- `speech.ts`: `gameNamesVi.boss = 'Màn Trùm'` (bắt buộc vì `Record<GameKind, string>`). Câu này vào danh sách tạo âm thanh
  (`collectSpeech`); manifest hiện rỗng nên chưa cần file.
- `validate.ts`:
  - `validateRegions`: `game: 'boss'` phải đi cùng `kind: 'boss'` và ngược lại; màn trùm không có `items`, `newWords`,
    `sentences`, `kana`, `maze`, `letters`; vẫn phải là màn cuối vùng (luật cũ).
  - `LEVEL_CONTENT.boss`: luôn có nội dung (lấy từ 6 màn của vùng lúc chạy).
  - `validateRegionShape`: đếm 6 màn không kể trùm (thông báo "cần đúng 6 màn" giữ nguyên); trùm không bắt buộc; có thì là
    màn 7, mã `<vùng>-l7`; tối đa một trùm mỗi vùng. `REGION_SHAPE` không đổi.
  - `gameOrderErrors`: bỏ lỗi "đợt này không có màn trùm"; trùm không vào luật lặp trò, Viết Lại Từ màn 5–6, và "màn đầu vùng
    khác màn cuối vùng trước" (màn cuối vùng trước là màn 6).
- Màn trùm chưa có trong `registry.ts` (việc 15.3) nên không hiện ở Chơi tự do (`gamesFor` lọc theo registry;
  `freePlayHasContent('boss')` là `false` khi chưa có màn trùm). Test `IslandView.test.ts` so tên registry với `gameNamesVi`
  bỏ `boss` tới 15.3.
- Không đổi file dữ liệu vùng, `released-level-ids.json`, `unlock.ts`.
- Tài liệu: `docs/content-authoring.md` (khuôn vùng, `LEVEL_CONTENT`, luật khác trò), tasks 15.1 `[x]`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Design §5.1 → `validate-shape.test.ts` ("màn trùm không bắt buộc…", "màn trùm không vào luật khác trò…"), `validate-mvp.test.ts` ("màn trùm: game boss đi cùng kind boss…", `LEVEL_CONTENT`) |
| 1a | Dữ liệu thật không đổi kết quả | Đạt | Test dữ liệu thật `validateRegionShape` / `validateRegions` của en, ja, it vẫn `[]`; không đổi file dữ liệu |
| 2 | Test xanh | Đạt (trừ lỗi môi trường) | `packages/content` 744 passed; `apps/game` 1261 passed (119 file); `tools/content-sources` 155 passed, 1 failed `decompress.test.ts` (thiếu `bzip2` trong container, đã biết, không do diff) |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%" |
| 2b | Lint, typecheck, format | Đạt | `pnpm lint` sạch; `pnpm -r typecheck` Done cả 5 gói; `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Không đổi | Chỉ luật kiểm nội dung |
| 4 | Song ngữ, giọng đọc | Đạt | Thêm một câu `vi|Màn Trùm` vào `collectSpeech`; manifest âm thanh hiện rỗng, tạo file khi chạy `tools/tts` |
| 5 | Nhóm tuổi | Không đổi | Kế hoạch theo tuổi là việc 15.3 |
| 6 | Nội dung bài học | Đạt | `pnpm content-check`: 81 dòng cần xem, 5 phần thiếu nguồn, như trước (check không dùng các hàm đã đổi, dữ liệu không đổi); đã xoá file báo cáo sinh ra |
| 7 | Quảng cáo, mua bán | Không đổi | Không chạm |
| 8 | Dữ liệu trẻ em, bảo mật | Không đổi | Không đổi gói tiến độ |
| 9 | Cấu hình, build | Không đổi | Không biến mới, không thư viện mới |
| 10 | Chạy thật, E2E | Không đổi | Người chơi chưa thấy gì; E2E `boss.spec.ts` là việc 15.6 |
| 11 | Tài liệu | Đạt | `docs/content-authoring.md`, tasks 15.1 |
| 12 | Self review | Đạt | Sửa test 7 màn thường dùng `write` (vướng luật Viết Lại Từ) sang `truefalse` |
| 13 | Review + phản biện | Chưa đạt | Chưa có reviewer riêng |
| 14 | Bảo mật | Không đổi | Không có đầu vào mới |
| 15 | CI xanh | Chưa đạt | Chưa push |

## Còn lại

Cần chủ sản phẩm quyết:

1. Tên đọc của màn trùm trong `gameNamesVi`: đang là "Màn Trùm" (có thể muốn "Bóng Quên" hay tên khác).
2. Màn trùm có bắt buộc cho mọi vùng đã duyệt khi phát hành không: luật hiện để không bắt buộc (P2-Q18 (a)); việc 15.4 thêm
   `<vùng>-l7` cho các vùng.

Việc sau: 15.2 `unlock.ts`, 15.3 `BossGame` + đăng ký `boss` trong `registry.ts` (bỏ ngoại lệ trong `IslandView.test.ts`),
15.4 dữ liệu, 15.5, 15.6.
