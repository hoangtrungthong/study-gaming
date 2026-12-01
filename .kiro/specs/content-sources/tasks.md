# Việc cần làm: đối chiếu và lấy nội dung từ nguồn mở

Nhánh code: `feat/content-sources-<đợt>` từ `main` mới nhất, mỗi đợt một PR. Thứ tự theo phụ thuộc; mỗi việc kèm test. Các điểm
D-1…D-6 đã chốt (`design.md`). Đợt 2 trở đi chờ `mvp-progress` xong bản đồ đọc vùng theo tầng (D-2).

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

## Đợt 2 — Tầng đầu mỗi đảo (A1, N5, IT trẻ em) — sau `mvp-progress` (D-2)

- [ ] 7. Vùng theo tầng: `regions/<môn>/<tầng>.json`, `TIERS`, `regionsOf` / `tiersOf`, `validateRegionShape` theo tầng; dời vùng
  MVP vào tầng đầu, giữ id; test
- [ ] 8. `build-tiers.ts`: khung vùng / màn cho một tầng, gom theo chủ đề (D-5), ≤ 5 từ mới / màn, 6 màn / vùng, chọn trò theo
  khuôn vùng MVP; test
- [ ] 9. File BY-SA `sources/*.json` (chỉ mục app dùng, khoá `license`); app đọc cách đọc / bản dịch từ đây; test
- [ ] 10. Câu Tatoeba: chọn câu chứa từ, lưu `examples/<môn>.json` + `exampleSource`; sinh `credits.json`; test
- [ ] 11. AI soạn tiếng Việt cho cả tầng đầu (D-4) → `pnpm content-check` → chủ sản phẩm duyệt một lần → `status: 'reviewed'`
- [ ] 12. App: ẩn vùng `draft`; tải dữ liệu tầng lazy; màn "Nguồn dữ liệu" riêng (chuyển ghi công KanjiVG vào), đọc được
  offline; test màn + E2E offline
- [ ] 13. Âm thanh tầng đầu: `pnpm speech-list` + `tools/tts` (khi đủ dung lượng ổ)
- [ ] 14. Tài liệu: kịch bản mục 3, 7 (tầng), `docs/feature-checklist.md`, `docs/ai/`; DoD

## Đợt 3 trở đi — Mỗi đợt một tầng mỗi đảo (A2/N4/phổ thông, B1/N3/nhập môn, B2/chuyên nghiệp)

- [ ] 15. Lặp việc 8, 10, 11, 13 cho tầng tiếp theo
- [ ] 16. (Khi có tầng thứ hai) âm thanh web theo tầng: manifest theo tầng, tải khi mở tầng, `navigator.storage.persist()`;
  test `offlineCache` + E2E
- [ ] 17. (Spec `mvp-android`) asset pack Play Asset Delivery theo tầng
- [ ] 18. Mỗi bản phát hành: `pnpm content-sources fetch` làm mới JMdict / KANJIDIC2, chạy lại `content-check` (EDRDG)
