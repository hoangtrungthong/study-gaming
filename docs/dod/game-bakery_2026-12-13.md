# J2 Tiệm Bánh Ông Haru (`bakery`)

2026-12-13, feature. Spec `.kiro/specs/phase-2/` việc 14.1 (design §4.1–§4.3, P2-Q15 (a), B-4), kịch bản `docs/game-design.md`
J2 và §8. Nhánh `feat/game-bakery` (cắt từ `origin/main` d1d5e8b), chưa commit.

## Đã làm

- Trò mới `apps/game/src/games/bakery/`: luật `BakeryGame.ts` (kệ bày món lấy từ thực đơn, mỗi khách gọi 1–2 món × số; chạm
  món để đặt một cái lên khay, bỏ bớt được, không quá số lớn nhất; giao sai = 1 lỗi, khay giữ nguyên để sửa; thẻ món / số đếm
  vào `firstTry` / `wrong` / `hinted`; Đèn Pin chỉ món của đơn + hiện phụ đề, không tính lỗi) và màn `BakeryView.vue`
  (`GameHud`, `AnswerTile`, `UiButton`, `ResultPanel`, `starsByMistakes`). Lời: Ông Haru いらっしゃいませ！ / ありがとう！,
  Tomo hướng dẫn, câu khách giọng Nhật + dòng dịch; sai món đọc lại câu khách, sai số đọc số khách muốn (§8); phụ đề 2 khách
  đầu, từ khách 3 chạm giữ (hoặc giữ phím) để xem. `BAKERY_CONFIG`: Mầm 4 khách, 3 món, 1 món / đơn, số 1–3, chỉ hình; Chồi
  5 khách, 4 món, số 1–5, có tên món; Cây 5 khách, 6 món, 2 món / đơn, số 1–10 (thực đơn hiện tới 9).
- Kiểu `BakeryFile`, `GameKind` thêm `bakery`. `packages/content/src/bakery.ts`: `bakeryShop` (file `draft` thì không có, trừ
  bản xem trước), câu `bakeryLineText` / `bakeryLineVi`, `bakerySpeech`, `validateBakeryFile`, `validateBakeryLevels` (chỉ
  vùng có số đếm; vùng đã duyệt không có màn Tiệm Bánh khi thực đơn `draft`).
- Thực đơn `packages/content/data/bakery/ja.json` do AI soạn, `"status": "draft"`: 6 món đã có ở vùng đã duyệt `ja-r1` /
  `ja-r2` (パン, ケーキ, りんご, いちご, みかん, バナナ) × 9 số đếm ひとつ…ここのつ (thẻ có sẵn). Không thêm thẻ mới.
- Dòng `bakery` ở `LEVEL_CONTENT` (đơn sinh từ thực đơn, màn không cần `items`); `gameAllowed` chỉ tiếng Nhật; tên
  `gameNamesVi`; 6 câu `phrases.bakery*`; một dòng `registry.ts`; `ExtraSpeech.bakery` + `pnpm speech-list` gom câu khách
  (cả file `draft`, như chữ cái): 2 lời Ông Haru + 54 câu Nhật + 54 dòng dịch.
- Bảng duyệt: loại `tiệm bánh`, bảng riêng (Màn, Trò, Món, Emoji, Nghĩa, Số đếm, Câu khách mẫu, Dịch), `bakeryReviewRow`.
  `release` gọi `validateBakeryLevels` (chặn lô có màn Tiệm Bánh khi thực đơn còn `draft`). `content.test.ts` (hook
  pre-commit) kiểm thực đơn.
