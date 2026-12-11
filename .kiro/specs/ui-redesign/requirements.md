# Tài liệu yêu cầu — Làm lại giao diện (ui-redesign)

> Viết ngày 2026-12-10. Chủ sản phẩm chốt UI-1…UI-13 rồi UI-Q1…UI-Q3 theo đề xuất cùng ngày (thành UI-14…UI-16). Không còn
> câu chờ chốt.

## Giới thiệu

Chủ sản phẩm thấy giao diện "rất tệ". Hai báo cáo làm nguồn cho spec này:

- `docs/ui-ux/audit-2026-12-10.md`: chụp 39 màn ở khổ điện thoại và máy tính, đo tương phản và vùng chạm, đề xuất ba hướng.
- `docs/ui-ux/research-2026-12-10.md`: nghiên cứu app trẻ em có UI / UX tốt (Khan Academy Kids, Duolingo ABC, Monkey Junior,
  Toca Boca…), có dẫn nguồn.

Hai báo cáo cùng chỉ ra lý do chính: app chưa có hình riêng. Tomo, các đảo và các trò đều là emoji của máy, nên mỗi máy một
khác. Trong trò chỉ có chữ ("← Đảo", "3/5"), không có ăn mừng hay phản hồi rõ, và ba nhóm tuổi thấy cùng một giao diện.

**Ngoài phạm vi:** đổi nhóm tuổi (UI-11 giữ nguyên), thêm trò mới, đổi nội dung bài học.

## Quyết định đã thống nhất (2026-12-10)

| Mã | Chủ đề | Quyết định |
|---|---|---|
| UI-1 | Phong cách | Hướng A "Đảo Giấy Thủ Công" (audit §5): giấy bìa ấm, hình phẳng bo tròn hai tông bóng, nút dày có mép dưới đậm. Phần phản hồi đúng / sai mượn hướng B: dấu ✓ / ✗ và nảy |
| UI-2 | Ai làm hình | Thuê hoạ sĩ: Tomo 6 trạng thái (nghỉ, nói, vui, nghĩ, ăn mừng, ngủ; không có trạng thái buồn nhắm vào bé), các nhân vật phụ, khoảng 30 icon, hướng dẫn phong cách, chuyển toàn quyền cho dự án |
| UI-3 | Chuyển động của Tomo | SVG hoặc khung hình sprite, miệng theo mốc karaoke có sẵn, không thêm thư viện |
| UI-4 | Emoji trong bài học | Giữ emoji (🍎 cho "apple") nhưng đóng gói một bộ emoji giấy phép mở để mọi máy giống nhau (bộ nào: UI-15) |
| UI-5 | Phông | Tiêu đề Baloo 2, thân Nunito, chữ tiếng Anh cho Mầm Andika, tiếng Nhật M PLUS Rounded 1c (đều OFL). Thêm khoảng 150–300 KB vào bộ nhớ offline |
| UI-6 | Bản đồ | Đường đi uốn lượn cuộn dọc, có điểm "bạn ở đây" và nút về điểm đó; lượt ôn là một điểm trên đường; bỏ tab tầng |
| UI-7 | Khác biệt theo tuổi | Cùng bố cục, khác mật độ (cỡ chữ, vùng chạm Mầm 80 px / Chồi 64 px / Cây 48 px, ít chữ cho Mầm). Mầm có trang chủ riêng: một nút "Chơi" lớn cạnh Tomo và ba đảo hình lớn, không có chữ nhắc |
| UI-8 | Cài đặt cho bé | Hai lớp: bé chỉ thấy âm thanh và giọng UK / US; phần còn lại sau cổng phụ huynh có đọc thành tiếng và giữ 2 giây |
| UI-9 | Chuỗi ngày của Mầm | Không hiện cho bé Mầm, chỉ hiện ở khu phụ huynh |
| UI-10 | Âm thanh | Khoảng 8 hiệu ứng ngắn CC0, nhạc nền chỉ ở bản đồ, nhỏ lại khi Tomo nói, tắt được trong Cài đặt |
| UI-11 | Nhóm tuổi | Giữ như kịch bản và code (5–8 / 9–14 / 15+). Thiết kế chính cho 4–12 tuổi, Cây là chế độ gọn. **Sửa 2026-12-10 bởi spec `alphabet` AB-2**: thêm nhóm Hạt 🌰 (3–4 tuổi, chỉ góc chữ cái) |
| UI-12 | Quảng cáo toàn màn hình của Cây | Chỉ hiện khi bấm đi tiếp sang màn sau (nút "Màn tiếp") ở màn tổng kết, không hiện khi thoát ("Về đảo"). Thay CC-16 của `mvp-ads`. "Chơi lại": UI-14 |
| UI-14 | "Chơi lại" và quảng cáo | Không hiện toàn màn hình khi "Chơi lại": chỉ "Màn tiếp" mới hiện (bé muốn ở lại tập) |
| UI-15 | Bộ emoji đóng gói | Twemoji (CC-BY 4.0), ghi công trong màn Nguồn dữ liệu |
| UI-16 | Ảnh chụp của báo cáo | Không commit `docs/ui-ux/screens*/` (`.gitignore`); ảnh trước / sau đính kèm vào mô tả PR khi cần |
| UI-13 | Thứ tự làm | (1) PR 10 việc sửa nhanh (audit §6), chưa cần hình mới. (2) Token và thành phần dùng chung. (3) Từng màn khi có hình |

