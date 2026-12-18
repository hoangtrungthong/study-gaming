# Tài liệu yêu cầu — Bảng chữ cái tiếng Anh và nhóm tuổi Hạt (alphabet)

> Viết ngày 2026-12-10. Chưa code. Chủ sản phẩm chốt AB-1…AB-5 ngày 2026-12-10 (mục "Quyết định đã thống nhất").
> AB-Q1…AB-Q15 chốt cùng ngày: mọi câu chọn phương án (a) (bảng dưới mục "Quyết định đã thống nhất").
> **Sửa 2026-12-18 (spec `chess` CH-Q10):** AB-2 đổi thành "Hạt có góc chữ cái **và góc cờ** (cờ vua + cờ tướng), vẫn không
> bản đồ". Phần chữ cái của spec này không đổi; trang của Hạt và góc cờ ở `.kiro/specs/chess/design.md` §8.

## Giới thiệu

Kịch bản đã đặt chữ cái ở vùng đầu của Đảo Chữ Cái: "1. Bến Cảng ABC | Chữ cái, phát âm, số 1–20 | Mầm"
(`docs/game-design.md:214`), và nhóm Mầm học "Từ đơn, chữ cái, màu, số…" (`docs/game-design.md:66`). Nhưng vùng `en-r1`
hiện chỉ có 6 màn từ vựng, không màn nào dạy chữ cái. Trẻ 3–4 tuổi cũng chưa có nhóm tuổi phù hợp: Mầm bắt đầu từ khoảng
5 tuổi.

Spec này lo:

- **Nhóm tuổi mới "Hạt" 🌰** (khoảng 3–4 tuổi): không chơi bản đồ, chỉ có một góc chữ cái đơn giản, không cần biết đọc,
  không quảng cáo, không đếm giờ (AB-2).
- **Dữ liệu chữ cái A–Z**: tên chữ, từ ví dụ có hình, nét chữ hoa và chữ thường tự soạn (AB-3, AB-4).
- **Ba trò ngắn**: Tô Chữ, Tìm Chữ, Chữ và Hình (AB-3).
- **Màn chữ cái** thêm vào đầu vùng `en-r1`, không đổi mã màn, sao, trạng thái mở của 6 màn từ đang có (AB-5).
- **Gói tiến độ và đồng bộ** chấp nhận nhóm tuổi mới mà máy cũ, máy chủ cũ không hỏng (AB-Q12).

**Ngoài phạm vi:**

| Phần | Thuộc |
|---|---|
| Âm đơn lẻ (/b/) bằng giọng thật | sau, khi có giọng thu thật (AB-4) |
| Chấm phát âm khi bé đọc theo (E2) | câu Q-7 của kịch bản, chưa chốt |
| Số 1–20 của vùng Bến Cảng ABC | đã có ở màn `en-r1-l4` (`one`…`five`); phần còn lại là spec nội dung |
| Chữ cái tiếng Nhật (kana đã có Vẽ Kana), chữ cái cho đảo IT | không thuộc AB-1 |
| Hình Tomo, icon của hoạ sĩ, bản đồ đường đi, token, phông | `ui-redesign` (UI-1…UI-16 áp dụng cho màn mới, xem dưới) |
| Góc phụ huynh (màn số liệu) | spec Góc phụ huynh, giai đoạn 2 |
| Ôn tập lặp lại ngắt quãng cho chữ cái | `review-srs` SR-Q6 đã chốt đơn vị ôn chỉ là từ; chữ cái để spec sau |

## Hiện trạng đã rà trong code (main `ce79908`)

### Nhóm tuổi

- Kiểu `AgeGroup = 'mam' | 'choi' | 'cay'` (`packages/content/src/types.ts:7`). Danh sách nhóm cho màn tạo hồ sơ và Cài
  đặt: `ageOptions` (`apps/game/src/components/ageOptions.ts:12-16`), mỗi nhóm có câu đọc `profileAgeMam/Choi/Cay`
  (`packages/content/src/phrases.ts:81-83`).
- Mười bảng `Record<AgeGroup, …>` phải có đủ khoá, thêm nhóm là lỗi kiểu nếu thiếu: 9 bảng cấu hình trò
  (`apps/game/src/games/ageConfig.ts:23-131`), `WRITE_ROUNDS` (`games/write/WriteGame.ts:17`), `PLAY_LIMIT_MINUTES`
  (`progress/playTime.ts:11`), `DEFAULT_RATE` (`settings.ts:19`), `REVIEW_PART_SIZE` / `REVIEW_DAILY_CAP`
  (`packages/content/src/progress/review.ts:8-10`), `PAIRS` của E2E (`e2e/ads.spec.ts:24`, `e2e/ads-off.spec.ts:10`).
- Hai danh sách nhóm hợp lệ viết tay: `AGE_GROUPS` ở `settings.ts:21` (nhóm lạ → về `choi`, `settings.ts:52`) và ở
  `packages/content/src/progress/migrate.ts:23`.
- Khoảng 20 chỗ so sánh `=== 'mam'` cho hành vi "trẻ nhỏ": đọc tên nút trước khi chuyển (`HomeView.vue:54`,
  `ProfileFormView.vue:58`, `ProfilePickerView.vue:37,57`, `AccountView.vue:68`, `MissionCard.vue:98,150`), bàn phím ảo
  và chữ to (`RainView.vue:42,50,86`, `StarView.vue:52`), bản đồ đọc nhiều hơn (`IslandView.vue:47`), quà Đèn Pin mỗi
  ngày (`packages/content/src/progress/record.ts:163`), lượt ôn 1 phần (`review.ts:123`), cổng phụ huynh khi hết giờ
  (`playTime.ts:22`), không quảng cáo (`apps/game/src/ads/rules.ts:122`).
- Danh sách dương (liệt kê nhóm được phép) — nhóm mới **tự bị loại**: quảng cáo `PLACEMENTS.ages`
  (`ads/rules.ts:39-41`, kiểm ở `rules.ts:135-136`); **cổng phụ huynh trước khi đăng nhập** chỉ cho `mam || choi`
  (`views/AccountView.vue:34-37`). Chỗ sau là lỗ hổng nếu thêm Hạt mà không sửa.
