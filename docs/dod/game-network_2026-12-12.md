# I6 Gửi Thư Qua Mạng (`network`)

2026-12-12, feature. Spec `.kiro/specs/phase-2/` việc 14.4 (design §4.1–§4.3, P2-Q17, B-1, B-4), kịch bản `docs/game-design.md`
mục I6. Nhánh `feat/game-network` (cắt từ `origin/main` 2f63547), chưa commit.

## Đã làm

- Trò mới `apps/game/src/games/network/`: luật `NetworkGame.ts` (lá thư đứng ở nút đầu của `path`, đưa sang nút kế tiếp tới
  đích; chọn sai = 1 lỗi, nút đó mờ tới chặng sau; Đèn Pin tô và đọc tên nút kế tiếp, không tính lỗi) và màn `NetworkView.vue`
  (`GameHud`, `AnswerTile`, `ResultPanel`, `starsByMistakes`; chạm nút hoặc kéo lá thư bằng `useDrag`; Enter / Space trên lá thư
  nghe lại đích). Cấu hình tuổi `NETWORK_CONFIG` (Mầm 1 nút nhiễu, hình + nghĩa; Chồi 2; Cây 4, thêm thuật ngữ).
- Kiểu `NetworkNode`, `NetworkMap`, `NetworkFile`, `Level.network`, `GameKind` thêm `network`.
- File mẫu `packages/content/data/networks/it.json` (`"status": "draft"`, mã `it-net-sample-*`, chỉ dùng thẻ IT có sẵn).
  `packages/content/src/network.ts`: `levelNetwork` (file `draft` thì không có, trừ bản xem trước), `validateNetworkFile`,
  `validateNetworkLevels` (vùng đã duyệt không được dùng bản đồ của file `draft`).
- Dòng `network` ở `LEVEL_CONTENT`; `gameAllowed` chỉ IT; `mergeLevels` giữ `network`; tên `gameNamesVi`; 4 câu
  `phrases.network*`; một dòng `registry.ts`.
- Bảng duyệt: loại `mạng`, bảng riêng (Màn, Trò, Mã bản đồ, Đường thư đi, Nghĩa, Nút khác), `networkReviewRow`.
- Chưa vùng nào có màn `network` (nội dung chờ tầng IT sau), nên trò không có ở Chơi tự do (B-4, `freePlayHasContent`).
- Tài liệu: `docs/content-authoring.md` mục 8a, `docs/feature-checklist.md` dòng I6, `docs/ai/00-overview.md`, tick 14.4.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Khuôn + file mẫu + kiểu + kiểm + bảng duyệt theo design §4.1–§4.3; test `NetworkGame.test.ts`, `NetworkView.test.ts`, `network.test.ts`, `reviewSheetNetwork.test.ts` |
| 2 | Test xanh | Đạt | Docker: `packages/content` 37 file, 739 passed; `apps/game` 113 file, 1175 passed; `tools/content-sources` 153 passed (bỏ `decompress.test.ts`: không có `bzip2` trong container, lỗi môi trường đã biết) |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: 13 / 13 file 100% |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch, `pnpm -r typecheck` 5 gói Done, `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Chưa đạt | Không thêm loại file mới (JSON nằm trong chunk JS, build precache 462 mục); E2E offline chưa chạy (máy thiếu RAM, nhiều agent song song) |
| 4 | Song ngữ, giọng đọc | Đạt | Mọi lời qua `speaker.say`: câu Tomo `viSegment(phrases.network*)`, nút đọc thuật ngữ + `translationSegment(explainVi ?? meaningVi)`; câu mới vào `collectSpeech` (test `network.test.ts`). Âm thanh chưa tạo file, dùng giọng của máy như các câu khác |
| 5 | Nhóm tuổi | Đạt | `NETWORK_CONFIG` theo nhóm, test Mầm (1 nút nhiễu, không thuật ngữ, tắt tiếng Việt chỉ còn hình) và Chồi; không đồng hồ; Hạt không có bản đồ (AB-2) |
| 6 | Nội dung bài học | Đạt | `validateNetworkFile(networkFile, decks.it)` rỗng; file mẫu `draft`, chỉ dùng thẻ đã có; `validateNetworkLevels` rỗng ở cả ba đảo |
| 7 | Quảng cáo, mua bán | Không đổi | Không chạm quảng cáo / mua bán; `pnpm ads:check`: 55 file không có mã quảng cáo |
| 8 | Dữ liệu trẻ em, bảo mật | Không đổi | Không gửi gì ra ngoài; kết quả qua `LevelResult` có sẵn |
| 9 | Cấu hình, build | Đạt | Không biến mới; `pnpm build` xanh (game 34 s, admin) |
| 10 | Chạy thật, E2E | Chưa đạt | Không có lối vào màn `network` (không vùng nào có màn, trò ẩn ở Chơi tự do) nên chưa có E2E / ảnh chụp; chờ chủ sản phẩm chọn cách xem trước (câu hỏi ở PR) |
| 11 | Tài liệu | Đạt | `tasks.md` 14.4 `[x]`, `docs/content-authoring.md` mục 8a, `docs/feature-checklist.md` I6, `docs/ai/00-overview.md` |
| 12 | Self review | Đạt | Đọc lại diff, tự sửa 1 chỗ (test `LEVEL_CONTENT` keys ở `validate-mvp.test.ts`) |
| 13 | Review + phản biện | Đạt | 1 vòng, không Critical / High; sửa 2 Low (Đèn Pin đọc tên nút; Enter / Space trên lá thư) |
| 14 | Bảo mật | Đạt | Lượt bảo mật trong cùng reviewer: không finding (Markdown bảng duyệt đã thoát bằng `mdCell`) |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | diff chưa commit so với `origin/main` | 0 | 0 | 1 | 4 | 0 |

Medium: `release` (`tools/content-sources/src/release.ts`) chưa gọi `validateNetworkLevels`, như `validateMaze`; chưa có màn
`network` nào nên để việc 14.8. Low còn mở: `stars` đọc trường không phản ứng (chỉ đọc lúc xong, đúng), file mẫu nằm trong
bundle (không hiện cho người chơi).

## Còn lại

- E2E + ảnh chụp khi có lối vào (bản xem trước hoặc vùng IT sau).
- `release` / `content-check` gọi `validateNetworkLevels` khi `build-tiers` xoay trò mới (việc 14.8).
- Nội dung thật (thẻ router, DNS, máy chủ…) ở tầng IT sau (P2-Q17), chủ sản phẩm duyệt.
