# Tài liệu yêu cầu — Điểm kinh nghiệm, Năng lượng, Bảng xếp hạng, Kiểm tra vượt vùng, Nội dung làm mới (engagement)

> Viết ngày 2026-12-15. **Cập nhật 2026-12-15:** chủ sản phẩm chốt EN-Q1…EN-Q29 theo đề xuất ("theo đề xuất hết"): mọi câu lấy
> phương án (a). Câu hỏi giữ nguyên bên dưới làm hồ sơ, đánh dấu **Chốt (a)**. Thiết kế ở `design.md`, việc ở `tasks.md`.

## Giới thiệu

Chủ sản phẩm muốn thêm năm cơ chế giữ chân người học thường gặp ở các app học ngôn ngữ (2026-12-15):

1. **Điểm kinh nghiệm + mục tiêu ngày.**
2. **Giới hạn lượt sai** (kiểu "tim").
3. **Bảng xếp hạng / giải đấu tuần.**
4. **Bài kiểm tra vượt vùng.**
5. **Từ vựng và bài học được cập nhật, thay đổi liên tục** để học được nhiều từ mà không nhàm.

**Nguyên tắc:** chỉ lấy *cơ chế chung* của thể loại. Tên gọi, hình, nhân vật, lời thoại đều là của thế giới Tomo (Tomo, Bóng
Quên, các đảo). Không dùng tên, linh vật, hình, phông, màu nhận diện, bố cục màn hình hay nội dung bài học của app khác.

Các nguyên tắc sẵn có của dự án vẫn giữ: chơi được khi không có mạng (`AGENTS.md` mục 2), không quảng cáo cho Mầm / Hạt và lúc
đang chơi (`docs/game-design.md` mục 10.5), không gửi dữ liệu trẻ em ra ngoài khi chưa cần, biệt danh chỉ lưu trên máy (CC-3).

**Ngoài phạm vi:** huy hiệu, album sticker (phase-2 P2-Q24 (a), spec sau); nhắc học bằng thông báo đẩy (cần câu hỏi riêng về dữ
liệu trẻ em, learning-loop đã loại); trò mới, vùng mới (phase-2 P2-B, P2-C).

## Hiện trạng đã rà trong code (`main` e00353b)

| Phần | Đang có | Chỗ |
|---|---|---|
| Sao màn | 1–3 sao theo số lần sai (`starsByMistakes`), sao tốt nhất mỗi màn `levels[id].bestStars` | `packages/content/src/progress/record.ts`, `types.ts` |
| Chuỗi ngày | `computeStreak` từ `activeDays`, vé nghỉ: bắt đầu 1, tối đa 2, thêm 1 mỗi 7 ngày | `progress/streak.ts:5-28` |
| Nhiệm vụ ngày, rương, nhiệm vụ tuần | 3 màn + 1 lượt ôn, việc đa dạng, rương ngày, `claims` (learning-loop, gói 5) | `progress/mission.ts`, spec `learning-loop` |
| Ôn tập | Lịch theo từng từ `ivl` / `ease` (learning-loop gói 5), trần thẻ mỗi ngày | `progress/srs.ts`, `review.ts` |
| Mở khoá vùng / màn | Màn mở khi màn trước xong; màn trùm là màn 7, không là cổng | `progress/unlock.ts` |
| Nhà của Tomo | Đồ trang trí theo vùng, màn nhận đồ cuối vùng | `progress/decor.ts`, `views/TomoHouseView.vue`, `views/DecorRewardView.vue` |
| Gói tiến độ | `PROGRESS_SCHEMA = 5`, gộp với máy chủ theo bản sửa sau cùng (CC-20) | `progress/types.ts:18`, `merge.ts`, `migrate.ts` |
| Máy chủ | NestJS: tài khoản, đồng bộ, thanh toán; chưa có gì về xếp hạng | `apps/server/src/{account,auth,sync,billing}` |
| Nội dung | Đóng gói trong app; vùng `draft` → chủ sản phẩm duyệt → `reviewed` → lệnh `release`; thêm tầng mới qua bản app mới | spec `content-sources`, `tools/content-sources` |

## Điểm chốt 2026-12-15

