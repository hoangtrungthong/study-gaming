# Thiết kế: đối chiếu và lấy nội dung từ nguồn mở

Dựa trên `requirements.md` (QĐ-1, QĐ-2, CS-1…CS-21). Quyết định thiết kế D-1…D-6 đã chốt (cuối file). Rà lại cho đợt 2 ngày
2026-12-01 trên `main` 6c5b653: phần đã có ở đợt 1 / `mvp-progress` ghi "đã có" kèm `file:dòng`; các điểm đợt 2 đã chốt
2026-12-02 ở `requirements.md` (CS-Q5…CS-Q22, "Quyết định đã thống nhất"); chỗ nào thiết kế theo câu nào thì ghi số câu.

## Tổng quan các lớp

```
tools/content-sources/            Node 22 + tsx, chạy tay trên máy nhóm (không chạy lúc chơi, không chạy trong CI)
  sources.lock.json               đã có: tên, URL, phiên bản / ngày tải, giấy phép, sha256 từng nguồn
  .cache/                         đã có, KHÔNG commit: file tải về
  src/fetch.ts, src/parse/*.ts    đã có (đợt 1); đợt 2 thêm nguồn Tatoeba tiếng Anh vào src/sources.ts
  src/check.ts, src/tagLevels.ts  đã có (đợt 1)
  src/buildTiers.ts               ĐỢT 2: danh sách từ theo tầng → khung vùng / màn (từ mới, trò) cho một tầng
  src/examples.ts                 ĐỢT 2: chọn câu Tatoeba cho từ (CS-Q15) → examples + credits
packages/content/data/
  {en,ja,it}.json                 nội dung dự án soạn; trường `cefr` / `pos` / `jlpt` / `itLevel` / `exampleSource` đã có
  regions/<môn>/<tầng>.json       ĐỢT 2: vùng theo tầng (thay regions/<môn>.json); vùng MVP vào file tầng đầu, giữ id
  sentences/<môn>.json            như hiện nay (câu Xếp Câu)
  examples/<môn>.json             ĐỢT 2: câu Tatoeba đã chọn: id, chữ, bản dịch, người viết, giấy phép (CS-5)
  credits.json                    ĐỢT 2: sinh tự động: nguồn có dữ liệu trong app + ghi công từng câu Tatoeba
  sources/                        dữ liệu chép từ nguồn BY-SA (CS-1) — đợt 2 không làm (CS-Q16)
  released-level-ids.json         đã có: mã màn đã phát hành, chỉ nối thêm vào cuối
apps/game/                        đã có: bản đồ tầng → vùng → màn, ẩn vùng draft; ĐỢT 2: màn Nguồn dữ liệu `/credits` (CS-Q17)
```

## Mô hình dữ liệu

Đã có, không đổi ở đợt 2 (`packages/content/src/types.ts`):

- `LearnItem.cefr?`, `pos?`, `jlpt?`, `itLevel?`, `exampleSource?` (`types.ts:51-78`); `ExampleSource { tatoebaId, author,
  license, viFrom }` (`types.ts:43-49`).
- `Region.tier?` (thiếu = tầng đầu), `Region.status?` (thiếu = `reviewed`) (`types.ts:101-114`); `Level.kind?: 'boss'`
  (`types.ts:121`).
- `TIERS` = `{ en: ['A1'], ja: ['N5'], it: ['kids'] }`, `tiersOf`, `regionTier`, `regionsOf` bỏ vùng `draft`
  (`packages/content/src/regions.ts:23-70`). Đợt 2 không thêm tầng; tầng sau thêm vào `TIERS` ở đợt 3 trở đi.

Đợt 2 đổi:

- **File vùng theo tầng:** `regions/<môn>/<tầng>.json` (`regions/en/A1.json`…). `regions.ts` gộp các file của đảo theo thứ tự
  `TIERS[subject]` thành `regions[subject]` như hiện nay, nên `unlock.ts`, `mission.ts`, `IslandView.vue` không đổi. Import vẫn
  tĩnh ở đợt 2 (CS-Q18); tách chunk theo tầng khi có tầng thứ hai.
