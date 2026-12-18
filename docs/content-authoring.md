# Soạn nội dung bài học

Bộ bài nằm ở `packages/content/data/`: `en.json` (Đảo Chữ Cái), `ja.json` (Đảo Hoa Anh Đào), `it.json` (Đảo Mạch Điện).
Ngoài từ còn có vùng và màn (`regions/`, mục 6), câu cho Xếp Câu (`sentences/`, mục 7), truyện (`stories/en.json`, mục 7a), mê cung (`mazes.json`, mục 8), bản đồ
mạng (`networks/`, mục 8a), hình máy cho Phòng Lắp Máy (`assembly/`, mục 8b), nét kana (`kana-strokes.json`, mục 9), chữ cái và
nét chữ cái (`alphabet/`, `letter-strokes.json`, mục 9a), đoạn code Săn Bọ (`bugs/it.json`, mục 9b), bảng ghép kanji
(`kanji-parts/ja.json`, mục 9c), lời thoại Ai Nói Gì (`dialogues/`, mục 9d), thực đơn Tiệm Bánh (`bakery/`, mục 9e), đồ trang trí
(`decor.json`, mục 9f). Kiểu dữ liệu: `packages/content/src/types.ts`.

Các file nội dung của trò mới (phase-2 P2-B: truyện, bản đồ mạng, hình máy, đoạn code, bảng ghép kanji, lời thoại, thực đơn)
đều có `status` như vùng (`draft` | `reviewed`, thiếu = `reviewed`) và **hiện đều là `draft`**. Chưa vùng nào có màn của các trò
này (2026-12-15).

## 1. Một từ (LearnItem)

```json
{
  "id": "ja-mizu",
  "term": "水",
  "reading": "みず",
  "hanViet": "THỦY",
  "emoji": "💧",
  "meaningVi": "nước",
  "example": "水を のみます。",
  "exampleVi": "Tôi uống nước.",
  "explainVi": "Chữ này đọc Hán Việt là Thủy, như trong thủy triều.",
  "accept": []
}
```

| Trường | Bắt buộc | Ý nghĩa |
|---|---|---|
| `id` | Có | Duy nhất, dạng `<môn>-<slug>` (`en-apple`, `ja-mizu`, `it-cpu`) |
| `term` | Có | Từ đang học, hiện to nhất |
| `reading` | Tiếng Nhật có kanji | Cách đọc bằng かな. Dùng để đọc to và làm đáp án khi gõ |
| `hanViet` | Tiếng Nhật có kanji | Âm Hán Việt, viết hoa (`THỦY`, `TIÊN SINH`) |
| `emoji` | Có | Hình minh hoạ. Không trùng với từ khác trong cùng bộ (khi ẩn tiếng Việt, chỉ còn hình). Game vẽ bằng SVG Twemoji đóng gói (mục 4a) |
| `meaningVi` | Có | Nghĩa tiếng Việt, ngắn |
| `example` + `exampleVi` | Đi cùng nhau | Câu ví dụ bằng ngôn ngữ đang học và bản dịch |
| `explainVi` | Không | Giải thích ngắn, được đọc to — tối đa khoảng 15 giây đọc, câu đơn, dễ nghe |
| `accept` | Không | Cách gõ khác cũng được chấp nhận (`thanks`, `wi-fi`, `こんにちわ`) |
| `cefr` | Không | Tiếng Anh: cấp `A1`–`B2` theo CEFR-J 1.6, gắn bằng `pnpm content-sources tag-levels` (mục 10) |
| `jlpt` | Không | Tiếng Nhật: cấp `N5`–`N3` theo danh sách Waller — ước lượng, không chính thức |
| `itLevel` | Không | IT: `kids`, `school`, `intro`, `pro` (cấp tự đặt) |
| `pos` | Không | Tiếng Anh: từ loại app dạy (đúng chữ cột `pos` của CEFR-J), để chọn cấp khi từ có nhiều từ loại; gắn theo nghĩa câu ví dụ đang dạy (spec `content-sources` CS-18) |
| `topic` | Không | Nhóm chủ đề (phase-2 P2-Q13) cho trò chia nhóm (E1 Thư Viện Bay, I5 Dọn Kho): một mã của `TOPICS` (`packages/content/src/types.ts`) — chung en / ja: `animal`, `food`, `color`, `nature`, `family`, `people`, `number`, `greeting`, `household`, `school`, `vehicle`, `place`, `play`, `time`, `action`, `describe`, `function` (từ chức năng); IT: `hardware`, `software`, `coding`, `network`, `data`, `safety`. Mã lạ thì `validateDeck` báo lỗi. AI gắn, chủ sản phẩm duyệt ở cột Chủ đề của bảng duyệt; từ của vùng 1–5 mỗi đảo phải có (`validate-topic.test.ts`) |
| `exampleSource` | Khi `example` lấy từ Tatoeba | `tatoebaId`, `author`, `license` (`CC BY 2.0 FR` / `CC0`), `viFrom` (`tatoeba` / `ai`) để ghi công từng câu |

## 2. Quy tắc từng môn

**Tiếng Anh** — đáp án là `term`, không phân biệt hoa thường, bỏ dấu câu.

