# E1 Thư Viện Bay `library` (phase-2 việc 13.1)

- **Ngày:** 2026-12-13.
- **Loại:** feature (trò mới).
- **Nguồn:** spec `phase-2`, việc 13.1 (P2-B, design §4.2 dòng E1 "Sách bay ngang, chạm sách cùng nhóm; Mầm 1 nhóm, chậm";
  P2-Q13 nhóm chủ đề); kịch bản `docs/game-design.md` mục 5, E1.
- **Nhánh:** `feat/game-library`, rẽ từ `origin/feat/topic-groups` 128af84 (PR #70, việc 13). PR chồng lên #70. Chưa commit.

## Đã làm

- Luật `apps/game/src/games/library/LibraryGame.ts` (TS thuần, nhận `Rng`):
  - chỉ dùng từ có nhóm (`libraryItems`: bỏ từ thiếu `topic` và nhóm `function`); dưới 2 nhóm thì không có lượt (màn tự về lại);
  - Mầm (`oneTopic`): cả màn một nhóm, là nhóm nhiều từ nhất; Chồi / Cây: mỗi lượt một nhóm, không lặp liền nhau, nhóm ít được
    hỏi nhất đi trước;
  - sách đúng lấy lần lượt hết từ của nhóm rồi mới lặp, trong lượt không trùng từ; sách nhiễu là từ nhóm khác;
  - chạm nhầm: sách bị loại, đếm một lỗi (không phạt thêm, sách không bay mất); Đèn Pin tô một sách đúng còn lại;
  - kết quả từng từ: chạm nhầm → `wrong`, tìm ngay → `firstTry`, nhờ Đèn Pin → `hinted`.
- Màn `LibraryView.vue`: `GameHud` (tiến độ, Nghe lại, Đèn Pin), dòng "Tìm sách về nhóm …", kệ sách (chỗ trống cho từng sách
  đúng), trời có 1–3 hàng sách `AnswerTile` bay ngang bằng CSS (chỉ `transform`, đơn vị `cqw`; hàng lẻ bay ngược). Giảm chuyển
  động hoặc dùng bàn phím (`:focus-visible`) thì sách đứng yên thành hàng; chạm đúng bằng bàn phím thì focus sang cuốn kế. Tomo
  đọc: hướng dẫn + "Tìm sách về nhóm" + tên nhóm; chạm đúng đọc từ + nghĩa; chạm nhầm "Sách này thuộc nhóm khác rồi." + từ +
  nghĩa + nhắc nhóm; đủ sách thì tự sang lượt sau. `ResultPanel` với `starsByMistakes` (tổng sách đúng của màn).
- Đăng ký: `GameKind` `'library'`, `gameNamesVi.library`, `registry.ts` (📚), `gameAllowed` (chỉ en, theo design), `ITEM_GAMES`
  (chơi ở Chơi tự do bằng từ của màn đã mở, như Đúng / Sai), `freePlayContent` trả `null` khi từ đã mở chưa đủ 2 nhóm,
  `validateRegions` báo lỗi màn `library` dưới 2 nhóm (`LIBRARY_MIN_TOPICS`, `libraryTopics` ở `regions.ts`).
- `LIBRARY_CONFIG` (đề xuất): Mầm 3 lượt × 4 sách, 2 sách đúng, 1 nhóm, 16 giây / lượt bay, bìa chỉ hình; Chồi 4 × 6, 2 đúng,
  11 giây, hình + từ; Cây 5 × 8, 3 đúng, 8 giây, chỉ từ. Khoá `hat` chỉ để đủ kiểu.
- Âm thanh: `phrases.libraryIntro`, `libraryFind`, `libraryWrong` và tên 23 nhóm (`TOPICS`) vào `collectSpeech`.
- Test: `LibraryGame.test.ts` (seededRng), `LibraryView.test.ts`, `regions.test.ts`, `validate-mvp.test.ts`, `speech-numbers.test.ts`,
  `shared.test.ts` (16 trò; chỉ ở Chơi tự do đảo en). E2E `apps/game/e2e/library.spec.ts`.
- Tài liệu: `docs/feature-checklist.md` (dòng E1 tách khỏi E2–E3, dòng nhóm chủ đề), `docs/ai/00-overview.md` (16 trò, dòng E1),
  tasks 13.1 `[x]`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Design §4.2 E1: sách bay ngang (CSS), chạm sách cùng nhóm, Mầm 1 nhóm và chậm (`LIBRARY_CONFIG.mam`); có test luật và màn |
| 2 | Test xanh | Đạt | Docker, `--maxWorkers=1`: `packages/content` 745 passed; `apps/game` 119 file, 1258 passed; `content-sources` 155 passed, 1 failed là `decompress.test.ts` (bzip2 không có trong container, lỗi môi trường đã biết, không liên quan). `LibraryView`/`LibraryGame` chạy 5 lần liền đều xanh. Không thêm skip / todo |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/feat/topic-groups`: `LibraryGame.ts` 60/60, `LibraryView.vue` 72/72, `ageConfig.ts` 16/16, `registry.ts` 21/21, `phrases.ts` 2/2, `regions.ts` 53/53, `speech.ts` 48/48, `types.ts` 7/7, `validate.ts` 126/126 |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch; `pnpm -r typecheck` Done 5 gói; `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Đạt | Không thêm file tĩnh (emoji bài học đã đóng gói, icon trò là chữ); trò nằm trong chunk JS được precache. Chưa chạy `e2e/offline.spec.ts` (xem 10) |
| 4 | Song ngữ, giọng đọc | Chưa đạt | 3 câu mới + tên trò + 23 tên nhóm có trong `collectSpeech` (test `speech-numbers.test.ts`). Chưa chạy `tools/tts`: các câu này đang dùng giọng của máy. Từ, nghĩa dùng âm thanh có sẵn |
| 5 | Nhóm tuổi | Đạt | `LIBRARY_CONFIG` bốn nhóm; không đếm giờ, sách không mất. Test Mầm (bìa hình, cả màn một nhóm), Chồi (mặc định), Cây (bìa chữ, 3 hàng) ở `LibraryView.test.ts`; luật theo cấu hình ở `LibraryGame.test.ts` |
| 6 | Nội dung bài học | Không đổi | Không sửa dữ liệu; dùng `topic` của việc 13 (AI gắn, còn chờ duyệt). Không thêm màn `library` vào vùng |
| 7 | Quảng cáo, mua bán | Không đổi | Không chạm quảng cáo / mua bán; chưa chạy `pnpm build` + `ads:check` lại |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không gọi dịch vụ ngoài; kết quả chỉ có id từ |
| 9 | Cấu hình, build | Chưa đạt | Không biến mới. Chưa chạy `pnpm build` trong máy này (RAM), chờ CI |
| 10 | Chạy thật, E2E | Chưa đạt | Đã viết `e2e/library.spec.ts` (Chồi: chạm nhầm → sách bị loại, đủ 4 lượt bằng bàn phím, kết quả "chạm nhầm 1 lần", 2 sao; giảm chuyển động: sách đứng yên, bấm chuột; không tràn ngang 390 px; ảnh `library-*`). Container không có trình duyệt Playwright nên chưa chạy, chờ CI; chưa xem ảnh chụp |
| 11 | Tài liệu | Đạt | `docs/feature-checklist.md`, `docs/ai/00-overview.md`, tasks 13.1 `[x]` |
| 12 | Self review | Đạt | Tự sửa 4 chỗ: hoạt ảnh tách ra lớp bọc `.flight` (lắc ✗ của `AnswerTile` không đè hoạt ảnh bay), giảm chuyển động dùng lớp `still` (CSS chung rút hoạt ảnh vòng còn 0,01 ms sẽ nhấp nháy), 2 test phụ thuộc thứ tự xáo |
| 13 | Review + phản biện | Đạt | 1 vòng (bảng dưới). High duy nhất là lỗi của E2E, rõ ràng (locator theo vị trí), đã sửa nên không cần phản biện |
| 14 | Bảo mật | Đạt | Chiều bảo mật trong cùng reviewer: không có finding |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `origin/feat/topic-groups` + thay đổi chưa commit | 0 | 1 | 3 | 6 | 0 |

- H1 (E2E dùng `locator.all()` theo vị trí, sách đúng bị gỡ thì trỏ sai cuốn): đã sửa, lấy locator theo id.
- M1 (focus bàn phím vào sách khuất ngoài mép, cuộn cả trời): đã sửa, `overflow: clip`, `:focus-visible` làm sách đứng thành
  hàng, chạm đúng thì focus sang cuốn kế. M2 (hoạt ảnh `left` tốn bố cục mỗi khung): đã sửa, chỉ `transform` + `cqw`. M3 (dừng
  khi hover làm sách chồng nhau): đã bỏ.
- Low đã sửa: hàng 3 thẳng cột với hàng 1, từ dài bị cắt giữa chừng (`break-word`, bìa 9rem), chỗ trống của kệ đọc là "?"
  (`sr-only`). Low để lại: giảm chuyển động chỉ đọc lúc vào màn; Mầm thực tế luôn là "Con vật" (dữ liệu hiện có); test màn
  phụ thuộc từ của `en-r1-l2`.

## Còn lại

- Tạo âm thanh cho 3 câu mới, tên trò và 23 tên nhóm (`pnpm speech-list`, `tools/tts`).
- E2E, `pnpm build`, ảnh chụp: chờ CI.
- Chưa có màn `library` trong dữ liệu vùng (P2-Q23); trò chỉ ở Chơi tự do đảo tiếng Anh.
- Câu hỏi chủ sản phẩm: xem mục "Cần chủ sản phẩm quyết" trong mô tả PR.