- **Id vùng** giữ dạng `<môn>-r<order>` chạy liên tục qua các tầng (`validate.ts:182-183` đã kiểm); vùng MVP `en-r1`, `en-r2`…
  là hai vùng đầu tầng đầu; vùng mới từ `en-r3`. Mã màn mới chỉ **nối vào cuối** `released-level-ids.json` khi vùng được duyệt
  (luật màn cổng, `packages/content/src/progress/unlock.ts:63-78`).
- **`REGION_SHAPE`** (`validate.ts:219`) bỏ `regions: 2`; `validateRegionShape` (`validate.ts:225-248`) đổi:
  - Mỗi vùng 6 màn, mỗi màn ≤ 5 từ mới (giữ).
  - Bỏ "đúng 2 vùng mỗi đảo" (`validate.ts:227`); thay bằng: mỗi từ mới chỉ là từ mới **một lần** trong đảo; từ của tầng `t`
    không là từ mới ở tầng trước `t`.
  - Viết Lại Từ (giữ) và **Xếp Câu** chỉ dùng từ đã dạy ở màn đó hoặc trước (hiện chỉ là hướng dẫn trong
    `docs/content-authoring.md` mục 6, `check.ts` báo; đợt 2 đưa vào `validateRegionShape` — cần bảng tách câu thành từ, dùng
    lại bộ tách của `tools/content-sources/src/check.ts`, hoặc chỉ báo trong `content-check` nếu tách từ tiếng Nhật không chắc).
  - Quy tắc "khác trò": 6 màn 6 trò, màn đầu vùng sau khác màn cuối vùng trước, tối đa một màn `write`, không màn trùm
    (CS-Q5…CS-Q7, mục "Mỗi màn một trò khác").
- **`examples/<môn>.json` + `exampleSource`:** câu Tatoeba nằm trong `LearnItem.example` / `exampleVi` như câu AI viết, kèm
  `exampleSource` để ghi công; `examples/<môn>.json` là danh sách câu đã chọn (để `content-check` kiểm id, tác giả, giấy phép
  khớp bản xuất Tatoeba) và là nguồn sinh `credits.json`.
- **File BY-SA `sources/*.json`:** đợt 2 không làm (CS-Q16): `reading` lấy từ Waller (CC BY) ghi vào `ja.json`, `hanViet` AI
  soạn và đối chiếu KANJIDIC2 / Unihan, JMdict chỉ đối chiếu. Khi sau này app cần hiện dữ liệu chỉ nguồn BY-SA có: file riêng,
  khoá `license`, nội dung dự án tham chiếu theo id, không chép chữ.

## Khối lượng tầng đầu (ước 2026-12-01)

Đếm từ nguồn đã có trong repo / cache: `tools/content-sources/data/cefrj-1.6.csv` (bộ đọc `parseCefrj`), cache Waller
`waller-n5-vocab.html`, `waller-n5-kanji.html` (bộ đọc `parseWallerVocab` / `parseWallerKanji`),
`tools/content-sources/data/gdpt-2018-informatics.csv`, dữ liệu `packages/content/data/*.json`.

