# Kịch bản game học tập — "Tomo và Quần đảo Tri Thức" (tên tạm)

> Bản nháp v0.9 · 2026-11-18
> Các điểm có nhãn **[CHỜ CHỌN]** là đề xuất, chưa phải quyết định. Mục 12 ghi những gì đã chốt và những câu còn chờ trả lời.

---

## 1. Ý tưởng một câu

Người chơi cùng **Tomo**, một chú robot nhỏ bị mất trí nhớ, đi qua ba hòn đảo: **Đảo Chữ Cái** (tiếng Anh), **Đảo Hoa Anh Đào** (tiếng Nhật) và **Đảo Mạch Điện** (IT). Mỗi màn chơi là một mini-game 1–3 phút. Thắng màn thì Tomo lấy lại một "mảnh ký ức", tức một kiến thức mới. Mọi lời giải thích đều **được đọc thành tiếng** và hiện chữ song ngữ: ngôn ngữ đang học + tiếng Việt.

**Năm nguyên tắc thiết kế**

| Nguyên tắc | Cụ thể |
|---|---|
| Dễ chơi | Chạm, kéo-thả, vuốt và gõ từ. Một màn không quá 3 phút. |
| Không phạt nặng | Sai thì được gợi ý và làm lại, không mất mạng, không bị khoá màn. |
| **Nghe thay vì đọc** | Người học thường lười đọc, nên mọi giải thích từ, câu, ngữ pháp đều **tự động đọc bằng giọng máy**. Chữ trên màn hình chỉ là phụ đề. |
| Song ngữ mọi nơi | Từ vựng, câu mẫu, giải thích, thuật ngữ IT đều có cả ngôn ngữ đang học và tiếng Việt. |
| Viết để nhớ | Mỗi bài đều có phần **gõ lại từ**, có cả trò **Mưa Chữ** (gõ từ đang rơi). |

---

## 2. Nhân vật

| Nhân vật | Vai trò | Tính cách |
|---|---|---|
| **Tomo** (robot nhỏ, màn hình mặt biểu cảm) | Người đồng hành, người **đọc giải thích** chính, khen và gợi ý | Tò mò, hay hỏi "Tại sao?", nói đùa nhẹ |
| **Cô Lily** (thủ thư Đảo Chữ Cái) | Dạy tiếng Anh | Vui vẻ, thích kể chuyện |
| **Ông Haru** (thợ làm bánh Đảo Hoa Anh Đào) | Dạy tiếng Nhật | Hiền, kỹ tính, dạy qua nấu ăn và lễ hội |
| **Bit & Byte** (hai chú mèo máy song sinh, Đảo Mạch Điện) | Dạy IT | Bit thích sửa đồ, Byte thích xếp đồ ngăn nắp |
| **Bóng Quên** (đám mây xám) | "Phản diện" nhẹ nhàng, làm mọi người quên chữ | Không đáng sợ; cuối mỗi đảo hoá ra chỉ là đám mây cô đơn muốn được học cùng |

Ghi chú cho người làm hình: nhân vật vẽ mới hoàn toàn, không giống linh vật của app học nào đang có trên thị trường.

---

## 3. Cốt truyện tổng

**Mở đầu (cutscene 30 giây, có lồng tiếng, có nút Bỏ qua)**
Một cơn bão xám thổi qua Quần đảo Tri Thức. Chữ trên biển hiệu, sách và màn hình bay mất hết. Tomo tỉnh dậy trên bãi biển, bộ nhớ trống trơn.
> **Tomo:** "Hello? こんにちは? Xin chào? Ơ… mình nói được ba thứ tiếng mà không nhớ nghĩa gì cả!"

Người chơi chọn đảo đầu tiên. Cả ba đảo mở từ đầu, không bắt học theo thứ tự.

**Cấu trúc mỗi đảo**
- 1 đảo = nhiều **tầng** theo cấp (tiếng Anh A1–B2, tiếng Nhật N5–N3, IT trẻ em / phổ thông / nhập môn / chuyên nghiệp; spec `content-sources` CS-12). 1 tầng = nhiều **vùng** (chương), số vùng tuỳ số từ của cấp (≈ 20 từ mới / vùng, CS-Q10: tầng đầu ≈ 54 vùng tiếng Anh, ≈ 34 tiếng Nhật, 6 vùng IT). 1 vùng = 6 **màn**, mỗi màn một trò khác (QĐ-2). Màn trùm ôn tập (mục 5.6) chưa có ở tầng đầu (CS-Q7), làm trong spec riêng.
- Mỗi vùng có một câu chuyện nhỏ: giúp một cư dân làm một việc (mở tiệm, đi chợ, sửa đèn…).
- Hết vùng thì một góc đảo "có màu trở lại" và người chơi nhận vật trang trí cho **Nhà của Tomo**.

**Kết đảo:** Bóng Quên xuất hiện ở màn trùm cuối. Thắng thì nó tan thành mưa, cầu vồng hiện ra và nó xin làm bạn. Từ đó Bóng Quên đóng vai "người nhắc ôn bài" ở chế độ Ôn tập. Mưa từ Bóng Quên cũng là nguồn gốc của trò **Mưa Chữ** (mục 5.2).

---

## 4. Bốn nhóm tuổi

Người chơi chọn nhóm tuổi khi tạo hồ sơ, đổi được trong Cài đặt. Nội dung kiến thức giữ nguyên, thay đổi cách trình bày và độ khó. Nhóm Hạt (spec `alphabet`, AB-2) chỉ học bảng chữ cái ở góc chữ cái, không quảng cáo. Đã có: nhóm tuổi, giới hạn giờ, không quảng cáo, góc chữ cái và ba trò chữ cái (mục 5.4). File chữ cái còn `draft` nên góc chữ cái chỉ hiện ở bản xem trước (`VITE_SHOW_DRAFTS=1`); bản thường Hạt vẫn vào trang chủ thường cho tới khi tạo âm thanh và chủ sản phẩm duyệt nội dung (việc 6.3, 9 của spec).

| | 🌰 **Hạt** (khoảng 3–4 tuổi) | 🌱 **Mầm** (khoảng 5–8 tuổi) | 🌿 **Chồi** (khoảng 9–14 tuổi) | 🌳 **Cây** (15 tuổi trở lên, gồm người đi làm) |
|---|---|---|---|---|
| Giao diện | Chỉ góc chữ cái: Tomo và một nút "Chơi" lớn, không bản đồ | Nút to, nhiều hình, ít chữ | Cân bằng hình và chữ | Gọn, nhiều thông tin |
| Giọng đọc | Như Mầm, mọi lời đều đọc | Tự đọc mọi thứ, kể cả tên nút và hướng dẫn | Tự đọc giải thích, đề bài, thẻ kiến thức | Tự đọc giải thích và thẻ kiến thức; tắt được |
| Tốc độ đọc | Chậm (0.8×) | Chậm (0.8×) | Bình thường | Bình thường, chỉnh được 0.75×–1.5× |
| Gõ từ / Mưa Chữ | Không gõ: chỉ chạm và tô | Bàn phím ảo chữ to, chỉ hiện các chữ cái có trong từ; xong chặng QWERTY của Luyện gõ thì QWERTY đủ phím, không sáng phím (P2-Q9, P2-Q10) | Bàn phím của máy, từ ngắn | Bàn phím của máy, từ và cụm từ dài |
| Thời gian | Không đếm giờ | Không đếm giờ | Đếm giờ tuỳ chọn (Luyện gõ: công tắc "Đếm giờ", hiện thời gian và kỷ lục giờ của bài; sao vẫn theo lỗi, phase-2 A-3) | Có chế độ "Thử thách tốc độ" (Luyện gõ: 60 giây, từ / phút và độ chính xác, kỷ lục `typingBest`) |
| Nội dung | Bảng chữ cái tiếng Anh A–Z (Tô Chữ, Tìm Chữ, Chữ và Hình) | Từ đơn, chữ cái, màu, số, con vật; IT là tư duy logic qua hình | Câu ngắn, hội thoại, ngữ pháp cơ bản; IT là lập trình khối | Ngữ pháp, đọc hiểu, thuật ngữ chuyên ngành, IT tiếng Anh/Nhật cho công việc |
| Giới hạn thời gian chơi | Cổng phụ huynh sau 15 phút/ngày, qua cổng thêm 15 phút | Cổng phụ huynh sau 20 phút/ngày, qua cổng thêm 20 phút | Nhắc nghỉ sau 30 phút | Không giới hạn |
| Phụ huynh chỉnh (Góc phụ huynh, phase-2 P2-Q31) | 10 / 15 / 20 / 30 / 45 / 60 phút hoặc không giới hạn; mở thêm 10 / 15 / 20 | Như Hạt | Nhắc sau 30 / 45 / 60 phút hoặc tắt | Bật nhắc sau 45 / 60 / 90 phút |

Vùng chạm theo nhóm tuổi (UI-7: Hạt / Mầm 80 px, Chồi 64 px, Cây 48 px) có một ngoại lệ: bàn phím QWERTY trên màn của Luyện gõ
(phase-2 P2-Q3, `apps/game/src/components/QwertyKeyboard.vue`) giữ cỡ bàn phím máy cho mọi nhóm, điện thoại dọc phím ≈ 36 × 48 px
(10 phím một hàng), màn rộng từ 768 px phím 64 px. Mầm đã xong chặng QWERTY (bài 17 của Luyện gõ có sao) dùng chính bàn phím này
trong Mưa Chữ và Viết Lại Từ (phase-2 P2-Q9 (b), P2-Q10 (a); `apps/game/src/games/keyboardMode.ts` `littleKeyboard`); phụ huynh
tắt được bằng `settings.littleQwerty` (công tắc "QWERTY cho Mầm" ở phần "Dành cho bố mẹ" của Cài đặt, sau cổng phụ huynh; phase-2 việc 5.3).

---

## 5. Các loại mini-game

Tất cả dùng chung một bộ "khuôn" game. Nội dung (từ, câu, đáp án) đổ vào từ dữ liệu, nên thêm bài mới không cần viết code mới. **Mọi đề bài và mọi câu giải thích sau khi trả lời đều được đọc bằng giọng máy.**

### 5.1. Khuôn dùng chung cho cả ba môn

| # | Tên | Cách chơi | Ví dụ |
|---|---|---|---|
| G1 | **Ghép Đôi** | Nối thẻ trái với thẻ phải | `apple` ↔ 🍎 · `ねこ` ↔ 🐱 · `CPU` ↔ "bộ xử lý trung tâm" |
| G2 | **Hứng Sao** | Sao rơi từ trên xuống, kéo giỏ hứng sao mang đáp án đúng | Đề (được đọc): "con chó" → hứng sao `dog` |
| G3 | **Xếp Câu** | Kéo các khối chữ vào đúng thứ tự | `I / like / green / apples` |
| G4 | **Nghe Chọn** | Nghe một từ/câu, chọn hình hoặc chữ đúng | Nghe "さかな" → chọn 🐟 |
| G5 | **Lật Thẻ Nhớ** | Lật hai thẻ giống nghĩa | Thẻ `blue` và thẻ màu xanh dương |
| G6 | **Ai Nói Gì** | Hội thoại với nhân vật (nhân vật nói thành tiếng), chọn câu trả lời phù hợp | Cô Lily: "How are you?" → chọn "I'm fine, thank you." |
| G7 | **Đúng / Sai Siêu Tốc** | Nghe một câu, vuốt phải nếu đúng, vuốt trái nếu sai | "`Router` là thiết bị lưu trữ" → vuốt trái |
| G8 | **Điền Chỗ Trống** | Kéo từ vào chỗ trống trong câu | `She ___ a student.` → `is` |

### 5.2. Hai khuôn "viết để nhớ" (mới)

#### W1 — Viết Lại Từ (bước bắt buộc trong mỗi bài học)

Sau khi học một nhóm từ mới, người học phải **tự gõ lại** từng từ thì mới xong bài.

1. Tomo đọc nghĩa tiếng Việt và đọc từ bằng ngôn ngữ đang học: *"Quả táo… apple."*
2. Màn hình hiện hình 🍎 và ô trống có số ô chữ: `_ _ _ _ _`.
3. Người học gõ từ. Gõ đúng chữ nào thì ô đó sáng xanh.
4. Gõ sai: chữ sai rung đỏ, Tomo đọc lại từ chậm hơn. Sai 2 lần thì hiện chữ cái đầu làm gợi ý. Sai 3 lần thì hiện cả từ cho người học chép lại.
5. Gõ xong, Tomo đọc lại từ và một câu ví dụ.

Ba mức độ khó, tự tăng theo tiến bộ:

| Mức | Gợi ý trên màn hình |
|---|---|
| Chép | Hiện từ mờ, gõ đè lên |
| Nhớ | Chỉ hiện hình và nghe tiếng |
| Nghe viết | Chỉ nghe tiếng, không có hình |

#### W2 — Mưa Chữ (trò chơi gõ từ đang rơi)

Bóng Quên làm mưa, mỗi hạt mưa mang một từ rơi từ trên xuống. Người chơi **gõ đúng từ** trước khi hạt mưa chạm đất thì hạt mưa vỡ thành bông hoa.

| Thành phần | Cách hoạt động |
|---|---|
| Hạt mưa hiện gì | Tuỳ chế độ: hiện **từ gốc** (luyện gõ đúng chính tả), hiện **nghĩa tiếng Việt** (phải nhớ từ để gõ), hoặc chỉ **phát âm** (nghe rồi gõ) |
| Khi gõ đúng | Hạt mưa vỡ, Tomo đọc từ đó kèm nghĩa tiếng Việt, được điểm |
| Khi chạm đất | Từ đó được đưa vào danh sách **Ôn tập** để hỏi lại sau, mất 1 trong 5 "chậu hoa" |
| Kết thúc | Hết 60–90 giây hoặc hết 5 chậu hoa. Màn tổng kết đọc lại các từ bị lỡ |
| Độ khó | Tăng dần tốc độ rơi và số hạt mưa cùng lúc. Nhóm Mầm chỉ có 1 hạt mưa một lúc, rơi rất chậm |
| Màn hình điện thoại | Bàn phím chiếm nửa dưới, nên mưa rơi trong nửa trên và hạt mưa to hơn |

Áp dụng cho cả ba môn:
- **Tiếng Anh:** gõ từ vựng, sau đó cụm từ ngắn (`good morning`).
- **Tiếng Nhật:** chấp nhận **cả hai cách gõ**: bộ gõ tiếng Nhật của máy (ra かな trực tiếp) hoặc gõ romaji để game tự đổi sang かな ngay khi gõ (`ta` → `た`). Từ có kanji: đáp án là cách đọc bằng かな, gõ xong thì hiện chữ kanji.
- **IT:** gõ thuật ngữ và từ khoá lập trình (`function`, `loop`, `SELECT`), nghĩa tiếng Việt được đọc sau khi gõ đúng.

