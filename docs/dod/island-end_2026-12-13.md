# Cảnh kết đảo "Bóng Quên làm bạn" (phase-2 việc 15.5)

Ngày 2026-12-13, feature. Nguồn: `.kiro/specs/phase-2/` (requirements P2-Q20 (a), P2-Q21 (a), Yêu cầu 6.4; design §5.4;
tasks việc 15.5), kịch bản `docs/game-design.md` mục 2, 3. Nhánh `feat/island-end`, rẽ từ `origin/main` `6064ec0`. Chưa commit:
phiên chính commit và push.

## Đã làm

- **Luật phát cảnh** `packages/content/src/progress/islandEnd.ts`:
  - `ISLAND_END_REGION` = vùng 5 mỗi đảo (`en-r5`, `ja-r5`, `it-r5`), theo design §5.4 "vùng 5" và P2-Q21 (a). Là hằng, không
    suy từ dữ liệu: vùng `reviewed` cuối sẽ đổi khi phát hành lô sau, còn cảnh chỉ phát một lần.
  - `islandEndDue(levelId, gói trước khi ghi)`: trả đảo khi `levelId` là `<vùng 5>-l7` và gói chưa có màn này (thắng lần đầu).
  - `islandEndSeen(doc, môn)`: "đã xem" là chính `levels[<vùng 5>-l7]` (design §5.4). Không thêm trường, không nâng `schema`.
- **Màn** `apps/game/src/views/IslandEndView.vue`, theo mẫu `IntroView`:
  - 4 khung emoji (mưa, cầu vồng, xin làm bạn, làm bạn), 7 câu Tomo đọc, phụ đề ghi tên người nói (Tomo / Bóng Quên).
  - Nút "Bỏ qua", xong thì "Xem lại" và "Về đảo" (focus vào "Về đảo"). Phụ đề `aria-live`, khung `role="img"` có nhãn.
    Chuyển động theo luật giảm chuyển động chung của `style.css`. Chỉ dùng biến màu.
- **App.vue**: màn `islandEnd`, `openIslandEnd(môn)` (có trong `defineExpose`). Xong, Bỏ qua, nút Back của Android đều về đảo
  đó. Nền quảng cáo `'home'` như cảnh mở đầu. `native/backButton.ts` thêm `'islandEnd'`.
- **Câu đọc**: 7 câu `phrases.islandEnd*` (bản nháp), `pnpm speech-list` tự lấy qua `collectSpeech`.
- **Tài liệu**: `tasks.md` việc 15.5, `docs/game-design.md` mục 12.2 số 10 (P2-E1), `docs/feature-checklist.md`,
  `docs/ai/00-overview.md`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt một phần | P2-Q20 (a): luật phát + màn có test (`islandEnd.test.ts`, `IslandEndView.test.ts`, `App.test.ts`). Chưa nối vào kết quả màn trùm vì màn trùm (việc 15.3) chưa có trên `main` |
| 2 | Test xanh | Đạt | Docker, `--maxWorkers=1`: content `746 passed`; game `119 / 120 file, 1259 passed`, 0 đỏ. content-sources: 1 đỏ `decompress.test.ts` (bzip2, lỗi môi trường đã biết, không liên quan) |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%" |
| 2b | Lint, typecheck | Đạt | `pnpm lint`, `pnpm -r typecheck` sạch; `pnpm format:check` sạch sau `prettier --write` |
| 3 | Chơi không cần mạng | Đạt | Không tài nguyên mới; màn nằm trong bundle chính (emoji chữ, không hình mới) |
| 4 | Song ngữ, giọng đọc | Chưa đạt | 7 câu vào `phrases` nên `pnpm speech-list` lấy (test). Chưa tạo âm thanh, chưa nghe duyệt; lời Bóng Quên đọc bằng giọng Tomo |
| 5 | Nhóm tuổi | Đạt | Cảnh giống nhau cho Mầm / Chồi / Cây (màn trùm có ở các nhóm này, P2-Q19); Hạt không có màn trùm nên không gặp |
| 6 | Nội dung bài học | Không đổi | Không đụng dữ liệu vùng |
| 7 | Quảng cáo, mua bán | Đạt | Nền `'home'` như cảnh mở đầu (`App.test.ts`). Không đụng mua bán |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không gọi mạng, không ghi gói, không log |
| 9 | Cấu hình, build | Đạt | Không biến môi trường, không thư viện mới |
| 10 | Chạy thật, E2E | Chưa đạt | Chưa có đường vào cảnh cho người chơi (chờ 15.3); E2E thuộc việc 15.6 `boss.spec.ts`. Chưa xem ảnh chụp |
| 11 | Tài liệu | Đạt | `tasks.md`, `docs/game-design.md` 12.2, `docs/feature-checklist.md`, `docs/ai/00-overview.md` |
| 12 | Self review | Đạt | Bỏ kiểm focus nút "Về đảo" trong `App.test.ts` (phụ thuộc thứ tự với watcher focus tiêu đề của App; đã kiểm ở test của màn) |
| 13 | Review + phản biện | Chưa đạt | Chưa có reviewer riêng; phiên chính review khi mở PR |
| 14 | Bảo mật | Đạt | Không bề mặt mới (không mạng, không lưu trữ) |
| 15 | CI xanh | Chưa đạt | Chờ CI: chưa commit, chưa push |

## Còn lại

- **Nối từ việc 15.3** (một chỗ gọi): ở luồng kết quả màn trùm của `App.vue`, lấy `const end = islandEndDue(levelId, activeDoc.value)`
  **trước** `recordLevelResult`, và khi rời bảng kết quả (Về đảo / Màn tiếp) mà `end` khác `null` thì `openIslandEnd(end)`.
- **Cần chủ sản phẩm quyết** (`docs/game-design.md` mục 12.2, số 10, P2-E1):
  - (a) Duyệt lời 7 câu thoại (bản nháp).
  - (b) Bóng Quên có giọng riêng không (nay dùng giọng tiếng Việt của Tomo).
  - (c) Vùng cuối là vùng 5; nếu IT `kids` duyệt cả 6 vùng (P2-Q22) thì cảnh của IT dời sang `it-r6-l7` không.
  - (d) Có nút xem lại cảnh (vd. trong Cài đặt như phim mở đầu) không.
  - (e) Khung emoji tạm, chờ hình Bóng Quên của hoạ sĩ.
- Âm thanh tạo sẵn cho 7 câu: cùng việc tạo âm thanh của phase-2.
