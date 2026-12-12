# Công tắc "QWERTY cho Mầm" trong Cài đặt

Ngày 2026-12-12. Đây là tính năng phase-2 việc 5.3 (`.kiro/specs/phase-2/tasks.md`), theo design §2.6 và điểm A-4 ở mục 12. Làm trên nhánh `feat/little-qwerty-setting`, cắt từ `origin/main` `d7fa8c7`. Thay đổi chưa commit.

## Đã làm

- `apps/game/src/views/SettingsView.vue` có thêm ô "Bàn phím" ở phần "Dành cho bố mẹ". Phần này chỉ hiện khi `unlocked`, tức là sau nút giữ 2 giây và cổng phụ huynh của `App.vue`.
  - Ô đánh dấu "QWERTY cho Mầm" gắn với `settings.littleQwerty` qua một `computed`. Khi đọc, thiếu trường nghĩa là bật (`!== false`). Khi phụ huynh bấm, ô luôn ghi `true` hoặc `false`.
  - Dòng giải thích nối với ô bằng `aria-describedby`.
  - Ô không dùng màu mới, chỉ dùng lớp `.row` và `.hint-soft` đã có.
- Giá trị được lưu vào gói tiến độ và đồng bộ theo đường sẵn có:
  - `parseSettings` giữ giá trị boolean.
  - Gói 4 đã khai báo trường này trong `SETTINGS_V4_KEYS` (`packages/content/src/progress/types.ts:133`).
  - Máy chủ giữ trường này khi app cũ gửi gói lên (`keepNewSettings`; `apps/server/test/sync.e2e.test.ts:138`).
  - Không cần đổi máy chủ hay schema.
- Test:
  - Unit test trong `views/views.test.ts`. Lớp bé không có ô; qua cổng thì ô hiện và mặc định được chọn. Bỏ chọn ghi `false`, chọn lại ghi `true`. Cài đặt đồng bộ về là `false` thì ô bỏ chọn.
  - `beforeEach` của file đổi sang `assignSettings` để xoá cả trường tuỳ chọn giữa các test.
  - E2E `e2e/age.spec.ts`. Trước cổng không thấy ô. Qua cổng thì ô đang chọn; bỏ chọn thì gói lưu `littleQwerty: false`.
- Sửa lỗi E2E có từ trước. `age.spec.ts:48` cũng đỏ trên CI của `main` (run của `e429725`): bảng kết quả che nút "← Đảo" ở thanh trên, nên `click` hết giờ ở dòng 57. Bản sửa là rời màn bằng nút "Về đảo" của bảng kết quả, như `ads-off.spec.ts:42`. Không sửa thì phần E2E mới của công tắc không chạy tới.
- Tài liệu đã cập nhật: `tasks.md` (đánh dấu 5.3), `docs/feature-checklist.md` (W1, W2), `docs/ai/00-overview.md`, `docs/game-design.md` §4.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Design §2.6: công tắc `littleQwerty` mặc định bật, nằm sau cổng của Cài đặt. Đã có code và unit test + E2E như phần "Đã làm" |
| 2 | Test xanh | Đạt | `apps/game` `vitest run --coverage`: 109 file, 1133 passed, 0 failed. Có một lần `RainView.test.ts` đỏ chập chờn; chạy lại riêng thì xanh (16/16), chạy lại cả bộ thì xanh. Không thêm `skip` / `todo` |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: `SettingsView.vue` 68 / 68 dòng (100%) |
| 2b | Lint, typecheck | Đạt | `pnpm lint` mã 0, `pnpm -r typecheck` mã 0, `pnpm format:check` mã 0 |
| 3 | Chơi không cần mạng | Không đổi | Chỉ ghi cài đặt trên máy; không có file mới, không gọi mạng |
| 4 | Song ngữ, giọng đọc | Không đổi | Chữ mới chỉ ở phần của bố mẹ, giống các ô bên cạnh ("Tự đọc giải thích"): không đọc thành tiếng, không có câu mới trong `phrases` |
| 5 | Nhóm tuổi | Đạt | Luật theo nhóm ở `littleKeyboard` không đổi (đã test ở 5.1). Công tắc hiện ở phần bố mẹ với mọi nhóm, xem "Còn lại" |
| 6 | Nội dung bài học | Không đổi | Không đổi dữ liệu bài học |
| 7 | Quảng cáo, mua bán | Không đổi | Không chạm quảng cáo, mua bán |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Chỉ thêm một boolean vào cài đặt đã đồng bộ sẵn, không có dữ liệu cá nhân mới. Bé không qua cổng thì không tới được ô (unit test + E2E) |
| 9 | Cấu hình, build | Đạt | Không thêm biến môi trường. Bản build do Playwright `webServer` dựng (`vue-tsc` + `vite build`) khi chạy E2E |
| 10 | Chạy thật, E2E | Đạt | `playwright test e2e/age.spec.ts --workers=1`: 6 passed (máy tính + điện thoại). Đã xem ảnh `after-settings-parent-phone.png`: ô "Bàn phím" sau "Giọng đọc", không tràn ngang. Chưa chạy toàn bộ `pnpm e2e` (máy thiếu RAM), CI sẽ chạy |
| 11 | Tài liệu | Đạt | `tasks.md` 5.3 `[x]`, `feature-checklist.md`, `docs/ai/00-overview.md`, `game-design.md` §4 |
| 12 | Self review | Đạt | Tự đọc diff. Sửa 2 chỗ: `beforeEach` dùng `assignSettings`; thêm `aria-describedby` |
| 13 | Review + phản biện | Đạt | 1 vòng, một reviewer subagent đọc mọi chiều: 0 Critical, 0 High, 5 Low |
| 14 | Bảo mật | Đạt | Cùng reviewer có chiều bảo mật (lách cổng, dữ liệu trẻ em): không có finding |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | diff chưa commit so với `origin/main` | 0 | 0 | 0 | 5 | 0 (không có Critical / High nên không phản biện) |

Đã sửa 2 finding Low: `beforeEach` dùng `assignSettings`, và thêm `aria-describedby`. Finding về liên kết DoD đã xong vì báo cáo này đã có. Hai finding Low còn lại chờ chủ sản phẩm (xem "Còn lại").

## Còn lại

- **Chờ chủ sản phẩm:**
  - Công tắc đang hiện ở phần bố mẹ với mọi nhóm tuổi, vì design §2.6 chỉ nói "sau cổng", không nói chỉ hiện cho Mầm. Với Chồi và Cây, công tắc không có tác dụng. Có nên chỉ hiện khi hồ sơ là Mầm (hoặc trẻ nhỏ, `isLittle`) không?
  - `littleKeyboard` dùng `isLittle`, nên công tắc cũng áp dụng cho Hạt, dù chữ ghi "cho Mầm". Hạt không có Mưa Chữ / Viết Lại Từ nên hiện chưa ảnh hưởng.
- Màn Luyện gõ chưa có (việc 3), nên bé chưa thể tới trạng thái QWERTY trên app thật. Dòng giải thích đã nhắc "chặng QWERTY ở Luyện gõ".
- CI chưa chạy (chưa push).