### 5.3. Riêng tiếng Nhật

| # | Tên | Cách chơi |
|---|---|---|
| J1 | **Vẽ Kana** | Tô theo nét chữ hiragana/katakana đúng thứ tự nét, có mũi tên chỉ hướng |
| J2 | **Tiệm Bánh Ông Haru** | Khách gọi món bằng tiếng Nhật (nói thành tiếng), người chơi chọn đúng bánh, đúng số lượng |
| J3 | **Ghép Bộ Kanji** | Ghép các bộ thủ thành chữ Hán (木 + 木 = 林), Tomo đọc âm Hán Việt (Lâm) để người Việt dễ nhớ |

### 5.4. Riêng tiếng Anh

| # | Tên | Cách chơi |
|---|---|---|
| E1 | **Thư Viện Bay** | Sách bay ngang màn hình, chạm sách có từ cùng nhóm (động vật, đồ ăn…) |
| E2 | **Đọc Theo Tomo** | Nghe rồi đọc to, app chấm phát âm [CHỜ CHỌN: có làm phần chấm phát âm hay không — Q-7] |
| E3 | **Truyện Nghe Chọn Nhánh** | Nghe truyện ngắn (có phụ đề), chọn hướng đi; muốn chọn đúng phải hiểu câu |
| E4 | **Tô Chữ** | Tô chữ hoa rồi chữ thường theo thứ tự nét, có mũi tên chỉ hướng; tô xong hiện hình từ ví dụ và Tomo đọc "B… ball". Sai thì Tomo nhắc, vẽ lại nét đó; sai 2 lần một nét thì nét mẫu tự nháy |
| E5 | **Tìm Chữ** | Nghe "Find B!" (kèm dòng dịch tiếng Việt), chạm đúng chữ trong 2–3 ô; mỗi chữ của màn hỏi 2 lượt; sai 2 lần thì chữ đúng sáng lên. 13 màn cuối hỏi chữ thường |
| E6 | **Chữ và Hình** | Thấy chữ to, nghe "B is for ball", chạm đúng hình của từ ví dụ trong 2–3 hình |

E4–E6 (spec `alphabet`) chỉ chơi qua màn chữ cái (mục 7.1), không có trong Chơi tự do; không Đèn Pin, không đồng hồ. Mức tô và số ô theo nhóm tuổi: `TRACE_CONFIG`, `FIND_CONFIG`, `PICTURE_CONFIG` (`apps/game/src/games/ageConfig.ts`).

### 5.5. Riêng IT

| # | Tên | Cách chơi | Kiến thức |
|---|---|---|---|
| I1 | **Đưa Bit Về Nhà** | Xếp khối lệnh (⬆️ đi tới, ↩️ rẽ trái, 🔁 lặp lại) để mèo Bit đi hết mê cung | Tuần tự, vòng lặp, điều kiện |
| I2 | **Đèn Nhị Phân** | Bật/tắt 3–8 bóng đèn để ra đúng số (Mầm 3 bóng, Chồi 4–6, Cây 8; phase-2 design §4.2) | Hệ nhị phân |
| I3 | **Săn Bọ** | Đọc đoạn code ngắn, chạm vào dòng có lỗi; Tomo đọc giải thích lỗi | Đọc code, debug |
| I4 | **Phòng Lắp Máy** | Kéo linh kiện vào đúng chỗ trong máy tính | Phần cứng |
| I5 | **Dọn Kho Của Byte** | Phân loại thẻ vào các giỏ (phần cứng / phần mềm, HTML / CSS / JS…) | Khái niệm cơ bản |
| I6 | **Gửi Thư Qua Mạng** | Kéo gói tin qua router, máy chủ DNS… tới đích | Mạng máy tính |
| I7 | **Từ Điển IT Ba Thứ Tiếng** | Ghép thuật ngữ Anh ↔ Nhật ↔ Việt (`bug` ↔ `不具合` ↔ "lỗi") | Thuật ngữ IT cho người làm việc với đối tác Nhật / quốc tế |
| I8 | **Xây Thành Phố Mây** | Kéo các dịch vụ đám mây (máy ảo, kho lưu trữ, cơ sở dữ liệu, cân bằng tải…) vào sơ đồ để thành phố chạy được; Tomo đọc lý do mỗi lựa chọn | Kiến trúc đám mây |
| I9 | **Phòng Thi Thử** | Câu hỏi tình huống nhiều lựa chọn theo dạng đề chứng chỉ, có đếm giờ tuỳ chọn; sau mỗi câu Tomo đọc giải thích vì sao đáp án đúng, vì sao các đáp án khác sai | Ôn thi chứng chỉ AWS, Google Cloud |

### 5.6. Màn trùm (cuối mỗi vùng)

Trộn 3–4 khuôn game của vùng đó thành một trận 3–5 phút, **luôn có một đợt Mưa Chữ** với các từ của vùng. Bóng Quên "che" bớt gợi ý. Người chơi có 3 lượt dùng **Đèn Pin** để soi gợi ý. Thua thì chơi lại ngay, không bị phạt.

### 5.7. Luyện gõ (góc riêng, Mầm trở lên; giai đoạn 2)

Trò dạy vị trí phím và gõ mười ngón (spec `phase-2` P2-A, P2-Q1…P2-Q10). Nút "⌨️ Luyện Gõ" nằm trên trang chủ. Hạt không thấy
nút này. Trò không thuộc vùng nào, không có trong Chơi tự do, không tạo thẻ ôn.

- **18 bài theo thứ tự.** Hàng phím cơ sở trước (F J · D K · S L · A G · H), rồi hàng trên, rồi hàng dưới. Mỗi bài tối đa 2
  phím mới. Sau mỗi hàng có một bài gõ từ (bài 6, 12, 17). Bài 18 là bài tổng hợp, dùng từ dài hơn.
  - Bài đầu mở sẵn. Bài sau mở khi bài trước có sao.
  - Từ chỉ lấy từ tiếng Anh của vùng đã duyệt, gồm toàn phím đã học.
  - Mỗi bài 20 phím hoặc 6 từ. Mầm 12 phím hoặc 4 từ.
- **Cách chơi.** Tomo đọc "Tìm phím" + tên chữ tiếng Anh + ngón (lần đầu gặp phím mới). Bài từ: Tomo đọc từ và nghĩa.
  - Người chơi bấm phím trên bàn phím thật, hoặc chạm QWERTY trên màn (có hình tay, màu ngón).
  - Phím thật nhận theo vị trí phím, nên bộ gõ tiếng Việt / tiếng Nhật đang bật không làm chấm sai.
  - Gõ sai không trừ gì: phím đúng nhấp nháy, Tomo đọc lại chữ.
  - Sao theo số lần sai như mọi trò.
  - Bài phím: phím cần gõ luôn sáng. Bài từ: phím không sáng, Đèn Pin tô sáng phím và ngón (đã dùng thì tối đa 2 sao).
- **Tốc độ.**
  - Mầm: không đồng hồ.
  - Chồi: công tắc "Đếm giờ" trên góc. Bật thì hiện thời gian và kỷ lục giờ của bài. Sao vẫn theo lỗi.
  - Cây: "Thử thách tốc độ" 60 giây với từ của các phím đã học, đo từ / phút và độ chính xác. Kỷ lục `typingBest` đi theo hồ
    sơ, đồng bộ giữa các máy. Thử thách không ghi sao.
- **Chặng QWERTY.** Xong bài 17 là xong chặng QWERTY. Mầm xong chặng thì Mưa Chữ và Viết Lại Từ dùng QWERTY trên màn thay
  bàn phím chữ (mục 4). Phụ huynh tắt được trong Cài đặt.
- Quảng cáo ở góc theo luật bản đồ, trong bài không có quảng cáo (A-5). Câu còn chờ chủ sản phẩm: mục 12.2, số 8 và 9.

---

## 6. Song ngữ và giọng đọc

### 6.1. Nghe là chính, chữ là phụ đề

- **Mọi giải thích đều tự động đọc** khi hiện ra: nghĩa của từ, câu ví dụ, giải thích ngữ pháp, giải thích lỗi code, lời thoại nhân vật.
- Người học **không cần đọc chữ** vẫn hiểu bài. Chữ trên màn hình là phụ đề, chữ đang được đọc sẽ được tô sáng theo nhịp đọc (kiểu karaoke).
- Giọng đọc chuyển ngôn ngữ theo từng đoạn: phần tiếng Anh/Nhật đọc bằng giọng tiếng Anh/Nhật, phần giải thích đọc bằng giọng tiếng Việt.
- Nút 🔁 **Nghe lại** ở mọi thẻ. Chạm vào bất kỳ từ nào trên màn hình thì nghe từ đó.
- Cài đặt: tắt/bật tự đọc, tốc độ đọc, chọn giọng nam/nữ (nếu máy có).

### 6.2. Thẻ kiến thức (hiện sau mỗi câu trả lời và ở Sổ Tay)

```
┌────────────────────────────────────────────┐
│  🔊  食べます  (たべます · tabemasu)          │
│      ăn                                     │
│ ──────────────────────────────────────────  │
│  🔊 りんごを 食べます。                       │
│     Tôi ăn táo.                             │
│ ──────────────────────────────────────────  │
│  💡 を (wo) đứng sau đồ vật bị tác động.     │
│     "りんご を" = "(cái) táo" là thứ được ăn. │
│                                    [🔁 Nghe lại] │
└────────────────────────────────────────────┘
```

Thứ tự Tomo đọc thẻ trên:
1. (giọng Nhật) "たべます"
2. (giọng Việt) "nghĩa là: ăn"
3. (giọng Nhật) "りんごを たべます"
4. (giọng Việt) "Tôi ăn táo. Chữ wo đứng sau đồ vật bị tác động…"

### 6.3. Quy tắc trình bày chữ

- **Dòng trên:** ngôn ngữ đang học (to). **Dòng dưới:** tiếng Việt (nhỏ hơn, màu nhạt hơn).
- Tiếng Nhật có ba lớp: chữ gốc → furigana/romaji → nghĩa tiếng Việt. Romaji tự ẩn khi người chơi qua cấp N5 (bật lại được).
- Kanji kèm **âm Hán Việt** (食 → THỰC), vì đây là lợi thế lớn của người Việt khi học chữ Hán.
- Thuật ngữ IT có đủ: tiếng Anh gốc, cách đọc, nghĩa tiếng Việt và một ví dụ đời thường được đọc to.
  > `Loop` (vòng lặp) — làm đi làm lại một việc. *Giống như mỗi sáng bạn đều đánh răng.*
- **Nút "Ẩn tiếng Việt":** người học khá có thể tắt dòng tiếng Việt (cả chữ lẫn tiếng) để luyện; chạm giữ một từ thì nghe và xem lại nghĩa.
- Viết giải thích ngắn, câu đơn, dễ nghe. Mỗi giải thích không quá khoảng 15 giây đọc.

---

## 7. Lộ trình nội dung

> **Cập nhật 2026-12-02 (spec `content-sources` đợt 2):** vùng không còn cố định 8 vùng mỗi đảo như các bảng dưới. Từ vựng mỗi tầng lấy theo cấp từ nguồn mở (CEFR-J, danh sách JLPT của Waller, chương trình GDPT 2018 môn Tin học), `pnpm content-sources build-tiers` chia thành vùng theo nhóm chủ đề, AI soạn phần tiếng Việt và đặt tên vùng, chủ sản phẩm duyệt theo lô vài vùng mỗi đảo (phase-2 P2-Q22, trước đây duyệt cả tầng; `docs/content-authoring.md` mục 10). Hai vùng đầu mỗi đảo giữ như bảng dưới; các bảng còn lại là chủ đề dự kiến ban đầu, dùng tham khảo khi đặt tên vùng và soạn ngữ pháp cho các tầng sau.

### 7.1. Đảo Chữ Cái — tiếng Anh

| Vùng | Chủ đề | Mục tiêu |
|---|---|---|
| 1. Bến Cảng ABC | Chữ cái, phát âm, số 1–20; màn chữ cái A–Z ở đầu vùng (dưới bảng) | Hạt / Mầm |
| 2. Khu Vườn Màu | Màu sắc, con vật, đồ vật | Mầm |
| 3. Phố Chào Hỏi | Chào hỏi, giới thiệu bản thân, gia đình | Mầm / Chồi |
| 4. Chợ Phiên | Đồ ăn, mua bán, số lớn, giá tiền | Chồi |
| 5. Trường Học | Hiện tại đơn, hiện tại tiếp diễn | Chồi |
| 6. Ga Tàu | Hỏi đường, thời gian, quá khứ đơn | Chồi / Cây |
| 7. Thư Viện Cổ | Nghe hiểu truyện ngắn, tương lai, so sánh | Cây |
| 8. Toà Tháp Văn Phòng | Email, họp, phỏng vấn | Cây |

**Màn chữ cái (spec `alphabet`, AB-Q2…AB-Q4, AB-Q9):** nằm ở đầu vùng 1 `en-r1`, trong file riêng `packages/content/data/alphabet/en.json` (không nằm trong `regions/`). 26 chữ A → Z, nhóm 2 chữ × 3 màn (Tô Chữ → Tìm Chữ → Chữ và Hình) = 39 màn, thêm 13 màn Tìm Chữ chữ thường, tổng 52 màn `en-r1-abc1`…`en-r1-abc52`. Hạt chơi các màn này qua góc chữ cái (nút "Chơi" mở màn chưa xong đầu tiên). Mầm thấy một nhóm "Chữ cái · ABC" là khúc đường riêng ngay trước các màn của `en-r1` trên bản đồ, không bắt buộc: `en-r1-l1` vẫn mở; Mầm chưa xong màn từ nào của đảo thì điểm "Bạn ở đây" là màn chữ cái tiếp theo, đã chơi màn từ thì vẫn là màn từ; sao màn chữ cái tính vào tổng sao đảo ở trang chủ của Mầm. Chồi / Cây không thấy. File còn `draft` nên hiện chỉ chơi được ở bản xem trước (cả góc chữ cái của Hạt lẫn nhóm "ABC" của Mầm).

### 7.2. Đảo Hoa Anh Đào — tiếng Nhật