Chủ sản phẩm chốt cả 29 câu theo phương án (a). Câu hỏi để lại nguyên văn làm hồ sơ.

### A. Điểm kinh nghiệm + mục tiêu ngày

- **EN-Q1 Tên gọi trong game.** **Chốt (a).** (a) "Hạt Sáng" ✨ (Tomo nhặt lại ánh sáng mà Bóng Quên lấy mất); (b) "Điểm"; (c) tên khác.
- **EN-Q2 Nguồn điểm.** **Chốt (a).** (a) Màn thật: 10 + 2 mỗi sao; lượt ôn: 10; bài Luyện gõ: 5; nhiệm vụ ngày xong: 10; Chơi tự do: 2 mỗi lượt
  (để không "cày" Chơi tự do). Màn chơi lại chỉ được nửa điểm. (b) Chỉ tính màn thật và lượt ôn.
- **EN-Q3 Điểm có tiêu được không.** **Chốt (a).** (a) Không: chỉ để đo và để xếp hạng; tránh biến thành tiền trong game. (b) Đổi lấy đồ trang trí
  Nhà của Tomo.
- **EN-Q4 Mục tiêu ngày.** **Chốt (a).** (a) Bốn mức 20 / 40 / 60 / 100 điểm; bố mẹ chọn ở Góc phụ huynh, mặc định 40; Chồi / Cây tự đổi được
  ở Cài đặt. (b) Chỉ bố mẹ đổi.
- **EN-Q5 Nhóm tuổi.** **Chốt (a).** (a) Hạt: không hiện số, chỉ một vòng tròn đầy dần; Mầm: vòng tròn + số; Chồi / Cây: đủ. (b) Như nhau mọi tuổi.
- **EN-Q6 Quan hệ với chuỗi ngày và nhiệm vụ ngày.** **Chốt (a).** (a) Giữ nguyên: chuỗi ngày vẫn tính khi có chơi trong ngày; mục tiêu điểm là
  thêm, không thay nhiệm vụ ngày. (b) Chuỗi ngày chỉ tính khi đạt mục tiêu điểm.

### B. Giới hạn lượt sai ("Đèn Năng Lượng")

Lưu ý của người viết: với trẻ nhỏ, giới hạn lượt sai dễ gây nản và hay bị các app dùng để ép mua. Đề xuất dưới đây cố giữ cơ chế
mà không phạt và không bán.

- **EN-Q7 Tên và hình.** **Chốt (a).** (a) "Đèn Năng Lượng" 🔋 của Tomo (khác Đèn Pin gợi ý đang có); (b) tên khác.
- **EN-Q8 Nhóm tuổi.** **Chốt (a).** (a) Chỉ Cây, và bố mẹ tắt được ở Góc phụ huynh; Hạt / Mầm / Chồi không có. (b) Chồi + Cây. (c) Mọi nhóm.
- **EN-Q9 Số đèn và cách hồi.** **Chốt (a).** (a) 5 đèn; sai một lần mất một; hồi 1 đèn mỗi 30 phút, hoặc hồi đầy khi xong một lượt ôn.
  (b) Hồi đầy mỗi ngày.
- **EN-Q10 Hết đèn.** **Chốt (a).** (a) Không khoá game: màn mới tạm khoá, vẫn chơi được ôn tập, Chơi tự do, Luyện gõ, Nhà của Tomo (ôn để hồi).
  (b) Khoá mọi màn có tính sai tới khi hồi.
- **EN-Q11 Mua / quảng cáo để hồi.** **Chốt (a).** (a) Không bán, không xem quảng cáo để hồi (trẻ em; Mầm không có quảng cáo). (b) Gói bỏ quảng
  cáo kèm đèn vô hạn.
- **EN-Q12 Chỗ áp dụng.** **Chốt (a).** (a) Chỉ màn thật và màn trùm; không ở ôn tập, Chơi tự do, Luyện gõ, kiểm tra vượt vùng. (b) Mọi chỗ.

### C. Bảng xếp hạng / giải đấu tuần