| | Tiếng Anh A1 | Tiếng Nhật N5 | IT trẻ em | Cộng |
|---|---|---|---|---|
| Từ trong nguồn | 1.068 từ (1.166 mục theo từ loại); 480 mục có nhóm chủ đề, 686 không (CS-Q11) | 669 từ + 79 kanji; 165 từ chỉ かな (58 katakana), 504 có kanji, 381 trong đó dùng kanji ngoài N5 (CS-Q13) | GDPT lớp 3–5: 70 thuật ngữ (CS-Q14) | |
| Đã có trong app | 45 từ (38 A1) | 40 từ (23 N5) + 92 kana có nét | 41 từ (11 trùng GDPT) | |
| Từ mới phải soạn | ≈ 1.030 | ≈ 646 | ≈ 60 | **≈ 1.740** |
| Vùng (≈ 20 từ mới / vùng, CS-Q10) | ≈ 54 | ≈ 34 | ≈ 5 | **≈ 93** |
| Màn (6 / vùng) | ≈ 324 | ≈ 204 | ≈ 30 | **≈ 560** |
| Câu Xếp Câu (≈ 10 / vùng như MVP) | ≈ 540 | ≈ 340 | — (IT không có Xếp Câu) | **≈ 880** |
| Mê cung / kana | — | 82 kana chưa vào màn ≈ 16 màn Vẽ Kana | ≈ 1 mê cung mới (4 mê cung trả ra từ vùng MVP, CS-Q8, CS-Q9) | |
| Đoạn âm thanh (1 giọng mỗi ngôn ngữ) | ≈ 7.500 (en 3.750, vi 3.750) | ≈ 5.000 (ja 2.350, vi 2.650) | ≈ 550 (en 200, vi 350) | **≈ 13.000** |
| Dung lượng âm thanh, AAC 48 kbps | ≈ 100–145 MB | ≈ 65–95 MB | ≈ 7–10 MB | **≈ 170–250 MB** |
| Chữ (JSON, chưa nén) | ≈ 0,5 MB | ≈ 0,35 MB | ≈ 0,05 MB | **≈ 1 MB** (≈ 0,25 MB gzip) |

Giả định:

- Thẻ từ = 5 đoạn: từ, nghĩa, ví dụ, dịch ví dụ, giải thích (`cardSegments`, `packages/content/src/speech.ts:34-41`); từ kanji
  thêm 1 đoạn Hán Việt (≈ 120 từ: chỉ từ có mọi kanji thuộc N5, CS-Q13; số thật sau khi soạn). Câu Xếp Câu ≈ 4 đoạn mới (câu, dịch, khối chưa có — MVP: en 3,7 khối / câu,
  ja 2,5). Tên vùng 2 đoạn (`regionTitleSegments`, `speech.ts:84-86`).
- Đoạn dài trung bình 2–3 s; AAC 48 kbps mono (`tools/tts/generate.py:207`) ≈ 6 KB/s + ≈ 1 KB vỏ m4a → 13–19 KB / đoạn.
  Số thật chỉ biết sau khi chạy `tools/tts` (manifest đang rỗng) — việc 13.2 đo và ghi lại.
- Chỉ tạo giọng tiếng Anh UK `en-kokoro-emma` (CS-Q21); mỗi giọng tiếng Anh thêm sau này (US, VieNeu) ≈ 4.000 đoạn ≈ +50–75 MB.
- So với ngưỡng: **AAB 150 MB** (`docs/mobile-app.md` mục 9) → vượt chỉ riêng âm thanh tầng đầu, nên làm spec PAD `install-time` (CS-Q19); module gốc Google
  Play 500 MB, asset pack 1,5 GB → còn chỗ. Web: `warmAudioCache` tải hết ≈ 170–250 MB ở lần mở đầu (CS-Q20).
- Soạn và duyệt (D-3 / D-4, một lần cả tầng): ≈ 1.740 thẻ từ mới + ≈ 880 câu Xếp Câu + ≈ 93 tên vùng (vi + ngôn ngữ đích)
  + ≈ 1 mê cung.

## Mỗi màn một trò khác (QĐ-2)

### Trò dùng được ở mỗi đảo

`gameAllowed` (`packages/content/src/regions.ts:75-80`), 9 trò có code (`apps/game/src/games/registry.ts`):

| Đảo | Trò chung (6) | Trò riêng | Tổng | Ràng buộc nội dung |
|---|---|---|---|---|
| en | Ghép Đôi G1 `match`, Mưa Chữ W2 `rain`, Hứng Sao G2 `star`, Nghe Chọn G4 `listen`, Lật Thẻ G5 `memory`, Viết Lại Từ W1 `write` | Xếp Câu G3 `sentence` | **7** | Xếp Câu cần câu chỉ chứa từ đã dạy |
| ja | như trên | Xếp Câu G3, Vẽ Kana J1 `kana` | **8** | Vẽ Kana: 92 chữ có nét, đã dùng 10 → còn 82 (≈ 16 màn × 5 chữ); sau đó còn 7 |
| it | như trên | Đưa Bit Về Nhà I1 `maze` | **7** | Mê cung soạn tay; 6 mê cung có sẵn đã dùng hết ở `it-r1` / `it-r2` |