| Vùng | Chủ đề | Mục tiêu |
|---|---|---|
| 1. Cổng Torii | Hiragana | Mầm / Chồi |
| 2. Phố Đèn Lồng | Katakana, từ mượn (コーヒー, テレビ) | Chồi |
| 3. Tiệm Bánh Ông Haru | Số đếm, chào hỏi, です/ます | Chồi |
| 4. Chợ Cá | Trợ từ は・が・を・に・で, mua bán | Chồi / Cây |
| 5. Lễ Hội Mùa Hè | Động từ, thể て, thời gian | Cây (N5) |
| 6. Trường Làng | Tính từ, so sánh, ~たい | Cây (N5 → N4) |
| 7. Đền Kanji | Khoảng 100 kanji cơ bản kèm âm Hán Việt | Cây |
| 8. Công Ty Sakura | Kính ngữ cơ bản, tiếng Nhật công sở | Cây (N4) |

### 7.3. Đảo Mạch Điện — IT

| Vùng | Chủ đề | Mục tiêu |
|---|---|---|
| 1. Xưởng Lắp Ráp | Máy tính gồm những gì, chuột, bàn phím | Mầm |
| 2. Mê Cung Của Bit | Tư duy lập trình bằng khối lệnh | Mầm / Chồi |
| 3. Làng Nhị Phân | Bit, byte, nhị phân, dung lượng | Chồi |
| 4. Bưu Điện Mạng | Internet, trình duyệt, an toàn mạng, mật khẩu | Chồi |
| 5. Phố Web | HTML, CSS, JavaScript cơ bản | Chồi / Cây |
| 6. Phòng Thí Nghiệm Code | Biến, điều kiện, vòng lặp, hàm (đọc code thật) | Cây |
| 7. Kho Dữ Liệu | Cơ sở dữ liệu, SQL cơ bản | Cây |
| 8. Văn Phòng Dự Án | Quy trình phần mềm, Git, thuật ngữ IT Anh-Nhật-Việt | Cây (người đi làm) |
| 9. Cảng Mây AWS | Chứng chỉ AWS: khái niệm đám mây, dịch vụ chính, bảo mật, giá; sau đó thiết kế kiến trúc | Cây |
| 10. Đỉnh Mây Google | Chứng chỉ Google Cloud: khái niệm, dịch vụ chính, vận hành dự án | Cây |

**Nhánh chứng chỉ đám mây (vùng 9, 10)** [CHỜ CHỌN — Q-30]

| Hãng | Chứng chỉ đề xuất (theo thứ tự học) |
|---|---|
| AWS | 1. AWS Certified Cloud Practitioner (nền tảng) → 2. AWS Certified Solutions Architect – Associate |
| Google Cloud | 1. Cloud Digital Leader (nền tảng) → 2. Associate Cloud Engineer |

- Mỗi chứng chỉ là một chuỗi vùng con, bám theo **các phần (domain) trong hướng dẫn đề thi chính thức** của hãng; phiên bản đề thi được kiểm lại mỗi khi hãng cập nhật.
- Cách học: thẻ thuật ngữ song ngữ (`S3` = kho lưu trữ đối tượng) → Ghép Đôi / Mưa Chữ với tên dịch vụ → Xây Thành Phố Mây (I8) → Phòng Thi Thử (I9). Mọi giải thích đều được đọc thành tiếng.
- Thuật ngữ giữ nguyên tiếng Anh (vì đề thi bằng tiếng Anh), giải thích bằng tiếng Việt; có thể thêm tên tiếng Nhật cho người làm với đối tác Nhật.
- **Câu hỏi thi thử phải tự soạn.** Không dùng câu hỏi lộ từ đề thi thật (vi phạm thoả thuận của kỳ thi và có thể khiến người học bị huỷ chứng chỉ).
- Tên chứng chỉ, tên dịch vụ chỉ dùng để mô tả nội dung học; ghi rõ app không liên kết hay được AWS / Google xác nhận.

---

## 8. Kịch bản mẫu một màn chơi

**Đảo Hoa Anh Đào · Vùng 3 · Màn 2: "Khách đầu tiên"** · Khuôn J2 + W1 · Nhóm Chồi · khoảng 3 phút

1. **Vào màn.** Tiệm bánh còn xám màu.
   > **Ông Haru** (giọng Nhật): 「いらっしゃいませ！」
   > **Tomo** (giọng Việt): "Ông nói: Xin mời quý khách vào! Khách tới rồi, mình giúp ông bán bánh nhé!"
2. **Dạy nhanh (15 giây, chỉ nghe).** Hai thẻ kiến thức hiện lần lượt, Tomo đọc:
   *"ひとつ — một cái. ふたつ — hai cái."*
3. **Chơi.** Năm khách lần lượt vào, mỗi khách **nói** một câu, ví dụ:
   > 🐰 (giọng Nhật): 「どらやきを ふたつ ください。」
   > Phụ đề: *Cho tôi 2 cái bánh dorayaki.*

   Người chơi kéo đúng loại bánh, đúng số lượng lên khay.
   Khách 1–2 có phụ đề tiếng Việt. Từ khách 3 trở đi, phụ đề ẩn, người chơi phải nghe (chạm giữ để xem).
4. **Khi sai:** khách nghiêng đầu, Tomo nói: "ふたつ là hai cái đó!" Người chơi làm lại, không mất điểm.
5. **Viết Lại Từ (W1).** Tomo đọc "hai cái… ふたつ". Người chơi gõ `ふたつ` (hoặc `futatsu`). Tương tự với `ひとつ` và `ください`.
6. **Kết thúc.** Tiệm có màu trở lại. Chấm 1–3 sao theo số câu đúng ngay lần đầu.
   > **Ông Haru:** 「ありがとう！」 — **Tomo:** "Ông cảm ơn bạn đó!"
   Nhận vật trang trí: "Đèn lồng đỏ" cho Nhà của Tomo.
7. **Sổ Tay** tự lưu hai từ mới và mẫu câu `〜を ください` (cho tôi ~), mỗi mục có nút nghe. Các từ này sẽ xuất hiện trong Mưa Chữ ở màn trùm của vùng.

---

## 9. Vòng lặp chơi và phần thưởng

```
Mở app → Nhiệm vụ hôm nay (2 màn + 1 việc đổi món + 1 lượt ôn tập, ~10 phút)
      → Chơi màn → Nghe giải thích song ngữ → Viết Lại Từ → Sao + mảnh ký ức
      → Trang trí Nhà của Tomo / xem bộ sưu tập
      → Ngày mai: Bóng Quên làm mưa bằng những từ sắp quên
```

| Cơ chế | Mô tả |
|---|---|
| **Sao** | 1–3 sao mỗi màn, chơi lại để lấy đủ sao |
| **Chuỗi ngày** | Đếm ngày học liên tiếp; có "vé nghỉ" để không mất chuỗi khi bận |
| **Nhiệm vụ hôm nay** | 4 việc mỗi ngày (learning-loop LL-Q6, LL-Q7): 2 màn, 1 việc đổi món xoay theo ngày, 1 lượt ôn. Việc đổi món: "Ba sao" (lấy đủ 3 sao ở một màn đã chơi, Chồi / Cây), "Chơi tự do" (một lượt một trò của đảo vừa chơi), "Luyện gõ" (bài gõ kế tiếp); mỗi việc xong bằng một lượt. Mầm không có "Ba sao"; Hạt không có việc đổi món (thêm một màn). Loại của ngày không có gì để làm thì sang loại sau, không loại nào thì thêm một màn. Màn đã bị gỡ khỏi bản đồ: việc hiện mờ "Đã đổi bài" và tính là xong |
| **Rương nhiệm vụ, nhiệm vụ tuần** | Xong hết nhiệm vụ hôm nay thì tự nhận rương ngày 1 Đèn Pin; trong tuần (thứ Hai → Chủ nhật) nhận rương ngày đủ Mầm 3 / Chồi 4 / Cây 4 ngày thì tự nhận rương tuần 3 Đèn Pin (learning-loop LL-Q8…LL-Q16). Phần thưởng cố định, không quay số, không quảng cáo; nhận một lần dù chơi trên mấy máy. Trang chủ mở rương chưa xem, Tomo đọc phần quà. Chồi / Cây thấy dải 7 ô của tuần dưới thẻ nhiệm vụ, Mầm thấy hộp quà nhỏ có chấm cạnh nút Chơi, chạm thì Tomo đọc. Không đếm ngược, bỏ ngày không mất gì. Hạt không có rương. Rương tuần có thêm 1 đồ trang trí "của tuần" (8 món theo thứ tự, hết thì chỉ Đèn Pin); hộp mở rương có "Bày ngay" mở Nhà ở ô của đồ; Nhà hiện đồ của tuần chưa có ở dạng khoá, chạm thì Tomo nói cách nhận (LL-W1…LL-W5) |
| **Ôn tập thông minh** | Từ đã gặp ở mọi lượt được hỏi lại theo lịch thích ứng (lặp lại ngắt quãng, biến thể SM-2 rút gọn, chỉ số nguyên; learning-loop LL-Q1…LL-Q3): mỗi thẻ có khoảng ngày và hệ số dễ; nhớ đúng khi đến hạn thì khoảng giãn ra (vd. 1 → 2 → 5 → 13 → 34 ngày, tối đa 60), từ hay quên giãn chậm hơn; sai thì về 1 ngày và hệ số dễ giảm; dùng Đèn Pin thì mai ôn lại. Từ có khoảng ≥ 30 ngày là "đã thuộc". Ghi chú bản quyền SM-2 ở màn Nguồn dữ liệu. Mỗi lượt ôn đổi trò: phần 1 nhận ra (Nghe Chọn, Ghép Đôi, Hứng Sao, Lật Thẻ Nhớ), Chồi / Cây thêm phần 2 gõ lại (Mưa Chữ, Viết Lại Từ). Có trần thẻ mỗi ngày (SR-Q1…SR-Q13, spec `review-srs`) |
| **Kỷ lục Mưa Chữ** | Điểm cao nhất, số từ gõ đúng liên tiếp, tốc độ gõ |
| **Nhà của Tomo** | Phòng riêng, trang trí bằng đồ nhận được từ các màn |
| **Bộ sưu tập** | Album sticker từng đảo, sổ tay từ vựng song ngữ có nút nghe |
| **Huy hiệu** | "Thuộc hết Hiragana", "Lập trình viên nhí", "100 từ tiếng Anh", "Tay gõ thần tốc"… |
| **Góc phụ huynh** (mọi nhóm) | Mở từ phần "Dành cho bố mẹ" của Cài đặt (giữ nút 2 giây + phép tính, UI-8). Bốn thẻ: Báo cáo (phút chơi 7 / 30 ngày, ngày học, chuỗi ngày, từ đang học / đã thuộc / cần ôn, 10 từ hay sai có nút nghe, sao mỗi đảo, bài Luyện gõ, chữ cái của Hạt; chỉ tính trên máy, không gửi đi), Thời gian chơi (giới hạn mỗi hồ sơ, mục 4), Hồ sơ (sang Tài khoản), Bỏ quảng cáo. Không quảng cáo. Bé Hạt / Mầm đổi sang hồ sơ Chồi / Cây phải qua cổng (phase-2 P2-Q29…P2-Q33) |

---

## 10. Nền tảng và kỹ thuật

### 10.1. Đã chốt