Lưu ý của người viết: bảng xếp hạng công khai là xử lý dữ liệu cá nhân của trẻ em (tên hiển thị, hoạt động) trên máy chủ, đi qua
luật bảo vệ dữ liệu cá nhân của Việt Nam (Nghị định 13/2023) và luật nước khác nếu phát hành ngoài nước, và chính sách "Families"
của Google Play / mục "Kids" của App Store. Nên hỏi người có chuyên môn pháp lý trước khi làm bản công khai.

- **EN-Q13 Phạm vi.** **Chốt (a).** (a) Đợt 1: chỉ trong gia đình (các hồ sơ cùng tài khoản) + "đấu với chính mình tuần trước"; công khai để
  sau khi có ý kiến pháp lý. (b) Bạn bè qua mã mời do bố mẹ duyệt. (c) Công khai, xếp ngẫu nhiên nhóm 30 người cùng nhóm tuổi.
- **EN-Q14 Tên hiển thị (nếu có (b) / (c)).** **Chốt (a).** (a) Ảnh đại diện + tên tự sinh từ danh sách có sẵn ("Rùa Xanh 27"), không dùng biệt
  danh thật, không cho gõ tên tự do. (b) Bố mẹ đặt tên, có lọc từ xấu.
- **EN-Q15 Giải đấu có hạng.** **Chốt (a).** (a) Có, 5 hạng mang tên các đảo nhỏ; mỗi tuần nhóm 10 đứng đầu lên hạng, 5 cuối xuống hạng; Mầm /
  Hạt không xuống hạng. (b) Không có hạng, chỉ bảng tuần.
- **EN-Q16 Cần mạng và đăng nhập.** **Chốt (a).** (a) Có: chơi khách và lúc không có mạng thì không thấy bảng, điểm vẫn tính trên máy và gửi khi
  có mạng. (b) Khác.
- **EN-Q17 Nhóm tuổi.** **Chốt (a).** (a) Gia đình / chính mình: mọi nhóm. Bạn bè / công khai (nếu chọn): chỉ Chồi / Cây. (b) Như nhau.

### D. Bài kiểm tra vượt vùng

- **EN-Q18 Nhóm tuổi.** **Chốt (a).** (a) Chồi / Cây; Hạt / Mầm đi lần lượt như cũ. (b) Mọi nhóm trừ Hạt.
- **EN-Q19 Hình thức.** **Chốt (a).** (a) Ở đầu mỗi vùng chưa mở có nút "Thử vượt": 12 câu xoay trò từ vựng, dùng từ của vùng đó; đúng ≥ 10 thì
  mở cả vùng. (b) Một bài kiểm tra đầu vào lúc tạo hồ sơ (xếp vào vùng phù hợp). (c) Cả (a) và (b).
- **EN-Q20 Màn bị vượt.** **Chốt (a).** (a) Mở để chơi, không có sao (hiện "đã vượt"); đồ trang trí và rương của vùng vẫn nhận khi chơi màn đó
  sau; màn trùm của vùng vẫn phải đánh. (b) Tính như xong 1 sao.
- **EN-Q21 Từ của vùng bị vượt.** **Chốt (a).** (a) Từ trả lời đúng trong bài kiểm tra vào lịch ôn với khoảng dài (đã biết); từ sai vào lịch
  ôn như từ mới. (b) Không vào lịch ôn.
- **EN-Q22 Số lần thử.** **Chốt (a).** (a) Mỗi vùng thử 1 lần mỗi ngày; không dùng Đèn Pin. (b) Không giới hạn.

### E. Nội dung làm mới liên tục

Hiện nay nội dung đóng gói trong app, tầng mới đi theo bản app mới, và mọi nội dung qua bước chủ sản phẩm duyệt (`draft` →
`reviewed`).

- **EN-Q23 Cách làm mới.** **Chốt (a).** (a) Hai bước: (1) ngay: làm mới cách chơi trên từ đã có (mục EN-Q24); (2) sau: tải gói nội dung mới qua
  mạng, không cần cập nhật app (EN-Q25). (b) Chỉ (1). (c) Chỉ thêm tầng qua bản app mới, nhịp đều (EN-Q26).
- **EN-Q24 Làm mới trên từ đã có.** **Chốt (a).** (a) Cả bốn: "Từ của ngày" ở trang chủ; Chơi tự do xoay trò và chọn từ chưa gặp lâu; thử
  thách tuần dùng từ đã học (đổi chủ đề mỗi tuần); câu ví dụ thứ hai cho từ đã thuộc. (b) Chọn một phần.