- Danh sách "khác Cây": cổng trước khi mua bỏ quảng cáo `ageGroup !== 'cay'` (`billing/BuyAdFree.vue:22`), xin đồng ý
  quảng cáo chỉ cho Cây (`ads/adService.ts:131`), cờ trẻ em cho mọi nhóm trừ Cây (`ads/rules.ts:49-51`): Hạt tự đúng.
- Đổi nhóm tuổi ở Cài đặt luôn qua cổng phụ huynh (`views/SettingsView.vue:60-75`, CC-27); tạo hồ sơ chọn Cây qua cổng
  (`ProfileFormView.vue:76-96`, CK-4). Không hỏi năm sinh (mvp-ads CK-2).

### Gói tiến độ, máy chủ, đồng bộ

- Nhóm tuổi nằm trong `profile.ageGroup` của gói (`packages/content/src/progress/types.ts:26-29`), gói `PROGRESS_SCHEMA
  = 2` (`types.ts:9`).
- `readProfile` trả `undefined` khi nhóm tuổi lạ (`migrate.ts:131-138`) → cả gói thành `'invalid'` (`migrate.ts:153`).
  Gói `schema` lớn hơn bản app thì `'newer'` (`migrate.ts:150`).
- **Máy chủ không có DTO nhóm tuổi**: chỉ kiểm vỏ gói bằng zod, từng gói qua `migrateProgress` của `@study/content`
  (`apps/server/src/sync/sync.service.ts:39-44, 62-69`). Gói `'invalid'` bị bỏ, chỉ ghi log "Gói không đọc được"
  (`sync.service.ts:67-68`). Bảng `progress_docs` lưu nguyên jsonb + cột `schema`
  (`apps/server/src/db/schema.ts:103-119`). Không có bảng hay cột nhóm tuổi nào khác; `apps/admin` không đọc nhóm tuổi.
- Máy game nhận gói từ máy chủ: `'invalid'` bị bỏ im lặng, `'newer'` báo "Cập nhật game để đồng bộ"
  (`apps/game/src/progress/store.ts:974-983`, `account/sync.ts:65-69`). Đọc từ SQLite: `'invalid'` chuyển vào bảng hỏng
  (`store.ts:350-352`), `'newer'` chỉ đọc (`repo.ts:290-297`).
- Hệ quả: nếu chỉ thêm `'hat'` mà **không** đổi `schema`, máy cũ (và máy chủ cũ) coi gói Hạt là hỏng và bỏ im lặng. Xem
  AB-Q12.

### Vùng, màn, mở khoá

- Vùng `en-r1` "Bến Cảng ABC" ở `packages/content/data/regions/en/A1.json`, 6 màn `en-r1-l1…l6` (match, listen, memory,
  star, sentence, write). Mã màn đã phát hành ở `data/released-level-ids.json` (chỉ nối thêm vào cuối,
  `docs/content-authoring.md:124-126`); `released.test.ts` đỏ khi một mã biến mất hoặc khi danh sách khác mã màn của
  vùng đã duyệt.
- Kiểm khuôn: mỗi vùng **đúng 6 màn** (`packages/content/src/validate.ts:220, 245-247`), id màn bắt đầu bằng `<vùng>-l`
  (`validate.ts:197`), không trùng trò trong vùng, màn đầu vùng khác trò màn cuối vùng trước (`validate.ts:279-300`).
- Mở khoá (`packages/content/src/progress/unlock.ts`):
  - trong vùng, màn `i` mở khi màn `i − 1` (theo vị trí trên bản đồ) đã xong (`unlock.ts:51-56`);
  - vùng / tầng sau mở theo "màn cổng" là màn cuối của phần trước **được phát hành trước** màn đầu phần sau
    (`gatePassed`, `unlock.ts:70-80`), nên mã mới nối cuối `released-level-ids.json` không thành cổng mới;
  - vùng `done` khi mọi màn đã xong (`unlock.ts:58`).
- Nhiều nơi khác duyệt `region.levels`: nhiệm vụ hôm nay (`progress/mission.ts:48-49, 74`), Chơi tự do và lối vào tạm
  (`regions.ts:211-243`), tổng sao trên trang chủ (`views/HomeView.vue:30-39`), số "Màn n" của thẻ nhiệm vụ
  (`components/MissionCard.vue:78`), danh sách màn trên bản đồ (`views/IslandView.vue:295`).
- Phân tích chèn màn vào đầu `en-r1` (design §5): chèn thẳng vào `region.levels` làm **khoá lại `en-r1-l1`** với người
  chưa xong màn đó, vùng đã `done` thành `open`, vỡ luật 6 màn / khác trò, dời số "Màn n". Cổng sang `en-r2` thì không
  đổi.

### Trò và nét chữ

- Danh sách trò: `GameKind` (`packages/content/src/types.ts:98`), `games` (`apps/game/src/games/registry.ts:22-86`),
  tên đọc `gameNamesVi` (`packages/content/src/speech.ts:102-112`, test giữ khớp hai nơi), trò theo đảo `gameAllowed`
  (`regions.ts:140-145`), kiểm nội dung theo trò (`validate.ts:208-213`).
- Vẽ Kana (J1): luật `KanaTrace` (`apps/game/src/games/kana/KanaTrace.ts`), chấm nét `strokeMatch` khung 109 × 109
  (`kana/strokeMatch.ts:1-62`), màn `KanaView.vue` (vẽ SVG, đọc chữ bằng giọng Nhật `kanaSegment`, hiện romaji,
  `KanaView.vue:88-89, 238-239`). Ngưỡng theo tuổi `KANA_CONFIG` (`ageConfig.ts:121-125`).
- **Chạm một chấm không được tính là nét** (`strokeMatch.ts:44-45`, "Chạm một chấm (không kéo) thì chưa phải nét"): dấu
  chấm của `i`, `j` cần xử lý riêng.
