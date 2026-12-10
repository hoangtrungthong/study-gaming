# Nội dung từ nguồn mở, đợt 2: tầng đầu mỗi đảo

Ngày 2026-12-02 (sửa 2026-12-03 sau review). Feature theo spec `.kiro/specs/content-sources/` đợt 2 (việc 7, 8, 10, một
phần 11, 12.1, 12.2, 13.4, 14; việc 9 không làm theo CS-Q16). Nhánh `feat/content-sources-wave2` từ `main` 597012d, **chưa
commit** (chờ người dùng).

## Đã làm

- **Khuôn vùng theo tầng (việc 7):** vùng tách thành `packages/content/data/regions/<môn>/<tầng>.json`, `regions.ts` gộp theo
  `TIERS` (`TIER_FILES`, `mergeTiers`). `validateRegionShape` bỏ "đúng 2 vùng", thêm: từ mới chỉ một lần trong đảo; Xếp Câu
  tiếng Anh chỉ dùng từ đã dạy (`sentenceWords.ts`, trừ 4 màn Xếp Câu MVP `LEGACY_SENTENCE_LEVELS`); `gameOrderErrors` (6 trò
  khác nhau, màn đầu khác màn cuối vùng trước, `write` tối đa 1 ở màn 5–6, không màn trùm). Vùng MVP lặp trò sửa theo CS-Q8,
  giữ mã màn.
- **Vùng `draft` không lọt ra người chơi:** `findPlayableLevel` (chặn mở bằng mã màn trong `playLevel`), `playableRegions`
  (Chơi tự do, nội dung cả đảo), `playableDeck` (bộ từ đưa vào màn trò không chứa thẻ chỉ có ở vùng `draft`).
- **`pnpm content-sources build-tiers <môn> <tầng> [--regions N]` (việc 8):** chọn từ (CEFR-J A1 / Waller N5 với luật kanji
  N5 và `reading` từ Waller / GDPT lớp 3–5 + từ MVP), gom chủ đề (nhóm AI ở `tools/content-sources/data/topics/`), rải từ chức
  năng, chọn trò, nối vùng `draft` + thẻ trống, in việc cần soạn.
- **`pnpm content-sources examples <en|ja>` (việc 10):** chọn câu Tatoeba (lọc độ dài, từ của tầng, có bản dịch Việt trực
  tiếp, lọc chữ không hợp trẻ em), ghi `exampleSource`, `data/examples/<môn>.json`, sinh `data/credits.json`. Nguồn
  `tatoeba-eng` khai báo nhưng chưa tải (ổ đầy).
- **Màn "Nguồn dữ liệu" (việc 12.2, CS-Q17):** `CreditsView.vue`, mở từ nút trong Cài đặt, Back / nút quay lại về Cài đặt,
  link qua cổng phụ huynh, ô tìm người viết câu Tatoeba; chỉ hiện câu của thẻ người chơi thấy (`visibleCredits`).