- Chưa vùng nào có màn `bakery` nên trò không có ở Chơi tự do (B-4).
- Tài liệu: `docs/content-authoring.md` mục 9e, `docs/feature-checklist.md` dòng J2, `docs/ai/00-overview.md`, tick 14.1
  (phần dev).

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | P2-Q15 (a): mẫu "〜を 〜つ ください", món có emoji (6, trong 5–8), số theo tuổi, phụ đề 2 khách đầu rồi chạm giữ; §8 sai số thì Tomo đọc số. Test `BakeryGame.test.ts`, `BakeryView.test.ts`, `bakery.test.ts`, `reviewSheetBakery.test.ts`, `releaseBakery.test.ts`. Lệch: Cây tới 9 (thiếu thẻ とお, câu hỏi chủ sản phẩm) |
| 2 | Test xanh | Đạt | Docker: `packages/content` 38 file, 748 passed; `apps/game` 117 file, 1231 passed (sau bản sửa review); `tools/content-sources` 16 file, 154 passed khi bỏ `decompress.test.ts` (không có `bzip2` trong container, lỗi môi trường đã biết; chạy cả thì 158 passed, 1 đỏ đó) |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: 13 / 13 file 100% (gồm `BakeryGame.ts` 49/49, `BakeryView.vue` 69/69, `bakery.ts` 42/42, `release.ts`, `reviewSheet.ts`) |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch, `pnpm -r typecheck` 5 gói Done, `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Chưa đạt | Không thêm loại file mới (thực đơn JSON nằm trong chunk JS; emoji món đã đóng gói vì món thuộc vùng đã duyệt); E2E offline chưa chạy (máy thiếu RAM) |
| 4 | Song ngữ, giọng đọc | Đạt | Mọi lời qua `speaker.say`: Tomo `viSegment(phrases.bakery*)`, câu khách `{ lang: 'ja' }` + `translationSegment`; câu mới vào `collectSpeech` / `pnpm speech-list` (test `bakery.test.ts`). Chưa chạy `tools/tts`: dùng giọng của máy tới khi tạo âm thanh |
| 5 | Nhóm tuổi | Đạt | `BAKERY_CONFIG` theo nhóm; test Mầm (3 món, chỉ hình, ô to), Chồi, Cây (6 món, 2 món / đơn); không đồng hồ; Hạt không vào bản đồ (AB-2) |
| 6 | Nội dung bài học | Đạt | `validateBakeryFile(bakeryFile, decks.ja)` rỗng; `validateBakeryLevels` rỗng ở cả ba đảo; câu tự soạn từ thẻ đã có (thẻ có nguồn JMdict / đã duyệt), file `draft` chờ chủ sản phẩm duyệt; `pnpm content-check` chạy xanh (81 dòng cần xem, 5 phần thiếu nguồn, như trước; file sinh ra đã xoá) |
| 7 | Quảng cáo, mua bán | Không đổi | Không chạm quảng cáo / mua bán; `pnpm ads:check`: 56 file không có mã quảng cáo |
| 8 | Dữ liệu trẻ em, bảo mật | Không đổi | Không gửi gì ra ngoài; kết quả qua `LevelResult` có sẵn (chỉ id thẻ) |
| 9 | Cấu hình, build | Đạt | Không biến mới; `pnpm build` xanh (game, admin) |
| 10 | Chạy thật, E2E | Chưa đạt | Không có lối vào màn `bakery` (chưa vùng nào có màn, trò ẩn ở Chơi tự do, thực đơn `draft`) nên chưa có E2E / ảnh chụp; chờ chủ sản phẩm chọn vùng (việc 14.8) |
| 11 | Tài liệu | Đạt | `tasks.md` 14.1 `[x]` (phần dev), `docs/content-authoring.md` mục 9e, `docs/feature-checklist.md` J2, `docs/ai/00-overview.md` |
| 12 | Self review | Đạt | Tự sửa 3 chỗ: nút xem phụ đề bị gỡ khi đang giữ (đưa nút ra ngoài khối phụ đề), Đèn Pin hết vẫn đánh dấu đơn (đổi thứ tự kiểm `useHint`), lỗi kiểu ở test |
| 13 | Review + phản biện | Đạt | 1 vòng, không Critical / High; sửa 3 Medium / Low (xem dưới) |
| 14 | Bảo mật | Đạt | Lượt bảo mật trong cùng reviewer: không finding (bảng duyệt thoát bằng `mdCell` / `csvCell`) |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | diff chưa commit so với `origin/main` | 0 | 0 | 3 | 8 | 0 |

Đã sửa: phụ đề kẹt khi đang giữ nút mà dùng Đèn Pin (reset `peeking` ở `hint` / `next` / `restart`); thẻ sai sau Đèn Pin
còn trong `hinted` (bỏ khỏi `hinted`); khay đúng đơn mà thừa món lạ tính sai cả thẻ món đúng (chỉ tính lỗi); câu sai món
chung hơn ("Khay chưa đúng món khách gọi"); kệ có `role="group"`; lời mở đầu "Ông Haru chào khách". Medium còn mở: nhánh cắt từ
d1d5e8b, `origin/main` đã có thêm trò `blank` (#63) nên PR sẽ đụng các dòng nối thêm ở `types.ts`, `registry.ts`, `ageConfig.ts`,
`speech.ts`, `phrases.ts`, `validate-mvp.test.ts` (rebase trước khi mở PR); Cây tới 9 (thiếu とお, câu hỏi). Low còn mở: chạm
giữ khó dùng với trình đọc màn hình trên điện thoại (Đèn Pin là lối thay thế); vài cỡ đệm viết số như các màn khác; "Cho tôi
hai bánh mì" chưa có từ chỉ loại; ありがとう！ có thể đổi ありがとうございました; chưa có lệnh duyệt riêng cho file thực đơn.

## Còn lại

- Chủ sản phẩm duyệt thực đơn (món, số đếm, câu khách) và nghe âm thanh; đổi `status` sang `reviewed`.
- Thêm thẻ とお (`ja-too`) để Cây tới 10; thêm món bánh riêng (だんご, どらやき, おにぎり…) nếu muốn (câu hỏi).
- Đặt màn Tiệm Bánh vào vùng có số đếm (việc 14.8), rồi E2E + ảnh chụp, E2E offline.
- Chạy `tools/tts` cho câu mới.
