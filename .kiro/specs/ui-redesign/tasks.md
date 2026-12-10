# Kế hoạch triển khai — Làm lại giao diện (ui-redesign)

Thứ tự theo UI-13: sửa nhanh → token và thành phần dùng chung → từng màn khi có hình. Mỗi bước một nhánh và một PR.

Mỗi việc kèm test. File code bị đổi đạt 100% dòng. E2E ở khổ điện thoại (390×844) và máy tính (1280×800) xanh, có ảnh
trước / sau. Không thêm thư viện (UI-3).

- [x] 0. Hỏi chủ sản phẩm UI-1…UI-13. Xong 2026-12-10: chốt theo đề xuất, cả UI-Q1…UI-Q3 (thành UI-14…UI-16).
- [ ] 1. Sửa nhanh, nhánh `feat/ui-quick-fixes` (audit §6, Yêu cầu 1)
  - [ ] 1.1 Viết Lại Từ không tràn ngang; E2E "không tràn ngang ở 390 px" cho cả 9 trò
  - [ ] 1.2 Thanh nút Đưa Bit dính đáy
  - [ ] 1.3 Viền focus, sao, viền thẻ ≥ 3:1; chữ phụ thẻ đảo ≥ 4,5:1
  - [ ] 1.4 Phản hồi đúng / sai: ✓ / ✗, giữ màu ≥ 900 ms, nảy / rung, tôn trọng reduced-motion
  - [ ] 1.5 Màn kết quả: sao lần lượt, Tomo to, "Màn tiếp" là nút chính
  - [ ] 1.6 `GameHud.vue` cho 9 trò: nút về, thanh tiến độ, Đèn Pin, "Nghe lại" cùng chỗ
  - [ ] 1.7 Trang chủ: đảo lên trước, nhiệm vụ gọn, chuỗi ngày thành chip
  - [ ] 1.8 Màn người lớn: nút nguồn dữ liệu, bỏ câu lặp, điều khiển ≥ 44 px
- [ ] 2. Token và phông (Yêu cầu 2)
  - [ ] 2.1 Token màu / chữ / bo / khoảng cách / độ sâu / chuyển động theo hướng A, thay màu viết cứng trong `.vue` và Phaser
  - [ ] 2.2 Ba mật độ theo nhóm tuổi (UI-7)
  - [ ] 2.3 Phông Baloo 2, Nunito, Andika, M PLUS Rounded 1c đóng gói offline; kiểm dấu tiếng Việt
  - [ ] 2.4 Reduced-motion cho cả Phaser
- [ ] 3. Thành phần dùng chung (Yêu cầu 3): nút, thẻ, ô đáp án, lớp phủ kết quả, bong bóng lời Tomo
- [ ] 4. Âm thanh hiệu ứng CC0 (Yêu cầu 4, UI-10). Chọn file, ghi nguồn, precache, công tắc
- [ ] 5. Bộ emoji đóng gói (Yêu cầu 5, UI-4, UI-15): Twemoji, ghi công CC-BY
- [ ] 6. Theo tuổi (Yêu cầu 6): trang chủ Mầm, Cài đặt hai lớp + cổng giữ 2 giây, chuỗi ngày Mầm ở khu phụ huynh
- [ ] 7. Bản đồ đường đi (Yêu cầu 7, UI-6)
- [ ] 8. Quảng cáo theo UI-12 (Yêu cầu 9, UI-14): chỉ "Màn tiếp" hiện toàn màn hình. Cập nhật `mvp-ads` CC-16, `docs/ads.md`, E2E ads
- [ ] 9. Tomo và icon của hoạ sĩ (Yêu cầu 8, UI-2, UI-3). Chặn bởi việc thuê hoạ sĩ (chủ sản phẩm)
- [ ] 10. Đo hiệu năng trên Android cấu hình thấp (Yêu cầu 10)