- **Âm thanh web (việc 13.4, CS-Q20):** `warmAudioCache` gọi `navigator.storage.persist()` (không chờ trả lời).
- **Nội dung nháp (việc 11, một phần, `status: 'draft'`):** IT trẻ em đủ tầng (it-r3…it-r6, 70 thẻ, dùng lại mê cung
  it-m-03…06); en A1 en-r3, en-r4 (40 thẻ, 19 câu); ja N5 ja-r3, ja-r4 (40 thẻ, 11 câu, 3 câu Tatoeba). Báo cáo
  `docs/content-review/2026-12-03.md` (30 dòng cần xem; 17 dòng là câu MVP dùng từ chức năng chưa dạy).

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt (phần nhận làm) | Việc 7, 8, 10, 12.1, 12.2, 13.4 có code + test; 11 / 12.3 / 13.2 / 13.3 làm một phần hoặc chưa (mục "Còn lại") |
| 2 | Test xanh | Đạt | `pnpm -r test:coverage`: content 367, content-sources 126, game 708 passed, 0 failed, không skip |
| 2a | Độ phủ 100% file bị đổi | Đạt | `pnpm coverage:changed`: "Đạt: mọi file bị đổi phủ 100%" |
| 2b | Lint, typecheck | Đạt | `pnpm lint`, `pnpm typecheck`, `pnpm format:check` sạch, không cảnh báo; log test 0 dòng warn |
| 3 | Chơi không cần mạng | Đạt | `credits.json` import tĩnh vào bundle; E2E `offline.spec.ts` (màn Nguồn dữ liệu khi mất mạng) xanh ở khổ máy tính + điện thoại |
| 4 | Song ngữ, giọng đọc | Đạt (nháp) | Thẻ mới có nghĩa Việt, ví dụ + dịch, `explainVi` chỉ chữ Việt; kanji mới có `reading` + `hanViet`; `pnpm speech-list` 1.790 đoạn; **chưa chạy `tools/tts`** (ổ đầy) — vùng mới còn `draft` nên chưa phát hành |
| 5 | Nhóm tuổi | Không đổi | Không đổi `ageConfig`; màn trò mới dùng khuôn sẵn có |
| 6 | Nội dung bài học | Đạt (chờ duyệt) | `validateDeck` / `validateRegions` / `validateRegionShape` sạch; emoji ≤ Unicode 12 (content-check 0 dòng); giấy phép nguồn ghi ở `credits.json`; câu Xếp Câu tự viết |
| 7 | Quảng cáo, mua bán | Đạt | Màn `credits` map `settings` (không quảng cáo, `App.test.ts`); `pnpm ads:check`: 35 file không có mã quảng cáo |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không gửi dữ liệu ra ngoài; link ngoài qua cổng phụ huynh; không secret |
| 9 | Cấu hình, build | Đạt | `pnpm build` xanh, 0 cảnh báo; không thêm biến môi trường |
| 10 | Chạy thật, E2E | Đạt | Playwright cấu hình tạm cổng 4693/4694 (đã xoá): 90 passed, 0 failed (khổ máy tính, điện thoại, ads); `play.spec` Nguồn dữ liệu + cổng phụ huynh, `offline.spec` Nguồn dữ liệu khi mất mạng; ảnh `credits-offline-{phone,desktop}` đã xem (sửa giãn dòng link dài) |
| 11 | Tài liệu | Đạt | `docs/content-authoring.md` mục 6, 9, 10; `AGENTS.md` mục 4; `docs/audio.md`; kịch bản mục 3, 7; `docs/feature-checklist.md`; `docs/ai/00-overview.md`; `tasks.md` |
| 12 | Self review | Đạt | Tự sửa 4 chỗ: regex `UNSAFE` / `JA_BOUNDARY` mất dấu `\` khi ghi file, câu Tatoeba không hợp trẻ em (3 thẻ đổi sang câu tự viết), emoji Unicode 13/14 (2 thẻ IT) |
| 13 | Review + phản biện | Đạt | Vòng 1: 2 reviewer (đúng sai; nội dung + giấy phép). 1 High (từ gần nghĩa cùng màn Lật Thẻ en-r4-l4) đã sửa bằng cách đổi chỗ từ trong vùng — sửa thẳng, không qua phản biện vì là dữ liệu nháp |
| 14 | Bảo mật | Chưa đạt | Chưa chạy lượt review bảo mật riêng (phạm vi brief: đúng sai + nội dung / giấy phép). Thay đổi không chạm đăng nhập, mua bán, máy chủ |
| 15 | CI xanh | Chưa đạt | Chưa push — chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff main` + file mới, chiều đúng sai | 0 | 0 | 3 (đã sửa: thẻ draft lọt qua bộ từ, câu Tatoeba của thẻ draft ở màn Nguồn dữ liệu, `persist()` chặn tải trên Firefox) | 4 (ghi ở "Còn lại") | — |
| 1 | cùng phạm vi, chiều nội dung + giấy phép | 0 | 1 (đã sửa) | 7 (đã sửa: ngoặc trong `meaningVi`, cách viết âm Nhật trong `explainVi`, câu ví dụ 人 đọc じん, ghi công KanjiVG "đã chỉnh sửa / cùng giấy phép", emoji trùng `en-partner`, `en-the`; còn: vài emoji chưa khớp — để chủ sản phẩm duyệt) | 6 | — |

## Còn lại

