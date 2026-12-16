# Lệnh `release` kiểm màn Gửi Thư Qua Mạng và màn Truyện

Ngày 2026-12-16, fix bug. Nguồn: phase-2 C-1 (lệnh phát hành lô), I6 (bản đồ mạng), E3 (truyện); câu hỏi để lại ở
`docs/dod/game-story_2026-12-13.md` mục 13 ("`release` chưa gọi kiểm truyện"). Nhánh `fix/release-validators` từ
`origin/main` 6bebc7f, chưa commit.

## Đã làm

- Lỗi: `planRelease` (`tools/content-sources/src/release.ts:88-105` trước bản sửa) gọi `validateDialogueLevels`,
  `validateKanjiLevels`, `validateBakeryLevels` nhưng không gọi `validateNetworkLevels`, `validateStoryLevels`,
  `validateStoryFile`. Lô có màn `network` / `story` dùng bản đồ hay truyện còn `draft`, không có hoặc sai vẫn phát hành được.
- Sửa: `planRelease` gọi thêm `validateNetworkLevels` và `validateStoryLevels` (lọc lỗi theo vùng / màn của lô như cũ). Nó cũng gọi
  `validateNetworkFile` / `validateStoryFile` và chỉ giữ lỗi của bản đồ / truyện mà lô dùng, cộng lỗi chung của file
  (`networks: …` / `stories: …`), qua hàm `usedFileErrors`. Lô không có màn mạng / truyện thì lỗi của các file đó không chặn lô.
- `ReleaseInput` có thêm `networks?`, `stories?`. Lệnh `release` (`cli.ts`) đọc `data/networks/it.json`, `data/stories/en.json`
  khi có (như `bugs`). Thiếu file thì dùng file đóng gói của `@study/content`.
- Test: `releaseNetwork.test.ts`, `releaseStory.test.ts` (mới), thêm một ca ở `cli.test.ts`.
- Tài liệu: `docs/content-authoring.md` mục 10 (bước phát hành lô), 7a (bảng `status`), 8a; `docs/ai/00-overview.md`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Test mới đỏ trên code cũ (stash `release.ts` + `cli.ts`: 7 ca đỏ ở `releaseNetwork` / `releaseStory` / `cli.test.ts`), xanh sau bản sửa. Có các ca: lô dùng dữ liệu draft / sai bị chặn, dữ liệu đúng thì qua, lỗi của vùng ngoài lô không chặn lô |
| 2 | Test xanh | Đạt | `verify.sh relv relv`: @study/content 963 passed; content-sources 192 passed, 1 failed (test bzip2 ở `decompress.test.ts`, do môi trường, có từ trước); apps/game 1544 passed |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%" |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch, `pnpm -r typecheck` Done mọi gói, `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Không đổi | Chỉ đổi công cụ dòng lệnh, không đổi game |
| 4 | Song ngữ, giọng đọc | Không đổi | Không thêm chữ hay câu đọc |
| 5 | Nhóm tuổi | Không đổi | Không đổi luật chơi |
| 6 | Nội dung bài học | Không đổi | Không đổi dữ liệu. Lệnh phát hành giờ chặn bản đồ / truyện draft hoặc sai |
| 7 | Quảng cáo, mua bán | Không đổi | Không chạm |
| 8 | Dữ liệu trẻ em, bảo mật | Không đổi | Chỉ đọc 2 file dữ liệu bài học, đường dẫn cố định |
| 9 | Cấu hình, build | Không đổi | Không thêm biến môi trường hay thư viện |
| 10 | Chạy thật, E2E | Không đổi | Không đổi thứ người chơi thấy; lệnh CLI có test ở `cli.test.ts` |
| 11 | Tài liệu | Đạt | `docs/content-authoring.md` mục 10, 7a, 8a; `docs/ai/00-overview.md` |
| 12 | Self review | Đạt | 1 chỗ tự sửa: ép kiểu trong `cli.test.ts` làm typecheck lỗi |
| 13 | Review + phản biện | Đạt | 1 vòng, 1 reviewer gộp các chiều: 0 Critical / High / Medium, 4 Low. Đã sửa 2 (thêm ca lỗi cấp nút của bản đồ, câu ở `docs/ai/00-overview.md`). Test mới cũng bắt được 1 lỗi của bản sửa (lỗi chung `stories: …` bị lọc mất vì tiền tố ghép thành `storys`), đã sửa |
| 14 | Bảo mật | Đạt | 1 reviewer riêng: 0 Critical / High / Medium, 1 Low (in chuỗi từ JSON ra terminal không lọc ký tự điều khiển, như các nhánh cũ; bỏ qua vì công cụ nội bộ) |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `origin/main` + thay đổi chưa commit (chung) | 0 | 0 | 0 | 4 | 0 |
| 1 | như trên (bảo mật) | 0 | 0 | 0 | 1 | 0 |

## Còn lại

- Low chưa sửa: ca "qua" của test mới chỉ khẳng định không còn lỗi mạng / truyện, không khẳng định toàn bộ `errors` rỗng (vùng
  thử không đúng khuôn 6 màn). Ca CLI có sẵn phủ đường phát hành thành công.
- Ca "không truyền file thì dùng file đóng gói" dựa vào file đóng gói còn `draft` (có `expect(status).toBe('draft')`). Khi duyệt
  `data/networks/it.json` hay `data/stories/en.json` thì phải sửa ca này.
- CI: chờ push.
