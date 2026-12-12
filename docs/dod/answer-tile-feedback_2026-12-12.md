# Lớp phủ ✓ che chữ trong ô đáp án

Ngày 2026-12-12. Fix bug, báo từ một agent khác: chọn đúng ở các trò dùng `AnswerTile` (Nghe Chọn, Ghép Đôi, Tìm Chữ /
Chọn Hình) thì chữ / hình trong ô bị che. Nhánh `fix/answer-tile-feedback` (từ `origin/main` 2f63547), chưa commit.

## Đã làm

- Triệu chứng: vừa chọn đúng, ô hiện một mảng xanh phủ kín, chữ / hình trong ô không thấy. Với ô `state: 'right'` (đáp án đã
  giải, giữ ✓ tới đề sau) mảng xanh còn nằm đó tới khi sang đề.
- Nguyên nhân: `apps/game/src/components/AnswerTile.vue:74` (bản cũ) có selector scoped trơn `.right, .done { background:
  var(--leaf-soft); border-color: … }`. Thẻ gốc của component con nhận cả thuộc tính scoped của cha, nên thẻ gốc
  `<span class="fb right">` của `FeedbackMark` cũng trúng `.right[data-v-…]`. Lớp phủ này là `position: absolute; inset: 0;
  z-index: 1`, nên nền xanh của nó nằm trên nội dung ô.
- Bản sửa: mọi lớp trạng thái trong `AnswerTile.vue` đi kèm `.answer-tile` (`.answer-tile.right`, `.answer-tile.done`,
  `.answer-tile.selected`, `.answer-tile.out`, `.answer-tile.out.fb-shake`, `.answer-tile.hint`). Thẻ gốc FeedbackMark không
  bao giờ có lớp `answer-tile`. Độ ưu tiên giữa các rule của ô vẫn như cũ: `:active:not(:disabled)` vẫn thắng, `.out.fb-shake`
  vẫn thắng `.out`. Các màn dùng ô chỉ đặt bố cục / cỡ chữ, nên giao diện không đổi ngoài việc bỏ lỗi.
- Cùng kiểu lỗi ở Mưa Chữ: `apps/game/src/games/rain/RainView.vue` có `.hud` cho ô điểm, trùng lớp thẻ gốc `GameHud`
  (`<header class="hud">`). Đã đổi tên lớp thành `.rain-hud`. GameHud có nhiều thẻ gốc (fragment), nên ở bản build lỗi này không
  hiện. Nó chỉ hiện ở chế độ dev, nơi Vue lọc comment `v-if` để tìm thẻ gốc. Bản sửa không đổi gì ở bản build.
- Test chặn tái phát:
  - `apps/game/src/components/ui.test.ts`: tách selector trong style scoped, tính cả selector nằm trong `@media`. Mọi phần ghép
    có lớp của thẻ gốc con phải kèm lớp gác. Test kiểm hai cặp: AnswerTile với FeedbackMark, RainView với GameHud. Có thêm một
    test cho chính bộ tách selector.
  - `apps/game/e2e/ui-components.spec.ts` (Nghe Chọn): chọn đúng rồi kiểm nền lớp phủ ✓ là trong suốt và ô đúng khác màu ô chưa
    chọn. Có thêm ảnh `ui-listen-right`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Test unit đỏ trên `AnswerTile.vue` bản `origin/main` (`1 failed \| 13 passed`, `expected [...] to include '.answer-tile.right'`), xanh sau bản sửa. E2E Nghe Chọn cũng đỏ trước, xanh sau (mục 10) |
| 2 | Test xanh | Đạt | `vitest run --coverage` apps/game: 111 files, 1168 passed, 0 failed |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: `AnswerTile.vue` 3/3, `RainView.vue` 130/130 |
| 2b | Lint, typecheck | Đạt | `pnpm lint` 0, `pnpm -r typecheck` 0. `prettier` sạch trên file bị đổi. `pnpm format:check` toàn repo vấp ENOMEM khi quét thư mục (máy thiếu RAM, không phải lỗi định dạng) |
| 3 | Chơi không cần mạng | Không đổi | Chỉ sửa CSS / tên lớp, không có file tài nguyên mới |
| 4 | Song ngữ, giọng đọc | Không đổi | Không có chữ hay câu đọc mới |
| 5 | Nhóm tuổi | Không đổi | Không đổi cấu hình trò chơi |
| 6 | Nội dung bài học | Không đổi | Không chạm nội dung |
| 7 | Quảng cáo, mua bán | Không đổi | Không chạm |
| 8 | Dữ liệu trẻ em, bảo mật | Không đổi | Chỉ style và test |
| 9 | Cấu hình, build | Đạt | Không có biến mới. Bản build chạy trong E2E (vue-tsc + vite build) |
| 10 | Chạy thật, E2E | Đạt | `playwright test e2e/ui-components.spec.ts --workers=1`: 6 passed (desktop + phone), có ảnh `ui-listen-right`. Trên `AnswerTile.vue` bản `origin/main`, test mới đỏ: nền lớp phủ `rgb(225, 242, 227)` (`--leaf-soft`) thay vì trong suốt |
| 11 | Tài liệu | Không đổi | Không lệch kịch bản / spec |
| 12 | Self review | Đạt | Tự sửa 1 chỗ: bộ tách selector ban đầu nuốt selector trong `@media` |
| 13 | Review + phản biện | Đạt | 1 vòng, 0 Critical / High thật (xem bảng Review). Đã sửa Low 1, Low 2 và Medium 3 |
| 14 | Bảo mật | Không đổi | Chỉ CSS và test, không chạm dữ liệu, mạng hay secret |
| 15 | CI xanh | Chưa đạt | Chờ CI sau khi push |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `origin/main` + file chưa commit (đúng sai, test, cùng kiểu lỗi) | 1 | 0 | 1 | 3 | 1 |

- Critical "thiếu bản sửa trong diff" bị bác, không cần phản biện. Reviewer đọc đúng lúc file `AnswerTile.vue` tạm bị trả về
  bản `origin/main` để chứng minh test đỏ trước bản sửa. File đã được trả lại.
- Medium: RainView `.hud` trùng thẻ gốc GameHud. Đã sửa.
- Low:
  - bộ tách selector bỏ sót `@media`: đã sửa;
  - E2E kiểm viền thừa và nền ô luôn đúng: đã đổi thành so màu với ô chưa chọn;
  - `App.vue` có `.secondary` có thể trúng thẻ gốc `UiButton` sau này. Hiện chỉ dùng `variant="primary"` nên chưa lỗi, để nguyên.

## Còn lại

- `App.vue` `.secondary` (Low, chưa xảy ra): nếu sau này App.vue dùng `UiButton` dạng `secondary` thì cần đổi tên lớp.