- **Soạn tiếp tầng đầu:** en A1 còn 989 từ (≈ 50 vùng), ja N5 còn 590 từ (≈ 30 vùng; cần AI gắn nhóm chủ đề cho 589 từ ở
  `tools/content-sources/data/topics/ja-N5.csv` trước). Mỗi lô: `build-tiers --regions N` → `examples` → soạn → test →
  `content-check`.
- **Chủ sản phẩm duyệt** (việc 11.4): vùng it-r3…r6, en-r3/r4, ja-r3/r4 và báo cáo `docs/content-review/2026-12-03.md`; các
  điểm công cụ tự chọn cần xác nhận: 4 màn Xếp Câu MVP miễn luật câu, danh sách `IT_KIDS_EXTRA` (bỏ `function`, `database`),
  thứ tự nhóm chủ đề `TOPIC_ORDER`, rải ≈ 4 từ chức năng mỗi vùng, chính tả Mỹ (`color`, `gray`, `neighbor`, `mom`) khi giọng
  mặc định là Anh, vài emoji (it-desktop-computer 🏠, it-computer-case 🗳️, ja-kappu 🏆, ja-koucha 🧉…).
- Màn trò "khác nhau" chưa chạm tới màn `draft`; sau khi duyệt: đổi `status`, nối mã màn vào `released-level-ids.json`, xem ảnh
  bản đồ (việc 12.3, CS-Q22).
- Âm thanh: chưa chạy `tools/tts`, chưa đo dung lượng (13.2); spec Play Asset Delivery (13.3) và `docs/mobile-app.md` mục 9
  chưa làm.
- Tiếng Anh chưa có câu Tatoeba (cần tải `tatoeba-eng` ≈ 100 MB khi ổ còn chỗ); bản dịch qua tiếng Anh (`viFrom: 'ai'`) chưa làm;
  câu Việt CC0 chưa nhận ra (`vieCc0` rỗng — Tatoeba tiếng Việt hiện 0 câu CC0).
- Review Low chưa sửa: `validateRegionShape` tính cả vùng `draft` vào thứ tự (nếu duyệt vùng sau trước vùng trước thì không
  báo); `buildTier` giả định tầng đang dựng là tầng cuối (chưa ảnh hưởng, mỗi đảo một tầng).
- `pnpm speech-list` lấy cả vùng `draft`.
- Mê cung it-m-03…06 chuyển sang vùng IT mới (đang `draft`) theo CS-Q8: người chơi tạm không thấy 4 mê cung này tới khi duyệt.
- Mục 14 (review bảo mật) và 15 (CI) chưa đạt.

## Lượt 2026-12-09: soạn tiếp tầng đầu (việc 11, nhánh `feat/content-tier1` từ `main` cf35e9e)

Chưa commit (chờ người dùng). Mọi vùng mới `status: 'draft'`, chưa vùng nào đổi `reviewed`, `released-level-ids.json` không đổi.

### Đã làm

- **ja N5 đủ tầng:** nhóm chủ đề AI gắn cho 589 từ còn thiếu (`tools/content-sources/data/topics/ja-N5.csv`; từ để hỏi / chỉ
  định cơ bản gắn `function` để rải 4 từ mỗi vùng như tiếng Anh), `build-tiers ja N5` → ja-r5…ja-r34 (30 vùng, 582 thẻ, 15 màn
  Vẽ Kana dùng hết 72 chữ kana còn lại, 22 màn Xếp Câu với 221 câu tự viết), `examples ja` → 89 câu Tatoeba gợi ý, đọc từng
  câu, **giữ 24**, thay 65 câu (sai nghĩa thẻ, văn nói, có số toàn khoảng, không hợp trẻ em), ghi công dọn lại ở
  `credits.json` / `examples/ja.json`.
- **en A1:** `build-tiers en A1 --regions 3` → en-r5…en-r7 (60 thẻ, 30 câu Xếp Câu chỉ dùng từ đã dạy — `validateRegionShape`
  xanh). Dừng ở ranh giới lô: còn 929 từ (≈ 47 vùng), 488 từ chưa có nhóm ở `data/topics/en-A1.csv`.
