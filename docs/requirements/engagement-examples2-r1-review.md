# Duyệt câu ví dụ thứ hai — vùng đầu của mỗi đảo

Ngày 2026-12-16, sửa 2026-12-17 (đổi câu theo review vòng 1, chốt Q1–Q3). Spec `engagement` Yêu cầu 2.4, việc 2.4. Bản nháp
do AI soạn (tự viết, không lấy từ Tatoeba hay đề thi). Mỗi lô vùng một file: `packages/content/data/examples2/en-r1.json`,
`ja-r1.json`, `it-r1.json`, đều `status: "draft"`: người chơi chưa thấy; bản xem trước `VITE_SHOW_DRAFTS=1 pnpm dev` hiện câu
trên thẻ kiến thức khi từ đã thuộc (thẻ ôn ≥ 30 ngày).

Cách duyệt: ghi Duyệt (✓) hoặc sửa câu ở cột Ghi chú. Duyệt xong file nào thì đổi `status` của file đó thành `reviewed`.

Câu đã đổi theo review vòng 1 (2026-12-17): en `sun`, `one`; ja `みかん`, `ありがとう`, dịch của `先生`, `食べます`; IT `CPU`,
`printer`, `charger` (không bảo trẻ tự cắm điện).

## Tiếng Anh — en-r1 Bến Cảng ABC (18 câu, file `en-r1.json`)

| # | Từ | Câu thứ nhất (đã có) | Câu thứ hai | Dịch | Duyệt | Ghi chú |
|---|---|---|---|---|---|---|
| 1 | apple | I eat an apple. | The apple is red. | Quả táo màu đỏ. | | |
| 2 | cat | The cat is sleeping. | My cat has a long tail. | Con mèo của tôi có cái đuôi dài. | | |
| 3 | dog | My dog likes to run. | The dog is in the garden. | Con chó ở trong vườn. | | |
| 4 | fish | Fish live in water. | I can see a small fish. | Tôi nhìn thấy một con cá nhỏ. | | |
| 5 | bird | A bird can fly. | The bird is singing. | Con chim đang hót. | | |
| 6 | sun | The sun is hot. | The sun is up in the sky. | Mặt trời ở trên bầu trời. | | |
| 7 | hello | Hello, how are you? | Say hello to Grandma. | Hãy chào bà đi. | | |
| 8 | friend | She is my friend. | My friend and I play ball. | Tôi và bạn tôi chơi bóng. | | |
| 9 | boat | The boat is on the sea. | We sit in a little boat. | Chúng tôi ngồi trên một con thuyền nhỏ. | | |
| 10 | sea | The sea is big. | I swim in the sea. | Tôi bơi ở biển. | | |
| 11 | crab | The crab lives in the sea. | Look, a little crab! | Nhìn kìa, một con cua nhỏ! | | |
| 12 | duck | The duck can swim. | The duck says quack. | Con vịt kêu cạp cạp. | | |
| 13 | egg | I eat an egg. | The egg is white. | Quả trứng màu trắng. | | |
| 14 | one | I have one cat. | One bird sits in the tree. | Một con chim đậu trên cây. | | |
| 15 | two | I see two birds. | I have two hands. | Tôi có hai bàn tay. | | |
| 16 | three | I have three books. | Three ducks swim in the pond. | Ba con vịt bơi trong ao. | | |
| 17 | four | A dog has four legs. | There are four apples on the table. | Có bốn quả táo ở trên bàn. | | |
| 18 | five | My hand has five fingers. | I am five years old. | Tôi năm tuổi. | | |

## Tiếng Nhật — ja-r1 Cổng Torii (20 câu, file `ja-r1.json`)

