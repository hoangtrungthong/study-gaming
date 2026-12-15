# Rà nội dung lô vùng r3–r5 (phase-2 P2-C, việc 10.1)

2026-12-15. Việc nội dung (không phải feature code): rà `en-r3…r5`, `ja-r3…r5`, `it-r3…r5` theo `docs/content-authoring.md`
mục 10, spec `.kiro/specs/phase-2/` P2-C (P2-Q21, P2-Q22, việc 10.1). Nhánh `content/regions-r3-r5-review` từ `origin/main`
(`6770db0`), chưa commit.

## Đã làm

- Rà 9 vùng `draft` (171 thẻ mới, 34 câu Xếp Câu, kana, mê cung, 3 truyện nháp) so với vùng đã duyệt `r1`, `r2`. Báo cáo:
  `docs/content-review/regions-r3-r5_2026-12-15.md` (đã kiểm gì, đã sửa gì, 9 câu hỏi cho chủ sản phẩm, liên quan Q-31).
- Sửa 5 chỗ, vùng vẫn `draft`: `explainVi` của `en-color`, `en-gray` (thêm nghĩa), `en-mrs` (bỏ phiên âm sai "mi-sợt"),
  `it-privacy` (không dạy bé giấu bố mẹ); emoji `it-slide` 🖌️ → 📽️.
- Sinh lại bảng duyệt mọi vùng draft (có lô r3–r5 đã sửa, cột Chủ đề): `pnpm content-sources review-sheet en ja it` →
  `docs/content-review/draft-{en,ja,it}.{md,csv}`.
- `pnpm content-check` chạy thử: 98 dòng trước và sau, giống hệt. Không lưu báo cáo và không đổi `sources.lock.json`, vì
  nguồn Waller không tải được (archive.org HTTP 429) nên báo cáo thiếu mục 5.
- `.kiro/specs/phase-2/tasks.md` đánh dấu 10.1; `docs/feature-checklist.md` dòng "Đủ vùng 1–8 mỗi đảo".

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Việc 10.1: rà đủ 9 vùng theo mục 10, sửa chỗ sai rõ ràng, phần thay đổi khuôn màn / trò để lại thành câu hỏi (Q1–Q9). Không đụng `r1`, `r2`, `released-level-ids.json`, không chạy `build-tiers` |
| 2 | Test xanh | Đạt | `sh verify.sh r35 r35`: `@study/content` 955 đạt (trước và sau như nhau); `apps/game` 150 file, 1541 đạt; `content-sources` 183 đạt, 1 đỏ là lỗi môi trường đã biết (`decompress.test.ts`, bzip2 trong container), không liên quan diff |
| 2a | Độ phủ 100% file bị đổi | Không đổi | Không đổi file code trong `packages/*/src/`, `apps/*/src/` (chỉ JSON dữ liệu và tài liệu) |
| 2b | Lint, typecheck | Đạt | `pnpm lint`, `pnpm -r typecheck` sạch (verify.sh) |
| 3 | Chơi không cần mạng | Không đổi | Không thêm loại file; emoji của vùng `draft` chưa đóng gói Twemoji (mục 4a), làm khi phát hành lô |
| 4 | Song ngữ, giọng đọc | Đạt | 4 `explainVi` mới là tiếng Việt, câu ngắn, không ký hiệu; sẽ vào `pnpm speech-list` khi tạo âm thanh lô (việc 10.4, chờ chủ sản phẩm nghe). Chưa tạo âm thanh: vùng `draft` dùng giọng của máy khi xem trước |
| 5 | Nhóm tuổi | Không đổi | Không đổi cấu hình tuổi. Độ khó Mưa Chữ IT cho bé ghi ở Q7 |
| 6 | Nội dung bài học | Đạt | `validateDeck` / `validateRegions` sạch (test); `content-check` 98 dòng trước và sau, giống hệt; emoji 📽️ Unicode 7, không trùng trong `it.json`; không có nội dung lấy từ nguồn BY-SA |
| 7 | Quảng cáo, mua bán | Không đổi | Không chạm |
| 8 | Dữ liệu trẻ em, bảo mật | Không đổi | Không chạm code; `it-privacy` nay nhắc chia sẻ với bố mẹ |
| 9 | Cấu hình, build | Không đổi | Không biến mới, không đổi build |
| 10 | Chạy thật, E2E | Không đổi | Vùng `draft` không hiện cho người chơi; chủ sản phẩm chơi thử bằng `VITE_SHOW_DRAFTS=1` khi duyệt (10.3) |
| 11 | Tài liệu | Đạt | Báo cáo rà, `tasks.md` 10.1 `[x]`, `feature-checklist.md`, bảng duyệt sinh lại |
| 12 | Self review | Đạt | Tự đọc lại diff và báo cáo: sửa 2 chỗ (số thẻ en / ja ghi sai 70 / 65 → 60 / 60; mô tả Mưa Chữ IT của `r1`, `r2`) |
| 13 | Review + phản biện | Đạt | 1 vòng, 1 reviewer (chiều: đúng sai của nội dung và của báo cáo): 0 Critical / High / Medium, 2 Low, đã sửa cả 2 (Q3 phương án C; phạm vi kiểm emoji trùng → thêm Q9) |
| 14 | Bảo mật | Không đổi | Không có file code; dữ liệu không có thông tin cá nhân hay secret |
| 15 | CI xanh | Chưa đạt | Chờ CI (chưa push) |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff origin/main` (dữ liệu) + báo cáo rà | 0 | 0 | 0 | 2 | 0 (không có finding cần phản biện) |

## Còn lại

- Chủ sản phẩm: trả lời Q1–Q9 của báo cáo, duyệt bảng `draft-<môn>.md` rồi `content-sources release <môn> 3-5` (10.3), nghe âm
  thanh (10.4); nên đóng Q-31 trước (đề xuất ở báo cáo).
- Chạy lại `pnpm content-sources fetch check` + `pnpm content-check` khi archive.org mở lại để có mục 5 (cấp JLPT theo Waller).
- JMdict, KANJIDIC2, glossary Wikipedia có bản mới: cập nhật `sources.lock.json` cùng lần chạy `content-check` đủ mục 5.