- **Công cụ (`tools/content-sources`)**, kèm test: nhóm `skip` (`SKIP_TOPIC`) để không dạy riêng từ trùng / chờ duyệt;
  `wallerForms` tách cả khoảng trắng (Waller ghi `じゅう とお`, `見る 観る` — trước đây sinh `reading` có dấu cách, `見る` bị
  viết かな); `formatJson` tính dấu phẩy cuối đúng như Prettier (mảng dài đúng 120 cột ở khoá cuối bị xuống dòng, test
  `json.test.ts` đỏ với dữ liệu thật).
- Báo cáo `docs/content-review/2026-12-09.md` (194 dòng nghi vấn: 96 dòng "Waller ghi nhiều cấp" của từ N5 cũng có ở N3; 79
  dòng "câu dùng từ chưa dạy" gồm câu MVP cũ và phần lớn khớp nhầm chuỗi con như かばん → ばん, 先生 → 先, あるきます → ある;
  2 dòng nghĩa lệch là cầu nối nhầm "cây", "đường"; 0 emoji > Unicode 12).

### Checklist (lượt này)

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt (một phần en) | ja N5 trọn tầng; en A1 3 / ≈ 50 vùng |
| 2 | Test xanh | Đạt | `test:coverage`: content 410, content-sources 128, game 786 passed, 0 failed |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%" |
| 2b | Lint, format, typecheck | Đạt | sạch, không cảnh báo |
| 3 | Chơi không cần mạng | Không đổi | Chỉ dữ liệu; vùng `draft` không hiện |
| 4 | Song ngữ, giọng đọc | Đạt (nháp) | Thẻ mới đủ nghĩa Việt, ví dụ + dịch, `explainVi` không chữ かな / kanji; kanji có `reading` + `hanViet` (Hán Việt nhất quán theo chữ); `pnpm speech-list` chạy lại, chưa chạy `tools/tts` |
| 6 | Nội dung bài học | Đạt (chờ duyệt) | `validateDeck` / `validateRegions` / `validateRegionShape` xanh; emoji ≤ Unicode 12; không emoji trùng trong cùng vùng |
| 7 | Quảng cáo | Đạt | `pnpm ads:check` đạt |
| 9 | Build | Đạt | `pnpm build` xanh |
| 10 | E2E | Đạt | Playwright cấu hình tạm cổng 4693/4694 (đã xoá): 96 passed, 0 failed, 4 skipped (ca cần máy chủ `E2E_API`) |
| 13 | Review | Chưa đạt | Theo chỉ đạo giữa chừng (không mở agent phụ vì giới hạn tốc độ dùng chung), chưa có reviewer độc lập; đã tự rà: đọc lại toàn bộ 582 thẻ ja + 60 thẻ en, kiểm máy Hán Việt / kanji N5 / chữ かな trong `explainVi` |
| 15 | CI | Chưa đạt | Chưa push |

### Cần chủ sản phẩm duyệt (lượt này)

**Đã chốt 2026-12-09 theo đề xuất** (spec CS-23…CS-25): bỏ hẳn 8 từ `skip`, đồng ý nhóm `function` cho 16 từ để hỏi / chỉ
trỏ, các điểm còn lại dưới đây giữ nguyên như bản nháp. Việc duyệt từng vùng (11.4) vẫn chờ chủ sản phẩm.

- 8 từ N5 nhóm `skip`: たべる (trùng 食べます MVP), ゆく (trùng 行く), ふろ (trùng おふろ) — đề xuất bỏ hẳn; おさけ, たばこ, はいざら,
  すう (hút thuốc), しぬ — đề xuất không dạy cho trẻ; xoá dòng ở `ja-N5.csv` nếu muốn dạy.
- Kanji theo luật CS-Q13 nhưng dễ hiểu nhầm: 上げる (nghĩa "cho, tặng", thường viết あげる), 一月 đọc ひとつき (dễ đọc いちがつ),
  後 đọc あと, 先 đọc さき; hai thẻ cùng chữ 一日 (いちにち / ついたち, khác vùng); と (cửa) và は (răng) trùng mặt chữ trợ từ.
- Từ cũ / người lớn trong danh sách Waller: テープレコーダー, ラジカセ, レコード, フィルム, マッチ, せびろ, ワイシャツ, けっこん,
  くすり, おくさん; en: boyfriend, girlfriend, spy, smoke.