- Mọi đảo có ≥ 7 trò cho 6 màn, nên "6 màn 6 trò" (CS-Q5) làm được về số lượng.
- Trò **dạy từ mới** được: `match`, `rain`, `star`, `listen`, `memory` (5 trò; MVP cũng có `ja-r2-l5` Xếp Câu kèm từ mới).
  `write` chỉ hỏi từ đã dạy (`validate.ts:241-244`), `kana` / `maze` không có từ. Với ≈ 20 từ / vùng (4 màn dạy + 2 màn ôn, CS-Q10), 4 màn
  dạy lấy 4 trong 5 trò từ vựng, 2 màn ôn lấy từ `sentence` / `write` / `kana` / `maze` / trò từ vựng còn lại.
- Các trò G6–G8, E1–E3, J2–J3, I2–I9 của kịch bản mục 5 chưa có code; thêm trò là spec riêng, không thuộc đợt 2.

### Vùng MVP hiện có (`packages/content/data/regions/*.json`, trong ngoặc: số từ mới)

| Vùng | Màn 1 → 6 | Lặp |
|---|---|---|
| `en-r1` Bến Cảng ABC | match(3) · listen(5) · memory(5) · star(5) · sentence · write | không |
| `en-r2` Khu Vườn Màu | match(5) · rain(5) · **match(4) · match(5)** · memory(3) · sentence | match ×3, l3–l4 liền nhau |
| `ja-r1` Cổng Torii | match(5) · kana · memory(5) · sentence · listen(5) · rain(5) | không |
| `ja-r2` Phố Đèn Lồng | match(5) · kana · star(5) · listen(5) · sentence(5) · write | không |
| `it-r1` Xưởng Lắp Ráp | match(3) · listen · maze · memory(4) · maze · rain | maze ×2 |
| `it-r2` Mê Cung Của Bit | star(4) · **maze · maze** · listen(4) · **maze · maze** | maze ×4, hai cặp liền nhau |

Mọi vùng MVP mở đầu bằng Ghép Đôi trừ `it-r2`. Sửa theo CS-Q8, giữ mã màn: `en-r2-l3` → `listen`, `en-r2-l4` → `star`; `it-r1-l5` → `star`;
`it-r2-l3` → `match`, `it-r2-l5` → `memory`, `it-r2-l6` → `rain`; mê cung `it-m-03`…`it-m-06` dùng lại cho vùng IT mới.

### Cách `build-tiers` chọn trò (CS-Q5…CS-Q10)

1. Chia từ của vùng thành các nhóm ≤ 5 từ mới (số nhóm theo CS-Q10).
2. Chỗ ôn: en `sentence` + `write`; ja `kana` (khi còn chữ, CS-Q9) + `sentence` hoặc `write`; it `maze` + `write` hoặc trò từ
   vựng còn lại. `write` tối đa một màn, ở màn 5–6 (CS-Q6). Không màn trùm (CS-Q7).
3. Màn dạy lấy trò từ vựng chưa dùng trong vùng, **xoay vòng điểm bắt đầu** theo số vùng để vùng sau không mở đầu bằng cùng trò
   (bỏ thói quen "màn 1 luôn Ghép Đôi"), và màn đầu vùng khác màn cuối vùng trước.
4. Nhóm Mầm: không đổi trò theo tuổi (CS-13: tuổi chỉ đổi tốc độ, số lượng, cỡ chữ).
5. Kiểm lại bằng `validateRegionShape` (cùng quy tắc) — vùng soạn tay cũng bị kiểm; `build-tiers` in vùng nào không đủ trò.

Quy tắc trong code là một hàm `gameOrderErrors(regions)` gọi từ `validateRegionShape`: trong vùng không trùng trò, màn đầu vùng
khác màn cuối vùng trước (kể cả qua ranh giới tầng), tối đa một màn `write` và chỉ ở màn 5–6, không có `kind: 'boss'` (CS-Q5…CS-Q7).