- **EN-Q25 Gói nội dung tải về (nếu chọn bước 2).** **Chốt (a).** (a) Máy chủ phát gói đã duyệt (vùng, câu, âm thanh) có chữ ký số; app chỉ nhận
  gói ký đúng, giới hạn kích thước, tải khi có Wi-Fi, chơi offline sau khi tải; nội dung vẫn qua duyệt như hiện nay. (b) Khác.
- **EN-Q26 Nhịp cập nhật.** **Chốt (a).** (a) Mỗi tháng một đợt (vài vùng mới hoặc bộ từ theo chủ đề), AI soạn bản nháp, chủ sản phẩm duyệt trước
  khi phát. (b) Mỗi tuần. (c) Khi có.

### F. Chung

- **EN-Q27 Gói tiến độ.** **Chốt (a).** (a) Gom mọi trường mới (điểm theo ngày, mục tiêu, đèn, kết quả kiểm tra vượt vùng) vào **gói 6**, tăng
  `schema` một lần như phase-2 X-2 và learning-loop LL-Q4. (b) Mỗi phần một lần tăng.
- **EN-Q28 Thứ tự làm.** **Chốt (a).** (a) A (điểm + mục tiêu) → E bước 1 (làm mới trên từ có sẵn) → D (kiểm tra vượt vùng) → B (đèn) → C phần
  gia đình / chính mình → E bước 2 (gói tải về) → C phần bạn bè / công khai (sau ý kiến pháp lý). (b) Thứ tự khác.
- **EN-Q29 Hình.** **Chốt (a).** (a) Biểu tượng tạm bằng emoji như các phần trước, chờ hoạ sĩ (UI-1..16). (b) Chờ hình rồi mới làm.

## Thuật ngữ

| Từ | Nghĩa |
|---|---|
| Hạt Sáng | Tên đề xuất cho điểm kinh nghiệm (EN-Q1) |
| Đèn Năng Lượng | Tên đề xuất cho giới hạn lượt sai (EN-Q7) |
| Kiểm tra vượt vùng | Bài làm ở đầu một vùng chưa mở, đạt thì mở cả vùng |
| Gói nội dung | Một lô vùng / từ / câu / âm thanh đã duyệt, tải về qua mạng |

## Yêu cầu

### Yêu cầu 1 — Hạt Sáng và mục tiêu ngày (EN-Q1…Q6)

1. Màn thật xong lần đầu cho 10 + 2 × sao; chơi lại cho nửa số đó (làm tròn xuống). Lượt ôn (phần 1) cho 10. Bài Luyện gõ cho 5.
   Nhiệm vụ ngày xong cho 10 (một lần mỗi ngày). Chơi tự do cho 2 mỗi lượt. Màn trùm tính như màn thật.
2. Điểm ghi theo ngày và theo máy, gộp giữa các máy không mất, không cộng hai lần.
3. Mục tiêu ngày một trong 20 / 40 / 60 / 100, mặc định 40; bố mẹ đổi ở Góc phụ huynh; Chồi / Cây đổi được ở Cài đặt.
4. Trang chủ hiện tiến độ mục tiêu: Hạt chỉ vòng tròn đầy dần, Mầm vòng tròn + số, Chồi / Cây vòng tròn + số + tổng tuần.
5. Đạt mục tiêu thì Tomo chúc mừng một lần trong ngày (có câu đọc). Điểm không tiêu được. Chuỗi ngày, nhiệm vụ ngày giữ như cũ.

### Yêu cầu 2 — Làm mới trên từ đã có (EN-Q23 bước 1, EN-Q24)

1. "Từ của ngày" ở trang chủ: một từ đã gặp của đảo đang chọn, cùng một từ cho cả ngày trên mọi máy của hồ sơ; chạm để nghe
   thẻ kiến thức. Chưa gặp từ nào thì lấy từ đầu của vùng đang học.