- Thứ tự nhóm: nhóm không có trong `TOPIC_ORDER` (Numbers, Time, Actions, Directions…) xếp sau theo tên nên số đếm, ngày tháng
  rơi vào ja-r30…r34; trong vùng từ xếp theo thứ tự かな của Waller nên chủ đề lẫn ở ranh giới vùng.
- Câu Xếp Câu ja dùng です / ます / います / でした và đơn vị じ (giờ) như ngữ pháp nền; không dùng あります / みます khi chưa dạy.
- Emoji trùng giữa các vùng khác nhau (≈ 120 nhóm, không trùng trong cùng vùng); vài emoji gợi ý thay vì đúng nghĩa (📶 cầu
  thang, 🔼 thang máy, 🍹 cốc, ✒️ bút bi). Xưng hô trong `exampleVi` chưa đồng nhất (tôi / em / mình).
- Chính tả Mỹ tiếp tục theo CEFR-J: `favorite` (thêm `accept: favourite`), `gray` trong câu Xếp Câu.

## Lượt 2026-12-09 (2): en A1 đủ tầng (việc 11, nhánh `feat/content-tier1-en` từ `main` 3b276a8)

Chưa commit (chờ người dùng). Mọi vùng mới `status: 'draft'`, chưa vùng nào đổi `reviewed`, `released-level-ids.json` không đổi.

### Đã làm

- **Nhóm chủ đề:** AI gắn nhóm cho 488 từ còn thiếu ở `tools/content-sources/data/topics/en-A1.csv` — động từ / tính từ gắn vào
  nhóm CEFR-J gần nghĩa (eat → Food and drink, sleep → Daily life, see / hear → Health and body care…) để câu Xếp Câu có động từ
  sớm; nhóm thêm như ja N5 (Actions, Adverbs and connectors, Directions and position, Numbers, Time); trợ động từ (be, do,
  have, can, will…), từ để hỏi (how, why, when, where), not / no / yes / very / to gắn `function` (CS-24 cho ja).
- **42 từ nhóm `skip`** (đề xuất bỏ, chờ chủ sản phẩm): dạng của be / do / have và rút gọn (am, is, are, was, were, being, 'm,
  're, 's, does, did, doing, has, had, having, living) — câu Xếp Câu dùng is / are như ngữ pháp nền, thẻ be / do / have dạy
  chung; trùng thẻ (mommy, daddy, thanks, couch = sofa, mobile, mobile phone, telephone = phone, television = TV, bicycle = bike,
  airplane = plane, burger = hamburger, dancing, swimming, reading, trousers = pants, soccer = football, store = shop — từ
  Anh / Mỹ còn lại thành `accept`); khó dạy riêng (self); không hợp trẻ em (kill, war, pray, smoking, coke, bar, church, temple).
- **Vùng:** `build-tiers en A1` theo lô → en-r8…en-r52 (45 vùng, 887 thẻ mới, 450 câu Xếp Câu tự viết chỉ dùng từ đã dạy —
  kiểm cả với từ A1 chưa thành thẻ để câu cũ không vỡ khi thêm vùng sau). Hết từ A1 (`còn 0 từ chưa vào vùng`).
- **Chính tả:** theo CEFR-J (Mỹ); cách viết Anh / từ Anh vào `accept`: yoghurt, maths, programme, theatre, jewellery, café,
  aeroplane, okay, e-mail, trousers, soccer, bicycle, store, airplane.
- **Công cụ (`tools/content-sources/src/buildTiers.ts`)**, kèm test: thẻ trống không còn nhận từ loại CEFR-J ngoài
  `PARTS_OF_SPEECH` (be-verb, modal auxiliary, infinitive-to — trước đây làm `validateDeck` đỏ); `to` lấy mục preposition.
- Báo cáo `docs/content-review/2026-12-09.md` chạy lại (222 dòng nghi vấn, 0 emoji > Unicode 12).

