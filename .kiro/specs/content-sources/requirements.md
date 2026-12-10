# Đối chiếu nội dung bài học với nguồn mở

Ngày: 2026-11-19. Nhánh `docs/content-sources`. Dựa trên `main` sau PR #5 (`feat/mvp-games`, merge 2026-11-19).
Rà lại cho **đợt 2** ngày 2026-12-01 (nhánh `docs/phase2-specs`, từ `main` 6c5b653 sau PR #7 `mvp-progress`, #8
`mvp-android`, #10 đợt 1): mục "Hiện trạng cho đợt 2", QĐ-2, CS-Q5…CS-Q22 (chốt 2026-12-02), Yêu cầu 2, 4–6 và Yêu cầu 8.

## Giới thiệu

Nội dung bài học (từ, nghĩa tiếng Việt, cách đọc, âm Hán Việt, câu ví dụ, giải thích, câu Xếp Câu) hiện do AI soạn nháp từ
kiến thức của mô hình, không lấy từ nguồn nào cụ thể, và chưa bám CEFR / JLPT (kịch bản Q-4). Người dùng chọn (2026-11-19):
**đối chiếu nội dung với nguồn mở có giấy phép dùng thương mại**, rồi mở rộng thành **lấy toàn bộ từ vựng theo cấp từ các
nguồn đó** (CEFR-J A1–B2, JLPT N5–N3, thuật ngữ IT 4 cấp), soạn phần tiếng Việt bằng AI và chủ sản phẩm duyệt.

## Hiện trạng (đã rà trong nhánh `feat/mvp-games`)

| Phần | Số lượng | Nơi | Nguồn hiện tại |
|---|---|---|---|
| Từ tiếng Anh | 45 từ, đủ ví dụ + giải thích | `packages/content/data/en.json` | AI nháp |
| Từ tiếng Nhật | 40 từ, 7 từ có kanji kèm `hanViet`, 39 có ví dụ | `packages/content/data/ja.json` | AI nháp |
| Thuật ngữ IT | 41 từ, đủ giải thích | `packages/content/data/it.json` | AI nháp |
| Câu Xếp Câu | en 23, ja 26 | `packages/content/data/sentences/` | AI nháp |
| Nét kana | 92 chữ | `packages/content/vendor/kanjivg/` | KanjiVG, CC BY-SA 3.0 (đã ghi công ở Cài đặt) |

- Kiểm hiện có chỉ là định dạng (`packages/content/src/validate.ts`: thiếu trường, trùng id, kanji phải có `reading` +
  `hanViet`, đáp án tiếng Nhật chỉ gồm かな). Không có bước nào kiểm **đúng nghĩa**.
- Trường cấp độ (CEFR / JLPT) chưa có trong `LearnItem` (`packages/content/src/types.ts`).

## Hiện trạng cho đợt 2 (rà 2026-12-01, `main` 6c5b653)

Đã có, đợt 2 **không làm lại**:

| Phần | Nơi | Làm ở |
|---|---|---|
| `cefr`, `pos`, `jlpt`, `itLevel`, `exampleSource` trong `LearnItem` | `packages/content/src/types.ts:51-78` | Đợt 1 (việc 5) |
| `Region.tier?`, `Region.status?` (`draft` / `reviewed`) | `packages/content/src/types.ts:101-114` | Đợt 1 + `mvp-progress` |
| `TIERS` (mỗi đảo một tầng: `A1` / `N5` / `kids`), tên tầng, `tierLabel` | `packages/content/src/regions.ts:23-56` | `mvp-progress` |
| `tiersOf`, `regionTier`, `regionsOf` (bỏ vùng `draft`) | `packages/content/src/regions.ts:58-70` | `mvp-progress` |
| Kiểm `tier` thuộc `TIERS`, `status` hợp lệ, id vùng `<môn>-r<order>` | `packages/content/src/validate.ts:182-188` | Đợt 1 |
| Luật mở tầng → vùng → màn, bỏ vùng `draft`, màn cổng theo thứ tự phát hành | `packages/content/src/progress/unlock.ts:63-115` | `mvp-progress` |
| Nhiệm vụ hôm nay bỏ vùng `draft` | `packages/content/src/progress/mission.ts:74-76` | `mvp-progress` |
| Không đổi / chỉ nối thêm mã màn đã phát hành | `packages/content/data/released-level-ids.json`, `src/released.test.ts` | `mvp-progress` |
| Hàng nút tầng, danh sách vùng của tầng, tự cuộn tới màn đang chơi | `apps/game/src/views/IslandView.vue:192-207`, `:171-174`, `:249-292` | `mvp-progress` |
| Bộ đọc mọi nguồn, `fetch` / `check` / `tag-levels`, báo cáo đối chiếu | `tools/content-sources/src/`, `docs/content-review/2026-12-01.md` | Đợt 1 |

Còn thiếu cho đợt 2:

- `validateRegionShape` còn đòi **đúng 2 vùng** mỗi đảo (`REGION_SHAPE.regions = 2`, `packages/content/src/validate.ts:219`,
  `:227`; test `src/validate-shape.test.ts:28-33`). Chưa có lệnh `build-tiers` (`tools/content-sources/src/cli.ts:36-39` chỉ có
  `fetch`, `check`, `tag-levels`).
- Dữ liệu vẫn **import tĩnh** một file mỗi đảo (`packages/content/src/regions.ts:1-5`, `src/decks.ts:1-3`); app precache mọi
  `json` (`apps/game/vite.config.ts:66`). Chưa có `regions/<môn>/<tầng>.json`, `examples/`, `sources/`, `credits.json`.
- `fetch` chưa có Tatoeba tiếng Anh (`eng_sentences_detailed`) và Wiktionary (`tools/content-sources/src/sources.ts:143-147`
  chỉ có `vie`, `jpn`, liên kết `vie-eng`, `vie-jpn`).
- Chương trình GDPT mới chép lớp 3–5 (70 thuật ngữ: lớp 3: 37, lớp 4: 19, lớp 5: 14 —
  `tools/content-sources/data/gdpt-2018-informatics.csv`).
- "Nguồn dữ liệu" hiện là một nhóm trong Cài đặt, chỉ có KanjiVG (`apps/game/src/views/SettingsView.vue:180-203`).
- Âm thanh: `apps/game/public/audio/manifest.json` vẫn rỗng (chưa chạy `tools/tts`); `tools/tts` nén AAC **48 kbps** mono
  (`tools/tts/generate.py:207`), không phải 32 kbps như ước cũ ở "Tra thêm". App Android đóng gói giọng đứng đầu mỗi ngôn ngữ
  trong `tools/tts/voices.json` (`apps/game/src/audio/bundle.ts:16`), ngưỡng AAB 150 MB (`docs/mobile-app.md` mục 9).
- Giọng UK (CS-21) nằm ở nhánh `feat/english-accent` (PR #11, chưa merge): giọng UK là `en-kokoro-emma`, nhưng `voices.json`
  của nhánh đó vẫn để `en-vieneu-1` đứng đầu tiếng Anh, nên bản app sẽ đóng gói VieNeu chứ không phải UK (CS-Q21). Kịch bản
  Q-17 (giọng tiếng Anh) vẫn ghi "chờ chốt" (`docs/game-design.md:319`, `:557`).
- Vùng MVP lặp trò (liên quan QĐ-2): `en-r2` có 3 màn Ghép Đôi (l1, l3, l4; l3–l4 liền nhau), `it-r1` 2 màn mê cung (l3, l5),
  `it-r2` 4 màn mê cung (l2–l3, l5–l6 liền nhau); `en-r1`, `ja-r1`, `ja-r2` không lặp (bảng ở `design.md`, mục "Mỗi màn một
  trò khác").
- Tầng đầu mỗi đảo hiện chỉ có 2 vùng MVP (không ghi `tier` = tầng đầu): en 45 từ (38 từ A1), ja 40 từ (23 từ N5), it 41 từ
  (chưa gắn `itLevel`; 11 từ trùng GDPT lớp 3–5). Ước khối lượng cả tầng: `design.md`, mục "Khối lượng tầng đầu".

## Nguồn đã tra (2026-11-19, không phải tư vấn pháp lý)

| Nguồn | Cho ta | Giấy phép | Dùng thương mại | Ghi chú |
|---|---|---|---|---|
| [CEFR-J Wordlist 1.6](https://www.cefr-j.org/download.html) | Cấp A1–B2 cho từ tiếng Anh | Cho phép kể cả thương mại, **ghi nguồn** | Được | Không ShareAlike. Ghi: "The CEFR-J Wordlist Version 1.6, Tono Laboratory, TUFS" |
| [NGSL 1.2](https://www.newgeneralservicelist.com/new-general-service-list) | Tần suất ~2.800 từ tiếng Anh | CC BY-SA 4.0 | Được | ShareAlike nếu chép dữ liệu vào app |
| Oxford 3000 / 5000 | — | © OUP, cần hợp đồng | **Không** | Bản "MIT" trên GitHub không thay được giấy phép |
| Cambridge English Vocabulary Profile | — | Chỉ phi thương mại | **Không** | |
| [Wiktionary](https://en.wiktionary.org/wiki/Wiktionary:Copyrights) | Gợi ý nghĩa tiếng Việt | CC BY-SA 4.0 + GFDL | Được | Phần dịch tiếng Việt thưa, chỉ dùng tham khảo |
| FreeDict, WikDict, từ điển Hồ Ngọc Đức | — | Không có cặp Anh–Việt / giấy phép dữ liệu không rõ | **Không** | |
| [JMdict / KANJIDIC2](https://www.edrdg.org/edrdg/licence.html) | Cách đọc, nghĩa tiếng Anh của từ Nhật; kanji; KANJIDIC2 có trường âm `vietnam` | CC BY-SA 4.0 (EDRDG) | Được | Nếu phân phối dữ liệu: ghi công ở **màn riêng trong menu**, kèm giấy phép, **cập nhật định kỳ**. Không có nghĩa tiếng Việt |
| [Unihan `kVietnamese`](https://www.unicode.org/reports/tr38/) | Âm đọc tiếng Việt của chữ Hán | Giấy phép Unicode (thoáng) | Được | Không tách Hán Việt với Nôm → chỉ để kiểm chéo |
| Danh sách JLPT N5–N3 của Jonathan Waller (tanos) | Cấp JLPT ước lượng | CC BY (đã đọc bản lưu trữ, xem "Tra thêm") | Được | Không có danh sách JLPT chính thức từ 2010 |
| Mazii và các từ điển Nhật–Việt khác | — | Độc quyền | **Không** | Không có từ điển Nhật–Việt mở |
| [Tatoeba](https://tatoeba.org/en/terms_of_use) | Câu ví dụ có bản dịch | CC BY 2.0 FR (mặc định), một phần CC0 | Được | Ghi công **từng câu** (người viết + giấy phép); **không dùng âm thanh** (có thể phi thương mại). Số câu tiếng Việt chưa đếm |
| Wikipedia | Kiểm giải thích IT | CC BY-SA 4.0 | Được | Viết lại bằng lời mình thì không ShareAlike; chép nguyên văn thì có |
| FOLDOC; bảng thuật ngữ AWS / Google Cloud | — | GFDL / giữ mọi quyền | Không chép | Tên thuật ngữ dùng tự do; không chép định nghĩa |

### Tra thêm (2026-11-19, đợt 2)

- **Danh sách Waller (CS-3): giấy phép đã kiểm.** Bản lưu trữ
  http://web.archive.org/web/20121216045735/http://www.tanos.co.uk:80/jlpt/sharing/ ghi: "Everything on this site (that I'm
  not selling), is licenced under Creative Commons "BY" … use anything here however you like (commercial or non-commercial),
  but credit my site." Có N3. Ước: N5 ~670 từ / ~80 kanji, N4 ~580 / ~167, N3 ~1.800 / ~368.
- **CEFR-J 1.6:** A1 1.068 · A2 1.352 · B1 2.353 · B2 2.692 từ (6.868 từ, 7.801 mục theo từ loại); có từ loại và nhóm chủ đề.
  Ghi nguồn: "The CEFR-J Wordlist Version 1.6. Compiled by Yukio Tono, Tokyo University of Foreign Studies. Retrieved from
  https://www.cefr-j.org/download.html on <ngày>."
- **Tatoeba (bản xuất 14/11/2026):** tiếng Việt 33.343 câu (gần như toàn bộ CC BY, CC0 = 0), tiếng Nhật 249.275, tiếng Anh
  2.049.947. Liên kết dịch trực tiếp: Việt→Anh 23.277, Việt→Nhật 8.477 (thêm được qua tiếng Anh). Tác giả từng câu có trong
  `sentences_detailed`. Câu Nhật–Anh từ Tanaka Corpus là public domain.
- **Tổng từ dự kiến:** tiếng Anh 6.868 + tiếng Nhật ~3.050 từ / ~615 kanji (+ IT).
- **Âm thanh (ước, AAC 32 kbps, 2,5 s / đoạn):** 8.000 từ × 6 đoạn ≈ 480 MB; thêm câu ví dụ → **≈ 0,7–1,1 GB**.
  Google Play: gói gốc tối đa 500 MB, mỗi asset pack ≤ 1,5 GB, install-time ≤ 4 GB → đóng gói toàn bộ được bằng Play Asset
  Delivery. Web PWA: trình duyệt cho mỗi trang tới ~60% ổ trống (Chrome, Safari 17+), nhưng precache 0,7–1 GB nghĩa là lần
  mở đầu phải tải chừng đó, và dữ liệu có thể bị xoá khi máy thiếu chỗ nếu không xin lưu lâu dài.
- **Nguồn thuật ngữ IT (CS-15):**

  | Nguồn | Nội dung | Giấy phép | Dùng được |
  |---|---|---|---|
  | Wikipedia "Glossary of computer science" + bài vi/ja | ~400+ thuật ngữ, mức đại học, không chia cấp | CC BY-SA 4.0 | Được (file BY-SA riêng) |
  | Wiktionary (chuyên mục Computing) | Hàng nghìn từ, nhiều bản dịch vi/ja | CC BY-SA 4.0 | Được (file BY-SA riêng) |
  | Chương trình GDPT 2018 môn Tin học (Thông tư 32/2018) | Lớp 3–12, theo lớp, ít thuật ngữ | Văn bản pháp quy không được bảo hộ quyền tác giả (Luật SHTT điều 15, đã kiểm bản hợp nhất 2026 — xem "Chờ chốt"); **SGK Tin học có bản quyền, không lấy** | Được (suy luận) |
  | CS Unplugged | Hoạt động cho trẻ, không có danh sách từ riêng | CC BY-SA 4.0 | Được nhưng ít giá trị |
  | Đề cương ITパスポート / 基本情報 (IPA) | ~1.000+ thuật ngữ, chia mức nhập môn / chuyên nghiệp | © IPA, chưa thấy cho phép chép | **Chưa được**, phải hỏi IPA |
  | Microsoft Terminology (TBX) | Việt 28.828, Nhật 58.715 mục | Không có file giấy phép | **Chỉ tham khảo khi biên tập** |
  | Code.org, CSTA | Từ vựng K-12 | CC BY-NC-SA (phi thương mại) | **Không** |

**ShareAlike (BY-SA) nghĩa là gì với ta:** chỉ áp cho dữ liệu, không áp cho code app. Nhưng file nội dung nào **chép hoặc
trộn** mục từ nguồn BY-SA (JMdict, NGSL, Wiktionary, Wikipedia) thì file đó phải mở theo BY-SA: ai lấy được file từ APK /
web đều được dùng lại, ta không cấm được. Chỉ **đối chiếu để sửa lỗi** (một cách đọc, một nghĩa ngắn là sự thật, không có
bản quyền) thì không kéo theo ShareAlike, nhưng không được chép hàng loạt.

**Không nguồn mở nào cho nghĩa tiếng Việt đủ tốt** (cả Anh–Việt lẫn Nhật–Việt): nghĩa tiếng Việt cuối cùng vẫn cần người duyệt.

## Quyết định đã thống nhất

- **QĐ-1 (2026-11-19):** đối chiếu nội dung với nguồn mở có giấy phép dùng thương mại (không dùng nguồn phi thương mại hoặc
  không rõ giấy phép).
- **QĐ-2 (2026-12-01, chủ sản phẩm):** nguyên văn: *"để tạo hứng thú thì mỗi bài học nên là một màn game khác nhau để tránh
  nhàm chán"*. Áp vào cách `build-tiers` chọn trò cho từng màn (việc 8, `design.md` mục "Mỗi màn một trò khác"): các màn trong
  một vùng dùng trò khác nhau, không lặp một khuôn mãi. Quy tắc cụ thể chốt 2026-12-02 ở CS-Q5…CS-Q9 (cuối mục này).

Các câu CS-1…CS-10 chốt ngày 2026-11-19 (người dùng trả lời trực tiếp):

- **CS-1 — Nguồn BY-SA (JMdict, KANJIDIC2, NGSL, Wiktionary, Wikipedia): ~~chỉ đối chiếu~~ → được chép vào app (sửa
  2026-11-19, người dùng chọn).** Dữ liệu chép từ nguồn BY-SA nằm trong **file riêng** (vd. `data/sources/jmdict-*.json`),
  chấp nhận file đó mở theo CC BY-SA (ai lấy được file đều được dùng lại); file nội dung do dự án soạn giữ riêng. Bắt buộc
  theo EDRDG: màn ghi công riêng trong menu, kèm giấy phép, cập nhật JMdict / KANJIDIC2 mỗi bản phát hành. Code app không bị
  ảnh hưởng.
- **CS-2 — Cấp độ tiếng Anh: CEFR-J 1.6** là nguồn chính, NGSL chỉ xem tần suất. Không dùng Oxford / Cambridge.
- **CS-3 — Cấp độ tiếng Nhật: danh sách Waller**, ghi "ước lượng, không chính thức"; chỉ dùng sau khi đọc được trang giấy
  phép gốc (bản lưu trữ) — **đã đọc: CC BY, cho phép thương mại, ghi công trang tanos.co.uk**. Phạm vi N5–N3 (CS-10).
- **CS-4 — Âm Hán Việt:** kiểm chéo bằng KANJIDIC2 (`vietnam`) và Unihan `kVietnamese`; lệch thì vào danh sách người duyệt.
- **CS-5 — Câu ví dụ: được lấy câu Tatoeba CC BY và CC0** (chỉ chữ, không lấy âm thanh). Câu lấy từ Tatoeba lưu kèm id câu,
  người viết và giấy phép; app có danh sách ghi công từng câu trong mục "Nguồn dữ liệu".
- **CS-6 — Chủ sản phẩm duyệt nghĩa tiếng Việt** (hoặc người được giao, biết tiếng Nhật cho đảo Nhật), theo danh sách chỗ nghi
  sai mà công cụ đánh dấu.
- **CS-7 — Script `pnpm content-check`:** tải nguồn về cache không commit (`tools/content-sources/.cache/`, theo `design.md`), so với dữ liệu, ghi
  báo cáo `docs/content-review/<yyyy-mm-dd>.md`; chạy tay khi thêm nội dung, không chạy trong CI.
- **CS-8 — Thêm trường không bắt buộc `cefr` (en) / `jlpt` (ja) vào `LearnItem`**, dùng cho báo cáo và soạn vùng sau; chưa
  đổi cách chơi. Sửa quyết định Q-4 trong kịch bản ("chưa bám CEFR / JLPT") cùng commit với code.
- **CS-9 — Ghi công trong app:** mục "Nguồn dữ liệu" ở Cài đặt thêm CEFR-J và ghi công Tatoeba (CS-5); nguồn chỉ dùng đối chiếu
  ghi ở `docs/content-authoring.md`.
- **CS-10 — Phạm vi đợt này:** ~~toàn bộ nội dung MVP~~ → mở rộng (2026-11-19): ngoài đối chiếu 126 từ, 49 câu của MVP,
  **lấy toàn bộ từ vựng theo cấp từ nguồn**: tiếng Anh CEFR-J A1–B2, tiếng Nhật JLPT N5–N3 (danh sách Waller, điều kiện CS-3)
  cùng kanji của các cấp đó, câu Tatoeba (CC BY / CC0) chứa các từ đó. Ước khoảng 6.000–8.000 từ. Nguồn không có bài học
  hay câu hỏi sẵn: câu hỏi trong game sinh từ từ vựng như hiện nay.
- **CS-11 — Nghĩa, ví dụ, giải thích tiếng Việt cho từ lấy về:** AI soạn theo từng vùng, `pnpm content-check` đánh dấu chỗ
  nghi sai, chủ sản phẩm duyệt từng vùng; **vùng chưa duyệt không hiện cho người chơi**.

- **CS-12 — Tầng theo cấp:** mỗi cấp (A1, A2, B1, B2 / N5, N4, N3) là một **tầng** gồm nhiều vùng; giữ 6 màn / vùng và ≤ 5 từ
  mới / màn (CK-11). Đi hết tầng này mới tới tầng sau. Sửa kịch bản mục 3 và 7 ("8 vùng mỗi đảo") cùng commit với code.
- **CS-13 — Không giới hạn cấp theo tuổi:** mọi nhóm tuổi học mọi cấp; nhóm tuổi chỉ đổi tốc độ, số lượng, cỡ chữ như hiện nay.
- **CS-14 — Đóng gói toàn bộ:** chữ và âm thanh của mọi cấp nằm sẵn trong app, chơi offline ngay. Bản Android dùng Play Asset
  Delivery (Q-9) vì vượt giới hạn cỡ gói; bản web precache toàn bộ (cần xem lại giới hạn bộ nhớ của trình duyệt).
- **CS-15 — Đảo IT: tra thêm nguồn mở** có danh sách thuật ngữ IT theo cấp trước khi soạn; kết quả tra đưa vào spec này.

- **CS-16 — Bản web tải âm thanh theo tầng:** web precache toàn bộ chữ và âm thanh tầng đầu; âm thanh tầng sau tải khi bé mở
  tầng đó, lưu lại để chơi offline, xin quyền lưu lâu dài (`navigator.storage.persist()`). App Android vẫn đóng gói toàn bộ
  (Play Asset Delivery) theo CS-14.
- **CS-17 — Đảo IT tự chia cấp, ghép nguồn mở:** 4 cấp (trẻ em / phổ thông / nhập môn kiểu ITパスポート / chuyên nghiệp); đầu
  mục từ lấy từ chương trình GDPT 2018 môn Tin học (văn bản pháp quy, không lấy SGK) và Wikipedia glossary; bản dịch vi/ja từ
  Wiktionary (file BY-SA riêng); giải thích tự viết; Microsoft TBX chỉ tham khảo khi biên tập; không dùng Code.org / CSTA /
  đề cương IPA.

- **CS-18 — Cấp CEFR cho từ tiếng Anh có nhiều từ loại (CS-Q1, chủ sản phẩm chọn 2026-12-01, theo đề xuất):** thêm trường
  không bắt buộc `pos` (từ loại app dạy, đúng chữ cột `pos` của CEFR-J); gắn theo nghĩa câu ví dụ đang dạy rồi chạy
  `pnpm content-sources tag-levels`. Đã gắn: fish, book, water noun → A1; red, green, brown adjective → A1; purple adjective
  → A2; one number → A1; pink noun ("I like pink.") → A2 (CS-Q1b, chủ sản phẩm chọn 2026-12-01, theo đề xuất).
- **CS-19 — Emoji của `ja-sensei` (CS-Q2, 2026-12-01, theo đề xuất):** 👨‍🏫 (Emoji 4.0), khớp câu "Thầy Tanaka hiền.";
  giữ giới hạn emoji ≤ Unicode 12.
- **CS-20 — Thuật ngữ chương trình GDPT 2018 môn Tin học (CS-Q3, 2026-12-01, theo đề xuất):** chép tay từ bản PDF vào
  `tools/content-sources/data/gdpt-2018-informatics.csv` (`grade,strand,term,english,reference`, cột `reference` ghi lớp,
  chủ đề, số trang), cách làm ghi ở `gdpt-2018-informatics.notice.txt`; không thêm thư viện. Đã chép lớp 3–5 (70 thuật
  ngữ); lớp 6–12 còn lại (`tasks.md`).
- **CS-21 — Chuẩn phát âm tiếng Anh (chủ sản phẩm chọn 2026-12-01):** theo Cambridge Dictionary
  (https://dictionary.cambridge.org/), **UK (British) mặc định**, người chơi đổi được sang US (làm ở nhánh
  `feat/english-accent`, không thuộc spec này). Nội dung Cambridge có bản quyền: chỉ dùng làm chuẩn tham chiếu khi duyệt
  (người duyệt tra tay từng từ), **không** cào hay chép IPA, âm thanh hay định nghĩa của Cambridge vào dữ liệu hay công cụ.

Các câu CS-Q5…CS-Q22 của **đợt 2** (tầng đầu A1 / N5 / IT trẻ em) chốt ngày **2026-12-02**: chủ sản phẩm chọn đúng phương án
đã đề xuất cho cả 18 câu, giữ nguyên số câu. Số liệu làm căn cứ ở `design.md` mục "Khối lượng tầng đầu" và "Mỗi màn một trò
khác"; việc tương ứng ở `tasks.md`.

**Mỗi màn một trò khác (QĐ-2):**

- **CS-Q5 — "Khác nhau":** 6 màn của một vùng là **6 trò khác nhau**; thêm: màn đầu vùng sau khác màn cuối vùng trước. Kiểm
  bằng `validateRegionShape`. Căn cứ: mọi đảo có ≥ 7 trò dùng được (en 7, ja 8, it 7).
- **CS-Q6 — Màn Viết Lại Từ (`write`) riêng:** được, **tối đa một màn mỗi vùng**, ở màn 5 hoặc 6 để ôn từ của cả vùng (bước
  W1 sau mỗi màn có từ mới vẫn giữ).
- **CS-Q7 — Màn trùm:** đợt 2 **không có màn trùm**, 6 màn thường. Trò trộn làm trong spec riêng; khi có, màn trùm không tính
  vào quy tắc "khác trò".
- **CS-Q8 — Sửa vùng MVP đang lặp trò:** đổi `game` (và nội dung) của màn lặp, **giữ mã màn**, sao đã có giữ nguyên:
  `en-r2-l3` → Nghe Chọn, `en-r2-l4` → Hứng Sao; `it-r1-l5` → Hứng Sao; `it-r2` giữ màn mê cung l2, đổi l3 → Ghép Đôi, l5 → Lật
  Thẻ, l6 → Mưa Chữ với từ lập trình (step, forward, repeat…). 4 mê cung trả ra (`it-m-03`…`it-m-06`) dùng lại cho vùng IT mới.
- **CS-Q9 — Trò riêng:** ja: mỗi vùng một màn Vẽ Kana tới khi hết 92 chữ có nét (còn 82 chữ ≈ 16 vùng đầu), sau đó thôi, không
  thêm chữ có dấu / âm ghép ở đợt 2; it: mỗi vùng một màn mê cung, mê cung mới do AI soạn, `validateMaze` kiểm, duyệt cùng vùng.

**Chia tầng đầu thành vùng:**

- **CS-Q10 — Số từ mỗi vùng:** như MVP, **≈ 20 từ mới / vùng** (4 màn dạy 5 từ + 2 màn ôn: Xếp Câu, Viết Lại Từ, Vẽ Kana, mê
  cung) → en ≈ 54 vùng, ja ≈ 34, it ≈ 5 (≈ 93 vùng, ≈ 560 màn).
- **CS-Q11 — Từ tiếng Anh không có nhóm chủ đề** (686 / 1.166 mục A1): AI gắn một trong 34 nhóm CEFR-J trong bước soạn, chủ
  sản phẩm duyệt cùng vùng; từ chức năng không gắn được nhóm thì rải vào vùng có câu dùng chúng.
- **CS-Q12 — Thứ tự từ tiếng Nhật** (sửa phần tiếng Nhật của D-5, vì thứ tự Waller là あいうえお): **gom theo chủ đề** như tiếng
  Anh — AI gắn một trong 34 nhóm CEFR-J cho từ N5, duyệt cùng vùng; trong vùng xếp từ dễ trước.
- **CS-Q13 — Kanji ngoài cấp:** chỉ viết kanji khi **mọi chữ kanji của từ thuộc 79 kanji N5**; còn lại viết かな (kanji học ở
  tầng sau). Từ viết kanji vẫn có `reading` + `hanViet` (AGENTS.md 2.6).
- **CS-Q14 — Tầng IT trẻ em:** chương trình GDPT 2018 **lớp 3–5** (70 thuật ngữ đã chép) + từ MVP hợp trẻ em ≈ 100 từ → ≈ 5
  vùng; lớp 6–9 thuộc tầng `school`. Từ MVP chưa vào màn (`region`, `instance`, `bucket`, `cloud`…) giữ cho tầng sau (CK-10),
  gắn `itLevel` khi làm tầng đó.

**Câu, nguồn và giao diện:**

- **CS-Q15 — Câu Tatoeba tầng đầu:** câu ví dụ lấy Tatoeba khi qua bộ lọc (en ≤ 8 từ, ja ≤ 15 ký tự; chỉ chứa từ của tầng đầu;
  có bản dịch Việt trực tiếp hoặc qua tiếng Anh, ghi `viFrom`); không có thì AI viết; chủ sản phẩm duyệt cùng vùng. **Câu Xếp
  Câu vẫn do AI viết.**
- **CS-Q16 — File BY-SA ở đợt 2: không làm** (việc 9 bỏ khỏi đợt 2). `reading` lấy từ Waller (CC BY) ghi vào `ja.json`;
  `hanViet` AI soạn, đối chiếu KANJIDIC2 / Unihan; JMdict chỉ để đối chiếu (không phân phối dữ liệu EDRDG). Làm file BY-SA khi
  app cần hiện dữ liệu chỉ nguồn BY-SA có (vd. từ điển IT ba thứ tiếng I7).
- **CS-Q17 — "Nguồn dữ liệu" là màn riêng** (route `/credits`) mở từ nút trong Cài đặt: danh sách nguồn + giấy phép, ghi công
  Tatoeba có ô tìm; ghi công KanjiVG chuyển vào; link ra ngoài vẫn qua cổng phụ huynh.
- **CS-Q18 — Dữ liệu chữ:** đợt 2 **giữ import tĩnh**; tách chunk theo tầng khi có tầng thứ hai (đợt 3, cùng âm thanh theo tầng,
  D-6). Yêu cầu 6.3 lùi sang đợt 3.

**Âm thanh tầng đầu:**

- **CS-Q19 — Vượt ngưỡng AAB 150 MB** (ước 170–250 MB): làm **spec Play Asset Delivery `install-time`** (trong `mvp-android`
  hoặc spec mới) trước khi phát hành tầng đầu trên Android; giữ AAC 48 kbps; không nâng ngưỡng.
- **CS-Q20 — Web:** giữ CS-16, **tải hết âm thanh tầng đầu** bằng `warmAudioCache` (tải nền, không chặn chơi), gọi
  `navigator.storage.persist()` ngay lần tải đầu.
- **CS-Q21 — Giọng tiếng Anh:** tầng đầu chỉ tạo và đóng gói giọng **UK `en-kokoro-emma`** (đứng đầu tiếng Anh trong
  `tools/tts/voices.json`); US / VieNeu tạo khi có màn tải gói giọng (CC-9 của `mvp-android`). **Chốt luôn Q-17 của kịch bản:**
  giọng tiếng Anh tạo và đóng gói là Kokoro `en-kokoro-emma` (UK).

**Bản đồ:**

- **CS-Q22 — Bản đồ một tầng ≈ 34–54 vùng:** đợt 2 **giữ danh sách hiện có** (tự cuộn tới màn đang chơi,
  `apps/game/src/views/IslandView.vue:171-174`); xem ảnh chụp E2E khổ điện thoại với dữ liệu thật, thấy vấn đề thì hỏi lại
  chủ sản phẩm (không tự đổi giao diện).

**Nội dung N5 đợt 2 (chủ sản phẩm chốt 2026-12-09, theo đề xuất):**

- **CS-23 — Từ nhóm `skip`:** bỏ hẳn 8 từ: たべる, ゆく, ふろ (trùng thẻ có sẵn) và おさけ, たばこ, はいざら, すう (hút thuốc), しぬ
  (không dạy cho trẻ). Giữ nhóm `skip` trong `topics/ja-N5.csv`.
- **CS-24 — Từ để hỏi / chỉ trỏ:** 16 từ (これ, どこ, だれ…) gắn nhóm `function`, rải khoảng 4 từ mỗi vùng như tiếng Anh.
- **CS-25 — Giữ nguyên như bản nháp:** kanji theo CS-Q13 dù dễ nhầm (上げる, 一月 ひとつき, 後 あと, 先 さき, hai thẻ 一日, と / は);
  từ cũ / người lớn trong danh sách Waller và CEFR-J; thứ tự nhóm (nhóm ngoài `TOPIC_ORDER` xếp sau theo tên, trong vùng theo
  thứ tự かな); ngữ pháp nền です / ます / います / でした / じ trong câu Xếp Câu; emoji trùng giữa vùng và emoji gợi ý; xưng hô
  trong `exampleVi`; chính tả Mỹ theo CEFR-J (chấp nhận cách viết Anh khi trả lời).

**Nội dung A1 tiếng Anh (chủ sản phẩm chốt 2026-12-10, theo đề xuất):**

- **CS-26 — Từ nhóm `skip`:** bỏ hẳn 42 từ (dạng biến đổi của be / do / have, từ trùng thẻ có sẵn, từ không hợp trẻ như kill,
  war, smoking, bar, church, temple). Giữ dòng `skip` trong `topics/en-A1.csv`; câu Xếp Câu vẫn dùng dạng biến đổi làm ngữ pháp nền.
- **CS-27 — Nghĩa dạy:** từ CEFR-J chỉ ghi A1 cho danh từ / tính từ (run, swim, walk, drive…) vẫn dạy nghĩa động từ; chấp nhận
  cấp A2 / B1 của CEFR-J nằm trong tầng A1.
- **CS-28 — Trợ động từ** (can, will, must…) để trống `pos`, không thêm loại từ mới vào `PARTS_OF_SPEECH`.
- **CS-29 — Giữ như bản nháp:** thứ tự vùng (số, ngày, tháng ở r49–r52; đại từ ở r25–r27, như CS-25); emoji gợi ý khi không có
  emoji đúng nghĩa; từ nhạy cảm (fat, ugly, fight, ghost, kiss…) với ví dụ viết nhẹ nhàng; chưa dùng câu Tatoeba tiếng Anh —
  tải `tatoeba-eng` sau khi dọn ổ.
- **CS-30 — Câu ví dụ tiếng Anh giữ câu tự viết (chốt 2026-12-10, theo đề xuất):** đã tải `tatoeba-eng` (35 MB) và ghi vào
  `sources.lock.json`; `examples en` không thêm câu nào vì mọi thẻ đã có ví dụ. Chạy thử (không giữ): bỏ câu tự viết thì 663 / 987
  thẻ có câu Tatoeba đạt bộ lọc, nhưng chất lượng không đều (câu người lớn, bản dịch thiếu dấu) và phải ghi công từng câu → không
  thay. Nguồn giữ cho thẻ mới sau này.
- **CS-31 — Sửa theo danh sách dòng gắn cờ (chốt 2026-12-10, theo đề xuất, đã áp dụng):** chi tiết ở
  `docs/content-review/flagged-2026-12-10.md`. Câu Xếp Câu dùng từ chưa dạy chuyển sang màn sau, câu giữ nguyên (6 câu của
  `ja-r4-l6`); `ja-bunshou` nghĩa "bài văn"; `en-need` và 12 động từ CS-27 có `pos` theo câu ví dụ, `cefr` theo `tag-levels`;
  `en-s-read-book` vào `en-r23-l6`; hai thẻ cùng nghĩa trong một màn thì thẻ thứ hai thêm chữ phân biệt vào `meaningVi`, riêng
  `en-fun` "thú vị" và `en-lot` "rất nhiều" (chỉ tiếng Việt, không lộ đáp án qua giọng đọc; chốt 2026-12-10 theo review); các
  dòng công cụ báo nhầm (đồng âm tiếng Việt, dạng する / と, khớp chuỗi con) giữ nguyên dữ liệu.

## Chờ chốt

Không còn câu nào (CS-Q1…CS-Q3, CS-Q1b chốt thành CS-18…CS-20; CS-Q5…CS-Q22 chốt 2026-12-02; CS-23…CS-31 chốt 2026-12-09 / 2026-12-10, mục trên).

**Đã kiểm (2026-11-19, không phải tư vấn pháp lý):** Luật SHTT điều 15 theo văn bản hợp nhất 160/2026/VBHN-VPQH
(https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/10/160-vbhn-vpqh.signed.pdf) vẫn giữ khoản 2: văn bản quy phạm pháp luật
và văn bản hành chính không được bảo hộ quyền tác giả; Luật 131/2025/QH15 chỉ thêm khoản 4 (ý tưởng, khẩu hiệu, tên tác
phẩm). Thông tư 32/2018/TT-BGDĐT là văn bản quy phạm pháp luật, chương trình môn Tin học "ban hành kèm theo" → nhiều khả
năng dùng lại được lời văn của chương trình (suy luận; khoản 3 cũng loại trừ khái niệm, thuật ngữ trần). Khi dùng: lấy văn
bản từ nguồn chính thức, ghi "Theo Chương trình GDPT 2018 (TT 32/2018/TT-BGDĐT và các thông tư sửa đổi)", không ngụ ý Bộ
GD&ĐT bảo trợ app, **không lấy gì từ SGK / sách giáo viên** (có bản quyền). Chưa kiểm: NĐ 134/2026 có sửa điều 8 NĐ 17/2023.

## Thuật ngữ

- **ShareAlike (BY-SA):** giấy phép buộc bản chỉnh sửa / trộn cũng phải mở theo cùng giấy phép.
- **Đối chiếu:** so nội dung của mình với nguồn để tìm chỗ sai.
- **Tầng:** một cấp (A1…B2 / N5…N3 / 4 cấp IT) của một đảo, gồm nhiều vùng (CS-12).
- **CEFR / JLPT:** khung cấp độ tiếng Anh (A1–C2) / kỳ thi năng lực tiếng Nhật (N5–N1).

## Yêu cầu

### Yêu cầu 1 — Lấy nguồn về, lặp lại được

**User story:** Là người soạn nội dung, tôi muốn tải và đọc các nguồn bằng một lệnh, ghi rõ phiên bản, để làm lại được khi
nguồn cập nhật.

1. Một lệnh tải CEFR-J 1.6, danh sách Waller (bản lưu trữ), JMdict, KANJIDIC2, Unihan, Tatoeba (theo ngôn ngữ cần), NGSL,
   Wiktionary (phần cần), chương trình GDPT 2018 môn Tin học, Wikipedia glossary vào cache không commit.
2. Mỗi nguồn ghi tên, URL, phiên bản / ngày tải, giấy phép, checksum vào một file khoá được commit.
3. Chạy lại không tải lại khi checksum trùng; JMdict / KANJIDIC2 cập nhật mỗi bản phát hành (CS-1).

### Yêu cầu 2 — Danh sách từ theo tầng

**User story:** Là chủ sản phẩm, tôi muốn mỗi đảo có đủ từ của từng cấp, chia vùng / màn theo khuôn hiện có.

1. Tiếng Anh: mọi từ CEFR-J A1–B2 (6.868 từ) có cấp `cefr`; tiếng Nhật: mọi từ JLPT N5–N3 theo Waller (~3.050 từ) có `jlpt`,
   kanji của các cấp có `reading` + `hanViet`; IT: 4 cấp tự đặt (CS-17).
2. Từ của mỗi tầng chia thành vùng 6 màn, mỗi màn ≤ 5 từ mới (CS-12, CK-11); từ đã có trong nội dung MVP giữ id và nội dung
   đã duyệt.
3. Màn Xếp Câu dùng câu chỉ chứa từ đã dạy tới màn đó (`validateRegionShape` mở rộng theo tầng).
4. (Đợt 2) Bỏ giới hạn "đúng 2 vùng mỗi đảo" (`packages/content/src/validate.ts:219`, `:227`); số vùng của tầng tuỳ số từ của
   cấp và số từ mới mỗi vùng (≈ 20 từ / vùng, CS-Q10). Vùng mới nối tiếp id `<môn>-r<số>`, mã màn mới chỉ nối vào cuối
   `released-level-ids.json`.
5. (Đợt 2) Cách gom và xếp từ: tiếng Anh theo nhóm chủ đề CEFR-J, mục không có nhóm do AI gắn nhóm (D-5, CS-Q11); tiếng
   Nhật gom theo chủ đề (CS-Q12); chỉ viết kanji khi mọi chữ thuộc 79 kanji N5 (CS-Q13); IT trẻ em = GDPT lớp 3–5 (CS-Q14).

### Yêu cầu 3 — Phần tiếng Việt do AI soạn, chủ sản phẩm duyệt

1. Mỗi từ có `meaningVi`, ví dụ + bản dịch, `explainVi` do AI soạn theo từng vùng (CS-11), đối chiếu nghĩa tiếng Anh của nguồn.
2. Báo cáo `docs/content-review/<yyyy-mm-dd>.md` liệt kê chỗ nghi sai: nghĩa lệch nguồn, cách đọc lệch JMdict, âm Hán Việt lệch
   KANJIDIC2 / Unihan, từ không có trong nguồn (CS-4, CS-7).
3. Vùng có trạng thái duyệt; **vùng chưa duyệt không hiện cho người chơi** (CS-11).

### Yêu cầu 4 — Câu ví dụ Tatoeba

1. Câu ví dụ lấy từ Tatoeba (CC BY / CC0, chỉ chữ) khi có câu phù hợp chứa từ, kèm bản dịch tiếng Việt (trực tiếp hoặc qua
   tiếng Anh rồi AI dịch, ghi rõ); lưu id câu, người viết, giấy phép (CS-5).
2. Câu không có trên Tatoeba thì AI viết như hiện nay.
3. (Đợt 2) Câu Tatoeba tầng đầu qua bộ lọc (en ≤ 8 từ, ja ≤ 15 ký tự, chỉ chứa từ của tầng); câu Xếp Câu do AI viết (CS-Q15).

### Yêu cầu 5 — Giấy phép và ghi công

1. Dữ liệu chép từ nguồn BY-SA nằm trong file riêng, ghi rõ giấy phép BY-SA (CS-1); nội dung dự án soạn ở file khác. Đợt 2
   không có file BY-SA (CS-Q16).
2. Màn "Nguồn dữ liệu" riêng (route `/credits`, mở từ Cài đặt, CS-Q17; EDRDG yêu cầu màn riêng khi phân phối JMdict /
   KANJIDIC2) liệt kê **nguồn có dữ liệu trong app** (CS-9: nguồn chỉ dùng đối chiếu ghi ở `docs/content-authoring.md`):
   tầng đầu gồm CEFR-J, Waller, KanjiVG, chương trình GDPT 2018 ("Theo Chương trình GDPT 2018…", không ngụ ý Bộ bảo trợ),
   danh sách ghi công từng câu Tatoeba; JMdict / KANJIDIC2, Wiktionary, Wikipedia, NGSL, Unihan khi có dữ liệu của chúng trong
   app. Đọc được khi offline; link ra ngoài qua cổng phụ huynh như hiện nay.
3. Không chép gì từ nguồn phi thương mại / không rõ giấy phép (Oxford, Cambridge, Code.org, CSTA, IPA, Microsoft TBX, SGK).

### Yêu cầu 6 — Đóng gói và chơi offline

1. App Android có sẵn chữ + âm thanh mọi tầng (Play Asset Delivery) (CS-14). Âm thanh tầng đầu vượt ngưỡng AAB 150 MB
   (ước 170–250 MB): làm spec Play Asset Delivery `install-time` trước khi phát hành trên Android (CS-Q19).
2. Bản web có sẵn chữ mọi tầng + âm thanh tầng đầu; âm thanh tầng sau tải khi mở tầng, lưu để chơi offline, xin lưu lâu dài
   (CS-16). Tầng đầu tải hết (≈ 170–250 MB), xin lưu lâu dài ngay lần đầu (CS-Q20).
3. Trang chủ không tải dữ liệu của mọi tầng một lúc (tải theo tầng khi cần). Làm khi có tầng thứ hai (đợt 3, CS-Q18).
4. (Đợt 2) Âm thanh tiếng Anh tầng đầu theo chuẩn UK (CS-21); tạo và đóng gói giọng `en-kokoro-emma` (CS-Q21).

### Yêu cầu 7 — Tài liệu

1. `AGENTS.md` mục 4 (lệnh mới), `docs/content-authoring.md` (quy trình lấy nguồn → soạn → duyệt), `docs/audio.md` (âm thanh
   theo tầng), kịch bản: Q-4 (bám CEFR / JLPT), mục 3 và 7 (tầng thay "8 vùng mỗi đảo") (CS-8, CS-12).
2. (Đợt 2) `docs/content-authoring.md` mục 6 (khuôn vùng theo tầng, quy tắc "khác trò" CS-Q5…CS-Q7, file vùng theo tầng),
   mục 10 (`build-tiers`, chọn câu Tatoeba); `docs/audio.md` (giọng tạo cho tầng đầu, dung lượng đo được); `docs/mobile-app.md`
   mục 9 (PAD, CS-Q19); `docs/feature-checklist.md`; `docs/ai/` khi lệch code.

### Yêu cầu 8 — Mỗi màn một trò khác (QĐ-2, đợt 2)

**User story:** Là người chơi, tôi muốn mỗi màn trong một vùng là một trò khác, để không chán.

1. `build-tiers` chọn trò cho từng màn theo quy tắc "khác trò": 6 màn 6 trò, màn đầu vùng sau khác màn cuối vùng trước (CS-Q5), chỉ chọn trò dùng được cho đảo (`gameAllowed`,
   `packages/content/src/regions.ts:75-80`) và có đủ nội dung (câu cho Xếp Câu, chữ kana còn lại cho Vẽ Kana, mê cung cho Đưa
   Bit Về Nhà — CS-Q9); tối đa một màn Viết Lại Từ riêng, ở màn 5–6 (CS-Q6); không có màn trùm ở đợt 2 (CS-Q7).
2. `validateRegionShape` báo lỗi khi vùng vi phạm quy tắc đã chốt, để vùng soạn tay cũng được kiểm.
3. Vùng MVP đã phát hành đang lặp trò (`en-r2`, `it-r1`, `it-r2`) đổi trò theo CS-Q8, giữ nguyên mã màn.
