# Đối chiếu nội dung với nguồn mở — đợt 1 (spec content-sources)

Sửa 2026-12-01: áp dụng CS-18…CS-21 và CS-Q1b do chủ sản phẩm chốt, rebase lên `main` `df8cddf`, chạy lại đủ cổng.

Bắt đầu 2026-11-30. Feature theo spec `.kiro/specs/content-sources/` đợt 1 (việc 1–6, D-1…D-6, CS-1…CS-21), kịch bản Q-4.
Nhánh `feat/content-sources-wave1`, đã đưa lên `main` mới nhất `df8cddf` (PR #7 `mvp-progress`). **Chưa commit:** mọi thay đổi
nằm trong thư mục làm việc.

## Đã làm

- **Công cụ `tools/content-sources/`** (gói `@study/content-sources`, Node 22 + tsx, không thêm thư viện mới):
  - `pnpm content-sources fetch [--update] [nguồn | nhóm]` tải 18 nguồn vào `.cache/` (không commit), cộng 2 nguồn chép tay
    (CEFR-J, GDPT). Ghi và kiểm `sources.lock.json` (URL https, phiên bản, ngày, giấy phép, ghi công, sha256). Nguồn đổi bản
    thì thoát mã 1, `--update` thì nhận.
  - Mỗi nguồn có bộ đọc riêng ở `src/parse/`: CEFR-J 1.6 (CSV đổi tay một lần, D-1), Waller N5–N3, JMdict, KANJIDIC2,
    Unihan, Tatoeba, NGSL, Wiktionary, Wikipedia glossary, GDPT 2018, emoji-test. File mẫu tự viết ở `fixtures/`.
  - `pnpm content-sources tag-levels` gắn `cefr` / `jlpt` khi nguồn ghi đúng một cấp, hoặc theo `pos` (CS-18). Cần đủ ba
    trang Waller.
  - `pnpm content-check` ghi `docs/content-review/<ngày>.md`, có link giấy phép và dòng ghi công từng nguồn.
  - `check` và `tag-levels` kiểm sha256 của file trong cache với khoá, lệch thì dừng.
- **Kiểu dữ liệu** (`packages/content/src/types.ts`, `validate.ts`):
  - `LearnItem` thêm `cefr`, `jlpt`, `itLevel`, `pos` (CS-18), `exampleSource`.
  - `Region.tier?`, `Region.status?`, `TIERS` lấy đúng bản của `main` sau rebase. Xung đột chỉ ở dòng import của
    `validate.ts` và khối `TIERS` của `regions.ts`; `regions.ts` giờ trùng hẳn `main`.
- **Dữ liệu** (chỉ theo quyết định đã chốt):
  - `cefr` cho 43/45 từ en, trong đó 9 từ nhiều từ loại gắn theo `pos` (CS-18; pink noun → A2 theo CS-Q1b).
  - `jlpt` cho 32/40 từ ja.
  - Emoji 先生 đổi sang 👨‍🏫 (CS-19).
- **GDPT 2018 môn Tin học (CS-20):**
  - Chép tay 70 thuật ngữ lớp 3–5 vào `tools/content-sources/data/gdpt-2018-informatics.csv`, kèm file ghi cách làm
    (`.notice.txt`).
  - Đọc PDF bằng `pdftotext` có sẵn trong Git for Windows, không thêm thư viện. Thêm nguồn `gdpt-informatics` (local) và test
    đọc hết file không lỗi.
  - Lớp 6–12 còn chép tay (`tasks.md`).
- **Chuẩn phát âm (CS-21):** tiếng Anh theo Cambridge Dictionary, UK mặc định, người chơi đổi được sang US (nhánh
  `feat/english-accent`). Đã ghi ở requirements và `docs/content-authoring.md`. Không chép gì từ Cambridge.
- **Đối chiếu (việc 4):** báo cáo `docs/content-review/2026-12-01.md` xét 126 từ và 52 câu (24 en + 28 ja; spec ghi 49), còn
  12 dòng cần xem. Chờ chủ sản phẩm duyệt. Đã xoá bản trùng `2026-11-20.md`.
- **Cổng:** `scripts/coverage-changed.mjs` đo thêm `tools/content-sources`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Việc 1–3, 5, 6 có code và test. Việc 4 đã chạy, để `[ ]` chờ chủ sản phẩm duyệt. CS-18…21 và CS-Q1b đã áp dụng; "Chờ chốt" không còn câu nào |
| 2 | Test xanh | Đạt | `pnpm -r test:coverage`: content 338 passed, content-sources 87 passed, game 493 passed (lần đầu game dừng giữa chừng không có test đỏ, chạy lại xanh), 0 đỏ, không `skip` / `todo` |
| 2a | Độ phủ 100% file bị đổi | Đạt | `pnpm coverage:changed`: "Đạt: mọi file bị đổi phủ 100%". Điểm khởi động `cli.ts` có `/* v8 ignore */` kèm lý do, logic nằm trong `main()` và đã có test |
| 2b | Lint, typecheck | Đạt | `pnpm lint` 0 lỗi, 0 cảnh báo; `pnpm typecheck` sạch ở 3 gói; `pnpm format:check` sạch; log test không có cảnh báo |
| 3 | Chơi không cần mạng | Không đổi | App không đổi. Công cụ chạy tay, không đóng gói. E2E offline: xem mục 10 |
| 4 | Song ngữ, giọng đọc | Không đổi | Chỉ thêm khoá `cefr` / `jlpt` / `pos` và đổi một emoji, không có chữ cần đọc mới |
| 5 | Nhóm tuổi | Không đổi | Không đổi cách chơi (CS-8) |
| 6 | Nội dung bài học | Đạt | `validateDeck` / `validateRegions` sạch với dữ liệu thật (`validate-levels.test.ts`). Emoji mới ≤ Unicode 12. Chỉ đối chiếu với nguồn BY-SA, không chép vào `{en,ja}.json`. Không chép từ Cambridge |
| 7 | Quảng cáo, mua bán | Không đổi | Diff không chạm |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không gửi dữ liệu người dùng ra ngoài. Công cụ chỉ tải dữ liệu công khai qua HTTPS. Fixtures dùng tên giả |
| 9 | Cấu hình, build | Đạt | `pnpm build` xanh, PWA precache 296 mục, 0 cảnh báo. Không có biến môi trường mới. Lệnh mới ghi ở `AGENTS.md` mục 4 và `docs/content-authoring.md` mục 10 |
| 10 | Chạy thật, E2E | Đạt | `playwright test` sau rebase (2026-12-01): 52 passed, 0 failed (máy tính + điện thoại, gồm offline). Chạy bằng cấu hình tạm cổng 4183, `reuseExistingServer: false` để không dùng nhầm server của phiên khác; đã xoá cấu hình tạm. Lần trước 8 lỗi là ENOSPC do ổ đầy. Không đổi giao diện. Đã chạy thật `pnpm content-sources fetch it`, `tag-levels` và `pnpm content-check` |
| 11 | Tài liệu | Đạt | `AGENTS.md` mục 4; `docs/content-authoring.md` mục 1, 2, 6, 10; `game-design.md` 12.1 (Q-4, CS-18…20) + 12.2 (Q-31); `feature-checklist.md`; `docs/ai/00`, `40`; `docs/README.md`; spec requirements / design / tasks |
| 12 | Self review | Đạt | Tự sửa 6 chỗ ở vòng đầu (chuỗi test vỡ dòng, CRLF, hoàn lại quyết định tự đặt, định dạng) và 1 chỗ lần này: ô `strand` của CSV GDPT có dấu phẩy, phải đặt trong ngoặc kép |
| 13 | Review + phản biện | Đạt | 1 vòng, 3 reviewer: 0 Critical, 0 High; đã sửa 9 finding Medium / Low. Phần mới lần này (dữ liệu theo quyết định, CSV GDPT, tài liệu) không chạm logic, chưa review lại |
| 14 | Bảo mật | Đạt | Reviewer bảo mật riêng: 0 Critical / High. Đã sửa: HTTPS, kiểm sha256 khi đọc |
| 15 | CI xanh | Chưa đạt | Chưa commit / push: chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff main` + file mới, 3 chiều | 0 | 0 | 8 | 12 | — |

**Đã sửa:** URL https; đọc cache có kiểm sha256; `tag-levels` đòi đủ ba trang Waller; so đường dẫn khởi động CLI không phân
biệt hoa thường; báo cáo có link giấy phép và ghi công; `design.md` và `feature-checklist` khớp code; GDPT có quyết định
(CS-20).

**Chưa sửa (Low):**

- Nguồn commit đổi bản thì báo `recorded` chứ không báo `updated`.
- Lỗi mạng giữa chừng thì không ghi khoá cho file đã tải.
- Chưa giới hạn dung lượng tải và giải nén (file đã ghim sha256).
- `々` bị coi là kanji khi tra Hán Việt.
- `cli.test.ts` kiểm "126 từ" trên dữ liệu thật.
- Test bz2 cần `bzip2` trong PATH.

## Còn lại

- **Chủ sản phẩm:**
  - Duyệt báo cáo `docs/content-review/2026-12-01.md` (việc 4).
- **Chép tay GDPT lớp 6–12** (trang 29–62 của bản PDF). Bản PDF là bản do trường học đăng lại, chưa đối chiếu với bản có dấu
  của Bộ.
- **Lỗi chập chờn có từ trước ở `apps/game` (không thuộc diff):**
  - Test `games.test.ts` › "nhóm Mầm: ô gõ chỉ đọc…" đỏ khi hạt đầu tiên là 木 (đáp án `き` một chữ).
  - Chạy lại thì xanh.
- **Đợt 2:** thêm Wiktionary và Tatoeba eng vào `fetch` (Tatoeba eng là file lớn, ổ C còn khoảng 3,6 GB).