### Checklist (lượt này)

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | en A1 đủ tầng (r3…r52), ja N5 / IT trẻ em đã đủ từ lượt trước |
| 2 | Test xanh | Đạt | `test:coverage`: content 442, content-sources 128, game 830 passed, 0 failed, 0 cảnh báo |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%" |
| 2b | Lint, format, typecheck | Đạt | sạch, không cảnh báo |
| 3 | Chơi không cần mạng | Không đổi | Chỉ dữ liệu; vùng `draft` không hiện |
| 4 | Song ngữ, giọng đọc | Đạt (nháp) | Thẻ mới đủ nghĩa Việt, ví dụ + dịch, `explainVi` chỉ chữ Việt (từ tiếng Anh đọc đầu câu như lượt trước); `pnpm speech-list` chạy lại, chưa chạy `tools/tts` |
| 6 | Nội dung bài học | Đạt (chờ duyệt) | `validateDeck` / `validateRegions` / `validateRegionShape` xanh; emoji ≤ Unicode 12; không emoji trùng trong cùng vùng |
| 7 | Quảng cáo | Đạt | `pnpm ads:check`: 40 file không có mã quảng cáo |
| 9 | Build | Đạt | `pnpm build` xanh |
| 10 | E2E | Đạt | Playwright cấu hình tạm cổng 4693/4694 (`reuseExistingServer: false`, đã xoá): 96 passed, 0 failed, 8 skipped (ca cần máy chủ `E2E_API`: account, purchases) |
| 13 | Review | Chưa đạt | Theo chỉ đạo không mở agent phụ; tự rà bằng script: câu Xếp Câu với toàn bộ từ A1, emoji theo `emoji-test.txt`, emoji trùng trong vùng, ngoặc trong chữ đọc |
| 15 | CI | Chưa đạt | Chưa push |

### Cần chủ sản phẩm duyệt (lượt này, mỗi điểm kèm đề xuất)

**Đã chốt 2026-12-10 theo đề xuất** (spec CS-26…CS-29): cả 7 điểm dưới đây giữ như đề xuất. Sau đó (CS-30): đã tải
`tatoeba-eng`, `examples en` thêm 0 câu; giữ câu tự viết.

- **42 từ `skip`** ở trên — đề xuất bỏ hẳn như CS-23 (giữ dòng trong `en-A1.csv`).
- **Từ loại dạy khác cấp CEFR-J:** thẻ dạy nghĩa động từ thông dụng nhưng CEFR-J chỉ ghi A1 cho danh từ / tính từ (dig, stand,
  wash, wake, touch, spell, underline, run, drive, throw, swim, climb, walk, pay, fly, ride, move, shake, still; hold giữ
  `pos: noun` nhưng dạy "cầm") — thẻ để trống `pos`, `content-check` báo "nhiều cấp". Đề xuất: giữ nghĩa động từ (trẻ dùng
  nhiều hơn) và đặt `pos` theo nghĩa dạy, chấp nhận cấp A2 / B1 của CEFR-J nằm trong tầng A1.
- **Trợ động từ không có `pos`** (be, have, do, will, would, can, could, should, must, need, may, have to): `PARTS_OF_SPEECH`
  chưa có loại này. Đề xuất: giữ như vậy (không thêm loại từ mới vào kiểu dữ liệu).
- **Thứ tự:** số đếm 6–90, ngày, tháng, giờ rơi vào 4 vùng cuối (r49…r52) vì nhóm thêm xếp sau `TOPIC_ORDER` (như ja, CS-25);
  my / me / your… tới r25–r27 mới dạy (hạng NGSL của đại từ trống). Đề xuất: giữ (đã chốt cho ja); nếu muốn số và đại từ sớm
  hơn thì thêm Numbers / Time vào đầu `TOPIC_ORDER`.
- **Emoji gợi ý** (không có emoji đúng ≤ Unicode 12): window 🖼️, saw 🔨, stone 🗿, bucket 🧺, lily ⚜️, pants 🩳, skirt 💃,
  pocket 👛, row 🚃, spot 🐞, số 11–90 (🕚, 🐢, 👐…). Đề xuất: giữ, thay khi có hình riêng.
- **Từ người lớn / nhạy cảm còn giữ:** fat, ugly, rude, fight, ghost, kiss, cop, credit card, merry (ví dụ không nhắc Giáng
  sinh). Đề xuất: giữ (ví dụ đã viết nhẹ nhàng, fight dạy "đừng đánh nhau").
- **Câu Tatoeba tiếng Anh:** chưa có (cần tải `tatoeba-eng` ≈ 100 MB, ổ C còn < 1 GB). Đề xuất: để ví dụ tự viết, tải khi dọn ổ.