2. Chơi tự do ưu tiên từ lâu chưa gặp (theo `lastDay` của từ), xoay trò như cũ.
3. Thử thách tuần: một lượt 10 từ đã học theo chủ đề của tuần (đổi mỗi thứ Hai), thưởng Hạt Sáng; mỗi tuần nhận thưởng một lần.
4. Từ đã thuộc (khoảng ôn ≥ `MASTERED_IVL`) có câu ví dụ thứ hai thì thẻ kiến thức hiện câu thứ hai. Câu thứ hai do AI soạn,
   `draft` tới khi chủ sản phẩm duyệt.

### Yêu cầu 3 — Kiểm tra vượt vùng (EN-Q18…Q22)

1. Chồi / Cây thấy nút "Thử vượt" ở vùng kế tiếp chưa mở; Hạt / Mầm không thấy.
2. 12 câu xoay trò từ vựng, từ của vùng đó; không Đèn Pin; không mất Đèn Năng Lượng; đúng ≥ 10 thì mở mọi màn của vùng.
3. Màn bị vượt hiện "đã vượt", không có sao; đồ trang trí, rương nhận khi chơi màn đó sau; màn trùm vẫn phải đánh.
4. Từ đúng vào lịch ôn với khoảng dài; từ sai vào lịch như từ mới. Mỗi vùng thử một lần mỗi ngày (mọi máy của hồ sơ).

### Yêu cầu 4 — Đèn Năng Lượng (EN-Q7…Q12)

1. Chỉ hồ sơ Cây; bố mẹ tắt được ở Góc phụ huynh. 5 đèn; sai một lần ở màn thật / màn trùm mất một đèn.
2. Hồi 1 đèn mỗi 30 phút (theo giờ máy, không âm), hoặc hồi đầy khi xong phần 1 của một lượt ôn.
3. Hết đèn: màn mới tạm khoá với lời nhắc ôn để hồi; ôn tập, Chơi tự do, Luyện gõ, Nhà của Tomo vẫn chơi.
4. Không bán đèn, không quảng cáo để hồi. Không áp dụng ở ôn tập, Chơi tự do, Luyện gõ, kiểm tra vượt vùng.

### Yêu cầu 5 — Bảng tuần gia đình và chính mình (EN-Q13…Q17, phần đợt 1)

1. Màn "Bảng tuần": Hạt Sáng tuần này của mọi hồ sơ trên máy / cùng tài khoản, và so với tuần trước của chính hồ sơ.
2. Không gửi thêm dữ liệu nào ra ngoài: chỉ dùng gói tiến độ đã đồng bộ. Chơi khách thấy hồ sơ trên máy.
3. Bảng bạn bè / công khai, giải đấu có hạng: **chưa làm** tới khi có ý kiến pháp lý (EN-Q13 (a)); thiết kế riêng sau.

### Yêu cầu 6 — Gói nội dung tải về (EN-Q25, EN-Q26)

Làm sau Yêu cầu 1–5: thiết kế riêng (ký số, kích thước, tải khi có Wi-Fi, chơi offline, đường duyệt `draft` → `reviewed` như nay,
nhịp mỗi tháng). Chi tiết ở `design.md` §8, là việc cuối của `tasks.md`. Chốt thêm 2026-12-16 (CP-Q1…CP-Q12): phát từ máy ảo cùng tên miền;
khoá riêng ở máy chủ sản phẩm, app mang 2 khoá công khai; âm thanh mọi giọng đang có; trần 100 MB mỗi gói, đợt lớn tách nhiều
gói; tự tải khi biết là Wi-Fi, còn lại bố mẹ bấm ở Góc phụ huynh; lưu ở Cache Storage; id chỉ thêm, thu hồi giữ sao và lịch ôn;
không đăng nhập, không gửi định danh; đợt đầu chỉ vùng thường theo chủ đề; trích chính sách cửa hàng trước khi code; Tomo báo một
câu + Góc phụ huynh hiện nội dung mới.

### Yêu cầu 7 — Chung (EN-Q27…Q29)

1. Mọi trường mới vào **gói 6**, tăng `schema` một lần; gói 1…5 đọc được, gộp giao hoán / kết hợp như cũ.
2. Biểu tượng tạm bằng emoji, chờ hoạ sĩ. Mọi chữ mới có câu đọc tiếng Việt (vào `pnpm speech-list`).
3. Chơi được khi không có mạng (trừ tải gói nội dung).