- Dữ liệu nét kana: `data/kana-strokes.json` dạng `{ char, romaji, strokes: [[x, y]…][] }` (`types.ts:154-159`), sinh
  từ SVG KanjiVG bằng `pnpm kana-strokes` (`packages/content/src/kanjivg.ts`, `scripts/build-kana-strokes.ts`), nạp lazy
  (`packages/content/src/kana.ts:13-16`). KanjiVG là CC BY-SA 3.0; nét chữ Latin sẽ tự soạn (AB-3) nên không mang giấy
  phép đó.
- Từ ví dụ của kana: `exampleWord` lấy từ đầu tiên của bộ từ bắt đầu bằng chữ đó (`kana/exampleWord.ts`).

### Giọng đọc

- Câu cố định ở `phrases.ts`; `collectSpeech` gom mọi đoạn cần tạo sẵn âm thanh (`speech.ts:151-185`), đã có từng chữ
  cái thường tiếng Anh cho Đèn Pin của Viết Lại Từ (`termLetters`, `speech.ts:69-75`; test `speech-letters.test.ts`).
- Khoá âm thanh là `lang|text` (`speech.ts:44-46`); `tools/tts/generate.py` đọc đúng `text`, **không có cách đặt chữ
  đọc khác chữ hiện** — một chữ cái đứng riêng có thể bị máy đọc sai (vd. "A" thành mạo từ).
- Giọng tiếng Anh mặc định UK, đổi được sang US (spec `english-accent`): chữ Z đọc "zed" (UK) / "zee" (US).

### Bộ từ tiếng Anh có sẵn cho từ ví dụ

`data/en.json` có 1.028 từ. Từ có hình rõ nằm ở vùng đã duyệt `en-r1` / `en-r2`: apple, bee, cat, dog, egg, fish, leaf,
rabbit, sun, tree… Chữ **không có từ hình rõ ở vùng đã duyệt**: G, H, I, J, K, M, N, O, Q, U, V, W, X, Z (một số có ở
vùng `draft`: house, ice, juice, key, umbrella, vase, zoo). **Không có từ nào bắt đầu bằng X**, và Unicode không có
emoji đàn xylophone. Xem AB-Q8.

### Tra cứu bên ngoài

