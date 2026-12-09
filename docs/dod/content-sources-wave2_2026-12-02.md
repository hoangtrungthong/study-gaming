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