## Quy trình soạn một tầng

1. `pnpm content-sources fetch` → cache + `sources.lock.json` (đã có; đợt 2 thêm nhóm Tatoeba tiếng Anh).
2. `pnpm content-sources build-tiers <môn> <tầng>` → khung vùng (`status: 'draft'`, trò theo mục trên) + danh sách từ cần soạn;
   từ đã có trong dữ liệu giữ nguyên id và nội dung.
3. **AI soạn phần tiếng Việt cho cả tầng** (`meaningVi`, ví dụ, `explainVi`, tên vùng, câu Xếp Câu; chọn câu Tatoeba theo
   CS-Q15; `reading` / `hanViet` theo CS-Q13, CS-Q16) — chạy bằng phiên Claude Code, ghi thẳng vào JSON (D-4).
4. `pnpm content-check` → `docs/content-review/<ngày>.md` (đã có: nghĩa lệch, cách đọc lệch JMdict, Hán Việt lệch, từ không có
   trong nguồn, emoji > Unicode 12, câu dùng từ chưa dạy; đợt 2 thêm: vùng vi phạm "khác trò", câu Tatoeba sai tác giả /
   giấy phép).
5. Chủ sản phẩm duyệt cả tầng một lần qua báo cáo (nay duyệt theo lô: phase-2 P2-Q22, lệnh `content-sources release`) → AI đổi `status` sang `reviewed` cho vùng được duyệt, nối mã màn của vùng đó
   vào cuối `released-level-ids.json` (D-3).
6. `pnpm speech-list` + `tools/tts` tạo âm thanh (giọng theo CS-Q21).

## Màn hình

- **Đảo / bản đồ:** đã có ở `mvp-progress` (`apps/game/src/views/IslandView.vue`: hàng nút tầng `:192-207`, danh sách vùng
  `:249-292`, tự cuộn tới màn đang chơi `:171-174`; vùng `draft` bị bỏ ở `regionsOf` / `tierStates`). Đợt 2 không đổi; bản đồ
  với ≈ 34–54 vùng một tầng: giữ danh sách hiện có, xem ảnh chụp E2E, thấy vấn đề thì hỏi lại (CS-Q22).
- `findLevel` (`packages/content/src/regions.ts:82-90`) tìm cả màn của vùng `draft`; mọi lối vào màn hiện đi qua bản đồ /
  nhiệm vụ (đã lọc `draft`). Đợt 2 thêm chặn trong `playLevel` (`apps/game/src/App.vue:195-199`) để màn của vùng `draft` không
  mở được từ mã màn cũ / lối tắt.
- **Nguồn dữ liệu:** màn riêng, route `/credits`, mở từ nút trong Cài đặt (CS-Q17); ghi công KanjiVG chuyển vào. Nội dung theo Yêu cầu 5.2: nguồn có dữ liệu trong app + giấy
  phép (link qua cổng phụ huynh `linkGate` như KanjiVG hiện nay, `SettingsView.vue:180-203`), ghi công Tatoeba từ
  `credits.json` có ô tìm (danh sách chữ thuần). Đọc được offline (`credits.json` nằm trong precache `json`,
  `apps/game/vite.config.ts:66`).

## Offline và đóng gói

- **Chữ:** hiện import tĩnh, precache mọi `json`. Ước ≈ 1 MB chưa nén cho tầng đầu. Đợt 2 giữ import tĩnh; tách chunk theo tầng (`import()`) ở đợt 3 (CS-Q18).
- **Âm thanh web (CS-16):** `warmAudioCache` (`apps/game/src/audio/offlineCache.ts:14`) tải mọi file trong manifest. Tầng đầu
  ≈ 170–250 MB: tải hết, gọi `navigator.storage.persist()` ngay lần tải đầu (CS-Q20). Manifest theo tầng và tải khi mở tầng sau: đợt 3 (việc 16, khi có tầng thứ hai, D-6).