| Nguồn | Điều liên quan |
|---|---|
| `docs/ui-ux/research-2026-12-10.md:375-376, 394` | Phông Andika (OFL) làm cho người mới học đọc, chữ `a` / `g` một tầng; UI-5 dùng Andika cho chữ tiếng Anh của Mầm |
| `docs/ui-ux/research-2026-12-10.md:208-210` | Duolingo ABC ghép lời đọc từ nhiều đoạn âm thanh, hình sáng cùng lúc với âm |
| [WHO 2019, vận động và màn hình cho trẻ dưới 5 tuổi](https://www.who.int/publications/i/item/9789241550536) | Trẻ 3–4 tuổi: thời gian ngồi xem màn hình không quá 1 giờ mỗi ngày, ít hơn càng tốt |
| `docs/game-design.md:571` (mục 12.1) | App đã khai báo trên Google Play mọi nhóm tuổi, gồm cả "5 tuổi trở xuống": không cần khai báo cửa hàng mới |

## Quyết định đã thống nhất

### Chủ sản phẩm chốt 2026-12-10

| Mã | Chủ đề | Quyết định |
|---|---|---|
| AB-1 | Bảng chữ cái | Tiếng Anh A–Z, đặt ở vùng "Bến Cảng ABC" (`en-r1`) của Đảo Chữ Cái, như kịch bản mục 7.1 |
| AB-2 | Nhóm tuổi Hạt 🌰 | Nhóm mới cho trẻ khoảng 3–4 tuổi. **Không chơi bản đồ**, chỉ có một góc chữ cái đơn giản: không cần biết đọc, không quảng cáo, không giới hạn thời gian. Mầm giữ khoảng 5–8 tuổi. **Sửa UI-11** của `ui-redesign` ("giữ nhóm tuổi"): từ nay có bốn nhóm. *Sửa 2026-12-18 (chess CH-Q10): Hạt có góc chữ cái và góc cờ, vẫn không bản đồ* |
| AB-3 | Ba trò ngắn | Mỗi trò 1–2 phút, chỉ chạm hoặc tô, mọi lời hướng dẫn đều đọc: (1) **Tô Chữ**: tô chữ hoa rồi chữ thường, dùng lại code tô của Vẽ Kana, nét 52 chữ tự soạn (không lấy nguồn ngoài); (2) **Tìm Chữ**: nghe "Find B!", chạm đúng chữ trong 2–3 chữ; (3) **Chữ và Hình**: "A is for apple 🍎", ghép chữ với hình |
| AB-4 | Đọc một chữ | Tên chữ trước, rồi âm qua từ ví dụ: "B… /b/… ball". Âm đơn lẻ đọc bằng giọng máy không đáng tin, nên lúc đầu âm được mang bởi từ ví dụ; âm đơn lẻ chờ giọng thu thật |
| AB-5 | Chỗ đặt | Màn chữ cái **thêm vào đầu** vùng `en-r1`; 6 màn từ đang có giữ nguyên mã màn và tiến độ (không ai mất sao). Hạt vào thẳng các màn chữ cái |

### Chủ sản phẩm chốt AB-Q1…AB-Q15 ngày 2026-12-10 ("theo đề xuất hết": mọi câu chọn (a))

| Mã | Chủ đề | Quyết định |
|---|---|---|
| AB-Q1 | Góc chữ cái | Tomo + một nút "Chơi" lớn mở màn chữ cái tiếp theo; dải 26 chữ, chữ đã học sáng màu, chạm thì đọc "B… ball"; bánh răng nhỏ, nút đổi hồ sơ |
| AB-Q2 | Cỡ màn | Nhóm 2 chữ × 3 màn (Tô Chữ → Tìm Chữ → Chữ và Hình), 13 nhóm = 39 màn; Tìm Chữ 2 lựa chọn ở nhóm đầu, 3 từ nhóm 2 |
| AB-Q3 | Thứ tự | A → Z |
| AB-Q4 | Chữ thường | Tô Chữ hoa rồi thường trong màn; Tìm Chữ / Chữ và Hình chữ hoa; sau Z thêm 13 màn Tìm Chữ chữ thường |
| AB-Q5 | Phần thưởng | Có sao màn; không chuỗi ngày, nhiệm vụ, Đèn Pin; sai 2 lần thì Tomo chỉ chữ đúng. Tạm thời (chốt thêm 2026-12-10): khi Hạt còn vào trang chủ thường, nhận quà 1 Đèn Pin / ngày như Mầm, bỏ khi có góc chữ cái |
| AB-Q6 | Lên Mầm | Không tự chuyển, phụ huynh đổi qua cổng; xong hết: "Chơi" chơi lại màn ngẫu nhiên đã xong, khu phụ huynh gợi ý chuyển Mầm |
| AB-Q7 | Ngôn ngữ | "Find B!" rồi dòng dịch tiếng Việt (`translationSegment`), phụ huynh tắt được |
| AB-Q8 | Từ ví dụ | Bảng 26 từ ở AB-Q8 bên dưới, X → fox 🦊 |
| AB-Q9 | Nhóm khác | Mầm thấy nhóm màn chữ cái đầu `en-r1`, không bắt buộc; Chồi / Cây không thấy |
| AB-Q10 | Giờ chơi | Không đồng hồ trong trò; 15 phút / ngày rồi cổng phụ huynh; qua cổng thêm 15 phút (chốt thêm 2026-12-10) |
| AB-Q11 | Kiểu chữ | Chữ in khớp Andika (`a` / `g` một tầng), nét trên xuống, trái sang phải, vẽ tay |
| AB-Q12 | Máy cũ | Chỉ gói hồ sơ Hạt mang `schema: 3` |
| AB-Q13 | Thứ tự với `ui-redesign` | Làm song song; chưa có Cài đặt hai lớp thì Hạt mở Cài đặt qua cổng phụ huynh |
| AB-Q14 | Tốc độ đọc | 0,8× |
| AB-Q15 | Kiểm âm thanh | Giọng máy UK + US; chủ sản phẩm nghe duyệt; chữ đọc sai thì ghi chữ đọc thay (`say`) |

### Ràng buộc từ quyết định trước (áp dụng cho spec này)

1. **UI-1…UI-16 của `ui-redesign`** áp cho mọi màn mới: hướng A "Đảo Giấy Thủ Công" + ✓ / ✗ và nảy (UI-1), Tomo của hoạ
   sĩ (UI-2, UI-3), emoji bài học đóng gói Twemoji (UI-4, UI-15), phông Baloo 2 / Nunito / **Andika cho chữ tiếng Anh**
   (UI-5), vùng chạm theo nhóm (UI-7; Mầm 80 px), trang chủ riêng kiểu Mầm "một nút Chơi lớn cạnh Tomo" (UI-7), Cài đặt
   hai lớp, cổng giữ 2 giây (UI-8), chuỗi ngày trẻ nhỏ chỉ ở khu phụ huynh (UI-9), hiệu ứng CC0 (UI-10), ảnh chụp không
   commit (UI-16). UI-11 được AB-2 sửa. UI-6 (bản đồ đường đi) chỉ liên quan nếu nhóm khác thấy màn chữ cái (AB-Q9).
2. **Nguyên tắc sản phẩm** (`AGENTS.md` mục 2): chơi được khi mất mạng; nghe thay vì đọc; song ngữ (lời Tomo
   `viSegment`, dòng dịch `translationSegment`); không phạt nặng; không gửi dữ liệu trẻ em ra ngoài.
3. **Nội dung**: AI soạn nháp, chủ sản phẩm duyệt (Q-4, mục 12.1); nội dung chưa duyệt không hiện cho người chơi, xem
   trước bằng `VITE_SHOW_DRAFTS=1` (`docs/content-authoring.md` mục 10). Mã màn đã phát hành không đổi, mã mới nối vào
   cuối `released-level-ids.json`.
4. **Quảng cáo**: trẻ nhỏ không có quảng cáo; không bao giờ khi đang chơi (Q-12, mvp-ads). Hạt theo AB-2: không có.
5. **Giọng tiếng Anh**: UK mặc định, US trong Cài đặt, mọi nhóm thấy tuỳ chọn (spec `english-accent`).
6. **Ôn tập**: đơn vị ôn chỉ là từ (`review-srs` SR-Q6); chữ cái không tạo thẻ ôn ở spec này.
7. **Không hỏi năm sinh** (mvp-ads CK-2); đổi nhóm tuổi qua cổng phụ huynh (CC-27).
8. Thêm gói tiến độ trường mới / giá trị mới thì tăng `schema` và thêm bước `migrateProgress` (mvp-progress design
   §5.3); máy chủ phải chạy bản `@study/content` mới **trước** khi app phát hành (như review-srs việc 15).
9. Không thêm thư viện khi chưa hỏi (`AGENTS.md` mục 6).

## Các phương án đã cân nhắc (đã chốt (a) hết, 2026-12-10)

Giữ lại để biết lý do; quyết định là bảng AB-Q ở mục trên.

**AB-Q1. Màn chính của Hạt ("góc chữ cái") trông thế nào.**

- (a) Như trang chủ Mầm của UI-7: Tomo + **một nút "Chơi" lớn** mở màn chữ cái tiếp theo; dưới là dải 26 chữ, chữ đã học
  sáng màu (chạm thì Tomo đọc "B… ball"); nút bánh răng nhỏ ở góc mở Cài đặt lớp bé (UI-8), nút đổi hồ sơ như hiện nay.
- (b) Lưới 26 chữ cái, bé chạm chữ nào thì chơi chữ đó (chọn trò tự động).
- (c) Ba nút lớn theo trò (Tô Chữ / Tìm Chữ / Chữ và Hình), mỗi nút chơi màn tiếp theo của trò đó.
- Lý do đề xuất (a): trẻ 3–4 tuổi chưa chọn được giữa nhiều lựa chọn; UI-7 đã chốt kiểu "một nút Chơi lớn cạnh Tomo" cho
  trẻ nhỏ; AB-5 nói Hạt "vào thẳng các màn chữ cái" (đi theo thứ tự); dải chữ cho bé thấy tiến bộ mà không cần đọc.
- Code: trang chủ hiện có `HomeView.vue` (đảo, nhiệm vụ, chuỗi ngày); màn trong `App.vue` là `AppScreen`
  (`native/backButton.ts:2-3`), chưa có màn nào cho Hạt.

**AB-Q2. Một màn gồm mấy chữ, và Tìm Chữ có mấy lựa chọn.**

- (a) Nhóm **2 chữ mới**, mỗi nhóm 3 màn (Tô Chữ → Tìm Chữ → Chữ và Hình), 13 nhóm = **39 màn**. Tìm Chữ: 2 lựa chọn ở
  nhóm đầu, 3 lựa chọn từ nhóm 2 (chữ nhiễu lấy từ chữ đã học).
- (b) Nhóm 3 chữ (9 nhóm, nhóm cuối 2 chữ), 27 màn; Tìm Chữ luôn 3 lựa chọn.
- (c) Nhóm 1 chữ, 78 màn; Tìm Chữ 2 lựa chọn (1 chữ mới + 1 chữ cũ).
- Lý do đề xuất (a): AB-3 cần 2–3 lựa chọn nên một nhóm cần ít nhất 2 chữ; 2 chữ × tô hoa + thường = 4 hình tô, vừa
  1–2 phút; (c) quá nhiều màn, (b) Tô Chữ 6 hình dễ quá 2 phút.
- Code: mỗi `Level` là một trò với một tập nội dung (`types.ts:116-132`), nên "một nhóm 3 trò" là 3 màn.

**AB-Q3. Thứ tự dạy chữ.**

- (a) A → Z theo bảng chữ cái.
- (b) Theo thứ tự phonics thường dùng (s, a, t, i, p, n…).
- (c) Theo độ dễ của nét (chữ nét thẳng L, I, T, E, F, H trước, chữ cong sau).
- Lý do đề xuất (a): khớp bài hát ABC và điều phụ huynh mong đợi; (b) hợp khi dạy âm đơn lẻ, mà AB-4 đã để âm đơn lẻ
  sau.

**AB-Q4. Chữ thường xuất hiện lúc nào** (AB-3 đã chốt Tô Chữ tô hoa rồi thường).

- (a) Tô Chữ: hoa rồi thường ngay trong màn (AB-3). Tìm Chữ và Chữ và Hình chỉ dùng chữ hoa ở lượt đầu qua 26 chữ; xong
  26 chữ thì có thêm lượt Tìm Chữ chữ thường (thêm 13 màn sau màn chữ Z).
- (b) Cả ba trò hiện cặp "Bb" ngay từ đầu; Tìm Chữ hỏi lẫn hoa và thường.
- (c) Tìm Chữ và Chữ và Hình hiện cặp "Bb", chỉ hỏi chữ hoa.
- Lý do đề xuất (a): chữ hoa dễ phân biệt hơn với trẻ nhỏ (b / d / p / q chỉ gây nhầm ở chữ thường); vẫn đúng AB-3 cho
  Tô Chữ.

**AB-Q5. Hạt có sao, chuỗi ngày, nhiệm vụ, Đèn Pin không.**

- (a) **Có sao màn** (hiện thành nhãn dán, mở màn tiếp như mọi màn); **không** chuỗi ngày, **không** nhiệm vụ hôm nay,
  **không** kho Đèn Pin (sai 2 lần thì Tomo tự chỉ chữ đúng, không trừ gì, không hạ sao quá 2).
- (b) Như Mầm: sao, chuỗi ngày (ở khu phụ huynh, UI-9), nhiệm vụ, Đèn Pin, quà 1 Đèn Pin / ngày.
- (c) Không sao, không gì: chỉ chơi.
- Lý do đề xuất (a): sao cần để mở màn tiếp theo thứ tự (AB-5) và cho bé thấy khen; nhiệm vụ hôm nay lấy màn trên bản đồ
  (`mission.ts:63-94`) mà Hạt không có bản đồ; bé 3–4 tuổi chưa hiểu kho vật phẩm. Ngày học vẫn được ghi trong gói
  (`record.ts:161`) cho phụ huynh xem sau, chỉ không hiện cho bé.

**AB-Q6. Hạt chuyển sang Mầm thế nào, và xong 39 màn thì sao.**

- (a) **Không tự chuyển**: phụ huynh đổi ở Cài đặt qua cổng như hiện nay (CC-27). Xong hết màn chữ cái: nút "Chơi" chơi
  lại một màn ngẫu nhiên trong các màn đã xong; khu phụ huynh hiện gợi ý "Bé đã học xong bảng chữ cái, có thể chuyển
  sang Mầm".
- (b) Tự chuyển sang Mầm khi xong hết màn chữ cái (có báo phụ huynh).
- (c) Tự chuyển theo tuổi.
- Lý do đề xuất (a): nhóm tuổi quyết định giới hạn giờ chơi nên chỉ người lớn đổi (CC-27); (c) cần năm sinh, CK-2 đã
  chốt không hỏi. Sao màn chữ cái giữ trong gói, nên sang Mầm vẫn thấy (nếu AB-Q9 cho Mầm thấy).

**AB-Q7. Lời Tomo nói với Hạt bằng tiếng gì.**

- (a) Câu tiếng Anh ngắn rồi tiếng Việt: "Find B! … Tìm chữ B nào!"; phần tiếng Việt là dòng dịch
  (`translationSegment`), phụ huynh tắt được khi bé đã quen.
- (b) Chỉ tiếng Anh như ví dụ của AB-3 ("Find B!").
- (c) Lời hướng dẫn tiếng Việt (`viSegment`, luôn đọc), chữ và từ ví dụ tiếng Anh: "Tìm chữ… B!".
- Lý do đề xuất (a): giữ câu "Find B!" của AB-3 mà bé Việt 3 tuổi vẫn hiểu; đúng nguyên tắc song ngữ (`AGENTS.md` mục
  2.3); câu tiếng Anh ngắn lặp lại nhiều lần là cách bé học lệnh đơn giản.

**AB-Q8. Từ ví dụ cho từng chữ.**

- (a) Bảng đề xuất dưới: dùng từ có sẵn trong `en.json` khi có hình emoji rõ, thêm từ mới khi thiếu; X dùng **fox** 🦊
  (X ở cuối từ). Chữ cái và từ ví dụ lưu trong file chữ cái riêng, không thêm vào bộ từ (design §4).
- (b) Như (a) nhưng chỉ dùng từ đã có trong bộ từ, chữ thiếu thì để trống hình.
- (c) Chủ sản phẩm tự đưa bảng 26 từ.
- Lý do đề xuất (a): mọi chữ có hình; từ đã học ở `en-r1` / `en-r2` (apple, cat, dog…) giúp bé gặp lại khi lên Mầm;
  Unicode không có emoji xylophone (cách thường gặp "X is for xylophone").

| Chữ | Từ | Chữ | Từ | Chữ | Từ | Chữ | Từ |
|---|---|---|---|---|---|---|---|
| A | apple 🍎 (có) | H | house 🏠 (có, vùng draft) | O | octopus 🐙 (mới) | V | van 🚐 (mới) |
| B | ball ⚽ (mới, ví dụ AB-4) | I | ice 🧊 (có, draft) | P | pig 🐷 (mới) | W | whale 🐳 (mới) |
| C | cat 🐱 (có) | J | juice 🧃 (có, draft) | Q | queen 👸 (mới) | X | fox 🦊 (mới) |
| D | dog 🐶 (có) | K | key 🔑 (có, draft) | R | rabbit 🐰 (có) | Y | yo-yo 🪀 (mới) |
| E | egg 🥚 (có) | L | leaf 🍁 (có) | S | sun ☀️ (có) | Z | zebra 🦓 (mới) |
| F | fish 🐟 (có) | M | moon 🌙 (mới) | T | tree 🌳 (có) | | |
| G | goat 🐐 (mới) | N | nose 👃 (mới) | U | umbrella ☂️ (có, draft) | | |

  Ghi chú: "ice" mang âm /aɪ/ (giống tên chữ I), không phải /ɪ/; nếu muốn âm ngắn có thể đổi "insect 🐛". Emoji đều trong
  bộ ≤ Unicode 12 như CS-19.

**AB-Q9. Mầm / Chồi / Cây có thấy màn chữ cái trên bản đồ không, có phải chơi trước `en-r1-l1` không.**

- (a) **Mầm thấy** nhóm màn chữ cái ở đầu `en-r1`, **không bắt buộc**: `en-r1-l1` vẫn mở như cũ; Mầm chưa chơi màn từ
  nào thì "Chơi tiếp" vào màn chữ cái, đã chơi màn từ thì "Chơi tiếp" vẫn trỏ màn từ. Chồi và Cây không thấy. Sao màn
  chữ cái tính vào tổng sao đảo chỉ với nhóm thấy chúng.
- (b) Mọi nhóm thấy, không bắt buộc.
- (c) Chỉ Hạt thấy (bản đồ của Mầm / Chồi / Cây như cũ).
- Lý do đề xuất (a): AB-5 đặt màn ở đầu `en-r1` (kịch bản ghi vùng này "Mục tiêu: Mầm"); không bắt buộc để không khoá
  lại màn đã mở (AB-5); Chồi / Cây đã biết chữ cái, thấy 39 màn trẻ con ở đầu đảo là thừa.
- Code: "Chơi tiếp" lấy màn mở đầu tiên theo thứ tự bản đồ (`unlock.ts:138-145`); chèn màn chữ cái vào cùng chuỗi sẽ làm
  người đã chơi `en-r1-l1…l3` bị đưa về màn chữ cái (design §5).

**AB-Q10. "Không giới hạn thời gian" của AB-2 nghĩa là gì.**

- (a) Không đếm giờ **trong trò** (không đồng hồ, không hết giờ thua), nhưng **có giới hạn mỗi ngày** như Mầm: mặc định
  **15 phút**, hết thì cổng phụ huynh (như `playTime.ts:19-23`), phụ huynh mở thêm được.
- (b) Như (a) với mặc định 20 phút như Mầm (`playTime.ts:11`).
- (c) Không giới hạn mỗi ngày.
- Lý do đề xuất (a): ba trò của AB-3 vốn không có đồng hồ; WHO khuyên trẻ 3–4 tuổi xem màn hình không quá 1 giờ / ngày,
  ít hơn càng tốt; Mầm 5–8 tuổi đã là 20 phút.

**AB-Q11. Kiểu chữ và thứ tự nét để tô.**

- (a) Chữ in đứng khớp hình chữ của phông **Andika** (UI-5: `a` / `g` một tầng), để chữ bé tô giống chữ bé thấy ở trò
  khác; thứ tự nét "trên xuống, trái sang phải", nét liền khi có thể (vd. `b` một nét). Nét do người dự án vẽ tay (không
  chép đường viền phông).
- (b) Chữ in "que và vòng" (ball-and-stick), `a` hai tầng như sách in.
- (c) Chữ viết nối (cursive).
- Lý do đề xuất (a): một hình chữ duy nhất trong app; Andika được làm cho người mới học đọc; không có chuẩn thứ tự nét
  Latin chung toàn cầu nên chọn quy tắc đơn giản, ghi lại trong `docs/content-authoring.md`.

**AB-Q12. Máy chưa cập nhật app khi tài khoản có hồ sơ Hạt.**

- (a) **Chỉ gói của hồ sơ Hạt mang `schema: 3`**; hồ sơ nhóm khác vẫn `schema: 2`. Máy cũ: hồ sơ Hạt không hiện và báo
  "Cập nhật game để đồng bộ", các hồ sơ khác đồng bộ bình thường.
- (b) Mọi gói lên `schema: 3` (như review-srs): máy cũ thấy mọi hồ sơ chỉ đọc tới khi cập nhật.
- (c) Không tăng `schema`: máy cũ bỏ hồ sơ Hạt im lặng (`'invalid'`), không báo gì.
- Lý do đề xuất (a): báo đúng cho người dùng mà không làm phiền gia đình không có hồ sơ Hạt; (c) mất hồ sơ "im lặng" là
  điều mvp-progress Yêu cầu 9.5 tránh. Code: `migrate.ts:150, 153`, `store.ts:974-983`.

**AB-Q13. Thứ tự làm so với `ui-redesign`.**

- (a) Làm song song: spec này dùng token / phông / Cài đặt hai lớp nếu `ui-redesign` đã xong bước đó; chưa xong thì Hạt
  mở Cài đặt **cả màn qua cổng phụ huynh** (tạm), Tomo dùng hình hiện có, nâng lên khi `ui-redesign` xong.
- (b) Chờ `ui-redesign` xong bước 2 (token, phông Andika) và bước 6 (Cài đặt hai lớp) rồi mới làm màn Hạt; phần dữ liệu,
  nhóm tuổi, nét chữ làm trước.
- (c) Chờ cả `ui-redesign` xong.
- Lý do đề xuất (a): bước 9 của `ui-redesign` chờ thuê hoạ sĩ (`.kiro/specs/ui-redesign/tasks.md`), không nên chặn chữ
  cái; cổng tạm an toàn hơn để bé 3 tuổi vào Cài đặt đầy chữ.

**AB-Q14. Tốc độ đọc mặc định của Hạt.**

- (a) 0,8× như Mầm (`settings.ts:19`).
- (b) 0,7×.
- Lý do đề xuất (a): một mức cho trẻ nhỏ, đã nghe thử với Mầm; giọng tạo sẵn đọc chậm hơn nữa dễ méo.

**AB-Q15. Kiểm âm thanh tên chữ và từ ví dụ.**

- (a) Tạo bằng giọng máy đang dùng (Kokoro UK `bf_emma` + giọng US); chủ sản phẩm nghe duyệt 26 tên chữ × 2 giọng và 26
  từ ví dụ; chữ bị đọc sai thì ghi "chữ đọc thay" trong dữ liệu (vd. A → "ay") để công cụ tạo âm thanh đọc đúng (design
  §9).
- (b) Thu giọng người thật cho 26 tên chữ ngay (cùng lúc với âm đơn lẻ sau này).
- (c) Dùng giọng máy, không duyệt riêng.
- Lý do đề xuất (a): AB-4 để giọng thu thật cho sau; một chữ cái đứng riêng là chỗ giọng máy hay đọc sai; hiện
  `tools/tts/generate.py` chưa có cách đặt chữ đọc thay.

## Thuật ngữ

- **Hạt**: nhóm tuổi mới, mã `hat`, khoảng 3–4 tuổi (AB-2).
- **Trẻ nhỏ**: Hạt hoặc Mầm; mọi hành vi "đọc tên nút, không quảng cáo, cổng phụ huynh" hiện viết `=== 'mam'` áp cho cả
  hai.
- **Chữ cái**: một chữ A–Z với chữ hoa, chữ thường, tên chữ, từ ví dụ, nét tô.
- **Màn chữ cái**: một màn của một trong ba trò chữ cái, nằm trong nhóm màn chữ cái ở đầu vùng `en-r1`.
- **Nhóm chữ**: các chữ dạy cùng nhau qua ba màn (AB-Q2).
- **Góc chữ cái**: màn chính của Hạt thay cho trang chủ và bản đồ (AB-Q1).
- **Tên chữ**: cách đọc chữ trong bảng chữ cái ("bee"), khác **âm** của chữ (/b/).

## Yêu cầu

### Yêu cầu 1 — Nhóm tuổi Hạt

**User story:** Là phụ huynh của bé 3–4 tuổi, tôi muốn chọn một nhóm tuổi hợp với bé, để bé chơi được mà không cần đọc.

1. Màn tạo hồ sơ và Cài đặt có nhóm "Hạt 🌰 khoảng 3–4 tuổi" đứng đầu danh sách; Tomo đọc tên nhóm khi chạm (như
   `profileAgeMam`).
2. Chọn Hạt khi tạo hồ sơ không cần cổng phụ huynh (nhóm chặt nhất); đổi nhóm ở Cài đặt vẫn qua cổng như mọi nhóm
   (CC-27).
3. Mọi hành vi "trẻ nhỏ" của Mầm áp cho Hạt: đọc tên nút trước khi chuyển, không quảng cáo, cổng phụ huynh trước khi
   đăng nhập / mua / mở link ngoài, cờ trẻ em. Không còn chỗ nào liệt kê nhóm mà bỏ sót Hạt (vd.
   `AccountView.vue:34-37`).
4. Giới hạn giờ mỗi ngày và tốc độ đọc mặc định theo AB-Q10, AB-Q14.
5. Hồ sơ Hạt không có quảng cáo ở bất kỳ màn nào, kể cả khi cấu hình từ xa bật (AB-2).

### Yêu cầu 2 — Góc chữ cái của Hạt

**User story:** Là bé 3 tuổi, tôi muốn mở app là chơi được ngay, không phải đọc hay chọn nhiều.

1. Hồ sơ Hạt mở app vào góc chữ cái (bố cục theo AB-Q1), không vào trang chủ, bản đồ đảo, Chơi tự do, nút "Ôn", nhiệm
   vụ.
2. Không có chữ cần đọc để chơi: mọi nút có hình và được Tomo đọc khi chạm; vùng chạm ≥ 80 px (UI-7 của Mầm).
3. Chuỗi ngày, nhiệm vụ, Đèn Pin theo AB-Q5.
4. Cài đặt theo UI-8 (lớp bé: âm thanh, giọng UK / US; phần còn lại sau cổng) hoặc tạm theo AB-Q13.
5. Đổi hồ sơ như hiện nay (màn chọn hồ sơ đọc tên nút cho trẻ nhỏ).
6. Back của Android trên góc chữ cái làm như trang chủ hiện nay (mvp-android CC-21).

### Yêu cầu 3 — Dữ liệu chữ cái

1. Có 26 chữ A–Z, mỗi chữ: chữ hoa, chữ thường, từ ví dụ (từ tiếng Anh, emoji, nghĩa tiếng Việt), nét tô của chữ hoa và
   chữ thường (52 hình), chỗ để sau này gắn âm đơn lẻ (AB-4).
2. Từ ví dụ theo AB-Q8; nét tô theo AB-Q11, tự soạn, không lấy từ nguồn ngoài (AB-3).
3. Có kiểm tự động: đủ 26 chữ, mỗi hình có ít nhất một nét, điểm nằm trong khung, từ ví dụ bắt đầu bằng chữ đó (trừ
   ngoại lệ ghi rõ như X → fox), emoji không trùng.
4. Nội dung chữ cái đi qua quy trình duyệt như vùng `draft` (Q-4): chưa duyệt thì không hiện, xem trước được.

### Yêu cầu 4 — Tô Chữ

**User story:** Là bé, tôi muốn tô theo chữ có mũi tên, để tập viết chữ.

1. Mỗi chữ của màn: tô chữ hoa rồi chữ thường (AB-3), từng nét theo thứ tự, có chấm xanh chỗ bắt đầu và mũi tên luôn
   hiện.
2. Dùng lại luật chấm nét của Vẽ Kana (`strokeMatch`), ngưỡng rộng hơn Mầm; nét chấm (`i`, `j`) nhận một lần chạm gần
   chấm.
3. Sai thì Tomo nhắc nhẹ, vẽ lại nét đó, không giới hạn lần (như Vẽ Kana); không đồng hồ.
4. Xong một chữ: Tomo đọc theo AB-4 (tên chữ, rồi từ ví dụ) và hiện hình từ ví dụ.

### Yêu cầu 5 — Tìm Chữ

**User story:** Là bé, tôi muốn nghe tên chữ rồi chạm đúng chữ, để nhận ra chữ.

1. Tomo đọc lời mời theo AB-Q7 ("Find B!"), hiện 2–3 chữ to (AB-Q2), bé chạm một chữ.
2. Đúng: ✓, nảy, Tomo đọc tên chữ + từ ví dụ. Sai: ✗ nhẹ, Tomo đọc lại lời mời; sai 2 lần thì chữ đúng sáng lên (AB-Q5).
3. Nút "Nghe lại" luôn có. Không đồng hồ. 1–2 phút một màn.

### Yêu cầu 6 — Chữ và Hình

**User story:** Là bé, tôi muốn ghép chữ với hình, để nhớ chữ qua từ.

1. Tomo đọc "A is for apple" (kèm tiếng Việt theo AB-Q7); bé ghép chữ với hình đúng (chạm chữ rồi chạm hình, hoặc kéo).
2. Hình nhiễu lấy từ ví dụ của chữ khác đã học.
3. Phản hồi đúng / sai, không đồng hồ, 1–2 phút như Yêu cầu 5.

### Yêu cầu 7 — Màn chữ cái trong vùng `en-r1`

**User story:** Là người đang chơi Đảo Chữ Cái, tôi không muốn mất sao hay bị khoá lại màn đã mở khi bản mới thêm chữ
cái.

1. Màn chữ cái nằm ở đầu vùng `en-r1` (AB-5), thứ tự theo AB-Q2, AB-Q3, AB-Q4.
2. Mã 6 màn `en-r1-l1…l6`, sao và trạng thái mở / xong của mọi màn từ **không đổi** với mọi gói tiến độ có sẵn; cổng mở
   `en-r2` và tầng sau không đổi.
3. Mã màn chữ cái mới nối vào cuối `released-level-ids.json`.
4. Trong nhóm màn chữ cái: màn đầu mở sẵn, màn sau mở khi màn trước xong.
5. Ai thấy màn chữ cái trên bản đồ, và "Chơi tiếp" chọn màn nào: theo AB-Q9.
6. Kết quả màn chữ cái ghi như mọi màn (sao, ngày học, bộ đếm) nhưng không tạo thẻ ôn (SR-Q6).

### Yêu cầu 8 — Giọng đọc

1. Mọi lời mới của Tomo nằm trong `phrases.ts`; tên chữ, từ ví dụ, câu "A is for apple" có trong danh sách tạo sẵn âm
   thanh (`pnpm speech-list`) cho cả giọng UK và US.
2. Đọc một chữ theo AB-4: tên chữ, ngừng ngắn, từ ví dụ. Chữ Z theo giọng đang chọn ("zed" UK, "zee" US).
3. Khi có giọng thu âm đơn lẻ (sau này) thì chen vào giữa mà không đổi dữ liệu chữ.
4. Kiểm âm thanh theo AB-Q15.

### Yêu cầu 9 — Gói tiến độ và đồng bộ

1. Gói của hồ sơ Hạt đọc / ghi / gộp được trên máy và máy chủ mới.
2. Máy cũ và máy chủ cũ gặp gói Hạt theo AB-Q12, không ghi đè, không xoá.
3. Máy chủ không cần bảng hay cột mới; chạy bản `@study/content` mới trước khi app phát hành.
4. Không thêm dữ liệu cá nhân: nhóm tuổi vẫn là một mã.

### Yêu cầu 10 — Không cần mạng

1. Dữ liệu chữ cái, nét tô, màn mới có sẵn sau lần mở đầu (precache) và trong app Android.
2. Âm thanh mới đi theo đường âm thanh hiện có (runtime cache web, asset pack Android).

### Yêu cầu phi chức năng

1. Luật (nhóm tuổi, nâng gói, mở màn chữ cái, chấm nét chấm, luật Tìm Chữ / Chữ và Hình) là hàm / class TS thuần có unit
   test; file code bị đổi đạt 100% dòng (`pnpm coverage:changed`).
2. E2E Playwright khổ điện thoại và máy tính: tạo hồ sơ Hạt → góc chữ cái → chơi ba trò → không có quảng cáo → mất mạng
   vẫn chơi; hồ sơ Mầm có sẵn tiến độ `en-r1` không mất sao, không bị khoá.
3. Test API máy chủ: đồng bộ gói Hạt.
4. Không thêm thư viện.
