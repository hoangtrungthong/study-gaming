# Mười việc sửa nhanh giao diện

Ngày 2026-12-10. Feature. Spec `ui-redesign` việc 1 (UI-13 bước 1), theo `docs/ui-ux/audit-2026-12-10.md` §6. Nhánh
`feat/ui-quick-fixes`.

## Đã làm

1. **Viết Lại Từ hết tràn ngang 91 px ở 390 px.** Lỗi do cột lưới nở theo ô gõ, nay `minmax(0, 1fr)`. E2E
   `layout.spec.ts` và `mvp-games.spec.ts` kiểm cả 9 trò không cuộn ngang ở khổ điện thoại.
2. **Đưa Bit có thanh nút dính đáy** gồm Về chỗ cũ và Chạy:
   - khối đang focus không bị thanh che;
   - số khối hiện bằng chữ "n/m khối", không dùng thanh tiến độ.
3. **Tương phản:**
   - viền focus `--ink` 3 px, khoảng 10:1;
   - sao đạt có viền `--star-edge`, sao chưa đạt `--star-off` ≥ 3,2:1;
   - viền thẻ bấm được `--edge` ≥ 3,7:1;
   - chữ phụ thẻ đảo ≥ 6,2:1;
   - chữ khối sai của Xếp Câu dùng `--ink`.
4. **Phản hồi đúng / sai dùng chung** (`games/feedback.ts`, `components/FeedbackMark.vue`):
   - dấu ✓ / ✗ giữ 900 ms, nảy khi đúng, rung khi sai, có reduced-motion;
   - dùng ở Ghép Đôi, Nghe Chọn, Lật Thẻ, Xếp Câu, Viết Lại Từ;
   - không trò nào báo lỗi bằng chữ;
   - Viết Lại Từ xoá dấu khi sang từ mới.
5. **Màn kết quả** (`ResultPanel.vue`): Tomo to ở trên, sao hiện lần lượt, nút chính ("Màn tiếp" hoặc "Chơi lại") to
   gấp rưỡi, các nút khác là nút phụ. Mã quảng cáo không đổi.
6. **`GameHud.vue` cho cả 9 trò:**
   - bố cục: [← Đảo] [tên trò + thanh tiến độ] [Đèn Pin], hàng "🔊 Nghe lại" cùng chỗ;
   - thanh tô theo số câu đã xong;
   - Mầm có nút Nghe lại to (72 px);
   - kiểu nút Đèn Pin gom về một chỗ, trạng thái hết dùng nét đứt.
7. **Trang chủ:**
   - đảo lên trước (2 cột trên điện thoại, 3 cột trên máy tính);
   - nhiệm vụ thu thành một thẻ "x/4" mở rộng được; trên điện thoại tiêu đề một dòng, nút Chơi kéo dài ở dòng dưới;
   - chuỗi ngày thành chip "🔥 n ngày 🎟️ n vé" cạnh hình đại diện.
8. **Màn người lớn:**
   - nút "Xem nguồn dữ liệu" có kiểu;
   - Tài khoản bỏ câu giới thiệu lặp;
   - checkbox, select, "Nghe thử" ≥ 44–48 px.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | 10 việc audit §6 / spec việc 1.1–1.8 có code và test: unit (GameHud, feedback, ResultPanel, MissionCard, AccountView, các trò), E2E `layout.spec.ts` |
| 2 | Test xanh | Đạt | game 857 passed. 3 test `release-audio` / `split-audio-pack` chỉ đỏ trên Windows (symlink, tar), như trên main, xanh trên CI Linux |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: mọi file 100%, không thêm `v8 ignore` |
| 2b | Lint, typecheck | Đạt | `pnpm lint` 0, `pnpm typecheck` 0, `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Đạt | Không thêm file tài nguyên; E2E offline xanh trong 112 passed |
| 4 | Song ngữ, giọng đọc | Không đổi | Không thêm câu đọc; dấu ✓ / ✗ là hình, `aria-hidden` |
| 5 | Nhóm tuổi | Đạt | Mầm giữ nút Nghe lại 72 px (test GameHud), không có chữ báo lỗi; E2E Mầm / Chồi ở 390 px |
| 6 | Nội dung bài học | Không đổi | Không đổi dữ liệu |
| 7 | Quảng cáo, mua bán | Đạt | Mã quảng cáo trong `ResultPanel.vue` không đổi (review bảo mật đối chiếu); E2E ads xanh |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Review bảo mật: 0 finding |
| 9 | Cấu hình, build | Đạt | Không có biến mới; `pnpm build` 0 |
| 10 | Chạy thật, E2E | Đạt | `pnpm exec playwright test`: 112 passed (14 mới), 8 skipped. Ảnh sau: 46 ảnh điện thoại + máy tính ở `docs/ui-ux/screens-after/` (không commit, UI-16) |
| 11 | Tài liệu | Đạt | `.kiro/specs/ui-redesign/tasks.md` đánh dấu 1.1–1.8; `docs/ai/40-conventions.md` thêm GameHud / feedback vào bảng file mẫu |
| 12 | Self review | Đạt | Xem ảnh chụp, tự sửa 1 chỗ: thẻ nhiệm vụ gãy chữ ba dòng trên điện thoại (`MissionCard.vue`) |
| 13 | Review + phản biện | Đạt | 1 vòng, 0 Critical / High. Đã sửa M1, M2, L3, L5–L8, L10 |
| 14 | Bảo mật | Đạt | 1 lượt riêng: 0 finding ở mọi mức |
| 15 | CI xanh | Chưa đạt | Chờ CI sau khi push |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `origin/main` + file chưa commit (đúng sai, test, a11y, offline, hiệu năng) | 0 | 0 | 2 | 10 | 0 |
| 1 | Bảo mật | 0 | 0 | 0 | 0 | 0 |

## Còn lại

- Low chưa sửa, chấp nhận ở bước này:
  - `aria-valuetext` của Hứng Sao có emoji ⭐;
  - danh sách khối của Đưa Bit chưa chia 2–3 cột;
  - `label.row:has()` không có tác dụng trên WebView Android < 105 (chỉ mất chiều cao tối thiểu);
  - `expectNoHorizontalScroll` đổi khổ giữa lúc chạy E2E máy tính;
  - mỗi lần hiện dấu ✓ / ✗ thì vẽ lại cả bảng (chỉ dùng transform / opacity).
- Viền nâu `--edge` tạm đặt trên nền xanh nhạt hiện tại; nền đổi sang tông ấm ở việc 2 (token).
- Chưa chứng minh E2E tràn ngang đỏ trên main trước bản sửa; phép đo giống audit (91 px).