| Hạng mục | Quyết định |
|---|---|
| Nơi chạy | App điện thoại + trình duyệt trên điện thoại và máy tính |
| Engine | **Phương án B:** Vue 3 + Phaser cho màn chơi, đóng gói app bằng Capacitor, bản web là PWA |
| Không có mạng | **Phải chơi được hoàn toàn khi không có mạng** |
| Giọng đọc | **Giọng máy, tạo sẵn file âm thanh.** Tiếng Việt: [VieNeu-TTS](https://github.com/pnnbao97/VieNeu-TTS). Tiếng Nhật: [VOICEVOX](https://voicevox.hiroshiba.jp/). Tiếng Anh: Kokoro-82M giọng UK `bf_emma` (Q-17, chốt 2026-12-02). Chi tiết ở 10.3 |
| Gói bỏ quảng cáo | **Có bán từ giai đoạn 1 (MVP)**, mua một lần. App: Google Play / App Store. Web: chuyển khoản ngân hàng. Chi tiết ở 10.5 |
| Chọn giọng | Chỉ giọng miễn phí; **người dùng được chọn giọng** (10.3) |
| Gõ tiếng Nhật | **Chấp nhận cả hai:** bộ gõ tiếng Nhật của máy và gõ romaji tự đổi sang かな |
| Quảng cáo | **Có nhúng quảng cáo, bật/tắt bằng biến môi trường** (đề xuất chi tiết ở 10.5) |

### 10.2. Lý do chọn B (để tham khảo)

| Yêu cầu | B. Vue/React + Phaser, đóng gói Capacitor | C. Godot / Unity |
|---|---|---|
| Chạy trên trình duyệt điện thoại | Tốt, nhẹ (vài MB) | Bản web nặng (Unity WebGL thường 10–30 MB), máy yếu chạy chậm |
| Chơi không cần mạng | PWA + service worker cho web; app đóng gói sẵn | App tốt; bản web cache được nhưng nặng |
| **Gõ từ (W1, Mưa Chữ)** | Dùng ô nhập của trình duyệt, **bộ gõ tiếng Việt và tiếng Nhật của máy hoạt động bình thường** | Bản web hỗ trợ bộ gõ tiếng Nhật/tiếng Việt kém |
| Quảng cáo | AdSense (web) + AdMob qua plugin Capacitor (app) | Tốt trên app; trên web gần như phải tự làm |
| Chữ song ngữ, phụ đề karaoke, phông tiếng Nhật | HTML/CSS làm dễ | Phải nhúng phông riêng, chữ dài khó dàn trang |

### 10.3. Giọng máy

#### Bộ đọc cho từng ngôn ngữ

| Phần cần đọc | Bộ đọc | Trạng thái |
|---|---|---|
| Giải thích tiếng Việt (kể cả từ tiếng Anh/IT xen trong câu tiếng Việt, ví dụ "`Loop` là vòng lặp") | VieNeu-TTS | Đã chốt |
| Từ, câu, hội thoại tiếng Nhật | VOICEVOX | Đã chốt |
| Từ, câu, hội thoại **tiếng Anh dùng để học** | VieNeu-TTS **hoặc** một bộ đọc giọng bản xứ | Đã chốt 2026-12-02 (Q-17): Kokoro-82M giọng UK `bf_emma`; đánh giá bên dưới giữ để tham khảo. Giọng Anh (UK, mặc định) / Mỹ (US) chọn trong Cài đặt — spec `english-accent` |

#### Đánh giá: dùng VieNeu-TTS cho tiếng Anh có ổn không?

**Trả lời ngắn: ổn cho từ tiếng Anh xen trong lời giải thích tiếng Việt, nhưng có rủi ro nếu dùng làm giọng mẫu để học phát âm tiếng Anh.**

Theo trang dự án (kiểm tra 2026-11-17):
- VieNeu được làm chủ yếu cho tiếng Việt, huấn luyện "song ngữ" Việt-Anh, mạnh ở kiểu câu **trộn từ tiếng Anh vào câu tiếng Việt**.
- Bản v3 Nano ghi rõ: *từ tiếng Anh bị đọc giọng Việt và kém ổn định*.
- Bản v3 Turbo (bản mặc định) có đánh dấu hỗ trợ song ngữ, nhưng **không công bố chất lượng tiếng Anh**, không nói giọng tiếng Anh có chuẩn bản xứ hay không.

Với app học ngoại ngữ, người học **bắt chước đúng giọng nghe được**. Nếu giọng mẫu tiếng Anh có ngữ điệu Việt, người học sẽ học theo, nhất là trẻ nhỏ.

**Đề xuất:**
1. Ở giai đoạn 0, tạo cùng một bộ khoảng 30 từ và 20 câu tiếng Anh bằng **VieNeu v3 Turbo** và **Kokoro-82M** (giọng Mỹ/Anh bản xứ, giấy phép Apache-2.0, chạy trên máy của nhóm). Anh/chị nghe và chọn.
2. Nếu VieNeu đạt thì dùng luôn, chỉ cần một bộ đọc cho cả Việt và Anh.
3. Nếu chưa đạt thì dùng Kokoro-82M cho phần tiếng Anh để học, VieNeu vẫn đọc phần giải thích tiếng Việt.

Công cụ tạo âm thanh sẽ được viết để **đổi bộ đọc theo từng ngôn ngữ chỉ bằng cấu hình**, nên quyết định này không làm chậm việc khác và đổi được về sau.

#### VieNeu-TTS — điều đã kiểm tra trên trang dự án (2026-11-17)

| Điểm | Thực tế | Ảnh hưởng |
|---|---|---|
| Ngôn ngữ | **Tiếng Việt** (tốt) và tiếng Anh (xem đánh giá ở trên). **Không hỗ trợ tiếng Nhật** | Tiếng Nhật dùng VOICEVOX |
| Chạy ở đâu | Python trên máy tính, CPU chạy được (ONNX), có GPU thì nhanh hơn. Mô hình nhỏ nhất (v3 Nano) nặng khoảng 282 MB. **Chưa có bản chạy trên điện thoại hay trong trình duyệt** (mới nằm trong kế hoạch của tác giả) | Không nhúng thẳng vào app được, phải **tạo sẵn file âm thanh** lúc soạn bài |
| Giấy phép | Mã nguồn và mô hình trên Hugging Face ghi Apache-2.0. Bản v4 là bản đóng, chỉ dùng qua API trả phí | Dùng bản v3 mã nguồn mở. Nên đọc lại giấy phép của các thành phần đi kèm (neucodec, sea-g2p, mô hình gốc neutts-air) trước khi phát hành thương mại |
| Tính năng thêm | Nhân bản giọng từ đoạn mẫu 3–8 giây, chỉnh được giọng | Có thể tạo **giọng riêng cho Tomo** và từng nhân vật |

#### VOICEVOX — lưu ý khi dùng

- Phần mềm miễn phí, chạy trên máy tính, có sẵn máy chủ đọc nội bộ (HTTP API) nên dễ nối vào công cụ tạo âm thanh. Trả về cả **mốc thời gian từng âm tiết**, rất hợp để tô chữ karaoke.
- **Phải ghi tên giọng** ở nơi người dùng thấy, theo dạng `VOICEVOX:<tên nhân vật>`. Đề xuất: ghi ở màn "Giới thiệu / Ghi công" trong app và trong phần mô tả trên cửa hàng.
- **Mỗi giọng nhân vật có điều khoản riêng** (một số giọng cấm dùng cho một vài loại nội dung, một số có yêu cầu riêng khi dùng thương mại). Trước khi chọn giọng cho ông Haru và các nhân vật Nhật, cần đọc điều khoản của đúng giọng đó (Q-18).
- VOICEVOX có thể đọc sai cách đọc kanji. Dữ liệu bài học sẽ có thêm trường "cách đọc bằng かな" để ép đọc đúng khi cần.
- **Chọn giọng (đã chốt):** chỉ dùng giọng **miễn phí cho dùng thương mại**. Ở giai đoạn 0 tôi lập danh sách giọng kèm link điều khoản từng giọng để anh/chị duyệt.

#### Cho người dùng chọn giọng (đã chốt)

Vì âm thanh được tạo sẵn, **mỗi giọng thêm vào là thêm một bộ file âm thanh**: dung lượng và thời gian tạo nhân lên theo số giọng. Đề xuất cách làm [CHỜ CHỌN — Q-23]:

| Điểm | Đề xuất |
|---|---|
| Số giọng mỗi ngôn ngữ | 2–3 giọng (ví dụ một giọng nam, một giọng nữ, một giọng trẻ em/nhân vật) |
| Đóng gói | App có sẵn **1 giọng mặc định** cho mỗi ngôn ngữ. Giọng khác là **gói giọng tải thêm** khi có mạng; tải xong chơi offline được |
| Chỗ chọn | Cài đặt → Giọng đọc → chọn riêng cho tiếng Việt, tiếng Anh, tiếng Nhật, có nút nghe thử |
| Lời nhân vật | Mỗi nhân vật (ông Haru, cô Lily…) giữ giọng riêng cố định để nhận ra nhân vật; người dùng chỉ đổi **giọng người dẫn** (Tomo đọc giải thích) và giọng đọc từ/câu mẫu |

#### Cách làm

```
Soạn bài (file dữ liệu: từ, câu, giải thích)
   → Công cụ tạo âm thanh chạy trên máy tính / máy chủ của nhóm
        - đoạn tiếng Việt  → VieNeu-TTS
        - đoạn tiếng Nhật  → VOICEVOX
        - đoạn tiếng Anh   → VieNeu-TTS hoặc Kokoro-82M (Q-17)
   → File âm thanh (nén ogg/m4a) + mốc thời gian từng từ (để tô chữ karaoke)
   → Đóng gói vào app và bản web offline
```

- Mỗi đoạn chữ chỉ tạo âm thanh **một lần**, lưu theo mã băm nội dung; sửa chữ thì tạo lại đúng đoạn đó.
- App **không gọi TTS lúc chơi**, nên chơi offline luôn có tiếng, giống nhau trên mọi máy.
- Chữ phát sinh lúc chơi mà chưa có file (hiếm, ví dụ tên người chơi) thì dùng giọng có sẵn trên máy; máy không có giọng phù hợp thì bỏ qua, không đọc.
- Dung lượng ước tính: khoảng 1 giây âm thanh nén ≈ 3–4 KB; một đảo đầy đủ (vài nghìn đoạn) cỡ vài chục MB. Con số thật sẽ đo ở giai đoạn 0.

### 10.4. Chơi không cần mạng

- Toàn bộ nội dung (bài học, hình, âm thanh) được đóng gói trong app. Bản web tải về một lần rồi chạy offline (PWA).
- Tiến độ, sao, sổ tay lưu trên máy. Nếu có tài khoản thì đồng bộ khi có mạng (phụ thuộc câu Q-3).
- Khi nội dung lớn dần, có thể tải thêm theo từng đảo; đảo đã tải thì chơi offline (phụ thuộc câu Q-9).

### 10.5. Quảng cáo (đã chốt Q-11, Q-12)

#### Bật/tắt: hai tầng công tắc

| Tầng | Cách hoạt động | Dùng khi |
|---|---|---|
| **1. Biến môi trường lúc build** (`ADS_ENABLED`) | Công tắc chính. `false` thì **không đưa thư viện quảng cáo vào bản build**, giao diện không chừa chỗ trống | Bản cho trường học, bản thử nghiệm, bản trả phí, hoặc thời gian đầu chưa muốn có quảng cáo |
| **2. Cấu hình từ xa** (một file JSON tĩnh trên máy chủ/CDN, app đọc khi có mạng và nhớ lại lần đọc gần nhất) | Chỉ có tác dụng khi tầng 1 đang bật. Tắt nhanh toàn bộ quảng cáo, tắt từng vị trí, chỉnh tần suất | Bị cửa hàng nhắc nhở, người dùng phàn nàn, nguồn quảng cáo hiện nội dung xấu. Tắt được trong vài phút, không phải chờ duyệt bản mới (thường 1–3 ngày) |

- Không cần máy chủ riêng: một file JSON đặt cùng chỗ với bản web là đủ.
- Không đọc được file (mất mạng, lỗi) thì giữ cấu hình lần trước; chưa từng đọc được thì **không hiện quảng cáo**.

#### Vị trí và đối tượng

| Nhóm | Quảng cáo | Lý do |
|---|---|---|
| 🌱 Mầm (5–8) | **Không quảng cáo** | Trẻ nhỏ dễ bấm nhầm. Chính sách cho app trẻ em của Google Play và App Store rất chặt; bỏ hẳn ở nhóm này thì dễ được duyệt hơn |
| 🌿 Chồi (9–14) | **Chỉ quảng cáo có thưởng**, do người chơi tự bấm xem. Chỉ dùng nguồn quảng cáo được chứng nhận phù hợp trẻ em, không cá nhân hoá | Không làm phiền khi học, vẫn có doanh thu |
| 🌳 Cây (15+) | Quảng cáo có thưởng + **quảng cáo toàn màn hình ở màn tổng kết, tối đa 1 lần mỗi 3 màn** + banner nhỏ ở bản đồ đảo | Doanh thu chính đến từ nhóm này |
| Góc phụ huynh | Không quảng cáo | Màn hình quản lý, không phải chỗ chơi |

Quảng cáo có thưởng đổi được gì (không bao giờ bắt buộc để qua màn):
- +3 Đèn Pin ("gợi ý", dùng được ở mọi màn — chốt 2026-11-18; dùng gợi ý thì không được 3 sao).
- Hồi 1 chậu hoa trong Mưa Chữ (mỗi trận 1 lần).
- Nhân đôi đồ trang trí nhận được ở cuối vùng.

**Không bao giờ hiện quảng cáo** khi: đang chơi một màn, đang gõ từ, đang nghe giải thích, đang mất mạng.

Nền tảng:
- App (Android/iOS): AdMob qua plugin Capacitor, khai báo đúng thiết lập cho người dùng trẻ em.
- Web: Google AdSense hoặc Ad Manager, chỉ ở bản đồ và màn tổng kết; quảng cáo có thưởng trên web làm sau nếu cần.

#### Gói bỏ quảng cáo (đã chốt: có bán)

- Mua **một lần**, bỏ toàn bộ quảng cáo; vẫn được nhận các phần thưởng của quảng cáo có thưởng mà không phải xem (để người mua không bị thiệt).
- **Trên app:** mua qua Google Play và App Store (bắt buộc theo quy định của hai cửa hàng với hàng số trong app), dùng plugin thanh toán cho Capacitor. Có nút "Khôi phục giao dịch" khi đổi máy.
- **Chơi offline:** trạng thái đã mua được lưu trên máy, mất mạng vẫn không có quảng cáo.
- **Trên web (đã chốt: có bán, thanh toán bằng chuyển khoản ngân hàng):**
  1. Người dùng đăng nhập tài khoản, bấm "Bỏ quảng cáo".
  2. Màn hình hiện **mã QR chuyển khoản (VietQR)** có sẵn số tiền và **mã đơn** trong nội dung chuyển khoản.
  3. Hệ thống xác nhận đã nhận tiền (**tự động, có duyệt thủ công dự phòng**, xem 10.7), đánh dấu tài khoản đã mua.
  4. Máy của người dùng lưu trạng thái đã mua, sau đó mất mạng vẫn không có quảng cáo.
- **Vì có bán trên web nên cần thêm phần máy chủ:** tài khoản người dùng, đơn hàng, trạng thái đã mua (Q-3, Q-21).
- **Quy định cửa hàng:** trong app Android/iOS **không được hiện hay nhắc tới chuyển khoản ngân hàng** cho hàng số; trong app chỉ bán qua Google Play / App Store.
- **Mua một nơi, dùng mọi nơi (đã chốt Q-22):** quyền "đã bỏ quảng cáo" gắn với **tài khoản**. Mua trên web hay trên app thì đăng nhập cùng tài khoản ở nơi khác cũng được bỏ quảng cáo. Mua trên app mà chưa đăng nhập thì quyền gắn với tài khoản cửa hàng (khôi phục được), đăng nhập sau sẽ được gộp vào tài khoản.
- Nhóm Mầm vốn không có quảng cáo. Vẫn có thể mua để ủng hộ, nhưng nút mua đặt trong Góc phụ huynh để trẻ không tự bấm.
- Làm từ **giai đoạn 1 (MVP)**: Google Play + chuyển khoản trên web. App Store làm cùng bản iOS ở giai đoạn 2.

#### Giá (đã chốt Q-24)

| Nơi bán | Giá đề xuất | Người bán thực nhận (ước tính) |
|---|---|---|
| Web, chuyển khoản | **59.000đ** | ~59.000đ (trừ phí dịch vụ đối soát hằng tháng, không tính theo đơn) |
| Google Play / App Store | **79.000đ** (hoặc mức gần nhất trong bảng giá của cửa hàng) | ~67.000đ (cửa hàng thu 15% với nhà phát triển doanh thu nhỏ; cần đăng ký chương trình phí 15% của từng cửa hàng) |

Lý do:
- Mức 50.000–100.000đ là mức người Việt dễ "mua luôn" cho một app học, ngang một bữa ăn; bán một lần nên không tạo cảm giác bị thu tiền định kỳ.
- Web rẻ hơn vì không mất phí cửa hàng, khuyến khích mua trên web. Trong app **không được nhắc** tới giá web rẻ hơn (quy định cửa hàng), chỉ giới thiệu trên trang web.
- Gợi ý thêm (tuỳ chọn): giá ra mắt 39.000đ trên web trong tháng đầu để lấy người mua sớm.

### 10.6. Yêu cầu kỹ thuật chung

- Bố cục tự đổi theo màn hình: dọc trên điện thoại, ngang trên máy tính. Thao tác chạm và chuột như nhau.
- Khi bàn phím ảo bật lên (W1, Mưa Chữ), khu vực chơi tự co lại phía trên, không bị bàn phím che.
- Phông chữ hiển thị đủ tiếng Việt có dấu và tiếng Nhật (Nunito, Baloo 2, Andika, M PLUS Rounded 1c theo `ui-redesign` UI-5), đóng gói sẵn để chạy offline.
- So sánh từ gõ vào: không phân biệt hoa thường, bỏ khoảng trắng thừa. Tiếng Nhật: nhận cả かな gõ bằng bộ gõ của máy lẫn romaji (tự đổi sang かな khi gõ, chấp nhận các kiểu romaji phổ biến như `shi`/`si`, `tsu`/`tu`).
- Toàn bộ chữ giao diện nằm trong file ngôn ngữ, sau này thêm giao diện tiếng Anh dễ dàng.

### 10.7. Tài khoản và máy chủ

#### Đăng nhập (đã chốt Q-3, sửa ngày 2026-11-18)

| Cách | Giai đoạn | Ghi chú |
|---|---|---|
| **Google** | 1 (MVP) | Miễn phí. Một chạm; trên app dùng đăng nhập Google gốc của Android/iOS, trên web dùng nút Google |
| **Email + mã OTP** | 1 (MVP) | Gửi mã qua email bằng **Resend** (gói miễn phí khoảng 3.000 email/tháng, tối đa 100/ngày — kiểm lại trên trang giá trước khi làm) |
| **Số điện thoại + mã OTP** | Sau MVP, khi có doanh thu | Gửi mã qua **Zalo ZNS** (khoảng 250–360đ/tin, chưa xác nhận giá chính thức); cần Zalo OA đã xác thực doanh nghiệp |

Không có dịch vụ OTP qua SMS nào miễn phí; vì vậy MVP chỉ dùng hai cách miễn phí (Google, email).

- Một người có thể gắn nhiều cách đăng nhập vào cùng một tài khoản.
- **Chơi khách** (chưa đăng nhập) vẫn chơi đầy đủ, tiến độ lưu trên máy; chỉ cần đăng nhập khi mua trên web, khi muốn đồng bộ nhiều máy. Đăng nhập lần đầu thì tiến độ trên máy được gộp vào tài khoản (đã chốt Q-26).
- Đăng nhập cần có mạng; đã đăng nhập rồi thì chơi offline bình thường, có mạng lại thì đồng bộ.

#### Xác nhận chuyển khoản (đã chốt Q-20: cả hai)

1. **Tự động (cách chính):** dịch vụ đọc biến động số dư (SePay hoặc Casso) gọi về máy chủ khi tài khoản ngân hàng nhận tiền. Máy chủ khớp **mã đơn trong nội dung chuyển khoản** và **số tiền** → mở khoá ngay, app/web nhận tin trong vài giây.
2. **Thủ công (dự phòng):** trang quản trị liệt kê các đơn chưa khớp (ghi sai nội dung, chuyển thiếu/thừa tiền, dịch vụ đối soát bị lỗi). Người quản lý so với sao kê rồi bấm **Duyệt** hoặc **Từ chối** (kèm lý do).
- Mỗi lần duyệt tay đều ghi lại ai duyệt, lúc nào.
- Đơn chưa thanh toán tự hết hạn sau 24 giờ.
- Người mua thấy trạng thái đơn ("Đang chờ xác nhận", "Đã mở khoá") và có nút liên hệ hỗ trợ.

#### Máy chủ làm những việc gì

| Việc | Ghi chú |
|---|---|
| Tài khoản, đăng nhập (Google, email OTP; số điện thoại sau MVP) | Mục trên |
| Đơn hàng chuyển khoản | Tạo đơn + mã QR, nhận tin từ SePay/Casso, trang duyệt tay |
| Xác minh giao dịch Google Play / App Store | Gọi máy chủ của cửa hàng để kiểm tra biên nhận, chống mua giả |
| Quyền "đã bỏ quảng cáo" | Gắn với tài khoản, trả về cho app/web |
| Đồng bộ tiến độ | Sao, sổ tay, lịch ôn tập giữa các máy |
| File cấu hình quảng cáo từ xa | File tĩnh, không cần code |
| Trang quản trị | Duyệt đơn, tra người dùng, xem doanh thu |

Đây là máy chủ **nhỏ**: vài chục yêu cầu mỗi giây là dư dùng trong nhiều năm đầu. Phần nặng (game, âm thanh, nội dung) đều nằm sẵn trên máy người dùng.

#### Chọn công nghệ máy chủ (Q-21)

| | Ưu | Nhược với dự án này |
|---|---|---|
| **NestJS (TypeScript)** | **Cùng ngôn ngữ với phần game** (Vue/React + Phaser đều là TypeScript): dùng chung kiểu dữ liệu, chung cách kiểm tra dữ liệu, chung định dạng bài học, một người làm được cả hai phía. Có sẵn thư viện cho đăng nhập Google, xác minh biên nhận Google Play/App Store | Trang quản trị phải tự dựng (hoặc dùng AdminJS) |
| PHP (Laravel) | Làm rất nhanh, trang quản trị dựng nhanh (Filament), nhóm đã quen | Hai ngôn ngữ trong một dự án, kiểu dữ liệu giữa game và máy chủ phải viết hai lần |
| Python | Dễ viết | Không có lợi thế gì riêng cho dự án này. (Công cụ tạo âm thanh vẫn dùng Python, nhưng đó là công cụ chạy trên máy nhóm, tách biệt với máy chủ) |
| Go | Rất nhanh, tốn ít RAM | Tốc độ đó không cần ở quy mô này; viết chậm hơn |
| Rust | Nhanh và an toàn nhất | Viết chậm nhất, khó tuyển người; quá sức cần thiết |

**Đề xuất: NestJS + PostgreSQL**, đặt cùng thư mục dự án với phần game (dùng chung gói kiểu dữ liệu). Lý do chính là một ngôn ngữ cho cả dự án. **Đã chốt (Q-25).** Nơi đặt máy chủ chờ chốt (Q-29).

---

## 11. Lộ trình làm (đề xuất)

| Giai đoạn | Nội dung | Kết quả |
|---|---|---|
| **0. Bản mẫu** | Ghép Đôi (G1) + Mưa Chữ (W2) × 3 môn, chạy offline trên web; công cụ tạo sẵn âm thanh (VieNeu-TTS, VOICEVOX, và Kokoro-82M để so giọng tiếng Anh) | Thử cảm giác chơi, nghe so sánh giọng tiếng Anh để chốt Q-17, kiểm tra gõ tiếng Nhật trên điện thoại, đo dung lượng âm thanh, chốt phong cách hình |
| **1. MVP** | G1–G5 + W1 + W2 + J1 + I1; mỗi đảo 2 vùng; hồ sơ 3 nhóm tuổi; thẻ song ngữ có đọc; sao và chuỗi ngày; quảng cáo (hai tầng công tắc, theo nhóm tuổi); chọn giọng đọc; **gói bỏ quảng cáo** (Google Play + chuyển khoản trên web); tài khoản và máy chủ cho phần mua | Bản web + Android cho nhóm thử nghiệm |
| **2. Mở rộng** | Đủ khuôn game, mỗi đảo 4–5 vùng, ôn tập thông minh, Nhà của Tomo, góc phụ huynh, iOS | Phát hành chính thức |
| **3. Nâng cao** | Chấm phát âm, thi đấu với bạn bè (thi Mưa Chữ), bảng xếp hạng lớp học, công cụ cho giáo viên tự tạo bài | Mở rộng người dùng |

---

## 12. Quyết định và câu hỏi

### 12.1. Đã chốt (2026-11-17)

| Nội dung | Trả lời |
|---|---|
| Engine (Q-1, Q-28) | B: **Vue 3** + Phaser, đóng gói Capacitor, bản web là PWA |
| Không có mạng | Phải chơi được |
| Giọng đọc | Giọng máy, tạo sẵn file âm thanh (mục 10.3). Tiếng Việt: VieNeu-TTS. Tiếng Nhật: VOICEVOX |
| Quảng cáo: bật/tắt (Q-11) | Hai tầng: biến môi trường lúc build + file cấu hình từ xa |
| Quảng cáo: vị trí (Q-12) | Mầm không có; Chồi chỉ có thưởng; Cây có thưởng + toàn màn hình ở màn tổng kết + banner bản đồ |
| Gói bỏ quảng cáo (Q-16) | Có bán, làm từ giai đoạn 1 (MVP) |
| Giọng tiếng Anh (Q-17) | Nghe so sánh VieNeu v3 Turbo và Kokoro-82M ở giai đoạn 0 rồi chốt. **Đã chốt 2026-12-02:** giọng UK Kokoro `bf_emma` (dòng "Giọng tiếng Anh (Q-17…)" bên dưới) |
| Giọng VOICEVOX (Q-18) | Chỉ giọng miễn phí; người dùng được chọn giọng |
| Mua trên web (Q-19) | Có, thanh toán bằng chuyển khoản ngân hàng |
| Đăng nhập (Q-3, sửa 2026-11-18) | MVP: Google + email OTP. Số điện thoại làm sau MVP |
| Gửi mã OTP (Q-27) | Email: Resend. Số điện thoại (sau MVP): Zalo ZNS |
| Tên game (Q-2) | Giữ "Tomo và Quần đảo Tri Thức", tên dưới icon "Tomo" |
| Nội dung bài học (Q-4, sửa 2026-11-19) | AI soạn nháp, chủ sản phẩm duyệt; **bám cấp từ nguồn mở**: tiếng Anh CEFR-J 1.6 (A1–B2), tiếng Nhật danh sách JLPT của Waller (N5–N3, ước lượng), IT cấp tự đặt; đối chiếu bằng `pnpm content-check` (spec `content-sources`, `docs/content-authoring.md` mục 10) |
| Đối chiếu nội dung MVP (spec `content-sources` CS-18…CS-20, 2026-12-01) | Từ tiếng Anh nhiều từ loại: gắn `pos` theo nghĩa câu ví dụ để chọn cấp CEFR (pink: noun, A2); emoji 先生 là 👨‍🏫 (≤ Unicode 12); thuật ngữ chương trình GDPT 2018 môn Tin học chép tay vào CSV, không thêm thư viện |
| Dung lượng offline (Q-9) | App đóng gói sẵn toàn bộ âm thanh của giọng mặc định; chuyển Play Asset Delivery khi AAB vượt khoảng 150 MB |
| Dữ liệu offline trên máy | SQLite: app Android `@capacitor-community/sqlite`, web `sql.js` lưu vào IndexedDB (như bản offline của medicine-management) |
| Tài khoản cho trẻ em (liên quan Q-5) | Tài khoản là của người lớn: qua cổng phụ huynh + ô xác nhận đồng ý (lưu `consent_version`); hỏi người có chuyên môn pháp lý (Nghị định 13/2023, Luật 91/2025/QH15) trước khi phát hành |
| Nơi đặt máy chủ (Q-29) | Máy ảo Ubuntu trên cloud, chạy bằng Docker (cả khi phát triển) — `docs/deploy.md` |
| Nhóm tuổi trên Google Play | Khai báo mọi nhóm, gồm cả "5 tuổi trở xuống" (áp chính sách Families cho cả app) |
| Đèn Pin | Là "gợi ý" dùng ở mọi màn (mỗi trò một kiểu gợi ý); khởi đầu 3, quảng cáo có thưởng +3 (tối đa 3 lần/ngày), Mầm được tặng 1/ngày học |
| Spec giai đoạn 1 | `.kiro/specs/mvp-*` — chủ sản phẩm đồng ý toàn bộ đề xuất; tổng hợp ở `.kiro/specs/mvp-open-questions.md` |
| Xác nhận chuyển khoản (Q-20) | Cả hai: tự động qua SePay/Casso, duyệt tay dự phòng |
| Mua một nơi dùng mọi nơi (Q-22) | Có, quyền bỏ quảng cáo gắn với tài khoản |
| Giá bỏ quảng cáo (Q-24) | Web 59.000đ, app 79.000đ, giá ra mắt 39.000đ trên web trong tháng đầu |
| Máy chủ (Q-25) | NestJS + PostgreSQL, cùng thư mục dự án với game |
| Chơi khách (Q-26) | Có; chỉ bắt đăng nhập khi mua trên web hoặc đồng bộ nhiều máy |
| Chọn giọng (Q-23) | 2–3 giọng mỗi ngôn ngữ, 1 có sẵn, còn lại tải thêm; nhân vật giữ giọng cố định |
| Gõ tiếng Nhật | Chấp nhận cả bộ gõ tiếng Nhật và romaji |
| Quảng cáo | Có nhúng, bật/tắt bằng biến môi trường |
| Bổ sung | Phần viết từ trong mỗi bài (W1), trò Mưa Chữ gõ từ đang rơi (W2), mọi giải thích đều đọc thành tiếng |
| Spec trò chơi MVP (2026-11-18/19) | `.kiro/specs/mvp-games/requirements.md`: CC-1..CC-27 và CK-1..CK-11, chủ sản phẩm đồng ý toàn bộ đề xuất |
| Nội dung MVP | 2 vùng × 6 màn mỗi đảo, AI soạn nháp, chủ sản phẩm duyệt (CC-1..CC-3); dữ liệu nét kana lấy từ KanjiVG (CC-8, CC-27) |
| Nối Viết Lại Từ (CC-5, CK-6) | Màn có từ mới: bảng kết quả trò chính có nút "Tiếp: Viết Lại Từ", sao của màn là sao trò chính |
| Bit (CC-22, CK-9) | Bit là mèo 🐱; bỏ từ "robot" khỏi đảo IT để không lẫn |
| Lối vào tạm (CC-25) | Màn đảo liệt kê các trò, mỗi trò chơi nội dung cả đảo, cho tới khi có bản đồ màn ở `mvp-progress` |
| Chơi tự do (mvp-progress CC-22, 2026-11-19) | Giữ nút "Chơi tự do" trên màn đảo cạnh bản đồ: chơi với từ của các màn đã mở, không ghi sao màn, vẫn tính ngày học |
| Tầng trên bản đồ (mvp-progress CC-23, 2026-11-19) | Hàng nút tầng (A1, N5…) ở đầu màn đảo, mặc định tầng đang học; tầng sau mở khi xong tầng trước |
| Giọng tiếng Anh Anh / Mỹ (spec `english-accent`, 2026-12-01) | Mặc định giọng Anh (UK), đổi sang Mỹ (US) trong Cài đặt; chuẩn phát âm tham chiếu Cambridge Dictionary. Giọng Kokoro UK ứng viên `bf_emma`; VieNeu tiếng Anh không gắn accent, chỉ dự phòng (xếp lại sau Q-17); mọi nhóm tuổi kể cả Mầm thấy tuỳ chọn, không cần cổng phụ huynh; giọng máy dự phòng ưu tiên giọng chạy trên máy trước đúng accent |
| Nguồn nội dung (spec `content-sources`, 2026-11-19) | Lấy từ vựng theo cấp từ nguồn mở có giấy phép thương mại (CEFR-J A1–B2, JLPT N5–N3, Tatoeba, JMdict…, IT 4 cấp); AI soạn tiếng Việt, chủ sản phẩm duyệt cả tầng |
| Quảng cáo chi tiết (spec `mvp-ads` CC-1..CC-17, 2026-11-18) | Chủ sản phẩm đồng ý toàn bộ đề xuất: file `ads-config.json` cùng tên miền bản web, ngoài `public/` (CC-2); đọc khi mở app và sau 6 giờ ở nền (CC-3); toàn màn hình 1/3 màn, cách ≥ 3 phút, không ở lần tổng kết đầu, cấu hình chỉ được chặt hơn (CC-4); banner đáy bản đồ (CC-5); Chồi cờ trẻ em + G + không cá nhân hoá (CC-8); web AdSense, khối trong trang ở tổng kết (CC-10); không AdSense trong app (CC-11); không đặt `ADS_ENABLED` = tắt (CC-13); không xác minh thưởng ở máy chủ (CC-14); người đã mua "Nhận ngay" (CC-15); toàn màn hình chỉ khi bấm "Màn tiếp" ở tổng kết (CC-16, sửa 2026-12-10 theo `ui-redesign` UI-12, UI-14; trước là khi bấm rời tổng kết); `pnpm ads:check` (CC-17). Tuổi theo nhóm tuổi của hồ sơ (`mvp-progress`) — `docs/ads.md` |
| Quảng cáo, chốt thêm (spec `mvp-ads` CK-1..CK-5, 2026-12-01) | Lời mời "+3 Đèn Pin" ở màn tổng kết khi kho còn ≤ 1 (CK-1); giữ chọn nhóm tuổi, không hỏi năm sinh (CK-2); banner bản đồ đã hiện thì giữ khi Tomo đọc (CK-3); tạo hồ sơ chọn Cây qua cổng phụ huynh (CK-4); không cá nhân hoá cho mọi nhóm, kể cả Cây (CK-5) |
| App Android (spec `mvp-android`, CC-1..CC-20, 2026-11-18) | Mã app `com.trungthong.tomo`, Capacitor 8, minSdk 24 / target 36, khoá dọc trên điện thoại, app mang sẵn âm thanh giọng mặc định (Play Asset Delivery khi AAB > 150 MB), Play App Signing + upload key, CI build AAB, tải lên tay, internal testing; tiến độ trên máy lưu bằng SQLite (`@capacitor-community/sqlite`) |
| Nút Back và link ra ngoài (mvp-android CC-21, CC-22, 2026-12-01) | Màn hồ sơ / cảnh mở đầu: Back làm như nút quay lại của màn, không có nút thì thoát app; link ra ngoài app (Cài đặt) chỉ mở sau cổng phụ huynh |
| Mỗi màn một trò khác (chủ sản phẩm, 2026-12-01) | "Để tạo hứng thú thì mỗi bài học nên là một màn game khác nhau để tránh nhàm chán": 6 màn trong một vùng là 6 trò khác nhau, màn đầu vùng sau khác trò màn cuối vùng trước (content-sources CS-Q5); lượt ôn xoay trò (review-srs SR-Q5) |
| Ôn tập lặp lại ngắt quãng (spec `review-srs` SR-Q1..SR-Q13, 2026-12-01) | Bậc 1 → 3 → 7 → 14 → 30 ngày (lịch này thay bởi learning-loop LL-Q1, 2026-12-14), sai về 1 ngày, không thêm thư viện; ôn trong nhiệm vụ hôm nay + nút "Ôn" trên bản đồ đảo; mỗi phần Mầm 5 / Chồi 8 / Cây 8 thẻ, trần ngày 10 / 24 / 40; phần "nhận ra" rồi "nhớ lại", trò xoay theo tổng số lượt ôn; đơn vị là từ; mọi lượt chơi cập nhật lịch; không sao màn, có tính chuỗi; Mầm ôn 1 phần; cả lượt ôn là một màn với quảng cáo; số liệu cho phụ huynh chỉ là hàm; Tomo nhắc trong app, không thông báo đẩy |
| Nội dung tầng đầu (spec `content-sources` đợt 2, CS-Q5..CS-Q22, 2026-12-02) | Khoảng 20 từ mỗi vùng (4 màn dạy + 2 màn ôn), Viết Lại Từ tối đa 1 màn / vùng; chưa có màn trùm; vùng MVP lặp trò được đổi trò, giữ mã màn và sao; Vẽ Kana / mê cung IT mỗi vùng một màn; AI gắn nhóm chủ đề CEFR-J; tiếng Nhật gom theo chủ đề, kanji chỉ khi thuộc 79 kanji N5; IT trẻ em theo GDPT lớp 3–5; câu ví dụ Tatoeba có lọc; không file BY-SA ở đợt 2; màn "Nguồn dữ liệu" riêng mở từ Cài đặt; chưa tải dữ liệu theo tầng; Play Asset Delivery `install-time` trước khi phát hành Android; web thêm `navigator.storage.persist()`; bản đồ giữ danh sách cuộn |
| Giọng tiếng Anh (Q-17, qua content-sources CS-Q21, 2026-12-02) | Tạo và đóng gói giọng UK Kokoro `bf_emma` (`en-kokoro-emma`), đứng đầu danh sách giọng tiếng Anh; người chơi đổi sang US được (english-accent) |
| Gói bỏ quảng cáo (spec `mvp-purchases` CC-1..CC-24, 2026-11-18; chốt thêm 2026-12-01) | Web: VietQR tự dựng + SePay (API Key, chỉ tiền vào, đúng tài khoản), mã đơn `TOMO` + 6 ký tự Crockford, giá ra mắt theo khung giờ VN giữ trong 24 giờ của đơn, mỗi tài khoản một đơn chờ, thiếu tiền → chờ duyệt / chuyển nốt, thừa / hết hạn mà đủ tiền → vẫn mở khoá, hỏi trạng thái mỗi 3 giây, hỗ trợ qua `mailto:`. App: `capacitor-plugin-cdv-purchase`, máy chủ xác minh bằng `@googleapis/androidpublisher` rồi mới xác nhận, Voided Purchases mỗi ngày, giao dịch đã gắn tài khoản khác thì giữ ở tài khoản đầu (quản trị chuyển được). Trang quản trị `apps/admin` (vai trò + `ADMIN_EMAILS`), hoàn tiền web trong 7 ngày, không xuất hoá đơn ở MVP, nội dung chuyển khoản giữ 90 ngày, doanh thu Google là ước tính 85%. Nút mua trong Cài đặt, Mầm / Chồi qua cổng phụ huynh; app không nhắc chuyển khoản (bản build cửa hàng không chứa mã đó); quyền trên máy lưu SQLite |
| Gói bỏ quảng cáo, chốt sau review (spec `mvp-purchases` CP-1..CP-5, 2026-12-09) | Tiền thiếu về muộn cho đơn hết hạn khi đã có đơn mới vào "chưa khớp" chờ quản trị; mở khoá bằng một đơn thì tự huỷ đơn chờ khác; giao dịch Google Play của tài khoản khác không gắn vào người gọi (theo CC-15); trang quản trị ở tên miền con riêng `admin.<tên-miền>` (làm khi có tên miền, CC-21); giới hạn xác minh Google Play 30 / giờ / tài khoản + 60 / giờ / IP |
| Âm thanh app Android (spec `play-asset-delivery`, PAD-Q1..PAD-Q10, 2026-12-09) | Âm thanh giọng mặc định vào một asset pack `install-time` `audio_bundled` (có tiếng ngay lần mở đầu, không mạng), đọc qua `assets/public/`, không thêm thư viện vào app (`bundletool` chỉ ở CI); kiểm dung lượng từng module (base ≤ 150 MB); CI lấy âm thanh từ GitHub Release + SHA-256; làm trước với âm thanh giả; bản web giữ nguyên; người thử và máy thật: chờ chủ sản phẩm |
| Làm lại giao diện (spec `ui-redesign` UI-1..UI-16, 2026-12-10) | Hướng A "Đảo Giấy Thủ Công" + dấu ✓ / ✗ và nảy của hướng B; thuê hoạ sĩ vẽ Tomo 6 trạng thái, nhân vật phụ, ~30 icon (trả lời Q-6); Tomo bằng SVG / sprite theo mốc karaoke, không thêm thư viện; giữ emoji bài học nhưng đóng gói Twemoji; phông Baloo 2 / Nunito / Andika / M PLUS Rounded 1c; bản đồ đường đi cuộn dọc; cùng bố cục khác mật độ, Mầm có trang chủ riêng; Cài đặt hai lớp, cổng giữ 2 giây; chuỗi ngày Mầm chỉ ở khu phụ huynh; ~8 hiệu ứng âm thanh CC0, nhạc nền chỉ ở bản đồ; giữ nhóm tuổi; quảng cáo toàn màn hình của Cây chỉ khi "Màn tiếp", không khi "Về đảo" / "Chơi lại" (thay CC-16); làm theo thứ tự sửa nhanh → token → từng màn |
| Bảng chữ cái và nhóm tuổi Hạt (spec `alphabet` AB-1..AB-5, AB-Q1..AB-Q15, 2026-12-10) | Tiếng Anh A–Z ở vùng `en-r1` "Bến Cảng ABC"; nhóm tuổi mới Hạt 🌰 khoảng 3–4 tuổi, chỉ có góc chữ cái (Tomo + một nút "Chơi"), không quảng cáo, không đồng hồ trong trò, 15 phút / ngày rồi cổng phụ huynh, đọc 0,8× (sửa UI-11: bốn nhóm tuổi); ba trò Tô Chữ / Tìm Chữ / Chữ và Hình, nhóm 2 chữ × 3 màn A → Z = 39 màn, thêm 13 màn Tìm Chữ chữ thường; đọc tên chữ rồi từ ví dụ ("B… ball"), âm đơn lẻ chờ giọng thu thật; có sao, không chuỗi ngày / nhiệm vụ / Đèn Pin; "Find B!" kèm dòng dịch tiếng Việt; 26 từ ví dụ (X → fox); Mầm thấy màn chữ cái, không bắt buộc, Chồi / Cây không thấy; nét chữ khớp Andika, tự vẽ; chỉ gói hồ sơ Hạt lên `schema: 3`; không tự chuyển Hạt → Mầm; giọng máy UK + US, chủ sản phẩm nghe duyệt |
| Luyện gõ (spec `phase-2` P2-Q1…P2-Q10, 2026-12-10; P2-4, 2026-12-11) | Góc "Luyện Gõ" riêng mở từ trang chủ, Mầm trở lên, Hạt không thấy (P2-Q1); QWERTY trên màn luôn hiện + phím thật theo vị trí (P2-Q2), cỡ bàn phím máy trên điện thoại, ngoại lệ UI-7 (P2-Q3); hàng cơ sở trước, mỗi bài 2 phím mới (P2-Q4); hình tay và màu ngón, không chấm ngón (P2-Q5); tên chữ tiếng Anh + lời Việt (P2-Q6); bài từ lấy từ `en.json` chỉ gồm phím đã học (P2-Q7); Mầm không đồng hồ, Cây đo từ / phút, sai không trừ (P2-Q8); Mầm xong chặng QWERTY thì dùng QWERTY trong Mưa Chữ và Viết Lại Từ (P2-Q9 (b), P2-Q10); kỷ lục `typingBest`: độ chính xác là phân số 0…1, từ / phút tối đa 200 (P2-4) |
| Đề xuất kỹ thuật giai đoạn 2 (phase-2 design §12, 2026-12-11) | Chủ sản phẩm chốt cả 15 điểm X-1, X-2, A-1…A-5, B-1…B-4, C-1, D-1, E-1, F-1 theo đề xuất; X-1 vẫn hỏi lại trước khi thêm thư viện iOS |
| Vòng lặp học (spec `learning-loop` LL-Q1…LL-Q18, 2026-12-14) | Chủ sản phẩm chốt cả 18 câu theo đề xuất. Ôn thích ứng theo từng từ: SM-2 rút gọn bằng số nguyên (khoảng `ivl`, hệ số dễ `ease` phần trăm), không thêm thư viện, thay thang 1 → 3 → 7 → 14 → 30 của SR-Q1 (LL-Q1); ease 250, sàn / trần 130 / 300, sai về 1 ngày và ease − 20, đúng hạn ease + 5, khoảng tối đa 60 ngày, "đã thuộc" khi khoảng ≥ 30 (LL-Q2); không rải ngày đến hạn (LL-Q3); gói tiến độ lên `schema: 5` một lần cho cả ba phần (LL-Q4); thẻ cũ giữ hạn, khoảng theo bậc cũ, ease = 250 − 20 × min(lỗi, 3) (LL-Q5). Nhiệm vụ hôm nay vẫn 4 việc: 2 màn + 1 việc đổi món (Ba sao, Chơi tự do, Luyện gõ, xoay theo ngày; Mầm không có Ba sao) + 1 ôn (LL-Q6, LL-Q7). Rương ngày 1 Đèn Pin, tự nhận khi xong việc cuối, tất định, không quảng cáo kể cả Cây, kho Đèn Pin không trần (LL-Q8, LL-Q9, LL-Q10, LL-Q17). Nhiệm vụ tuần: nhận rương ngày đủ Mầm 3 / Chồi 4 / Cây 4 ngày thì được 3 Đèn Pin (thêm 1 đồ "của tuần" khi Nhà của Tomo có dữ liệu đồ); tuần bắt đầu thứ Hai; đồng hồ máy bị chỉnh thì chấp nhận, ngày tương lai không tính (LL-Q11…LL-Q14). Hạt không có rương, tuần (LL-Q15); Chồi / Cây có dải 7 ô, Mầm hộp quà nhỏ Tomo đọc (LL-Q16); làm theo thứ tự gói 5 → ôn → nhiệm vụ → rương → tuần, cửa hàng phát hành một bản khi đủ ba phần (LL-Q18) |
| Vòng lặp học, chốt thêm (spec `learning-loop` LL-Q19, LL-Q20, 2026-12-15) | Kiểm "việc nhiệm vụ mở được không" dùng hàm của bản app (`missionTaskOpens`: đích còn trong nội dung, trò có ở bản app này, Hạt không gõ) ở mọi chỗ: thẻ nhiệm vụ, rương ngày, thưởng nhiệm vụ Hạt Sáng; nơi không có app (máy chủ) giữ hàm của nội dung. Chấp nhận thưởng nhiệm vụ tính trên từng máy có thể lệch nhẹ giữa hai bản app; gộp không trả hai lần và không mất thưởng đã hiện (rương ngày đã nhận cũng tính là đã thưởng) (LL-Q19). Cây hết Đèn Năng Lượng giữa nhiệm vụ: "Chơi" mở việc không bị chặn trước (Chơi tự do, Luyện gõ, ôn), việc màn bị chặn vẫn chưa xong, rương chỉ mở khi mọi việc thật sự xong (LL-Q20) |
| Gói nội dung tải về (spec `engagement` CP-Q1…CP-Q13, 2026-12-16) | Phát từ máy ảo của dự án cùng tên miền (`/packs/`), chuyển tệp sang R2 khi băng thông lớn; khoá riêng ở máy chủ sản phẩm + bản sao mã hoá `age`, app mang 2 khoá công khai, chỉ đổi khi lộ / mất; âm thanh mọi giọng đang có, mọi máy (web và app) tải đủ; trần 100 MB mỗi gói, đợt lớn tách theo nhóm vùng; thêm `@capacitor/network`, tự tải khi biết là Wi-Fi, còn lại bố mẹ bấm ở Góc phụ huynh; Cache Storage cho web và app; id chỉ thêm, thu hồi giữ sao và lịch ôn; không đăng nhập, không gửi định danh; đợt đầu chỉ vùng thường theo chủ đề; trích nguyên văn chính sách cửa hàng trước khi code (hỏi pháp lý chỗ không rõ); Tomo báo một câu + Góc phụ huynh hiện nội dung mới; CP-Q13: trên app, giọng chỉ có trong gói chưa hiện ở danh sách chọn giọng tới khi có đủ âm thanh giọng đó (CC-9), âm thanh gói vẫn tải sẵn. Chi tiết: design §8 |
| Câu ví dụ thứ hai (spec `engagement` việc 2.4, 2026-12-17) | Q1: câu đảo IT bằng tiếng Anh ngắn + dịch tiếng Việt. Q2: từ chưa có câu thứ nhất (16 từ IT vùng 1, ja `こんにちは`) vẫn chỉ có câu thứ hai, hiện khi đã thuộc. Q3: **mỗi lô vùng một file** `data/examples2/<lô>.json` (`en-r1.json`, sau này `en-r2-r5.json`), mỗi file `status` riêng, một từ chỉ ở một file. Bản nháp vùng đầu mỗi đảo chờ duyệt câu: `docs/requirements/engagement-examples2-r1-review.md` |
| Đồ trang trí "của tuần" (spec `learning-loop` LL-Q21, LL-W1…LL-W5, 2026-12-17) | LL-Q21 (a): nguồn đồ mới `week` trong `packages/content/data/decor.json`, không thuộc vùng. LL-W1: 8 món theo đúng thứ tự `week-1`…`week-8`: Đèn trăng 🌙, Cá voi bông 🐳, Đàn ghi-ta 🎸, Hoa tulip 🌷, Quả bóng ⚽, Con yo-yo 🪀, Máy ảnh 📷, Chiếc ô ☂️; mọi nhóm tuổi cùng danh sách; đã phát hành thì không đổi mã, không đổi thứ tự (gói lưu mã, món kế tiếp tính theo thứ tự), chỉ thêm món mới vào cuối. LL-W2: hết danh sách thì rương tuần chỉ có 3 Đèn Pin, không lặp lại. LL-W3: Nhà của Tomo hiện cả đồ của tuần chưa có ở dạng khoá; chạm thì Tomo nói cách nhận (`houseLockedWeek`, câu nháp chờ duyệt); Hạt không có Nhà. LL-W4: Mầm giữ cả hộp 🎁 lớn của rương ngày và hộp 🎁 nhỏ của tuần có chấm; đồ của tuần không qua màn nhận đồ sau lượt chơi. LL-W5 (khác đề xuất): hộp mở rương tuần hiện hình + tên đồ và có nút "Bày ngay" mở Nhà ở ô của đồ (như "Bày ngay" của đồ vùng) |
| Gói nội dung tải về, điểm chốt khi làm (spec `engagement` design §8.12, 2026-12-17) | (a) Từ của gói thay từ cùng mã trong app khi chỉ vùng nháp của app dùng từ đó; vùng đã duyệt của app dùng thì giữ từ của app. (b) Gói đã cài ký bằng khoá sau này cho thôi dùng vẫn giữ, chỉ gỡ khi thu hồi. (c) Cờ chống lỗi khởi động xoá ngay khi màn đầu tiên hiện (kể cả màn chọn hồ sơ). (d) Tomo báo "Có vùng mới…" cả ở góc chữ cái của Hạt, mỗi gói một lần như trang chủ |
| Cờ vua và cờ tướng (spec `chess` CH-1…CH-4, CH-Q5…CH-Q30, 2026-12-18) | Hai **đảo mới** Đảo Cờ Vua / Đảo Cờ Tướng (tên tạm), học + câu đố + ván với máy, mọi nhóm kể cả Hạt (CH-1…CH-3). Giải thích tiếng Việt, tên quân bằng ngoại ngữ (CH-4): cài đặt "Tên quân: English / 日本語", mặc định theo đảo ngôn ngữ chơi gần nhất (`ja` → tiếng Nhật, còn lại tiếng Anh), Hạt luôn tiếng Anh, cờ vua tiếng Nhật katakana (CH-Q5); cờ tướng đọc tên Việt + ngoại ngữ ("Xe – Chariot"), mặt quân chữ Hán cho mọi nhóm, Đỏ đi trước, bé cầm Đỏ (CH-Q6). Loại đảo riêng `BoardIsland`, `IslandId = Subject \| BoardIsland`, mã màn `chess-r1-l1` (CH-Q7). Tính chuỗi ngày, Hạt Sáng, việc "màn" của nhiệm vụ khi đã chơi đảo cờ; chưa có thẻ ôn (sau thêm ôn câu đố sai); không Từ của ngày / Thử thách tuần / vượt vùng (CH-Q8). 10 vùng mỗi đảo, mỗi vùng học → tập đi ×2 → câu đố ×2 → ván nhỏ → trùm, bỏ luật "mỗi màn một trò khác" (CH-Q9). Hạt có góc cờ riêng (nhận mặt quân, đi quân hái sao trên bàn nhỏ), có cả cờ vua và cờ tướng (CH-Q10, **sửa AB-2**). 4 trò chung; trùm = 3 câu đố + một thế cờ với Bóng Quên, 3 Đèn Pin (CH-Q11). Luật bằng chess.js / xiangqi.js (BSD-2), AI tự viết trong Web Worker, mức Mầm 1–2 / Chồi 1–4 / Cây 1–6, ≤ 1–2 s mỗi nước (CH-Q12). Đủ luật châu Á cho cờ tướng (chiếu dai, đuổi dai), cờ vua đủ luật hoà, không trần số nước (CH-Q13). Quân cờ vua ký hiệu Unicode bằng phông đóng gói, cờ tướng chữ Hán (CH-Q14). Ngoại lệ UI-7: bàn rộng hết màn, bàn nhỏ ô ≥ 80 px cho bài đầu Hạt / Mầm (CH-Q15). Không hai người một máy, không đồng hồ (CH-Q16, CH-Q19). Đèn Pin = gợi ý nước (trần 2 sao), đi lại Hạt / Mầm miễn phí, Chồi / Cây tính như gợi ý (CH-Q17). Thắng 3 sao, hoà 1, thua chơi lại, thua 2 lần mời hạ mức (thắng tối đa 1 sao), câu đố `starsByMistakes`, Đèn Năng Lượng mất theo nước sai / thua ván (CH-Q18). Màn ≤ 5 phút, ván đầy đủ ở "Ván tự do", ván dở chỉ trên máy (CH-Q20). Quảng cáo như đảo khác (CH-Q21); miễn phí, đóng gói (CH-Q22); không tăng schema, không thu số liệu (CH-Q23, CH-Q26); giọng đọc tiếng Việt + tên quân ngoại ngữ, máy đi chỉ tiếng động, Hạt / Mầm thêm "Máy đi Mã" (CH-Q24); câu đố cờ vua lọc Lichess CC0 + lời giải thích AI, cờ tướng tự soạn kiểm bằng engine, bảng duyệt có sơ đồ, mọi nội dung bắt đầu `draft` (CH-Q25); trợ năng đầy đủ (CH-Q27); hai đảo làm song song, phát hành cùng lúc (CH-Q28); mỗi đảo một nhân vật mới, emoji tạm 🦉 / 🐲 tới khi có hoạ sĩ, tên / lời nháp chờ duyệt (CH-Q29); trang chủ một lưới 5 đảo (CH-Q30). Câu phát sinh CH-Q31…CH-Q42: dòng dưới |
| Cờ vua và cờ tướng, câu phát sinh khi thiết kế (spec `chess` CH-Q31…CH-Q42, 2026-12-18) | App cũ sửa cài đặt làm "Tên quân" về mặc định: chấp nhận (CH-Q31). Chữ quân cờ tướng bộ truyền thống Đỏ 帥 仕 相 俥 傌 炮 兵 / Đen 將 士 象 車 馬 砲 卒, đóng gói phần cắt nhỏ của một phông CJK OFL (vd. Noto Sans TC) kèm giấy phép, vì M PLUS Rounded 1c thiếu 傌 (CH-Q32). xiangqi.js chép mã vào repo ở một commit cố định, giữ LICENSE, test riêng (CH-Q33). Ký hiệu cờ vua: nạp cả phần `symbols` của `@fontsource/noto-sans-symbols-2` (OFL, 382 KB) vào precache, không cắt (CH-Q34). Trang Hạt có 3 nút hình lớn "Chữ cái", "Cờ vua", "Cờ tướng", ẩn nút chưa có nội dung duyệt (CH-Q35). Cờ vua xoay bàn cho mọi nhóm: câu đố hiện bên giải ở dưới, Ván tự do chọn Trắng / Đen (CH-Q36). Có nút "Chịu thua", tính như thua (Cây mất 1 đèn, tính vào 2 lần thua liên tiếp); máy không đề nghị hoà (CH-Q37). Phong cấp: mọi nhóm chọn quân bằng 4 hình lớn, Tomo đọc tên (CH-Q38). Đi lại của Chồi / Cây chỉ hạ trần 2 sao, không trừ Đèn Pin (CH-Q39). Chiếu dai / đuổi dai: mọi nhóm xử thua theo AXF, app không chặn nước, Tomo giải thích sau ván; máy không bao giờ phạm (CH-Q40). Màn trùm cờ: sao theo tổng nước sai 3 câu đố, thế cờ phải thắng, hoà / thua chơi lại riêng thế cờ (CH-Q41). Ván tự do tính chuỗi ngày + Hạt Sáng (`chess-duel-free`); "Chơi" / "Tiếp tục" mở đảo gần nhất kể cả đảo cờ (Từ của ngày, Thử thách tuần vẫn theo đảo ngôn ngữ gần nhất); Ván tự do có đi lại, không Đèn Pin (CH-Q42). Câu phát sinh thêm CH-Q43, CH-Q44: dòng dưới |
| Cờ vua và cờ tướng, chốt thêm (spec `chess` CH-Q43, CH-Q44, 2026-12-18) | Ván tự do kết thúc bằng "Chịu thua" chỉ tính chuỗi ngày / Hạt Sáng khi bé đã đi ít nhất `FREE_GAME_RESIGN_MIN_MOVES` = 10 nước (số 10 lấy từ ví dụ trong câu hỏi, chỉnh được) (CH-Q43 (b)). Không đi lại sau khi ván kết thúc (chiếu hết, thua vì luật cấm, chịu thua), chỉ chơi lại từ đầu (CH-Q44 (a)) |
| AB-2 sửa (spec `chess` CH-Q10, 2026-12-18) | Hạt có **góc chữ cái và góc cờ** (cờ vua + cờ tướng), vẫn không bản đồ, không quảng cáo, không đếm giờ trong trò. AGENTS.md mục 2.4 sửa theo khi làm (chess việc 13.3) |

### 12.2. Còn chờ trả lời

Không còn câu nào chặn giai đoạn 1 (MVP). Spec `alphabet`: AB-Q1…AB-Q15 đã chốt hết ngày 2026-12-10 (mục 12.1), không còn câu chờ; việc còn lại của spec là việc làm, không phải câu hỏi (tạo + nghe duyệt âm thanh, duyệt nội dung, nhóm "ABC" trên bản đồ Mầm). Các câu còn lại:

1. **Q-30 Chứng chỉ đám mây:** đồng ý 4 chứng chỉ đề xuất ở mục 7.3 (AWS Cloud Practitioner, AWS Solutions Architect – Associate, Google Cloud Digital Leader, Google Associate Cloud Engineer) không? Thêm chứng chỉ nào khác (ví dụ AWS Developer, Google Professional Cloud Architect)? Làm từ giai đoạn nào?

2. **Q-5 Dữ liệu trẻ em:** nhóm Mầm/Chồi có cần phụ huynh đồng ý khi tạo tài khoản không? (Liên quan Nghị định 13/2023 về bảo vệ dữ liệu cá nhân.)
3. ~~**Q-6 Phong cách hình**~~ — đã chốt 2026-12-10 (spec `ui-redesign` UI-1, UI-2, mục 12.1).
4. **Q-7 Chấm phát âm (E2):** có đưa vào không, và từ giai đoạn nào?
5. **Q-13 Phạm vi IT cho người đi làm:** có muốn một nhánh riêng cho kỹ sư cầu nối (BrSE) / dev làm việc với Nhật (thuật ngữ, email, họp bằng tiếng Nhật) không?
6. **Q-14 Chơi cùng nhau:** có cần chế độ nhiều người (thi Mưa Chữ với bạn, lớp học) ngay từ MVP không, hay để giai đoạn 3?
7. **Q-31 Đối chiếu nội dung MVP với nguồn mở (spec `content-sources` đợt 1):** duyệt báo cáo `docs/content-review/2026-12-01.md`
   (việc 4 của `.kiro/specs/content-sources/tasks.md`). CS-Q1…Q3 và CS-Q1b đã chốt 2026-12-01 (mục 12.1).
8. **P2-T1 Luyện gõ, tốc độ (phase-2 việc 4, design §2.5):** đã làm theo cách tạm, chờ chủ sản phẩm xác nhận:
   (a) công tắc "Đếm giờ" và kỷ lục giờ từng bài của Chồi chỉ lưu trên máy (`DeviceStateV1.typingClock`), không đồng bộ, vì
   gói 4 không có trường cho chúng; muốn đồng bộ thì cần nâng gói lên 5 (hay để dành cho lần nâng gói sau);
   (b) Cây chưa xong bài nào thì nút "Thử thách tốc độ" khoá, Tomo nói "Học xong bài một rồi mình thử thách tốc độ nhé"
   (design nói "từ của mọi phím đã học"); có muốn Cây thử ngay bằng cả bàn phím không;
   (c) chỉ học hàng cơ sở (chưa có từ đã duyệt nào) thì thử thách gõ từng chữ; (d) thử thách không tự đọc từng từ mới (đọc sẽ
   chậm và bị cắt khi gõ nhanh), có nút "Nghe lại"; (e) đồng hồ (của bài và của thử thách) chạy từ phím đầu tiên, không tính
   lúc Tomo đọc hướng dẫn.
9. **P2-T2 Luyện gõ, bài và bàn phím (phase-2 việc 2, 3, 5, 7; design §2.7):** code đang làm theo cách tạm dưới đây, chờ
   chủ sản phẩm xác nhận hoặc chọn cách khác:
   (a) **Sao khi gõ sai:** việc 7 ghi "sai một lần vẫn 3 sao". Luật sao chung `starsByMistakes` cho sai 1–2 lần **2 sao**,
   và Luyện gõ đang theo luật này. Muốn Luyện gõ dễ hơn thì phải đổi luật trong `TypingGame.ts`;
   (b) **Bài 6 không có từ:** vùng đã duyệt (`en-r1`, `en-r2`) không có từ nào chỉ gồm A S D F G H J K L, nên bài 6 thành bài
   ôn phím hàng cơ sở. Cách khác: lấy cả từ chưa thuộc vùng nào, hoặc chờ duyệt thêm vùng;
   (c) **Độ dài từ:** bài 18 "từ dài hơn" dùng từ 5–8 chữ;
   (d) **Trộn lượt:** bài phím xen phím mới và phím ôn, khoảng một nửa là phím mới. Bài từ có ít từ hơn số lượt thì lặp từ;
   (e) **Phím sáng:** bài phím luôn sáng phím cần gõ, nên không có Đèn Pin. Bài từ không sáng phím, chỉ sáng khi dùng Đèn Pin
   hoặc sau một lần gõ sai;
   (f) **Xong cả 18 bài:** nút "Chơi" mở bài 18 (góc chữ cái chọn ngẫu nhiên, AB-Q6);
   (g) **Ký tự không phải chữ:** QWERTY của Mầm chỉ có a–z và ⌫. Từ có `-` / `'` (`T-shirt`, `o'clock`) không gõ được. Cụm có
   dấu cách cũng không phá được hạt trong Mưa Chữ (lỗi này có từ trước). Vùng đã phát hành chưa có từ như vậy, nhưng phải
   quyết trước khi duyệt các vùng đó. Ba cách: tự chèn ký tự, bỏ qua `-` / `'` khi so, hoặc thêm phím;
   (h) **Công tắc "QWERTY cho Mầm":** đang hiện ở Cài đặt với mọi nhóm tuổi và cũng áp dụng cho Hạt. Có chỉ hiện cho Mầm không?
10. **P2-E1 Cảnh kết đảo "Bóng Quên làm bạn" (phase-2 việc 15.5, design §5.4):** đã làm theo cách tạm, chờ chủ sản phẩm xác nhận:
    (a) lời thoại 7 câu ở `packages/content/src/phrases.ts` (`islandEnd*`) là bản nháp, cần duyệt lời; (b) mọi câu, kể cả lời
    Bóng Quên, đọc bằng giọng tiếng Việt của Tomo, chỉ phụ đề ghi tên người nói; có muốn giọng riêng cho Bóng Quên không;
    (c) vùng cuối là hằng `ISLAND_END_REGION` = vùng 5 mỗi đảo (`en-r5`, `ja-r5`, `it-r5`, theo P2-Q21); nếu IT `kids` duyệt
    cả tầng 6 vùng (P2-Q22) thì cảnh của IT dời sang `it-r6-l7` không; (d) cảnh chỉ phát một lần lúc thắng lần đầu; có muốn nút
    xem lại (ví dụ trong Cài đặt như phim mở đầu) không; (e) khung hình tạm bằng emoji, chờ hình Bóng Quên của hoạ sĩ;
    (f) lúc phát (nối 2026-12-15, `App.vue`): cảnh mở khi bé rời màn trò sau lần thắng đầu, bằng mọi đường; **đề xuất** đang làm:
    bấm "Màn tiếp" thì xem cảnh rồi về đảo (không vào màn sau), "Chơi lại" giữ cảnh tới lúc rời trò. Lựa chọn khác: xong cảnh
    thì vào luôn màn sau; hoặc phát cảnh ngay sau bảng kết quả, trước khi bé chọn nút. Lần thắng đầu màn trùm vùng cuối cũng cho
    đồ màn trùm (`<vùng 5>-boss`, Nhà của Tomo): **đề xuất** đang làm là cảnh trước, đồ sau ("Nhận đồ mới" hay "Về đảo" đều vào
    cảnh, xong cảnh mới tới màn nhận đồ, "Để sau" về đảo, "Bày ngay" mở Nhà). Lựa chọn khác: nhận đồ trước, cảnh phát khi rời màn
    nhận đồ / Nhà.
11. **P2-D1 Nhà của Tomo, màn (phase-2 việc 19.2, design §7.2):** đã làm theo cách tạm, chờ chủ sản phẩm xác nhận:
    (a) Mầm đã xong vùng **trước** khi có Nhà: đề xuất nhận bù đồ thưởng khi mở Nhà (đang làm như vậy, `openHouse` trong
    `apps/game/src/App.vue`; chỉ thêm đồ, không bớt); (b) danh sách 7 ô, 45 đồ / emoji / tên / ô của từng đồ (bản nháp từ
    việc 19.1); (c) 14 câu Tomo `phrases.house*` / `decorReward*` là bản nháp; (d) Nhà và màn nhận đồ không có quảng cáo
    (nền `home`; màn nhận đồ là chỗ `region-reward` chỉ để mời nhân đôi ở việc 19.3); (e) Nhà chỉ hiện đồ của vùng đã duyệt
    (đồ vùng `draft` không hiện bóng mờ); (f) nút "Nhận đồ mới" thay "Màn tiếp" ở bảng kết quả khi lượt cho đồ mới, "Để sau"
    về đảo (không đi tiếp màn sau); (g) Nhà mở từ "Bày ngay" thì Back / "Quay lại" về trang chủ (không về đảo).
12. **P2-F1 Đăng nhập với Apple, phần máy chủ (phase-2 việc 20.4, design §9.3):** đã làm theo đề xuất dưới đây, chờ chủ sản
    phẩm xác nhận: (a) `aud` hợp lệ chỉ là bundle ID app iOS (`APPLE_CLIENT_IDS`, P2-Q39); chưa có "Đăng nhập với Apple" trên
    web (cần Services ID + trang chuyển hướng); (b) **không kiểm `nonce`** (như Google); muốn chống dùng lại token bị lộ thì
    thêm mã `nonce` do máy chủ cấp, cần thêm một endpoint và làm cùng phần app; (c) email ẩn `@privaterelay.appleid.com` dùng
    như email thường: thành tài khoản riêng, không gắn được với tài khoản Google / email thật của người đó; muốn gửi mã OTP tới
    địa chỉ này thì phải khai tên miền gửi với Apple (`docs/deploy.md` mục 8); (d) cùng email thật với tài khoản Google / email
    thì tự gắn vào tài khoản đó, theo CC-10 (Apple đã xác minh email); (e) token không có email (người dùng không chia sẻ email)
    thì từ chối 401, kể cả khi `sub` đã gắn từ trước; (f) chỉ người chơi đăng nhập bằng Apple, trang quản trị vẫn chỉ Google.
13. **P2-F2 Mua bỏ quảng cáo qua App Store, phần máy chủ (phase-2 việc 20.5, design §9.4):** đã làm theo **đề xuất** dưới đây,
    chờ chủ sản phẩm xác nhận:
    (a) **Sandbox trên máy chủ thật:** mặc định máy chủ nhận cả giao dịch `Production` lẫn `Sandbox`
    (`APP_STORE_ENVIRONMENTS=Production,Sandbox`), vì người duyệt của Apple mua thử bằng sandbox trên bản phát hành; hệ quả là
    người thử TestFlight cũng được bỏ quảng cáo thật trên tài khoản của họ. Cột `store_purchases.environment` ghi môi trường.
    Chỉ nhận giao dịch thật: `APP_STORE_ENVIRONMENTS=Production` (có thể bị từ chối duyệt);
    (b) **Loại thông báo:** chỉ `REFUND` và `REVOKE` thu hồi quyền. `REFUND_REVERSED` (Apple huỷ lệnh hoàn) **không** tự cấp lại,
    quản trị cấp tay; `ONE_TIME_CHARGE`, `REFUND_DECLINED`, `CONSUMPTION_REQUEST`, `TEST` chỉ ghi nhật ký. Có muốn tự cấp lại khi
    `REFUND_REVERSED` không?;
    (c) **Chia sẻ trong gia đình:** đề xuất **không** bật Family Sharing cho sản phẩm trên App Store Connect. Nếu bật, giao dịch
    `FAMILY_SHARED` vẫn bỏ quảng cáo cho máy đó nhưng không gắn vào tài khoản Tomo của người gọi (như mua bằng tài khoản khác);
    (d) **Hạn gia hạn / thử lại thanh toán:** không áp dụng (mua một lần, không phải gói thuê bao);
    (e) **Hoàn tiền ở một cửa hàng:** chỉ thu hồi nguồn của cửa hàng đó; tài khoản đã mua cả Google Play (hay chuyển khoản, cấp tay)
    vẫn bỏ quảng cáo (Yêu cầu 1.5 của mvp-purchases, giữ như Google Play);
    (f) **Doanh thu App Store** chưa có trong báo cáo doanh thu của trang quản trị (báo cáo chỉ đếm Google Play); có cần thêm cột
    và biến giá `APP_STORE_PRICE` không?;
    (g) **Màn hình iOS nói tới Google Play:** bản iOS dùng chung mã với Android; `pnpm store:check --ios` chỉ kiểm chữ chuyển
    khoản. Apple có thể từ chối app nhắc tới nền tảng khác (guideline 2.3.10); có muốn thêm "Google Play" vào danh sách chữ bị
    cấm của bản iOS (cần tách chữ theo nền tảng ở app) không?
14. **P2-D2 Nhân đôi đồ (phase-2 việc 19.3, design §7.3):** đã làm theo cách tạm, chờ chủ sản phẩm xác nhận:
    (a) 3 câu Tomo `phrases.adOfferDecor` / `adOfferDecorFree` / `adRewardDecor` và nút "+1 🎁" là bản nháp; (b) **đề xuất:**
    chỉ mời ở màn nhận đồ ngay sau khi xong vùng (đồ `region` đang hiện), mỗi lần mở màn tối đa một lời mời; "Thôi" / rời màn
    thì không mời lại (màn nhận đồ của màn trùm, Nhà của Tomo không mời). Chồi / Cây đã từ chối thì không còn cách nhận đồ
    thưởng, Nhà vẫn hiện bóng mờ "Quà thêm của vùng …". Cách khác: mời lại ở màn nhận đồ trùm, hoặc nút mời trong Nhà (thêm
    chỗ `region-reward` ở Nhà, trái với P2-D1 (d)); (c) **trần:** nhân đôi không có trần riêng, chỉ tính vào trần chung 10 lượt
    có thưởng mỗi ngày (`DAILY_CAPS.total`, `apps/game/src/ads/rules.ts:19`); mỗi vùng chỉ có một đồ thưởng nên tự giới hạn;
    (d) **Mầm** không thấy lời mời: đã nhận luôn theo D-1 (`freshDecor` trong `App.vue`), bộ luật cũng chặn trẻ nhỏ; người đã
    mua gói bỏ quảng cáo (Chồi / Cây) thấy "Nhận ngay", nhận được cả khi mất mạng (CC-15); (e) **không có quảng cáo có
    thưởng thì không có đồ thưởng:** bản build tắt quảng cáo (mặc định, `ADS_ENABLED` không đặt) không mời ai, kể cả người đã
    mua (`canGrantWithoutAd` cần tầng 1 bật, `rules.ts:155`); quảng cáo có thưởng chỉ có trên Android (web chưa có ở MVP, iOS
    còn `noop`). Chồi / Cây ở các bản đó không bao giờ có đồ thưởng (15 / 45 đồ). Đề xuất để chủ sản phẩm chọn: giữ như vậy,
    hay khi không có quảng cáo có thưởng thì nhận luôn như Mầm.
15. ~~**LL-Q21 Đồ trang trí "của tuần"**~~ — đã chốt 2026-12-17 (LL-W1…LL-W5, mục 12.1). Câu đọc nháp của tuần
    (`weekChestOpen`, `weekChestDecor`, `weekChestTitle`, `weekProgress…`, `weekDone`, `houseLockedWeek`) chờ chủ sản phẩm
    duyệt chữ và nghe (learning-loop việc 10).
16. **Câu đọc của vòng lặp học (learning-loop việc 10, design §9):** mọi câu đã có trong `phrases.ts` và trong danh
    sách đọc (`pnpm speech-list`, test `speech-mvp.test.ts`), đều là **bản nháp**, chờ chủ sản phẩm duyệt chữ và nghe trước
    khi tạo âm thanh (việc 10.2): thẻ nhiệm vụ `missionIntro` (giữ "một lượt ôn tập" của review-srs), `missionGift` (2026-12-17:
    "Làm xong hết thì Tomo tặng quà nhé.", đọc sau `missionIntro`, chỉ nhóm có rương ngày, Hạt không nghe), `missionStars`, `missionFree` ("Chơi tự do một lượt trò này nhé.", khác đề xuất
    "một trò bạn thích" vì việc đã chọn sẵn trò), `missionTyping`, `taskGone`; rương ngày `chestOpen`, `chestHints`,
    `chestTitle`, `chestThanks`; tuần ở mục 15. Số Đèn Pin, số ngày đọc bằng âm thanh số có sẵn (0…100).
17. ~~**Cờ vua và cờ tướng — CH-Q31…CH-Q44**~~ — đã chốt hết 2026-12-18 (mục 12.1).
18. **Cờ tướng, ví dụ luật AXF — CH-Q45…CH-Q48 (2026-12-18, việc 3.4):** bản luật nào làm chuẩn, ca có chuỗi nước dừng trước
    khi lặp, kết luận thiếu / mâu thuẫn trong sách, chỗ đọc ảnh quét chưa chắc. Chi tiết và đề xuất: `.kiro/specs/chess/requirements.md`
    mục "Chờ chốt". Cần chốt trước việc 3.5 (`rules/axf.ts`).