| # | Từ | Câu thứ nhất (đã có) | Câu thứ hai | Cách đọc | Dịch | Duyệt | Ghi chú |
|---|---|---|---|---|---|---|---|
| 1 | ねこ | ねこが います。 | ねこが ねて います。 | (như câu) | Con mèo đang ngủ. | | |
| 2 | いぬ | いぬが すきです。 | いぬが はしって います。 | (như câu) | Con chó đang chạy. | | |
| 3 | さかな | さかなを たべます。 | さかなが およいで います。 | (như câu) | Con cá đang bơi. | | |
| 4 | とり | とりが とびます。 | とりが ないて います。 | (như câu) | Con chim đang hót. | | |
| 5 | うさぎ | うさぎは かわいいです。 | うさぎが にんじんを たべます。 | (như câu) | Con thỏ ăn cà rốt. | | |
| 6 | りんご | りんごを ください。 | りんごは あかいです。 | (như câu) | Quả táo màu đỏ. | | |
| 7 | いちご | いちごが すきです。 | いちごは あまいです。 | (như câu) | Dâu tây ngọt. | | |
| 8 | みかん | みかんを たべます。 | みかんは まるいです。 | (như câu) | Quả quýt tròn. | | |
| 9 | 水 (みず) | 水を のみます。 | 水は つめたいです。 | みずは つめたいです。 | Nước lạnh. | | |
| 10 | 山 (やま) | 山は たかいです。 | 山に のぼります。 | やまに のぼります。 | Tôi leo núi. | | |
| 11 | 木 (き) | 木の したで やすみます。 | 木に とりが います。 | きに とりが います。 | Trên cây có con chim. | | |
| 12 | 本 (ほん) | 本を よみます。 | これは わたしの 本です。 | これは わたしの ほんです。 | Đây là quyển sách của tôi. | | |
| 13 | さくら | さくらが きれいです。 | はるに さくらが さきます。 | (như câu) | Hoa anh đào nở vào mùa xuân. | | |
| 14 | 先生 (せんせい) | 田中先生は やさしいです。 | 先生、おはようございます。 | せんせい、おはようございます。 | Chào buổi sáng, thầy ạ. | | |
| 15 | 食べます (たべます) | りんごを 食べます。 | あさごはんを 食べます。 | あさごはんを たべます。 | Tôi ăn sáng. | | |
| 16 | こんにちは | — | みなさん、こんにちは。 | (như câu) | Chào mọi người. | | |
| 17 | ありがとう | どうも ありがとう。 | おかあさん、ありがとう。 | (như câu) | Con cảm ơn mẹ. | | |
| 18 | ひとつ | どらやきを ひとつ ください。 | りんごを ひとつ たべます。 | (như câu) | Tôi ăn một quả táo. | | |
| 19 | ふたつ | どらやきを ふたつ ください。 | いちごが ふたつ あります。 | (như câu) | Có hai quả dâu tây. | | |
| 20 | 友達 (ともだち) | 友達と あそびます。 | 友達と こうえんに いきます。 | ともだちと こうえんに いきます。 | Tôi đi công viên với bạn. | | |

## IT — it-r1 Xưởng Lắp Ráp (16 câu, file `it-r1.json`)

| # | Từ | Câu thứ nhất (đã có) | Câu thứ hai | Dịch | Duyệt | Ghi chú |
|---|---|---|---|---|---|---|
| 1 | CPU | — | Every computer has a CPU. | Máy tính nào cũng có CPU. | | |
| 2 | RAM | — | This computer has a lot of RAM. | Máy tính này có nhiều RAM. | | |
| 3 | keyboard | — | I type my name on the keyboard. | Tôi gõ tên mình trên bàn phím. | | |
| 4 | mouse | — | Click the mouse to open the game. | Bấm chuột để mở trò chơi. | | |
| 5 | screen | — | The screen is very bright. | Màn hình rất sáng. | | |
| 6 | file | — | Save the file before you close it. | Hãy lưu tệp tin trước khi đóng. | | |
| 7 | folder | — | Put the photos in a folder. | Hãy cho các bức ảnh vào một thư mục. | | |
| 8 | code | — | We write code to make a game. | Chúng ta viết mã lệnh để làm trò chơi. | | |
| 9 | printer | — | I print my picture with the printer. | Tôi in bức tranh bằng máy in. | | |
| 10 | speaker | — | Music comes out of the speaker. | Nhạc phát ra từ loa. | | |
| 11 | headphones | — | I listen to songs with headphones. | Tôi nghe bài hát bằng tai nghe. | | |
| 12 | microphone | — | Sing into the microphone! | Hãy hát vào micrô! | | |
| 13 | camera | — | Smile at the camera! | Hãy mỉm cười trước máy ảnh! | | |
| 14 | smartphone | — | Mom calls me on her smartphone. | Mẹ gọi cho tôi bằng điện thoại thông minh. | | |
| 15 | battery | — | The battery is low. | Pin sắp hết. | | |
| 16 | charger | — | My tablet needs a charger. | Máy tính bảng của tôi cần bộ sạc. | | |

## Đã chốt (2026-12-17)

- **Q1. Câu đảo IT:** tiếng Anh ngắn + dịch tiếng Việt (như bản nháp).
- **Q2. Từ chưa có câu thứ nhất** (16 từ IT vùng 1, ja `こんにちは`): giữ là câu thứ hai, chỉ hiện khi từ đã thuộc.
- **Q3. Duyệt theo lô:** mỗi lô vùng một file (`en-r1.json`, lô sau là file mới như `en-r2-r5.json`), mỗi file `status` riêng,
  một từ chỉ có câu ở một file (validator kiểm).