Câu Q-6 của kịch bản (phong cách hình, hoạ sĩ) được trả lời bằng UI-1 và UI-2.

## Yêu cầu

1. **Sửa nhanh (UI-13 bước 1).** Mười việc ở audit §6:
   - không tràn ngang ở 390 px trong mọi trò;
   - thanh nút của Đưa Bit luôn thấy;
   - viền focus, sao, viền thẻ đạt 3:1 và chữ phụ đạt 4,5:1;
   - phản hồi đúng / sai có ✓ / ✗ và nảy;
   - màn kết quả có cảm xúc;
   - một thanh đầu trò `GameHud` cho cả 9 trò;
   - trang chủ đưa đảo lên trước;
   - dọn màn người lớn.

   Quảng cáo giữ nguyên ở bước này.
2. **Token (UI-1, UI-5, UI-7).** Một bộ token màu / chữ / bo góc / khoảng cách / độ sâu / chuyển động theo hướng A. Ba mật
   độ theo nhóm tuổi. Tôn trọng `prefers-reduced-motion`, kể cả trong Phaser. Phông đóng gói offline.
3. **Thành phần dùng chung.** Nút ba loại, thẻ, ô đáp án, `GameHud`, lớp phủ kết quả, bong bóng lời Tomo.
4. **Âm thanh (UI-10).** File CC0 có ghi nguồn trong màn Nguồn dữ liệu, nằm trong precache, có công tắc trong Cài đặt.
5. **Emoji (UI-4).** Bộ emoji đóng gói, có ghi công đúng giấy phép, offline.
6. **Theo tuổi (UI-7, UI-8, UI-9).**
   - Trang chủ riêng của Mầm.
   - Cài đặt hai lớp với cổng phụ huynh giữ 2 giây.
   - Chuỗi ngày của Mầm chỉ ở khu phụ huynh.
7. **Bản đồ (UI-6).** Đường đi cuộn dọc, có "bạn ở đây". Chạy mượt trên Android cấu hình thấp.
8. **Tomo và icon (UI-2, UI-3).** Thay mọi emoji giao diện bằng hình của hoạ sĩ. Tomo có mặt ở trang chủ, bản đồ, trong trò
   và màn kết quả.
9. **Quảng cáo (UI-12).** Đổi thời điểm toàn màn hình theo UI-12. Cập nhật `mvp-ads` và `docs/ads.md`.
10. **Hiệu năng.** Ngân sách khung hình trên Android cấu hình thấp: atlas, SVG, ít blur.

Mỗi bước có E2E ở khổ điện thoại và máy tính, có ảnh chụp trước / sau.

## Chờ chốt

Không còn. UI-Q1…UI-Q3 đã chốt 2026-12-10 theo đề xuất: UI-14, UI-15, UI-16.
