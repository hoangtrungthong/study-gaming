# Đúng Sai Siêu Tốc — E2E chập chờn ở khổ điện thoại

Ngày 2026-12-17. Fix bug (E2E `apps/game/e2e/truefalse.spec.ts` đỏ chập chờn ở project `phone`: 3 trong 30 lượt CI gần
nhất, run 50012492292, 49766975520, 49820193358). Nhánh `fix/truefalse-e2e-flake` từ `origin/main` `afae2eb`. Chưa commit:
mọi thay đổi còn trong cây làm việc.

## Đã làm

- **Triệu chứng:** `next.click()` (nút "Tiếp") hết 30 s, log: phần tử "visible, enabled and stable" nhưng
  `div.truefalse.game-view` hoặc `p.explain` của thẻ kiến thức "intercepts pointer events". Chỉ ở Pixel 7 (`isMobile`).
- **Nguyên nhân (trace CI run 50012492292):** lúc vuốt thẻ sang phải 120 px, thẻ có `translateX(120px) rotate(5deg)`
  (`apps/game/src/games/truefalse/TrueFalseView.vue:83-89`) thò ra ngoài mép phải màn, trang tràn ngang. Chrome điện thoại
  thu nhỏ trang cho vừa: khung nhìn trong trace đổi từ 412×839 sang 501×1021 rồi 522×1064 ngay giữa `mouseMove` và
  `mouseUp`. Sau đó toạ độ bấm của Playwright lệch với chỗ nút thật (hộp nút trong trace nhảy x 153 → 127 → 101, y 667 →
  593 qua các lần thử), nên bấm trúng phần tử phía trên. Có chập chờn hay không tuỳ trình duyệt kịp vẽ khung hình lúc thẻ
  đang tràn hay chưa; không phải do chạy chậm. Trên điện thoại thật cũng vậy: vuốt thẻ làm cả trang co lại / trượt ngang.
- **Bản sửa:** `.truefalse { overflow-x: clip; }` (`TrueFalseView.vue:255-257`): thẻ đang vuốt bị cắt ở mép khung trò chơi,
  trang không tràn ngang. `clip` không tạo khung cuộn nên cuộn dọc, `position: fixed` của `ResultPanel` không đổi.
- **Test chặn tái phát:** hàm `swipe` trong spec kiểm, lúc ngón còn giữ, `document.documentElement.scrollWidth` không
  vượt bề ngang khung nhìn. Trước bản sửa: đỏ 3/3 lượt `phone` (`Expected: <= 412, Received: 522`, đúng con số của trace CI),
  desktop xanh. Sau bản sửa: xanh.

## Checklist

| #   | Mục                     | Kết quả   | Bằng chứng / thiếu gì                                                                                                                                  |
| --- | ----------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Đúng yêu cầu            | Đạt       | Test chặn tái phát đỏ trước sửa (3/3 `phone`, 522 > 412), xanh sau sửa; không nới timeout, không thêm retry                                            |
| 2   | Test xanh | Đạt | `packages/content` 1093 passed; `apps/game` 1740 passed, 1 failed (`TypingView.test.ts` "Chơi lại", file không bị đổi; chạy riêng 3 lần 9/9 xanh: chập chờn khi đo độ phủ một worker); `tools/content-sources` 219 passed, 1 failed (`decompress.test.ts` bzip2, lỗi môi trường đã biết) |
| 2a  | Độ phủ 100% file bị đổi | Đạt       | Chỉ đổi CSS trong `TrueFalseView.vue` + spec E2E; `coverage-changed`: "Đạt: mọi file bị đổi phủ 100%"                                                  |
| 2b  | Lint, typecheck | Đạt | `pnpm lint` sạch, `pnpm -r typecheck` năm gói Done, `pnpm format:check` sạch (sau khi chạy `prettier --write` cho spec) |
| 3   | Chơi không cần mạng     | Không đổi | Không thêm file tĩnh, không đổi service worker                                                                                                         |
| 4   | Song ngữ, giọng đọc     | Không đổi | Không thêm chữ hay câu đọc                                                                                                                             |
| 5   | Nhóm tuổi               | Không đổi | CSS chung mọi nhóm, không đổi `TRUEFALSE_CONFIG`                                                                                                       |
| 6   | Nội dung bài học        | Không đổi | Không đổi dữ liệu                                                                                                                                      |
| 7   | Quảng cáo, mua bán      | Không đổi | Không đổi code quảng cáo / mua bán                                                                                                                     |
| 8   | Dữ liệu trẻ em, bảo mật | Không đổi | Không đổi dữ liệu, mạng, log                                                                                                                           |
| 9   | Cấu hình, build         | Đạt       | Không biến mới; bản build của Playwright (`vue-tsc` + `vite build`) xanh trong các lượt E2E                                                            |
| 10  | Chạy thật, E2E          | Đạt       | Trước sửa: `--project=phone --repeat-each=10` 10/10 xanh (không tái hiện được, CI ~10%). Sau sửa: `--repeat-each=10` cả hai khổ 20/20 xanh; ảnh `truefalse-solved-phone.png` đã xem |
| 11  | Tài liệu                | Không đổi | Không đổi hành vi được mô tả trong kịch bản / spec                                                                                                     |
| 12  | Self review             | Đạt       | Tự sửa 1 chỗ: so `scrollWidth` với `viewportSize().width` thay vì `clientWidth` (khi trang đã thu nhỏ, `clientWidth` cũng to ra nên không bắt được lỗi) |
| 13  | Review + phản biện      | Đạt       | 1 vòng, 0 Critical / High (mục Review)                                                                                                                 |
| 14  | Bảo mật                 | Đạt       | Reviewer: 0 finding (gộp cùng lượt review do diff chỉ có CSS + test)                                                                                    |
| 15  | CI xanh                 | Chưa đạt  | Chờ CI (chưa push)                                                                                                                                     |

## Review

| Vòng | Phạm vi    | Critical | High | Medium | Low | Bị phản biện bác |
| ---- | ---------- | -------- | ---- | ------ | --- | ---------------- |
| 1    | `git diff` | 0        | 0    | 0      | 4   | 0                |

- Low (không sửa, ghi ở "Còn lại"): trên máy tính, thẻ vuốt bị cắt ở mép khung 880 px thay vì bay ra tới mép màn.
- Low (không sửa): Safari < 16 bỏ qua `overflow-x: clip`, quay về hành vi cũ, không tệ hơn; không thêm `overflow-x: hidden`
  dự phòng vì nó biến chiều dọc thành khung cuộn.
- Low (ghi nhận): kiểm tra chỉ có tác dụng ở khổ điện thoại (máy tính rộng, không tràn); 16 px lề hai bên là khoảng trống duy
  nhất cho phần thò ra ngang, hiện không có phần tử nào cần hơn.

## Còn lại

- Chờ chốt (đề xuất): trên máy tính có muốn thẻ vuốt bay ra quá mép khung 880 px không. Hiện cắt ở mép khung (bản sửa này);
  nếu muốn giữ hiệu ứng rộng thì chỉ bật `clip` khi khung chiếm hết bề ngang màn.
- CI: chờ push.