- **Chuẩn phát âm:** theo [Cambridge Dictionary](https://dictionary.cambridge.org/), **UK (British) mặc định**; người chơi
  đổi được sang US (nhánh `feat/english-accent`). Người duyệt tra tay từng từ trên Cambridge để kiểm cách đọc. Nội dung
  Cambridge có bản quyền: **không** chép IPA, âm thanh hay định nghĩa của Cambridge vào dữ liệu, không viết công cụ cào
  (spec `content-sources` CS-21).

**Tiếng Nhật**
- Đáp án là `reading ?? term`, phải **chỉ gồm かな/カナ** (kiểm bởi `validateDeck`).
- Người chơi gõ bộ gõ tiếng Nhật hoặc romaji (Hepburn `konnichiha`, kiểu bộ gõ `konnnichiha`, `shi`/`si`, `tsu`/`tu` đều nhận).
- Katakana có dấu kéo dài (`コーヒー`) nhận cả `koohii`, `ko-hi-`.
- Chữ が/は đọc khác cách viết (`こんにちは` đọc "wa") thì thêm cách gõ theo âm vào `accept`.
- Kanji: luôn có `reading` và `hanViet`; giải thích nên nối âm Hán Việt với từ tiếng Việt quen thuộc.

**IT** — thuật ngữ giữ nguyên tiếng Anh (đọc bằng giọng tiếng Anh), giải thích bằng tiếng Việt với ví dụ đời thường.
Câu hỏi luyện thi chứng chỉ (AWS, Google Cloud) phải **tự soạn**, không dùng câu lộ từ đề thật.

## 3. Viết cho trẻ nghe

- Câu ngắn, từ phổ thông. Viết để **nghe** chứ không để đọc: tránh ký hiệu, viết tắt, ngoặc đơn.
- Không nội dung chính trị, tôn giáo, bạo lực, quảng cáo (cũng là điều khoản của giọng VOICEVOX).
- Mỗi bộ cần ít nhất 6 từ (đủ một màn Ghép Đôi nhóm Cây).

## 4. Kiểm và tạo âm thanh

```bash
pnpm --filter @study/content test   # validateDeck / validateRegions / câu / mê cung / nét kana, id không trùng
pnpm speech-list                    # xuất danh sách câu cần đọc
cd tools/tts && python generate.py  # tạo âm thanh cho câu mới (xem docs/audio.md)
```

Hook pre-commit cũng chạy kiểm nội dung khi `packages/content/data/` hoặc `src/` thay đổi.
Chưa tạo âm thanh thì game đọc bằng giọng có sẵn trên máy (nếu máy có giọng ngôn ngữ đó).

### 4a. Emoji đóng gói (Twemoji)

Emoji của bài học được vẽ bằng SVG Twemoji (CC-BY 4.0, ui-redesign UI-4, UI-15) để mọi máy thấy cùng một hình, kể cả khi
offline. File nằm ở `apps/game/public/emoji/<mã>.svg` (precache cùng bản build, vào cả app Android), component
`apps/game/src/components/EmojiIcon.vue` (thiếu file thì hiện emoji của máy).

- Chỉ đóng gói emoji **người chơi thấy**: thẻ và câu không chỉ thuộc vùng `draft`, cùng từ ví dụ của file chữ cái
  (`playerEmoji`, `packages/content/src/emoji.ts`). Vùng `draft` chưa duyệt hiện emoji của máy khi xem trước.
- Đổi emoji, thêm từ hoặc duyệt một vùng `draft` thì chạy `pnpm twemoji` (cần mạng): tải SVG còn thiếu từ bản Twemoji
  đã ghim (`TWEMOJI_VERSION` / `TWEMOJI_COMMIT`) vào thư mục tạm, kiểm là SVG thuần rồi mới chép; xoá SVG không còn dùng;
  in số file và dung lượng. Commit cả thư mục `public/emoji/`.
- `src/emoji.test.ts` (chạy trong hook pre-commit và CI) báo emoji thiếu SVG hoặc SVG thừa. Emoji Twemoji không có thì
  lệnh báo lỗi: chọn emoji khác.
- Ghi công Twemoji nằm ở màn "Nguồn dữ liệu" (`data/credits.json`, nguồn `twemoji`, sinh từ
  `tools/content-sources/src/examples.ts`).

## 5. Câu cố định của Tomo

Lời chào, hướng dẫn, khen, nhắc ở `packages/content/src/phrases.ts`. Thêm câu mới vào đây (không viết thẳng trong màn)
để công cụ tạo sẵn âm thanh.

## 6. Vùng và màn

Mỗi tầng của đảo một file `packages/content/data/regions/<môn>/<tầng>.json` (`en/A1.json`, `ja/N5.json`, `it/kids.json`;
tầng theo `TIERS` ở `packages/content/src/regions.ts`). `regions.ts` gộp các file của đảo theo thứ tự `TIERS` (vẫn import tĩnh,
spec `content-sources` CS-Q18); thêm tầng thì thêm file và khai báo ở `TIER_FILES`. Id vùng `<môn>-r<số>` chạy liên tục qua các
tầng. Một vùng gồm các màn; mỗi màn là một trò chơi với nội dung riêng.

```json
{
  "id": "en-r1",
  "subject": "en",
  "order": 1,
  "titleVi": "Bến Cảng ABC",
  "titleTarget": "ABC Harbor",
  "levels": [
    {
      "id": "en-r1-l1",
      "game": "match",
      "items": ["en-apple", "en-cat", "en-dog", "en-fish", "en-bird", "en-sun"],
      "newWords": ["en-apple", "en-cat", "en-dog"]
    }
  ]
}
```

| Trường | Ý nghĩa |
|---|---|
| `id` vùng | Đúng dạng `<môn>-r<order>` |
| `tier` | Không bắt buộc. Tầng của đảo, phải có trong `TIERS` (`packages/content/src/regions.ts`: hiện `A1` / `N5` / `kids`); thiếu = tầng đầu |
| `status` | Không bắt buộc. `draft` hoặc `reviewed`; thiếu = `reviewed`. Vùng `draft` chờ chủ sản phẩm duyệt (spec `content-sources`) |
| `id` màn | Bắt đầu bằng `<id vùng>-l` (`en-r1-l1`), không trùng trong cả đảo |
| `game` | `match`, `rain`, `star`, `listen`, `memory`, `write`, `sentence` (không dùng cho IT), `kana` (chỉ tiếng Nhật), `maze` (chỉ IT). Trò phase-2: `truefalse`, `blank` (không dùng cho IT, cần `sentences`), `library` (chỉ tiếng Anh), `sort` (chỉ IT), `binary` (chỉ IT, không cần nội dung), `kanji` (chỉ tiếng Nhật, mục 9c), `bakery` (chỉ tiếng Nhật, mục 9e), `story` (chỉ tiếng Anh, mục 7a), `dialog` (mục 9d), `network` (chỉ IT, mục 8a), `assemble` (chỉ IT, mục 8b), `bug` (chỉ IT, mục 9b), `boss` (màn trùm, dưới). Trò nào dùng cho môn nào: `gameAllowed` (`packages/content/src/regions.ts:189`) |
| `kind` | Chỉ `boss`, đi cùng `game: "boss"` (màn trùm, dưới) |
| `items` | Id từ dùng trong màn (trò từ vựng) |
| `newWords` | Từ mới của màn, tối đa 5. Có từ mới thì xong trò chính sẽ có nút "Tiếp: Viết Lại Từ" để gõ lại các từ đó (CC-5, CK-6) |
| `sentences` | Id câu, cho màn `sentence` |
| `kana` | Chữ kana, cho màn `kana`; phải có dữ liệu nét (mục 9) |
| `maze` | Id mê cung, cho màn `maze` |
| `network` | Id bản đồ mạng, cho màn `network` (mục 8a) |
| `board` | Id hình máy, cho màn `assemble` (mục 8b) |
| `snippets` | Id đoạn code, cho màn `bug` (Săn Bọ, mục 9b) |
| `dialogues` | Id lời thoại, cho màn `dialog` (Ai Nói Gì, mục 9d) |
| `story` | Id truyện, cho màn `story` (mục 7a) |
| `kanjiSet` | Chữ kanji của màn, cho màn `kanji` (Ghép Bộ Kanji, mục 9c) |

Mỗi vùng có thể có `tier` (tầng, theo `TIERS` trong `packages/content/src/regions.ts`; thiếu = tầng đầu) và `status`
(`draft` | `reviewed`; thiếu = `reviewed`). Vùng `draft` không hiện cho người chơi. **Không đổi `id` của màn đã phát hành**
(tiến độ khoá theo id): `data/released-level-ids.json` liệt kê mọi id đã phát hành, test đỏ khi một id biến mất; đổi tên
màn thì chỉ đổi chữ hiển thị.
Id màn mới **chỉ thêm vào cuối** `released-level-ids.json`, không sắp xếp lại: luật mở vùng / tầng dựa vào thứ tự phát hành
để màn thêm sau không khoá lại vùng đã mở (`packages/content/src/progress/unlock.ts`).

`validateRegions` kiểm mọi id trỏ tới nội dung có thật, trò được dùng cho môn đó, và màn có đủ nội dung cho trò của nó
(bảng `LEVEL_CONTENT`, `packages/content/src/validate.ts:230`, theo trò: Xếp Câu và Điền Chỗ Trống cần `sentences`, Vẽ Kana
`kana`, Đưa Bit `maze`, Gửi Thư Qua Mạng `network`, Săn Bọ `snippets`, Ghép Bộ Kanji `kanjiSet`, Phòng Lắp Máy `board`, Ai Nói Gì
`dialogues`, Truyện `story`; Tiệm Bánh (đơn sinh từ thực đơn), Đèn Nhị Phân (số sinh trong luật) và màn trùm không cần nội dung
riêng; trò khác, kể cả Đúng / Sai, Thư Viện Bay, Dọn Kho, cần `items`; trò mới thêm một dòng).
Thư Viện Bay và Dọn Kho còn cần từ của ít nhất 2 nhóm `topic` (`LIBRARY_MIN_TOPICS`, `SORT_MIN_TOPICS`, `regions.ts`), không
thì trò khoá ở Chơi tự do.
Từ có trong bộ từ nhưng chưa vào màn nào được giữ cho các vùng sau (CK-10).

`validateRegionShape` kiểm hình dạng (số vùng không giới hạn, tuỳ số từ của tầng, CS-Q10):

- mỗi vùng 6 màn, mỗi màn tối đa 5 từ mới, từ mới nằm trong `items` (khi màn có `items`);
- **màn trùm** (phase-2 P2-Q18, không bắt buộc): có thì là màn thứ 7 `{ "id": "<vùng>-l7", "game": "boss", "kind": "boss" }`,
  tối đa một màn mỗi vùng, không có `items` / `newWords` / `sentences` / `kana` / `maze` / `letters` (nội dung lấy từ 6 màn của
  vùng lúc chạy); `game: "boss"` và `kind: "boss"` luôn đi cùng nhau (`validateRegions`). Vùng 6 màn không có trùm vẫn hợp lệ
  như trước. Màn trùm dùng các trò của 6 màn có trong `WAVE_GAMES` (`apps/game/src/games/boss/BossGame.ts`: `match`, `star`,
  `listen`, `memory`, `truefalse`, `sentence`, `blank`) làm đợt, cộng một đợt Mưa Chữ với từ của vùng; vùng có ít trò này thì ít
  đợt. Mã `<vùng>-l7` nối cuối `released-level-ids.json` khi vùng có trùm được phát hành, như mã màn thường. **Chưa vùng nào có
  màn trùm** (phase-2 việc 15.4, chờ chủ sản phẩm chơi thử);
- mỗi từ chỉ là **từ mới một lần** trong cả đảo (kể cả qua các tầng);
- Viết Lại Từ chỉ hỏi từ đã là từ mới ở màn đó hoặc trước đó;
- **Xếp Câu tiếng Anh** chỉ dùng từ của bộ bài đã dạy ở màn đó hoặc trước đó (tách từ bằng `englishItemsInText`,
  `packages/content/src/sentenceWords.ts`: nhận -s / -es / -ies cho từ từ 3 chữ cái, không nhận dạng bất quy tắc như is / are).
  Câu tiếng Nhật không tách từ chắc được nên chỉ được liệt kê ở `pnpm content-check`. Bốn màn Xếp Câu của MVP
  (`LEGACY_SENTENCE_LEVELS`) có trước luật này và dùng từ chức năng chưa dạy: không kiểm, `content-check` vẫn liệt kê;
- **mỗi màn một trò khác** (`gameOrderErrors`, quyết định QĐ-2, CS-Q5…CS-Q7): 6 màn của vùng là 6 trò khác nhau; màn đầu
  vùng khác trò màn cuối vùng trước (kể cả qua ranh giới tầng); Viết Lại Từ tối đa một màn và chỉ ở màn 5 hoặc 6. Màn trùm
  không tính vào luật này: "màn cuối vùng trước" là màn 6, không phải màn trùm.

Vùng `draft` không hiện trên bản đồ, nhiệm vụ, Chơi tự do (`regionsOf`, `playableRegions`) và không mở được bằng mã màn
(`findPlayableLevel` trong `playLevel`); thẻ chỉ có ở vùng `draft` bị bỏ khỏi bộ từ đưa vào màn trò (`playableDeck`) và câu
Tatoeba của chúng chưa hiện ở màn Nguồn dữ liệu (`visibleCredits`). Mã màn của vùng `draft` không có trong `released-level-ids.json`; khi chủ sản phẩm
duyệt vùng thì đổi `status` sang `reviewed` và nối mã màn vào cuối file đó (`released.test.ts` kiểm cả hai chiều). Chủ sản
phẩm chơi thử vùng `draft` bằng bản xem trước `VITE_SHOW_DRAFTS=1` (mục 10, "Chơi thử vùng `draft` trước khi duyệt").

## 7. Câu (Xếp Câu)

`packages/content/data/sentences/<môn>.json` (tiếng Anh và tiếng Nhật; đảo IT không có Xếp Câu).

```json
{
  "id": "ja-s-mizu-nomimasu",
  "chunks": ["水を", "のみます"],
  "readings": ["みずを", null],
  "textVi": "Tôi uống nước.",
  "emoji": "💧"
}
```

| Trường | Bắt buộc | Ý nghĩa |
|---|---|---|
| `id` | Có | Dạng `<môn>-s-<slug>` |
| `chunks` | Có | Các khối chữ theo đúng thứ tự, ít nhất 2 khối, không khối rỗng |
| `readings` | Tiếng Nhật có kanji | Cách đọc từng khối, `null` cho khối không có kanji; đủ số khối |
| `textVi` | Có | Nghĩa tiếng Việt của câu (Mầm / Chồi nghe câu này; tắt tiếng Việt thì nghe câu gốc, CK-2) |
| `emoji` | Không | Hình gợi ý |
| `accept` | Không | Thứ tự khác cũng đúng, mỗi phần tử là một cách xếp gồm đúng các khối của câu |
| `distractors` | Không | Khối nhiễu (nhóm Cây), không trùng khối của câu |

Khối so khớp phân biệt hoa thường. Tiếng Anh: cụm có thể đổi chỗ (`after the rain`, `in the sky`) viết thường và đặt cuối
câu, để không có thứ tự đúng nào bị chấm sai chỉ vì chữ hoa; thứ tự khác vẫn tự nhiên thì thêm vào `accept`. Emoji chọn
trong Unicode ≤ 12 để máy cũ hiện được.

## 7a. Truyện (Truyện Nghe Chọn Nhánh)

`packages/content/data/stories/en.json` (phase-2 E3, việc 14.6, P2-Q14 (a)). AI soạn nháp, `status: "draft"` chờ chủ sản phẩm
duyệt; hiện có 3 truyện cho vùng `en-r3`…`en-r5`. **Chưa vùng nào có màn `story`** (cách đặt truyện vào vùng chờ chủ sản phẩm
chốt), nên trò chưa hiện ở Chơi tự do (B-4). Truyện tự soạn, không dùng nhân vật hay truyện có bản quyền.

```json
{
  "status": "draft",
  "stories": [
    {
      "id": "en-story-duck-family",
      "regionId": "en-r3",
      "title": "The Duck Family",
      "titleVi": "Gia đình Vịt",
      "nodes": [
        {
          "id": "n1",
          "text": "Hello! Tomo is a friend of the duck family.",
          "textVi": "Xin chào! Tomo là bạn của gia đình vịt.",
          "askVi": "Tomo là bạn của gia đình nào?",
          "choices": [
            { "text": "The duck family", "textVi": "Gia đình vịt", "emoji": "🦆", "next": "n2", "correct": true },
            { "text": "The frog family", "textVi": "Gia đình ếch", "emoji": "🐸", "next": "n1", "correct": false }
          ]
        },
        { "id": "n2", "text": "…", "textVi": "…" }
      ]
    }
  ]
}
```

| Trường | Ý nghĩa |
|---|---|
| `status` | `draft` hoặc `reviewed` (thiếu = `reviewed`). File còn `draft` thì người chơi không thấy truyện (trừ bản xem trước `VITE_SHOW_DRAFTS=1`), vùng đã duyệt không được dùng truyện của nó (`validateStoryLevels`; lệnh `content-sources release` cũng chặn lô, mục 10) |
| `id` | `en-story-<slug>`, không trùng |
| `regionId` | Vùng của truyện: có thật ở đảo tiếng Anh, từ vùng 3, mỗi vùng tối đa một truyện |
| `title`, `titleVi` | Tên truyện; `title` cũng chỉ dùng từ đã học |
| `nodes` | 4–6 đoạn; đoạn đầu mở truyện. Đoạn có `choices` là chỗ rẽ, không có là đoạn kết |
| `text`, `textVi` | Câu tiếng Anh (câu đơn, tối đa 160 ký tự) và dòng dịch |
| `askVi` | Câu Tomo hỏi ở chỗ rẽ (tiếng Việt, tối đa 80 ký tự); chỉ ở chỗ rẽ, bắt buộc ở đó |
| `choices` | Đúng 2 lựa chọn, đúng 1 cái `correct`. `text` tiếng Anh tối đa 40 ký tự (Chồi / Cây chọn bằng câu), `textVi`, `emoji` bắt buộc và khác nhau (Mầm chọn bằng hình). Lựa chọn đúng: `next` là đoạn kế; lựa chọn sai: `next` là chính chỗ rẽ (nhân vật hỏi lại) |

Kiểm (`validateStoryFile`, `packages/content/src/stories.ts`, chạy trong test và git hook):

- đi theo lựa chọn đúng từ đoạn đầu qua **mọi** đoạn tới một đoạn kết, không vòng;
- **chỉ dùng từ đã học**: mọi câu tiếng Anh (tên, đoạn, lựa chọn) chỉ gồm dạng của từ đã là từ mới (`newWords`) từ vùng 1 tới
  hết vùng của truyện (nguyên dạng, -s / -es / -ies, đuôi sở hữu `'s` như `Grandma's`; chữ trong cụm đã dạy như "ice cream"
  cũng được), cộng các từ ở `STORY_FREE_WORDS` (đề xuất: `is`, `are`, `am`, `Tomo`). Từ của bộ từ chưa dạy tới vùng báo "dùng
  từ chưa dạy" (kể cả từ trùng dạng -s của từ đã dạy: `news`, `hers`), chữ khác báo "từ không có trong bộ từ". Động từ / số
  nhiều bất quy tắc (`children`), từ có dấu chấm (`Mr.`, `a.m.`), chữ số, tên riêng khác đều bị báo: viết lại câu.

Bảng duyệt (`review-sheet en`) có bảng truyện ở mỗi vùng có truyện: một dòng tên, một dòng mỗi đoạn (kèm câu Tomo hỏi), một
dòng mỗi lựa chọn (`✓ … → n2` đúng, `✗ … (hỏi lại)` sai). Âm thanh: `pnpm speech-list` gom tên, đoạn, câu hỏi, lựa chọn (câu
tiếng Anh + dòng dịch) kể cả khi file còn `draft`, như file chữ cái, để chủ sản phẩm nghe khi duyệt (đề xuất). Emoji của truyện
chưa đóng gói Twemoji (file `draft` hiện emoji của máy, mục 4a); duyệt xong thì thêm vào `playerEmoji` và chạy `pnpm twemoji`.

## 8. Mê cung (Đưa Bit Về Nhà)

`packages/content/data/mazes.json`.

```json
{
  "id": "it-m-01",
  "grid": ["S..#", "##.#", "##H#", "####"],
  "dir": ">",
  "blocks": ["forward", "left", "right"],
  "maxBlocks": 6,
  "optimal": 5,
  "hintVi": "Đi tới hai ô, rẽ phải, rồi đi tới hai ô nữa."
}
```

| Trường | Ý nghĩa |
|---|---|
| `grid` | Các hàng bằng nhau; `#` tường, `.` đường, `S` chỗ Bit đứng (đúng một), `H` nhà (đúng một) |
| `dir` | Hướng Bit lúc đầu: `^` lên, `>` phải, `v` xuống, `<` trái |
| `blocks` | Khối được dùng: `forward`, `left`, `right`, `repeat` |
| `maxBlocks` | Số khối tối đa người chơi được xếp |
| `optimal` | Số khối của lời giải ngắn nhất, dùng chấm sao |
| `solution` | Bắt buộc khi có `repeat`: lời giải mẫu dùng khối lặp, đếm đúng bằng `optimal` |
| `hintVi` | Lời gợi ý Tomo đọc |

`validateMaze` tự tìm chương trình ngắn nhất (`shortestProgram`, `packages/content/src/maze.ts`: chỉ dùng các khối mê cung cho
phép, tối đa một tầng lặp, số lần lặp 2–9) và đòi `optimal` bằng đúng số khối đó; có `solution` thì chạy để chắc Bit về nhà
và dùng đúng `optimal` khối. Khối lặp không đặt được trong khối lặp khác (nhóm Cây được lặp lồng, có thể ngắn hơn `optimal`:
vẫn 3 sao).

## 8a. Bản đồ mạng (Gửi Thư Qua Mạng, phase-2 I6)

`packages/content/data/networks/it.json`. **Hiện chỉ là file mẫu** (`"status": "draft"`, mã `it-net-sample-*`): nội dung thật
chờ tầng IT sau (P2-Q17), chưa vùng nào có màn `network`. File `draft` không hiện cho người chơi (trừ bản xem trước
`VITE_SHOW_DRAFTS=1`) và vùng đã duyệt không được dùng bản đồ của nó (`validateNetworkLevels`).

```json
{
  "status": "draft",
  "networks": [
    {
      "id": "it-net-sample-1",
      "nodes": [
        { "id": "laptop", "itemId": "it-laptop" },
        { "id": "wifi", "itemId": "it-wifi" },
        { "id": "internet", "itemId": "it-internet" },
        { "id": "website", "itemId": "it-website" },
        { "id": "printer", "itemId": "it-printer" }
      ],
      "path": ["laptop", "wifi", "internet", "website"]
    }
  ]
}
```

| Trường | Ý nghĩa |
|---|---|
| `status` | Không bắt buộc. `draft` hoặc `reviewed`; thiếu = `reviewed` |
| `id` | Bắt đầu bằng `it-net-`, không trùng |
| `nodes` | Ít nhất 3 nút; `id` nút không trùng trong bản đồ; `itemId` là thẻ có thật của `it.json`, hai nút không cùng thẻ (người chơi chọn nút theo hình / tên) |
| `path` | Mã nút theo thứ tự thư đi, ít nhất 2 nút, không qua một nút hai lần; phải còn ít nhất 1 nút không nằm trên đường (nút nhiễu) |

Màn `network` trỏ tới bản đồ bằng `"network": "<id>"`. Nhóm tuổi bày mọi nút của đường cùng số nút nhiễu khác nhau
(`NETWORK_CONFIG`, `apps/game/src/games/ageConfig.ts`). Nút đọc thuật ngữ + `explainVi` của thẻ (thiếu thì `meaningVi`)
khi thư tới, nên thẻ của nút nên có `explainVi`. Kiểm: `validateNetworkFile`, `validateNetworkLevels`
(`packages/content/src/network.ts`, test `network.test.ts`). Bảng duyệt có bảng riêng cho loại `mạng` (Màn, Trò, Mã bản đồ,
Đường thư đi, Nghĩa, Nút khác). Phát hành: duyệt xong thì đổi `status` sang `reviewed`; lô có màn `network` dùng bản đồ còn
`draft`, không có hoặc sai thì lệnh `content-sources release` chặn lô (mục 10).

## 8b. Hình máy (Phòng Lắp Máy)

`packages/content/data/assembly/it.json` (chỉ IT). Cả file có `status` như vùng: `draft` thì màn `assemble` không mở được
(trừ bản xem trước) và vùng đã duyệt không được dùng hình máy của file này (`validateRegions`).

```json
{
  "id": "it-asm-desk",
  "titleVi": "Máy tính để bàn",
  "emoji": "🖥️",
  "slots": [{ "itemId": "it-screen", "x": 50, "y": 22 }]
}
```

| Trường | Ý nghĩa |
|---|---|
| `id` | Bắt đầu bằng `it-asm-`, không trùng |
| `titleVi` | Tên máy, Tomo đọc khi mở màn (có trong danh sách âm thanh) |
| `emoji` | Hình nhỏ cạnh tên máy (tạm thay hình máy tới khi có hình hoạ sĩ) |
| `slots` | Ít nhất 3 ô. `itemId` là id thẻ IT có sẵn (tên, nghĩa, emoji, lời giải thích lấy từ thẻ), không lặp trong một máy; `x`, `y` là tâm ô theo % khung 4 : 3 |

Ô rộng 18 %, cao 22 % khung (`ASSEMBLY_SLOT`, `packages/content/src/assembly.ts`): tâm ô cách mép ít nhất nửa ô và hai ô
không chồng nhau (`validateAssembly`). Thẻ của ô phải có trong bộ từ người chơi thấy (`playableDeck`): thẻ chỉ nằm ở vùng
`draft` thì ô đó bị bỏ khi chơi bản phát hành.

## 9. Kana (Vẽ Kana)

Dữ liệu nét lấy từ KanjiVG (CC BY-SA 3.0): file SVG gốc ở `packages/content/vendor/kanjivg/` kèm giấy phép.
Thêm chữ kana mới:

1. Chép file SVG của chữ đó từ KanjiVG vào `packages/content/vendor/kanjivg/` (tên theo mã Unicode, ví dụ `03042.svg`).
2. Chạy `pnpm kana-strokes`: sinh lại `data/kana-strokes.json` (khung 109 × 109).
3. Thêm chữ vào `kana` của màn trong `regions/ja/<tầng>.json` (`build-tiers` tự lấy chữ chưa dùng, mục 10); test kiểm
   chữ đó có dữ liệu nét.

Ghi công KanjiVG nằm ở màn "Nguồn dữ liệu" (mở từ Cài đặt, `apps/game/src/views/CreditsView.vue`, đọc
`data/credits.json`); giữ nguyên khi thêm chữ.

## 9a. Chữ cái (Tô Chữ, Tìm Chữ, Chữ và Hình)

Spec `.kiro/specs/alphabet/`. Hai file:

- `packages/content/data/alphabet/en.json`: 26 chữ (chữ hoa, chữ thường, từ ví dụ + emoji + nghĩa tiếng Việt) và các
  màn `en-r1-abc<số>` (`game`: `trace` / `find` / `picture`, `letters`, `letterCase: "lower"` cho Tìm Chữ chữ thường).
  `validateAlphabet` kiểm (design §4.5). Màn chữ cái không nằm trong `regions/`. Trường thêm của một chữ: `say`
  (`{ "uk": …, "us": … }`, chữ đưa cho công cụ tạo âm thanh khi giọng máy đọc tên chữ sai; thiếu thì đọc `upper`),
  `phoneme` (âm đơn lẻ, để trống tới khi có giọng thu thật, AB-4). `status` của file: `draft` thì không hiện, không phát
  hành (như vùng `draft`); thiếu là `reviewed`.
- `packages/content/data/letter-strokes.json`: nét để tô của 52 hình, **sinh ra**, không sửa tay.

Nét do dự án tự vẽ (không chép đường viền phông, không cần ghi công, `credits.json` không đổi):

1. Mỗi hình một file `packages/content/art/letters/<mã Unicode 5 chữ số hex>.svg` (`00041.svg` = A, `00061.svg` = a),
   `viewBox="0 0 109 109"`, mỗi nét một `<path id="<mã>-s<số thứ tự>" d="…">`, chỉ lệnh M / L / C / S.
2. Đường kẻ: chữ hoa từ y = 18 tới chân chữ y = 92; chữ thường cao tới y = 45, nét trên (b, d, h…) từ y = 18, nét dưới (g,
   j, p, q, y) tới y = 107.
3. Hình theo phông Andika (`a`, `g` một tầng, `l` có đuôi), thứ tự nét trên xuống, trái sang phải; nét liền khi có thể
   (`b`, `h`, `m`, `n`, `p`, `r`, `u` một nét, đi ngược lại thân rồi vòng). Chữ hoa nhiều nét: nét thẳng đứng / nét trái
   trước, nét ngang sau cùng (A: trái, phải, ngang; E: đứng, trên, giữa, dưới).
4. Chấm của `i`, `j` là một nét rất ngắn (ngắn hơn `DOT_MAX` = 6), vẽ sau thân; bé chạm một lần là được. Chữ khác không
   được có nét ngắn như vậy.
5. Chạy `pnpm letter-strokes`: đọc SVG, kiểm `validateLetterStrokes` (đủ 52 hình, điểm trong khung, nét chấm chỉ ở i, j),
   ghi `data/letter-strokes.json`. Test `letterStrokes.test.ts` đỏ nếu quên chạy lại sau khi sửa SVG.

Duyệt trước khi bật cho mọi người (việc 6.3, 9 của spec):

1. `pnpm speech-list` gom lời đọc chữ cái (tên chữ mang `say`), rồi `cd tools/tts && python generate.py` (giọng UK + US).
   Chủ sản phẩm nghe tên chữ và từ ví dụ; chữ đọc sai thì ghi `say` cho giọng đó và tạo lại (AB-Q15).
2. Chơi thử ở bản xem trước (`VITE_SHOW_DRAFTS=1 pnpm dev`, hồ sơ Hạt): tô từng chữ, kiểm từ ví dụ, hình, lời đọc. Hồ sơ
   Mầm ở bản xem trước thấy nhóm "ABC" đầu `en-r1` trên bản đồ (AB-Q9); duyệt xong thì bản thường cũng thấy.
3. Duyệt xong: đổi `status` của `data/alphabet/en.json` sang `reviewed`, nối mã màn `en-r1-abc*` vào cuối
   `data/released-level-ids.json`; `released.test.ts` phải xanh.

## 9b. Đoạn code (Săn Bọ)

`packages/content/data/bugs/it.json` (phase-2 I3, việc 14.5). **Hiện chỉ có đoạn mẫu** (`it-bug-sample-*`, `status: "draft"`):
nội dung thật chờ tầng IT sau (P2-Q17), chưa vùng nào dùng. Code bằng Python (P2-Q17 (a)), chỉ hiện thành chữ, không bao giờ
chạy; Tomo đọc `explainVi`, không đọc code.

```json
{
  "status": "draft",
  "snippets": [
    {
      "id": "it-bug-sample-01",
      "lang": "python",
      "lines": ["def add(a, b):", "    return a - b", "", "print(add(2, 3))"],
      "bugLine": 2,
      "explainVi": "Hàm add phải cộng hai số, nhưng dòng 2 lại trừ. Đổi dấu trừ thành dấu cộng nhé."
    }
  ]
}
```

| Trường | Ý nghĩa |
|---|---|
| `status` | `draft` hoặc `reviewed` (thiếu = `reviewed`). File còn `draft` thì vùng đã duyệt không được dùng đoạn của nó: `validateRegions` (khi có `bugs`) và `content-sources release` báo lỗi, nên đoạn mẫu không ra người chơi |
| `id` | `it-bug-<slug>`, không trùng; id có `-sample-` (đoạn mẫu) chỉ được ở file `draft` |
| `lang` | `python` |
| `lines` | 2–10 dòng, ít nhất 2 dòng có code; mỗi dòng tối đa 32 ký tự (vừa khổ điện thoại 390 px, đề xuất); thụt lề bằng dấu cách, không tab; dòng trống không chạm được |
| `bugLine` | Số dòng có lỗi, đếm từ 1 như số dòng trên màn; phải là dòng có code |
| `explainVi` | Lời giải thích lỗi Tomo đọc khi chạm đúng, tối đa 200 ký tự (khoảng 15 giây đọc). Giọng Việt đọc cả câu: viết code thành lời ("range một đến sáu" thay vì `range(1, 6)`) |

Kiểm: `validateBugFile` (`packages/content/src/bugs.ts`, chạy trong test và git hook). Màn Săn Bọ ghi id đoạn vào
`snippets`. Bảng duyệt (`review-sheet`) có bảng "đoạn code" riêng: Màn, Trò, Mã, Code (dòng đánh số, nối bằng ⏎, thụt lề
thành `·`), Dòng lỗi, Giải thích. Âm thanh: `pnpm speech-list` gom `explainVi` khi file không còn `draft` (đoạn mẫu không
tạo âm thanh).

## 9c. Bảng ghép kanji (Ghép Bộ Kanji)

`packages/content/data/kanji-parts/ja.json` (phase-2 J3, P2-Q16 (a): tự soạn, không lấy phân tách KanjiVG / KRADFILE). Kiểu
`KanjiPartsFile` (`types.ts`), kiểm bằng `validateKanjiParts` (`src/kanjiParts.ts`):

- `kanji`: mỗi chữ một dòng `{ kanji, parts, hanViet, meaningVi, emoji, on, kun?, explainVi, itemId? }`. Chữ phải thuộc 79
  kanji N5 (`N5_KANJI`), ghép rõ từ 2–3 bộ phận (chữ không ghép rõ như 一, 二 thì không đưa vào). `hanViet` in hoa một âm
  như thẻ; `on` bằng カタカナ, `kun` bằng ひらがな (bỏ khi chữ ít dùng một mình); `explainVi` là câu dễ nhớ Tomo đọc khi ghép
  xong. `itemId` (khi bộ từ có thẻ viết đúng chữ đó) phải cùng âm Hán Việt với thẻ.
- `names`: tên mọi bộ phận (`hanViet` in hoa + `meaningVi`), Tomo đọc khi bé đặt đúng bộ phận ("Mộc, cây.") và trong câu ghép
  ("Nhân với Mộc thành Hưu.").
- Màn trỏ tới chữ bằng `kanjiSet` (`game: "kanji"`); `validateKanjiLevels` kiểm chữ có trong bảng.
- `status`: `draft` thì người chơi không thấy (trừ bản xem trước) và vùng đã duyệt không được có màn `kanji`; `release` chặn lô có
  màn `kanji` khi bảng còn `draft`. Emoji của bảng chỉ vào danh sách đóng gói (`playerEmoji`) khi đã duyệt: đổi sang `reviewed`
  thì chạy `pnpm twemoji`.
- Lời đọc (đề, câu ghép, On / Kun, câu dễ nhớ, tên bộ phận) vào `pnpm speech-list` qua `kanjiSpeech()`, kể cả khi còn `draft`.

## 9d. Lời thoại (Ai Nói Gì)

`packages/content/data/dialogues/<môn>.json` (phase-2 G6, việc 14.3). Hiện có `en.json` (13 lời thoại, cô Lily) và `ja.json`
(9 lời thoại, ông Haru), **bản nháp do AI soạn** (`status: "draft"`) bằng từ của các vùng đã duyệt (`en-r1`, `en-r2`, `ja-r1`,
`ja-r2`), chờ chủ sản phẩm duyệt; chưa vùng nào dùng. Đảo IT chưa có file (chờ chủ sản phẩm chốt lời thoại IT nói bằng tiếng gì).

```json
{
  "status": "draft",
  "subject": "ja",
  "dialogues": [
    {
      "id": "ja-dlg-tabemasu",
      "regionId": "ja-r2",
      "speaker": "haru",
      "line": "なにを 食べますか。",
      "reading": "なにを たべますか。",
      "lineVi": "Cháu ăn gì?",
      "choices": [
        { "text": "ケーキを 食べます。", "reading": "ケーキを たべます。", "textVi": "Cháu ăn bánh kem.", "emoji": "🍰", "correct": true },
        { "text": "ピアノです。", "textVi": "Là đàn piano.", "emoji": "🎹", "correct": false }
      ]
    }
  ]
}
```

| Trường | Ý nghĩa |
|---|---|
| `status` | `draft` hoặc `reviewed` (thiếu = `reviewed`). File còn `draft` thì người chơi không thấy (trừ bản xem trước `VITE_SHOW_DRAFTS=1`), vùng đã duyệt không được dùng: `validateDialogueLevels` (test, git hook) và `content-sources release` báo lỗi |
| `subject` | Môn của file, trùng tên file |
| `id` | `<môn>-dlg-<slug>`, không trùng |
| `regionId` | Vùng có các từ mà lời thoại dùng. Màn chỉ được dùng lời thoại của vùng mình hoặc vùng trước (chỉ dùng từ đã học) |
| `speaker` | Mã nhân vật trong `DIALOGUE_SPEAKERS` (`packages/content/src/dialogue.ts`) của đúng đảo: `lily` (en), `haru` (ja), `bit` / `byte` (it). Tên và hình tạm (emoji) hiện trên màn |
| `line`, `lineVi` | Lời nhân vật (ngôn ngữ đang học, tối đa 60 ký tự) và dịch tiếng Việt (dòng dịch: tắt tiếng Việt thì không đọc, không hiện) |
| `reading` | Chỉ tiếng Nhật, bắt buộc khi câu có kanji: cả câu bằng かな, giọng máy đọc theo đây. Có ở cả lời nhân vật và câu đáp |
| `choices` | 2–4 câu đáp, đúng một câu `correct: true`. Mỗi câu có `text` (tối đa 60 ký tự), `textVi`, `emoji` (bắt buộc, không trùng trong lời thoại: Mầm chọn bằng hình). Câu sai phải sai rõ (không phải một câu đáp khác cũng hợp) |

Kiểm: `validateDialogueFile` (`packages/content/src/dialogue.ts`, chạy trong `content.test.ts` và git hook). Màn Ai Nói Gì ghi
id lời thoại vào `dialogues`. Bảng duyệt (`review-sheet`) có bảng "lời thoại" riêng: Màn, Trò, Mã, Lời nhân vật (kèm tên),
Cách đọc, Dịch, Hình câu đúng, Câu đáp đúng, Dịch câu đáp, Câu đáp sai. Âm thanh: `pnpm speech-list` gom lời nhân vật, câu
đáp đúng và dòng dịch của mọi file, kể cả file còn `draft` (như file chữ cái, để chủ sản phẩm nghe khi duyệt); lời nhân vật
hiện đọc bằng giọng chung của ngôn ngữ (chưa có giọng riêng cho từng nhân vật).

## 9e. Thực đơn Tiệm Bánh (Tiệm Bánh Ông Haru, phase-2 J2)

`packages/content/data/bakery/ja.json` (P2-Q15 (a)). **Bản hiện tại do AI soạn, `"status": "draft"`, chờ chủ sản phẩm duyệt**:
người chơi không thấy (trừ bản xem trước `VITE_SHOW_DRAFTS=1`), vùng đã duyệt không được có màn Tiệm Bánh và lệnh `release`
chặn lô có màn Tiệm Bánh (`validateBakeryLevels`). Chưa vùng nào có màn `bakery`.

```json
{
  "status": "draft",
  "menu": ["ja-pan", "ja-keeki", "ja-ringo", "ja-ichigo", "ja-mikan", "ja-banana"],
  "counters": ["ja-hitotsu", "ja-futatsu", "ja-mittsu", "…", "ja-kokonotsu"]
}
```

| Trường | Ý nghĩa |
|---|---|
| `status` | Không bắt buộc. `draft` hoặc `reviewed`; thiếu = `reviewed` |
| `menu` | 5–8 món, mỗi món là thẻ có thật của `ja.json`, có emoji, không trùng món, không trùng emoji (người chơi chọn món theo hình). Nên dùng từ đã có ở vùng đã duyệt (bản hiện tại: 6 món của `ja-r1`, `ja-r2`) |
| `counters` | Số đếm đồ vật theo thứ tự 1, 2, 3…: phần tử thứ i phải đọc là ひとつ, ふたつ, みっつ… (`COUNTER_READINGS`), tối đa 10 (とお). Bộ từ chưa có thẻ とお nên hiện tới ここのつ (9) |

Đơn của khách sinh lúc chơi: câu `〜を 〜つ ください。` viết bằng かな (`bakeryLineText`, vd. `パンを みっつ ください。`) và dòng dịch
`Cho tôi ba bánh mì.` (`bakeryLineVi`, số bằng chữ). Mầm 1 món số 1–3, Chồi 1 món 1–5, Cây 2 món 1–10 (`BAKERY_CONFIG`,
`apps/game/src/games/ageConfig.ts`); Cây gọi 2 món bằng hai câu liền nhau để dùng lại âm thanh tạo sẵn của từng câu. Phụ đề ở
2 khách đầu, từ khách 3 chạm giữ để xem.

- Màn `bakery` chỉ đặt ở vùng có số đếm (một màn của vùng có số đếm của thực đơn trong `items` hoặc `newWords`), chỉ đảo
  tiếng Nhật; màn không cần `items` (`LEVEL_CONTENT`).
- Âm thanh: `bakerySpeech` gom lời chào / cảm ơn của Ông Haru (いらっしゃいませ！, ありがとう！) và mọi câu món × số đếm kèm dòng dịch
  (6 × 9 = 54 câu Nhật + 54 dòng dịch); `pnpm speech-list` gom cả file `draft` (như chữ cái) để chủ sản phẩm nghe khi duyệt.
- Kiểm: `validateBakeryFile`, `validateBakeryLevels` (`packages/content/src/bakery.ts`, test `bakery.test.ts`, hook
  pre-commit qua `content.test.ts`). Bảng duyệt có bảng riêng cho loại `tiệm bánh` (Màn, Trò, Món, Emoji, Nghĩa, Số đếm,
  Câu khách mẫu, Dịch) khi vùng draft có màn Tiệm Bánh. Duyệt xong thì đổi `status` sang `reviewed`.

## 9f. Đồ trang trí (Nhà của Tomo)

Spec `.kiro/specs/phase-2/` (design §7.1, P2-Q24…P2-Q27, D-1). File `packages/content/data/decor.json`, nạp ở
`packages/content/src/progress/decor.ts` (`decorFile`), `validateDecor` (`src/validate.ts`) kiểm trong
`src/validate-decor.test.ts` (`pnpm test`, CI).

- `slots`: các ô cố định của phòng, 6–9 ô (P2-Q26). `id` là slug tiếng Anh (`wall-left`), **không đổi** sau khi phát hành
  vì gói tiến độ lưu đồ đang bày theo mã ô (`decor.room`); `nameVi` là tên ô.
- `items`: mỗi vùng ba đồ (D-1), mã `<vùng>-<nguồn>` (`en-r1-region`, `en-r1-boss`, `en-r1-bonus`), **không đổi** sau khi
  phát hành (gói lưu mã đồ thưởng và đồ đang bày). `source`: `region` (xong vùng), `boss` (thắng màn trùm
  `<vùng>-l7`), `bonus` (thưởng nhân đôi). `emoji` là hình tạm (Twemoji, P2-Q27) tới khi có `art` của hoạ sĩ (việc 19.4);
  emoji không trùng giữa các đồ. `slot` là ô bày được đồ đó. `nameVi`: tên ngắn, Tomo sẽ đọc.
- Vùng có đồ phải đủ ba nguồn; ô nào cũng phải có ít nhất một đồ. Hiện có 45 đồ cho 15 vùng `*-r1…r5` (bản nháp chờ chủ
  sản phẩm duyệt). Thêm vùng sau thì thêm ba đồ của vùng đó.
- Emoji của đồ thuộc vùng đã duyệt nằm trong `playerEmoji` (Nhà chỉ hiện đồ của vùng người chơi thấy): duyệt thêm vùng thì
  test `emoji.test.ts` báo thiếu SVG, chạy `pnpm twemoji` (mục 4a). Tên ô và tên đồ (cả vùng còn `draft`, để nghe duyệt) nằm
  trong `pnpm speech-list`.

## 9g. Câu ví dụ thứ hai

`packages/content/data/examples2/<lô>.json` (spec `engagement` Yêu cầu 2.4, design §4): **mỗi lô vùng một file** (chủ sản phẩm
chốt 2026-12-17), tên lô bắt đầu bằng môn (`en-r1.json`, `ja-r1.json`, `it-r1.json`; lô sau là file mới, vd. `en-r2-r5.json`, rồi
thêm một dòng vào `examples2Files` ở `packages/content/src/examples2.ts`). Câu thứ hai của một từ, hiện ở thẻ kiến thức khi từ
đã thuộc (thẻ ôn `ivl` ≥ `MASTERED_IVL` = 30 ngày). **Ba file hiện có do AI soạn, `"status": "draft"`, chờ chủ sản phẩm duyệt**
(bảng duyệt `docs/requirements/engagement-examples2-r1-review.md`): người chơi không thấy (trừ bản xem trước
`VITE_SHOW_DRAFTS=1`). Duyệt xong file nào thì đổi `status` của file đó thành `reviewed`. Không ghi `examples2` vào file bộ từ
(`data/<môn>.json`): `validateDeck` báo lỗi, vì ở đó câu lọt qua mọi cửa duyệt.

```json
{
  "status": "draft",
  "subject": "ja",
  "examples": [{ "itemId": "ja-mizu", "text": "水は つめたいです。", "reading": "みずは つめたいです。", "textVi": "Nước lạnh." }]
}
```

| Trường | Ý nghĩa |
|---|---|
| `status` | `draft` hoặc `reviewed` (thiếu = `reviewed`), riêng cho từng file lô. Từ chỉ có ở vùng còn `draft` thì câu cũng chưa hiện |
| `subject` | Môn của file, trùng đầu tên lô |
| `itemId` | Mã thẻ có trong bộ của môn. Mỗi thẻ chỉ có câu ở **một** file (`validateExamples2Files` báo lỗi khi trùng giữa các lô) |
| `text` | Câu bằng ngôn ngữ đang học (đảo IT: tiếng Anh ngắn), tối đa 60 ký tự, phải dùng từ đang học, khác câu `example`. Tự soạn: không chép đề thi, không lấy câu có bản quyền. Từ chưa có câu `example` vẫn chỉ có câu này, hiện khi đã thuộc |
| `reading` | Chỉ tiếng Nhật, bắt buộc: cả câu bằng かな/カナ (giọng máy đọc theo dòng này). Câu toàn かな thì `reading` trùng `text`, thẻ không lặp dòng cách đọc |
| `textVi` | Dịch tiếng Việt (dòng dịch: tắt tiếng Việt thì không đọc, không hiện) |

Kiểm: `validateExamples2Files` (`packages/content/src/examples2.ts`, chạy trong `content.test.ts` và git hook). Âm thanh:
`pnpm speech-list` gom câu (tiếng Nhật theo `reading`) và dòng dịch của mọi file, kể cả file còn `draft` (để nghe khi duyệt).

## 10. Đối chiếu với nguồn mở (spec `content-sources`)

Công cụ ở `tools/content-sources/` (Node 22 + tsx), chạy tay trên máy nhóm, không chạy lúc chơi, không chạy trong CI.
Nguồn tải về nằm ở `tools/content-sources/.cache/` (không commit); `tools/content-sources/sources.lock.json` (commit) ghi URL,
phiên bản / ngày tải, giấy phép, sha256 từng nguồn.

| Nguồn | Dùng để | Giấy phép |
|---|---|---|
| CEFR-J Wordlist 1.6 (`tools/content-sources/data/cefrj-1.6.csv`, đổi tay một lần từ bảng tính, D-1) | Cấp `cefr` của từ tiếng Anh | Dùng được cả thương mại, ghi nguồn |
| Danh sách JLPT của Jonathan Waller (bản lưu trữ archive.org) | Cấp `jlpt` (ước lượng, không chính thức) | CC BY |
| JMdict, KANJIDIC2 (EDRDG) | Cách đọc, nghĩa tiếng Anh, âm Hán Việt (`vietnam`) | CC BY-SA 4.0 |
| Unihan `kVietnamese` | Âm Hán Việt (kiểm chéo) | Unicode License v3 |
| Unicode `emoji-test.txt` | Phiên bản Unicode của emoji | Unicode License v3 |
| Tatoeba (vie, jpn + liên kết dịch; eng 35 MB, đã tải 2026-12-10) | Câu ví dụ (`pnpm content-sources examples`) | CC BY 2.0 FR / CC0 |
| NGSL 1.2 | Tần suất (tham khảo khi từ không có trong CEFR-J) | CC BY-SA 4.0 |
| Wikipedia "Glossary of computer science" | Thuật ngữ IT có trong glossary | CC BY-SA 4.0 |
| Chương trình GDPT 2018 môn Tin học (`tools/content-sources/data/gdpt-2018-informatics.csv`, chép tay từ PDF) | Thuật ngữ IT theo lớp (đợt 2) | Văn bản quy phạm pháp luật, không được bảo hộ quyền tác giả; không lấy SGK |
| Kho câu đố Lichess (`lichess_db_puzzle.csv.zst`, ≈ 250 MB nén, nhóm `board`) | Câu đố đảo Cờ Vua (`pnpm content-sources lichess-puzzles`) | CC0 |

Chỉ **đối chiếu** với nguồn BY-SA để sửa lỗi; không chép mục từ nguồn BY-SA vào `{en,ja,it}.json` (xem spec, CS-1).

Quy trình khi thêm hoặc sửa từ:

1. `pnpm content-sources fetch check` — tải nhóm nguồn dùng cho đối chiếu (khoảng 22 MB). Bỏ qua file đã có và đúng
   sha256; file trên mạng đổi thì lệnh báo `changed` và thoát mã 1, chạy lại với `--update` để nhận bản mới. Nhóm khác:
   `examples` (Tatoeba), `it`, `frequency`; không ghi nhóm = mọi nguồn.
2. `pnpm content-sources tag-levels` — gắn `cefr` (en) / `jlpt` (ja) khi nguồn ghi **đúng một cấp**. Từ có nhiều cấp
   hoặc không có trong nguồn được giữ nguyên và in ra để chủ sản phẩm chọn. Cần đủ ba trang từ vựng Waller N5, N4, N3.
3. `pnpm content-check` — ghi `docs/content-review/<ngày>.md`: nghĩa lệch nghĩa tiếng Anh của nguồn, cách đọc lệch JMdict,
   Hán Việt lệch KANJIDIC2 / Unihan, từ không có trong nguồn, cấp cần chọn, emoji mới hơn Unicode 12, câu dùng từ chưa dạy.
   Bước 2 và 3 kiểm sha256 file trong cache với `sources.lock.json`, lệch thì dừng (chạy lại bước 1).
   Đây là **danh sách nghi vấn** tính bằng heuristic, không phải danh sách lỗi; công cụ không tự sửa dữ liệu.
4. Chủ sản phẩm duyệt báo cáo (CS-6, D-3): trả lời trong chat hoặc sửa thẳng JSON. Chỉ sửa dữ liệu theo kết quả đã duyệt,
   rồi chạy lại bước 3 và `pnpm --filter @study/content test`.

Mỗi bản phát hành chạy lại `pnpm content-sources fetch check --update` rồi `pnpm content-check` (JMdict / KANJIDIC2 cập nhật
thường xuyên). Thêm nguồn mới: khai báo ở `tools/content-sources/src/sources.ts` (chỉ nguồn dùng được thương mại), viết bộ
đọc ở `src/parse/` kèm file mẫu nhỏ tự viết trong `fixtures/` (test không tải mạng).

### Câu đố cờ vua từ Lichess (spec `chess` việc 10.1)

1. `pnpm content-sources fetch lichess-puzzles` — tải kho câu đố (≈ 250 MB nén; Lichess ra bản mới mỗi tháng nên khi tải lại
   lệnh báo `changed`, chạy với `--update` để nhận bản mới). Hoặc tự tải rồi đưa đường dẫn file (tính từ `tools/content-sources/`).
2. `pnpm content-sources lichess-puzzles [<csv.zst>] [--region chess-r7] [--per-region 40]`
   (`tools/content-sources/src/board/lichess.ts`): đọc file theo luồng bằng `zlib.createZstdDecompress` (Node 22, không giải
   nén ra đĩa), lấy câu `Popularity ≥ 80`, `NbPlays ≥ 500`, 1–4 nước của bé, `Rating` và chủ đề theo vùng (`REGION_THEMES`:
   vùng 1–6 học quân thì mọi nước của bé do quân đó đi; vùng 7 `mateIn1` / `mateIn2`; vùng 8 `castling` / `equality`; vùng 9
   `fork` / `pin` / `skewer`; vùng 10 các chủ đề tàn cuộc). Lấy cả câu Trắng giải và Đen giải (app xoay bàn, CH-Q36). Một câu
   khớp nhiều vùng thì vào vùng đứng trước. Nối câu mới vào `data/board/chess/puzzles.json` (mã `<vùng>-lichess-<PuzzleId>`,
   `explainVi` rỗng, `source` ghi mã câu, `Rating`, chủ đề), không đổi câu có sẵn; `--per-region` là số câu Lichess mỗi vùng
   cần có, tính cả câu đã có, nên chạy lại không thêm trùng. Lệnh sinh lại `credits.json` (nguồn `lichess-puzzles`).
3. Điền `explainVi` (việc 10.2), rồi bảng duyệt có sơ đồ (việc 10.4). Khoảng `Rating`, chủ đề vùng 4 và 8, cách suy `goal` từ
   chủ đề là đề xuất, chờ chủ sản phẩm duyệt cùng bảng duyệt.

### Soạn một tầng (spec `content-sources` đợt 2)

1. `pnpm content-sources build-tiers <môn> <tầng> [--regions N] [--dry-run]` (`tools/content-sources/src/buildTiers.ts`): lấy từ của tầng
   chưa dạy trong đảo, chia vùng ≈ 20 từ, chọn trò từng màn, **nối** vùng `status: 'draft'` vào `regions/<môn>/<tầng>.json`
   (vùng đã có, duyệt hay chưa, giữ nguyên) và thêm thẻ trống (`emoji`, `meaningVi` rỗng) vào `<môn>.json` cho từ chưa có.
   Từ đã có giữ id và nội dung (chỉ thêm `cefr` / `jlpt` / `itLevel` nếu thiếu). `--regions N` dựng N vùng mỗi lô. Lệnh in
   việc còn phải soạn (thẻ, câu Xếp Câu, mê cung, tên vùng, từ chưa có nhóm chủ đề).
   - **Tiếng Anh:** mục CEFR-J của cấp tầng, mỗi chữ một thẻ (từ loại theo thẻ đã có hoặc mục đầu có từ loại thuộc `PARTS_OF_SPEECH`, CS-18; từ chỉ có
     từ loại ngữ pháp như `be-verb`, `modal auxiliary` thì thẻ không có `pos`); gom theo nhóm chủ đề
     CEFR-J (thứ tự `TOPIC_ORDER`), mục không có nhóm lấy nhóm AI gắn ở `tools/content-sources/data/topics/en-<tầng>.csv`
     (`key,topic`, CS-Q11); hạn định từ, đại từ, giới từ, liên từ không có nhóm là **từ chức năng**: rải ≈ 4 từ mỗi vùng
     (để câu Xếp Câu dùng được). Trong vùng xếp từ dễ trước theo hạng NGSL (khi đã tải `ngsl`).
   - **Tiếng Nhật:** danh sách Waller của cấp; viết kanji chỉ khi mọi chữ kanji thuộc kanji của cấp (79 kanji N5, CS-Q13), còn lại
     viết かな; `reading` lấy từ cột かな của Waller (CC BY, CS-Q16), `hanViet` AI soạn. Gom theo nhóm chủ đề AI gắn ở
     `data/topics/ja-<tầng>.csv` (khoá là chữ かな, CS-Q12); từ chưa có nhóm xếp cuối.
   - **Nhóm `skip`** (cả en và ja, `SKIP_TOPIC`): từ gắn nhóm này không vào tầng — trùng thẻ đã có (たべる / 食べます), dạng
     khác của một từ (ゆく / 行く) hoặc chờ chủ sản phẩm xem có hợp trẻ em không. Xoá dòng thì từ lại vào tầng ở lần dựng sau.
   - **IT:** thuật ngữ chương trình GDPT theo lớp của tầng (`kids` = lớp 3–5, CS-Q14) + từ MVP hợp tầng (`IT_KIDS_EXTRA`), gom
     theo mạch nội dung (A, B, …).
   - **Trò:** 4 màn dạy lấy 4 trong 5 trò từ vựng (`match`, `listen`, `memory`, `star`, `rain`), xoay điểm bắt đầu theo số
     vùng, màn đầu khác màn cuối vùng trước; chỗ ôn: en Xếp Câu + Viết Lại Từ; ja Vẽ Kana (màn 2, 5 chữ chưa dùng, tới khi hết
     chữ có nét) + Xếp Câu hoặc Viết Lại Từ; it mê cung (màn 3, mê cung chưa dùng, hết thì để trống và báo cần soạn) + Viết Lại
     Từ hoặc trò từ vựng còn lại. Màn dạy bù từ ôn (từ đã dạy gần nhất) cho đủ 6 / 8 / 10 từ như vùng MVP.
   - **Trò mới (P2-Q23, phase-2 việc 14.8):** mỗi vùng `draft` nhận **tối đa 1 trò mới** thay một trò từ vựng ở màn dạy (màn
     có từ mới), cả vùng mới dựng lẫn vùng `draft` đã có trong file tầng. Danh sách theo môn ở `NEW_GAMES` (hiện `truefalse`
     cho cả ba đảo); `newGamesFor` chỉ giữ trò hợp môn (`gameAllowed`) và chỉ cần `items` của màn (không có dòng trong
     `LEVEL_CONTENT`), nên trò cần nội dung riêng (`blank` cần câu, `dialog`, `story`…) chưa vào được; `binary` cũng không (có
     dòng `() => true` trong bảng đó). Xoay: vùng số `order`
     nhận trò thứ `order % số trò`, màn dạy bị thay xoay theo `order`; không đặt vào màn đầu khi trùng màn cuối vùng trước.
     Chỉ đổi `game` của màn: mã màn, `items`, `newWords` giữ nguyên. Vùng `reviewed` và vùng có mã màn trong
     `released-level-ids.json` không đổi byte nào (test chạy trên dữ liệu thật ở `buildTiers.test.ts`); vùng đã có trò mới
     không nhận thêm, nên chạy lại không đổi gì. Lệnh in từng màn đổi (`~ en-r3-l4: listen → truefalse`); `--dry-run` chỉ in,
     không ghi file — dùng trước khi chạy lên vùng đang trong lô duyệt.
2. `pnpm content-sources examples <en|ja>` (`src/examples.ts`): chọn câu Tatoeba cho thẻ của vùng `draft` còn trống ví dụ
   (CS-Q15): câu chứa từ, en ≤ 8 từ mà mọi chữ là từ của tầng, ja ≤ 15 ký tự mà mọi kanji thuộc kanji của tầng và katakana là từ
   của tầng, có người viết, có **bản dịch tiếng Việt trực tiếp** trên Tatoeba, không có chữ trong danh sách `UNSAFE` (câu cộng
   đồng viết, có câu người lớn). Ghi `example` / `exampleVi` / `exampleSource`, `data/examples/<môn>.json` (cả người viết bản
   dịch Việt) và sinh lại `data/credits.json` (màn "Nguồn dữ liệu"). Không đè ví dụ đã có. Người soạn **đọc từng câu**: câu
   không hợp trẻ em hoặc bản dịch lệch thì thay bằng câu tự viết (bỏ `exampleSource`) rồi chạy lại lệnh để dọn ghi công.
   Tiếng Anh dùng nguồn `tatoeba-eng` (`eng_sentences_detailed`, 35 MB nén). Tầng A1 giữ câu tự viết (CS-30): lệnh chỉ điền
   thẻ còn trống ví dụ.
3. AI soạn phần còn lại (D-4): `emoji` (≤ Unicode 12), `meaningVi`, ví dụ khi không có câu Tatoeba, `explainVi` (chỉ chữ tiếng
   Việt, không chèn chữ かな vì giọng Việt đọc), `hanViet`, tên vùng, ≈ 10 câu Xếp Câu mỗi vùng, mê cung mới. Rồi
   `pnpm --filter @study/content test` và `pnpm content-check`.
4. Chủ sản phẩm duyệt theo lô vài vùng mỗi đảo (phase-2 P2-Q22, thay cách "duyệt cả tầng một lần" của D-3); vùng được duyệt đổi `status: 'reviewed'` và nối mã màn vào cuối
   `released-level-ids.json`. Bảng duyệt: `pnpm content-sources review-sheet [en|ja|it]` (`src/reviewSheet.ts`) ghi
   `docs/content-review/draft-<môn>.md` (đọc trên GitHub) và `.csv` (mở bằng Google Sheets / Excel): mỗi vùng draft liệt kê
   thẻ mới ở màn dạy nó lần đầu, câu Xếp Câu ở màn dùng lần đầu, kana, mê cung, trò của màn, kèm cột Duyệt / Ghi chú. Chạy lại
   sau mỗi lần sửa nội dung để bảng khớp dữ liệu. Bản Markdown có một bảng cho mỗi nhóm loại nội dung (`REVIEW_TABLES`:
   bảng thẻ; bảng câu / kana / mê cung), mỗi bảng có cột riêng; loại nội dung của trò mới (phase-2 P2-B) thêm bảng hoặc vào
   bảng có sẵn.
   - **Duyệt theo lô** (phase-2 P2-Q22):
     `pnpm content-sources review-sheet en --regions 3-5` chỉ ghi các vùng của lô vào `draft-<môn>.md` / `.csv` (ghi đè bảng
     cũ cùng tên: chép ghi chú đã gõ ra trước). Sau `--regions` là **một** đối số (`3`, `3-5`, `3,4`); đặt trước hay sau tên
     môn đều được; nhiều môn thì lọc cùng số vùng ở mỗi môn. Một môn không có hoặc không còn `draft` ở vùng nào của lô thì
     lệnh báo lỗi, mã 1, không ghi bảng nào. Tiêu đề bảng và câu lệnh ghi trong bảng có thêm số vùng của lô (vd. `— vùng 3-5`).
   - **Phát hành lô** sau khi chủ sản phẩm duyệt xong bảng của lô: `pnpm content-sources release <môn> <vùng ...>` (vd.
     `release en 3-5`, `src/release.ts`). Lệnh đổi `status: 'reviewed'` cho các vùng đó và nối mã màn (theo thứ tự vùng, thứ tự
     màn) vào cuối `data/released-level-ids.json`. Lệnh **không đọc bảng duyệt**: chỉ chạy khi chủ sản phẩm đã ghi "ok" hết
     các dòng của lô. Trước khi ghi, lệnh kiểm: vùng có và còn `draft`; không còn vùng `draft` nào đứng trước vùng cuối của lô
     (phát hành theo thứ tự); mã màn chưa có trong `released-level-ids.json`; nội dung của lô hợp lệ (`validateRegions`,
     `validateRegionShape`, từng thẻ và câu dùng trong lô; lời thoại, bảng ghép kanji, thực đơn Tiệm Bánh, hình máy và đoạn code
     không còn `draft`; màn Gửi Thư Qua Mạng và màn Truyện: `validateNetworkLevels`, `validateStoryLevels`, cùng
     `validateNetworkFile` / `validateStoryFile` cho bản đồ và truyện mà lô dùng, đọc `data/networks/it.json`,
     `data/stories/en.json`). Có lỗi thì in `! …`, mã 1 và **không ghi file nào**; lỗi ở vùng ngoài lô (và ở bản đồ / truyện lô
     không dùng) không chặn. Kiểm này chưa gồm luật "câu chỉ dùng từ đã dạy" của Xếp Câu (chỉ có ở test của `@study/content`);
     với truyện thì có (`validateStoryFile`). Ghi xong thì
     chạy `pnpm twemoji` (mục 4a), `pnpm --filter @study/content test` (`released.test.ts`), `pnpm content-check`, rồi âm thanh
     vùng mới (`pnpm speech-list`, mục 4). Lệnh không lùi được: lỡ phát hành nhầm thì sửa tay bằng git trước khi
     commit (mã màn đã ra bản phát hành thì không được xoá).
   - **Gói nội dung tải về** (engagement design §8.5, chỉ sau khi đã `release`): lô vùng đã phát hành tới người chơi không cần
     cập nhật app. Ba bước, chạy trên máy của chủ sản phẩm:
     1. `pnpm content-sources pack <môn> <vùng ...> --id <mã đợt>` (vd. `pack en 3-5 --id 2027-01-en`, `src/pack.ts`,
        `src/packCli.ts`). Chỉ nhận vùng đã `reviewed` có đủ mã màn trong `released-level-ids.json`; kiểm nội dung như
        `release`; chép vùng, từ mới (từ chưa dùng ở vùng nào phát hành trước lô), câu, mã màn và âm thanh của **mọi giọng
        `enabled`** trong `tools/tts/voices.json` (đọc `apps/game/public/audio/manifest.json`, hoặc `--audio <thư mục>`; thiếu
        một đoạn của một giọng thì lỗi). Lô quá 100 MB thì tự chia theo vùng liền nhau thành `<mã đợt>-1`, `-2`… (gói sau cần
        gói trước; một vùng riêng đã quá 100 MB thì lỗi). Ghi `dist-packs/<mã gói>/` ở gốc repo (không commit) và nối
        `packages/content/data/packs.json` (commit file này; test kiểm mã gói không trùng, `seq` tăng, mã màn liên tục). Có
        lỗi thì không ghi gì.
     2. `PACK_SIGNING_KEY=<tệp khoá riêng> pnpm content-sources pack-sign <mã gói>` cho từng gói: ghi `keyId`, kiểm tệp khớp
        `pack.json`, ký → `pack.json.sig`.
     3. `PACK_SIGNING_KEY=<tệp khoá riêng> pnpm content-sources catalog-sign`: dựng và ký `dist-packs/catalog.json` từ
        `packs.json` (gói đang phát, `revoked`, `retiredKeys`).

     Giọng bật thêm sau khi gói đã phát: `pnpm content-sources pack-voice <giọng> --id <mã đợt> [--subject <môn>]` (gói chỉ có
     âm thanh giọng đó cho các gói đã phát của môn; môn mặc định theo ngôn ngữ giọng, giọng tiếng Việt phải ghi `--subject`),
     rồi ký như trên. Tạo khoá (`pack-keygen`), giữ khoá, thu hồi gói và chép `dist-packs/` lên máy ảo: `docs/deploy.md`.

#### Chơi thử vùng `draft` trước khi duyệt (bản xem trước)

Để duyệt bằng cách chơi thật, chạy game với cờ build `VITE_SHOW_DRAFTS=1` (chỉ cho máy dev / bản xem thử, không phải bản
phát hành):

- Chạy dev: `VITE_SHOW_DRAFTS=1 pnpm dev` (PowerShell: `$env:VITE_SHOW_DRAFTS='1'; pnpm dev`), hoặc ghi
  `VITE_SHOW_DRAFTS=1` vào `apps/game/.env.local` (không commit). Bản xem thử đã build:
  `VITE_SHOW_DRAFTS=1 pnpm --filter @study/game build` (cờ bật thì luôn build ra `apps/game/dist-drafts`, không ghi đè
  `dist` của bản phát hành) rồi `pnpm --filter @study/game exec vite preview --outDir dist-drafts --port 4176` (cổng riêng,
  để service worker của bản xem trước không phục vụ nhầm cho `pnpm preview` ở cổng 4173).
- Tài khoản dùng chung với bản thường cùng địa chỉ: đăng xuất ở bản xem trước là đăng xuất cả bản thường, **xoá tài khoản ở
  bản xem trước là xoá tài khoản thật**. Đăng nhập ở bản xem trước vẫn hiện đã đăng nhập nhưng không đồng bộ gì.
- Bản đồ hiện cả vùng `draft` sau vùng đã duyệt (theo `order`), tên vùng có nhãn **"Bản nháp"**; **mọi màn của vùng `draft`
  mở sẵn** để mở thẳng màn bất kỳ; màn trò của vùng `draft` có dải "Bản nháp" ở trên, nên ảnh chụp không lẫn với nội dung đã
  phát hành. Nhiệm vụ hôm nay, Chơi tự do, bộ từ và màn Nguồn dữ liệu cũng tính cả vùng `draft` (`showDraftRegions`,
  `packages/content/src/regions.ts`).
- Tiến độ chơi thử nằm ở **kho riêng** (IndexedDB `tomo-draft-preview`, kênh / khoá giữa các tab có đuôi `-draft-preview`,
  `apps/game/src/preview/draftPreview.ts`), không đọc / xoá khoá cũ trong `localStorage` của kho thật, và **không đồng bộ lên
  tài khoản** (`account/sync.ts`): tiến độ thật trên máy và trên máy chủ không bị đụng. Chơi lại từ đầu: chỉ xoá DB
  `tomo-draft-preview` (DevTools → Application → IndexedDB), không xoá cả dữ liệu trang (mất luôn kho thật cùng origin).
- Không bật cờ thì như cũ (vùng `draft` ẩn): hằng `__SHOW_DRAFTS__` thay lúc build nên bản thường không có mã / chữ của bản
  xem trước. Bản cửa hàng (mode `capacitor`, `STORE_BUILD=true`) bật cờ thì build lỗi (`src/preview/buildFlags.ts`).
- E2E: `e2e/draft-preview.spec.ts` chạy trên bản build có cờ ở cổng 4176 (`playwright.config.ts`).