- **Âm thanh Android (CS-14):** app đóng gói giọng đứng đầu mỗi ngôn ngữ trong `voices.json` (`apps/game/src/audio/bundle.ts:16`).
  Tầng đầu vượt 150 MB → làm spec PAD `install-time` trước khi phát hành trên Android, giữ AAC 48 kbps (CS-Q19,
  `docs/mobile-app.md` mục 9). Giọng tiếng Anh tạo / đóng gói: chỉ UK `en-kokoro-emma`, đứng đầu tiếng Anh trong `voices.json`
  (CS-Q21, chốt luôn Q-17 của kịch bản); cần PR #11 (`feat/english-accent`) merge trước việc 13.
- Đoạn không có file: web đọc bằng giọng máy; WebView Android **im lặng** (`docs/audio.md` mục 4) → mọi vùng `reviewed` phải có
  đủ file giọng mặc định trước khi phát hành bản app (`src/audio/bundle.test.ts` đã canh thẻ bài).

## Test

- `tools/content-sources`: `buildTiers` (chia nhóm từ, chọn trò theo quy tắc, xoay vòng, giữ từ có sẵn, vùng `draft`, đánh số
  vùng nối tiếp), `examples` (lọc độ dài, chỉ từ của tầng, giấy phép, `viFrom`, sinh `credits.json`) chạy trên dữ liệu giả và
  `fixtures/` (không tải mạng).
- `packages/content`: `validateRegionShape` theo tầng (không còn "đúng 2 vùng"; từ mới không lặp; Xếp Câu chỉ dùng từ đã dạy;
  quy tắc khác trò CS-Q5–Q7), `regions.ts` gộp file theo tầng đúng thứ tự, `released.test.ts` vẫn xanh (mã cũ còn, mã mới
  nối cuối), `credits.json` đủ mọi câu có `exampleSource`, `examples/` khớp `exampleSource`.
- `apps/game`: màn Nguồn dữ liệu (unit + E2E offline, khổ điện thoại + máy tính); `playLevel` không mở màn `draft`; bản đồ với
  dữ liệu tầng đầu thật (ảnh chụp E2E cho CS-Q22); `bundle.test.ts` với manifest thật; `pnpm --filter @study/game app:size`.

## Quyết định thiết kế (2026-11-19, người dùng chọn)

- **D-1 — CEFR-J: đổi tay một lần sang CSV**, commit `tools/content-sources/data/cefrj-1.6.csv` kèm ghi nguồn; không thêm thư viện.
  (Đã làm, đợt 1.)
- **D-2 — Làm `mvp-progress` trước**, bản đồ đọc danh sách vùng theo tầng ngay từ đầu (`regionsOf` / `tiersOf`, `Region.tier`).
  (Đã làm: PR #7.)
- **D-3 / D-4 — AI soạn cả một tầng rồi chủ sản phẩm duyệt một lần:** duyệt qua báo cáo `docs/content-review/`, báo trong chat
  hoặc sửa thẳng JSON; AI đổi `status` sang `reviewed` cho vùng được duyệt. Không làm màn duyệt trong app.
- **D-5 — Gom từ vào vùng theo chủ đề:** tiếng Anh theo nhóm chủ đề CEFR-J (`Coreinventory`), tiếng Nhật theo thứ tự danh sách
  Waller, IT theo chủ đề chương trình GDPT; trong vùng xếp từ dễ trước. (Sửa 2026-12-02: 59% mục A1 không có nhóm chủ đề →
  AI gắn nhóm, CS-Q11; thứ tự Waller là あいうえお → tiếng Nhật gom theo chủ đề như tiếng Anh, CS-Q12.)
- **D-6 — Thứ tự đợt:** đợt 1 công cụ + đối chiếu 126 từ MVP; đợt 2 tầng đầu (A1, N5, IT trẻ em) + màn Nguồn dữ liệu + ẩn vùng
  draft (ẩn vùng draft đã có ở `mvp-progress`); đợt 3 trở đi mỗi đợt một tầng mỗi đảo; âm thanh web theo tầng khi có tầng thứ
  hai.

## Chờ chốt thiết kế

Không còn câu nào. Các điểm đợt 2 (CS-Q5…CS-Q22) đã chốt 2026-12-02 (`requirements.md`).
