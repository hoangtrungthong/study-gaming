# Câu hỏi — Gói nội dung tải về (engagement việc 6.1)

> Viết ngày 2026-12-16. **Cập nhật 2026-12-16:** chủ sản phẩm đã trả lời CP-Q1…CP-Q12 (dòng **Chốt** ở mỗi câu). CP-Q4 và CP-Q5
> khác đề xuất của người viết. CP-Q13 (cuối file) chốt (a) cùng ngày. Thiết kế theo câu trả lời: `.kiro/specs/engagement/design.md` §8 (hồ sơ câu hỏi ở §8.10). Đã chốt
> từ trước, không hỏi lại: gói có vùng + câu + âm thanh, có chữ ký số, giới hạn cỡ, tải khi Wi-Fi, chơi offline, duyệt `draft` →
> `reviewed`, mỗi tháng một đợt (EN-Q23, EN-Q25, EN-Q26).

1. **CP-Q1 Gói đặt ở đâu?** **Chốt (a).**
   (a) Máy ảo của dự án, cùng tên miền (chờ chọn máy ảo, tên miền CC-21 / CC-22); (b) Cloudflare R2 / kho đối tượng + tên miền
   con; (c) GitHub Releases. Đề xuất: (a); chuyển tệp gói sang (b) khi băng thông lớn — giữ ý này.
2. **CP-Q2 Ai giữ khoá riêng để ký gói?** **Chốt (a).**
   (a) Chỉ máy của chủ sản phẩm + bản sao mã hoá `age` cất ngoài máy; (b) bí mật GitHub Actions, CI ký khi chủ sản phẩm duyệt;
   (c) dịch vụ quản lý khoá trên cloud.
3. **CP-Q3 Đổi khoá thế nào?** **Chốt (a).**
   (a) App mang sẵn 2 khoá công khai (đang dùng + dự phòng), chỉ đổi khi lộ / mất khoá; (b) một khoá, lộ thì phát bản app mới;
   (c) khoá gốc ký khoá con theo năm.
4. **CP-Q4 Âm thanh trong gói của giọng nào?** **Chốt (b): mọi giọng đang có** (như nội dung đóng gói), khác đề xuất (a).
   **Chốt thêm 2026-12-16:** mọi máy (web và app) tải đủ mọi giọng của gói; mỗi máy tải bằng cỡ cả gói (≤ 100 MB).
   (a) Chỉ giọng mặc định mỗi ngôn ngữ; (b) mọi giọng đang bật; (c) gói âm thanh từng giọng tách riêng. Ước cỡ: ~9 MB / 5 vùng với
   3 giọng đang bật; bật thêm 2 giọng tiếng Anh thì gói đảo tiếng Anh ~18 MB / 5 vùng (ước, đo lại khi có gói thật).
5. **CP-Q5 Trần cỡ một gói?** **Chốt (c): 100 MB**, khác đề xuất (b).
   (a) 20 MB; (b) 50 MB; (c) 100 MB. Đợt lớn hơn tách nhiều gói theo nhóm vùng liền nhau, mỗi gói tự đủ chữ + âm thanh mọi giọng
   (design §8.5).
6. **CP-Q6 Wi-Fi và ai bấm tải?** **Chốt (a).**
   (a) Thêm thư viện `@capacitor/network`: tự tải khi biết là Wi-Fi; web / không biết loại mạng thì chờ bố mẹ bấm "Tải nội dung
   mới" ở Góc phụ huynh; (b) không thêm thư viện, luôn chờ bố mẹ bấm; (c) tự tải trên mọi mạng.
7. **CP-Q7 Lưu gói trên máy ở đâu?** **Chốt (a).**
   (a) Cache Storage cho cả web và app; (b) app dùng tệp trong bộ nhớ app (thêm plugin), web Cache Storage; (c) JSON trong cơ sở dữ
   liệu tiến độ, âm thanh Cache Storage.
8. **CP-Q8 Gói có được bỏ / sửa từ, màn đã phát?** **Chốt (a).**
   (a) Chỉ thêm; id không bao giờ đổi / bỏ; thu hồi thì vùng ẩn, sao và lịch ôn giữ nguyên; (b) như (a) nhưng thẻ ôn của từ bị thu
   hồi ngừng đến hạn, không tính vào báo cáo; (c) cho đổi id kèm bảng đổi.
9. **CP-Q9 Tải gói có cần đăng nhập, gửi gì lên?** **Chốt (a).**
   (a) Không đăng nhập, không gửi định danh nào; (b) gửi mã máy ngẫu nhiên để đếm lượt tải; (c) chỉ tài khoản đã đăng nhập.
10. **CP-Q10 "Bộ từ theo chủ đề" (EN-Q26) là gì?** **Chốt (c).**
    (a) Vùng thường gom theo chủ đề trong tầng có sẵn; (b) danh sách từ ngoài bản đồ cho Chơi tự do / Thử thách tuần; (c) đợt đầu
    chỉ (a), (b) làm spec sau.
11. **CP-Q11 Kiểm chính sách Google Play / App Store về nội dung tải về thế nào?** **Chốt (a) + hỏi pháp lý chỗ không rõ.**
    Trước khi code 6.2: đọc, trích nguyên văn chính sách vào spec, chủ sản phẩm xác nhận; chỗ không rõ hỏi người có chuyên môn
    pháp lý. Là bước chặn 6.2a trong `tasks.md`.
12. **CP-Q12 Báo có nội dung mới thế nào?** **Chốt (b) + (c).**
    Tomo nói một câu ở trang chủ lần mở đầu sau khi cài gói; Góc phụ huynh hiện nội dung mới đã cài.
13. **CP-Q13 Trên app, giọng chỉ có trong gói có hiện ở danh sách chọn giọng không?** **Chốt (a).** (chỉ có tác dụng khi bật
    thêm giọng ngoài 3 giọng mặc định)
    (a) Không hiện tới khi có đủ giọng đó cho nội dung đóng gói (CC-9), âm thanh gói nằm sẵn chờ; (b) hiện ngay, nội dung cũ đọc
    giọng mặc định; (c) như (b), kèm dòng "giọng này mới có ở nội dung mới".
    Đề xuất: (a).
