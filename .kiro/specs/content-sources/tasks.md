# Việc cần làm: đối chiếu và lấy nội dung từ nguồn mở

Nhánh code: `feat/content-sources-<đợt>` từ `main` mới nhất, mỗi đợt một PR. Thứ tự theo phụ thuộc; mỗi việc kèm test. Các điểm
D-1…D-6 đã chốt (`design.md`). `mvp-progress` đã merge (PR #7), bản đồ đã đọc vùng theo tầng (D-2).

## Đợt 1 — Công cụ và đối chiếu nội dung MVP

- [x] 1. `tools/content-sources/` (Node 22 + tsx): `fetch.ts` tải nguồn vào `.cache/` (gitignore), ghi / kiểm
  `sources.lock.json` (URL, phiên bản, ngày, giấy phép, sha256); lệnh `pnpm content-sources fetch`; test với file mẫu
- [x] 2. Bộ đọc nguồn (`src/parse/`), mỗi nguồn một file + test trên `fixtures/`:
  - [x] 2.1 CEFR-J 1.6: đổi tay bảng tính sang `tools/content-sources/data/cefrj-1.6.csv` một lần (D-1), bộ đọc CSV
  - [x] 2.2 Danh sách Waller N5–N3 (bản lưu trữ)
  - [x] 2.3 JMdict (cách đọc, nghĩa tiếng Anh), KANJIDIC2 (`vietnam`), Unihan `kVietnamese`
  - [x] 2.4 Tatoeba theo ngôn ngữ (vie, eng, jpn) + liên kết dịch + tác giả, giấy phép (CC0 / CC BY)
  - [x] 2.5 NGSL; Wiktionary (bản dịch vi / ja phần Computing); Wikipedia glossary; chương trình GDPT 2018 môn Tin học
  - Ghi chú: việc 2 là bộ đọc. Lệnh `fetch` chưa tải Wiktionary (đọc từng trang `action=raw`, cần ở việc 9), Tatoeba eng
    (file lớn, ổ C còn ~4,7 GB; cần ở việc 10) — thêm vào `src/sources.ts` ở đợt 2.
    GDPT (CS-20): nguồn `gdpt-informatics` (local) + `data/gdpt-2018-informatics.csv` đã có lớp 3–5 (70 thuật ngữ, test
    đọc hết không lỗi); **còn chép tay lớp 6–12** (trang 29–62 của bản PDF, cách làm ở `data/gdpt-2018-informatics.notice.txt`)
- [x] 3. `src/check.ts` + lệnh `pnpm content-check` → `docs/content-review/<ngày>.md` (nghĩa lệch, cách đọc lệch, Hán Việt lệch,
  từ không có trong nguồn, emoji > Unicode 12, câu dùng từ chưa dạy); test với dữ liệu giả
- [ ] 4. Chạy đối chiếu 126 từ + 49 câu MVP; chủ sản phẩm duyệt báo cáo; sửa dữ liệu theo kết quả duyệt — **chờ chủ sản phẩm
  duyệt**: đã chạy, báo cáo `docs/content-review/2026-12-01.md` (126 từ, 52 câu: dữ liệu hiện có 24 câu en + 28 câu ja, không
  phải 49), 12 dòng cần xem; CS-Q1…Q3, CS-Q1b đã chốt 2026-12-01 (CS-18…20, đã áp dụng). Dữ liệu chỉ đổi theo CS-18, CS-19; các dòng khác của báo cáo chưa sửa
- [x] 5. Kiểu mới (`cefr`, `jlpt`, `itLevel`, `exampleSource`, `Region.tier`, `Region.status`) + `validate*` + test; gắn cấp cho
  từ MVP — `cefr` / `jlpt` / `itLevel` / `exampleSource` + `validateDeck`; `Region.tier` / `Region.status` + `TIERS` +
  `validateRegions` đặt tên, kiểu và lời báo lỗi trùng nhánh `feat/mvp-progress` (f3bba15) để rebase ít xung đột; gắn cấp bằng
  `pnpm content-sources tag-levels` cho từ nguồn ghi đúng một cấp (9 từ en nhiều cấp gắn theo `pos`, CS-18)
- [x] 6. Tài liệu đợt 1: `AGENTS.md` mục 4, `docs/content-authoring.md` (quy trình), kịch bản Q-4; DoD
  (`docs/dod/content-sources-wave1_2026-11-30.md`)

## Đợt 2 — Tầng đầu mỗi đảo (A1, N5, IT trẻ em)

Nhánh `feat/content-sources-wave2` từ `main` mới nhất (sau PR #11 `feat/english-accent` nếu đã merge — cần cho việc 13). Rà
2026-12-01: phần đã có ở đợt 1 / `mvp-progress` (`Region.tier` / `status`, `TIERS`, `regionsOf` / `tiersOf`, ẩn vùng `draft`,
luật mở tầng, `released-level-ids.json`) **không làm lại** — xem `requirements.md` "Hiện trạng cho đợt 2". Mọi câu đợt 2
(CS-Q5…CS-Q22) đã chốt 2026-12-02. Khối lượng ước: ≈ 1.740 từ mới, ≈ 93 vùng, ≈ 560 màn, ≈ 13.000 đoạn âm thanh,
≈ 170–250 MB (`design.md` "Khối lượng tầng đầu").

Thứ tự: 7 → 8 → 10 → 11 → 13 → 14; 12 làm song song sau 7. Việc 9 không làm ở đợt 2 (CS-Q16).

- [x] 7. Khuôn vùng theo tầng (`packages/content`)
  - [x] 7.1 Tách `regions/<môn>.json` thành `regions/<môn>/<tầng>.json` (vùng MVP vào `en/A1.json`, `ja/N5.json`,
    `it/kids.json`, giữ id, không ghi `tier` = tầng đầu); `regions.ts` gộp theo thứ tự `TIERS`, vẫn import tĩnh (CS-Q18).
    Sửa `scripts/export-speech-list.ts` nếu đổi đường dẫn. Test: `regions.test.ts` (thứ tự gộp, đủ vùng), `released.test.ts`
    xanh không sửa.
  - [x] 7.2 `validateRegionShape` theo tầng: bỏ `REGION_SHAPE.regions` (`validate.ts:219`, `:227`); từ mới chỉ một lần trong
    đảo; Xếp Câu chỉ dùng từ đã dạy (hoặc chỉ báo ở `content-check` nếu tách từ tiếng Nhật không chắc); `gameOrderErrors`
    (QĐ-2): 6 màn 6 trò, màn đầu vùng sau khác màn cuối vùng trước (CS-Q5), tối đa một màn `write` ở màn 5–6 (CS-Q6), không
    màn trùm (CS-Q7). Test: `validate-shape.test.ts` sửa ca "đúng 2 vùng", thêm ca 3+ vùng, từ mới lặp, câu dùng từ chưa dạy,
    trùng trò trong vùng, trùng trò qua ranh giới vùng, 2 màn `write`, `write` ở màn 1–4, màn `boss`.
  - [x] 7.3 Sửa vùng MVP lặp trò, giữ mã màn (CS-Q8): `en-r2-l3` → `listen`, `en-r2-l4` → `star`; `it-r1-l5` → `star`;
    `it-r2-l3` → `match`, `it-r2-l5` → `memory`, `it-r2-l6` → `rain` (từ lập trình); mê cung `it-m-03`…`it-m-06` để dành cho
    vùng IT mới. Test: `content.test.ts` (qua `validateRegions` + `validateRegionShape` mới), `released.test.ts`, E2E bản đồ đảo.
  - Ghi chú (2026-12-02): `regions.ts` gộp `TIER_FILES` bằng `mergeTiers`; Xếp Câu tiếng Anh kiểm bằng
    `sentenceItemResolver` (`src/sentenceWords.ts`, bộ tách dùng chung với `content-check`), tiếng Nhật chỉ báo ở
    `content-check`; 4 màn Xếp Câu MVP (`LEGACY_SENTENCE_LEVELS`) dùng từ chức năng chưa dạy nên không kiểm luật câu — **cần
    chủ sản phẩm xác nhận**. `released.test.ts` sửa: so với màn của vùng đã duyệt, thêm kiểm mã màn `draft` không nằm trong
    danh sách phát hành. Thêm `playableRegions` / `findPlayableLevel` (bỏ vùng `draft`).
- [x] 8. `build-tiers` (`tools/content-sources/src/buildTiers.ts`, lệnh `pnpm content-sources build-tiers <môn> <tầng>`) —
  sau 7
  - [x] 8.1 Chọn và xếp từ của tầng: en từ CEFR-J A1 (theo `pos`, CS-18), gom theo nhóm chủ đề, mục không có nhóm để AI gắn
    nhóm (D-5, CS-Q11); ja từ Waller N5 gom theo chủ đề (CS-Q12), viết kanji chỉ khi mọi chữ thuộc 79 kanji N5 (CS-Q13),
    `reading` lấy từ cột kana của Waller (CS-Q16); it từ GDPT lớp 3–5 + từ MVP hợp trẻ em (CS-Q14); giữ id và nội dung từ đã
    có; ≈ 20 từ mới / vùng, ≤ 5 từ / màn, 4 màn dạy (CS-Q10). Test với dữ liệu giả + `fixtures/`: gom nhóm, mục không nhóm,
    quy tắc kanji, giữ từ có sẵn, số vùng.
  - [x] 8.2 Chọn trò cho từng màn (QĐ-2, `design.md` "Cách `build-tiers` chọn trò"): chỉ trò `gameAllowed` và có nội dung;
    ja một màn Vẽ Kana mỗi vùng tới khi hết 92 chữ, it một màn mê cung mỗi vùng (CS-Q9); xoay vòng điểm bắt đầu; ghi vùng
    `status: 'draft'`, id vùng nối tiếp; in danh sách thẻ / câu / mê cung cần soạn. Test: mỗi vùng sinh ra qua
    `validateRegionShape`, ca đảo hết kana, ca thiếu mê cung, ca chạy lại không đổi vùng đã `reviewed`.
  - Ghi chú: chạy lại chỉ **nối** vùng mới (vùng `draft` đã soạn cũng giữ), `--regions N` để soạn theo lô; nhóm chủ đề AI gắn ở
    `tools/content-sources/data/topics/<môn>-<tầng>.csv`; từ chức năng (hạn định từ, đại từ, giới từ, liên từ không có nhóm)
    rải ≈ 4 từ mỗi vùng; IT gom theo mạch GDPT, từ MVP thêm vào tầng trẻ em ở `IT_KIDS_EXTRA` (bỏ `function`, `database` và
    nhóm đám mây — **cần chủ sản phẩm xác nhận**).
- [x] 9. ~~File BY-SA `sources/*.json`~~ — **không làm ở đợt 2** (CS-Q16, 2026-12-02): `reading` lấy từ Waller (CC BY),
  `hanViet` AI soạn + đối chiếu, JMdict chỉ đối chiếu. Làm khi app cần hiện dữ liệu chỉ nguồn BY-SA có.
- [x] 10. Câu Tatoeba (`tools/content-sources/src/examples.ts`): thêm Tatoeba tiếng Anh (`eng_sentences_detailed` hoặc bản
  xuất theo id cần dùng — kiểm ổ trống trước, cache hiện ≈ 27 MB) vào `src/sources.ts`; chọn câu ví dụ qua bộ lọc (en ≤ 8 từ,
  ja ≤ 15 ký tự, chỉ chứa từ của tầng đầu, có bản dịch Việt trực tiếp hoặc qua tiếng Anh — CS-Q15); ghi `examples/<môn>.json`
  + `exampleSource`; sinh `credits.json`. Câu Xếp Câu không lấy từ Tatoeba. Test: bộ lọc độ dài / từ của tầng, giấy phép
  CC BY / CC0, `viFrom`, `credits.json` đủ mọi câu có `exampleSource` (test `packages/content`).
  - Ghi chú: lệnh `pnpm content-sources examples <en|ja>`; nguồn `tatoeba-eng` / `tatoeba-eng-cc0` đã khai báo nhưng **chưa
    tải** (ổ C còn < 2 GB) nên tiếng Anh chưa có câu Tatoeba (AI viết); chỉ lấy câu có bản dịch Việt trực tiếp (`viFrom:
    'tatoeba'`, người viết bản dịch Việt cũng được ghi công trong `examples/` và `credits.json`); thêm lọc `UNSAFE` (câu
    người lớn) và chữ katakana phải là từ của tầng. Bản dịch qua tiếng Anh (`viFrom: 'ai'`) chưa làm (cần bản xuất tiếng Anh).
- [ ] 11. Soạn tầng đầu (D-4) — sau 8, 10
  - [ ] 11.1 `build-tiers` cho en A1, ja N5, it kids → vùng `draft` — **một phần (2026-12-02)**: it kids đủ tầng (it-r3…it-r6,
    hết từ); en A1 2 vùng (en-r3, en-r4; còn 989 từ ≈ 50 vùng); ja N5 2 vùng (ja-r3, ja-r4; còn 590 từ ≈ 30 vùng, cần AI gắn
    nhóm chủ đề cho 589 từ ở `data/topics/ja-N5.csv` trước khi dựng tiếp). **2026-12-09 (nhánh `feat/content-tier1`):** ja N5
    đủ tầng (ja-r5…ja-r34, 30 vùng, 582 từ; mọi từ đã có nhóm ở `data/topics/ja-N5.csv`, 8 từ nhóm `skip` chờ chủ sản phẩm:
    たべる trùng 食べます, ゆく trùng 行く, ふろ trùng おふろ, おさけ, たばこ, はいざら, すう, しぬ); en A1 thêm en-r5…en-r7 (60 từ;
    còn 929 từ ≈ 47 vùng, 488 từ chưa có nhóm ở `data/topics/en-A1.csv` — gắn trước lô en sau). Công cụ: nhóm `skip`
    (`SKIP_TOPIC`), `wallerForms` tách cả khoảng trắng (`じゅう とお`, `見る 観る`), `formatJson` tính dấu phẩy cuối như Prettier
    **2026-12-09 lượt 2 (nhánh `feat/content-tier1-en`):** en A1 đủ tầng — nhóm chủ đề AI gắn cho 488 từ còn thiếu ở
    `data/topics/en-A1.csv` (34 nhóm CEFR-J + 5 nhóm thêm như ja: Actions, Adverbs and connectors, Directions and position,
    Numbers, Time; trợ động từ / từ để hỏi gắn `function`), 42 từ nhóm `skip` chờ chủ sản phẩm (dạng của be / do / have, rút gọn
    'm / 're / 's, từ trùng thẻ như mommy, thanks, couch, trousers, soccer, store, và kill, pray, war, smoking, coke, bar,
    church, temple); `build-tiers en A1` → en-r8…en-r52 (45 vùng, 887 từ). Công cụ: `build-tiers` bỏ từ loại CEFR-J ngoài
    `PARTS_OF_SPEECH` (be-verb, modal auxiliary…; `to` lấy preposition)
  - [ ] 11.2 (một phần: soạn xong mọi thẻ / tên vùng / câu của it-r3…r6, en-r3…r4, ja-r3…r4 — 70 thẻ IT, 40 thẻ en, 40 thẻ
    ja, 19 câu Xếp Câu en, 11 câu ja; mê cung dùng lại `it-m-03`…`it-m-06`, chưa cần mê cung mới; 2026-12-09: ja-r5…r34 — 582
    thẻ, 221 câu Xếp Câu, 24 câu Tatoeba giữ lại; en-r5…r7 — 60 thẻ, 30 câu; lượt 2: en-r8…r52 — 887 thẻ, 450 câu Xếp Câu
    tự viết, chưa có câu Tatoeba tiếng Anh vì chưa tải `tatoeba-eng`) AI soạn cả tầng: nhóm chủ đề cho mục chưa có (CS-Q11, CS-Q12), `meaningVi`, ví dụ (Tatoeba qua bộ lọc hoặc tự
    viết), `explainVi`, emoji ≤ Unicode 12, `hanViet`, tên vùng vi + ngôn ngữ đích, ≈ 880 câu Xếp Câu, mê cung mới (CS-Q9) —
    viết cho trẻ nghe (`docs/content-authoring.md` mục 3)
  - [ ] 11.3 (đã chạy cho lô này: `docs/content-review/2026-12-03.md`, test `@study/content` xanh; lô 2026-12-09:
    `docs/content-review/2026-12-09.md`, chạy lại sau lượt en 2: 222 dòng) `pnpm content-check` + `pnpm --filter @study/content test` xanh → báo cáo `docs/content-review/<ngày>.md`
  - [ ] 11.4 Chủ sản phẩm duyệt một lần (D-3; nay theo lô, phase-2 P2-Q22 / việc 10) → sửa theo duyệt → vùng được duyệt đổi `status: 'reviewed'`, nối mã màn vào cuối
    `released-level-ids.json`. Test: `released.test.ts`, `content.test.ts`, E2E bản đồ với dữ liệu thật.
- [ ] 12. App — sau 7, song song với 8–11
  - [x] 12.1 `playLevel` (`apps/game/src/App.vue:195-199`) không mở màn thuộc vùng `draft`; unit test
  - [x] 12.2 (app không có router: màn `credits` trong `App.vue`, nút Back / quay lại về Cài đặt) Màn "Nguồn dữ liệu" riêng, route `/credits`, mở từ nút trong Cài đặt (CS-Q17): đọc `credits.json` (nguồn có dữ
    liệu trong app + giấy phép, ghi công Tatoeba có ô tìm), chuyển ghi công KanjiVG vào, link qua cổng phụ huynh; unit test +
    E2E offline (khổ điện thoại + máy tính)
  - [ ] 12.3 (chưa làm được: vùng mới còn `draft` nên bản đồ vẫn 2 vùng mỗi đảo; làm sau khi duyệt) Xem ảnh chụp E2E bản đồ với dữ liệu tầng đầu thật (≈ 34–54 vùng), giữ giao diện hiện có; thấy vấn đề thì hỏi lại
    chủ sản phẩm (CS-Q22)
- [ ] 13. Âm thanh tầng đầu — sau 11 (vùng đã duyệt) và PR #11
  - [x] 13.1 (đã có trên `main` từ PR #13 `fix/english-voice-order`) `tools/tts/voices.json`: `en-kokoro-emma` (UK) đứng đầu tiếng Anh, chỉ tạo giọng này cho tiếng Anh ở tầng đầu
    (CS-Q21, chốt luôn Q-17); test `pickBundledVoices` (`apps/game/src/audio/bundle.test.ts`) đóng gói đúng giọng UK
  - [ ] 13.2 (2026-12-02 chỉ chạy `pnpm speech-list`: 1.790 đoạn, gồm cả vùng `draft`; chưa chạy `tools/tts` — ổ đầy) `pnpm speech-list` + `tools/tts` tạo ≈ 13.000 đoạn (kiểm ổ trống, ≈ 5 GB cho bộ đọc); đo dung lượng thật theo
    giọng, ghi vào `docs/audio.md` và `design.md`. Test: `python -m unittest`, `bundle.test.ts` xanh với manifest thật.
  - [ ] 13.3 Viết spec Play Asset Delivery `install-time` (trong `mvp-android` hoặc spec mới; giữ AAC 48 kbps, không nâng
    ngưỡng) trước khi phát hành tầng đầu trên Android (CS-Q19); build AAB, `pnpm --filter @study/game app:size <aab>`
  - [x] 13.4 Web: `warmAudioCache` tải hết âm thanh tầng đầu, gọi `navigator.storage.persist()` ngay lần tải đầu (CS-Q20);
    test `offlineCache` + E2E offline
- [ ] 14. (tài liệu đợt này đã cập nhật: content-authoring mục 6, 9, 10; AGENTS.md mục 4; audio.md; kịch bản mục 3, 7;
  feature-checklist; docs/ai/00-overview; DoD `docs/dod/content-sources-wave2_2026-12-02.md`. Còn: `docs/mobile-app.md` mục 9
  cùng việc 13.3) Tài liệu + DoD: `docs/content-authoring.md` mục 6, 10 (khuôn theo tầng, quy tắc khác trò, `build-tiers`, câu
  Tatoeba, `reading` lấy từ Waller), `AGENTS.md` mục 4 (lệnh `build-tiers`), `docs/audio.md`, `docs/mobile-app.md` mục 9
  (PAD), kịch bản mục 3, 7 (tầng) và 10.3 / 12 (Q-17 chốt theo CS-Q21), `docs/feature-checklist.md`, `docs/ai/`; DoD bằng skill
  `dod-report` (`docs/dod/content-sources-wave2_<ngày>.md`)

## Đợt 3 trở đi — Mỗi đợt một tầng mỗi đảo (A2/N4/phổ thông, B1/N3/nhập môn, B2/chuyên nghiệp)

- [ ] 15. Lặp việc 8, 10, 11, 13 cho tầng tiếp theo (thêm tầng vào `TIERS`)
- [ ] 16. (Khi có tầng thứ hai) âm thanh web theo tầng: manifest theo tầng, tải khi mở tầng, `navigator.storage.persist()`;
  tách chunk chữ theo tầng (Yêu cầu 6.3, CS-Q18); test `offlineCache` + E2E
- [ ] 17. (Spec `mvp-android`) asset pack Play Asset Delivery theo tầng
- [ ] 18. Mỗi bản phát hành: `pnpm content-sources fetch` làm mới JMdict / KANJIDIC2, chạy lại `content-check` (EDRDG)
