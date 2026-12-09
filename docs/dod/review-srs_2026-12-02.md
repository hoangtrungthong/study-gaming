# Ôn tập lặp lại ngắt quãng (review-srs)

> Sửa 2026-12-03: thêm phần máy chủ (việc 15) sau khi `mvp-accounts` vào main; chạy lại mọi cổng.

Ngày 2026-12-02. Feature theo spec `.kiro/specs/review-srs/` (SR-Q1…SR-Q13 đã chốt 2026-12-01), kịch bản `docs/game-design.md`
mục 9 "Ôn tập thông minh". Nhánh `feat/review-srs` từ `main` 597012d, đưa lên `main` 95a87da (sau `mvp-accounts`, PR #14) bằng fast-forward + gỡ xung
đột import (worktree `study-gaming-wt/review-srs`). **Chưa commit**:
mọi thay đổi còn trong cây làm việc, chờ chủ dự án duyệt.

## Đã làm

- Gói tiến độ lên `schema: 2`: `srs` (thẻ ôn: bậc, ngày đến hạn, số lần quên, dấu sửa) và `byDevice[*].review`
  (`runs`, `cards` theo ngày). `ProgressDoc` thay `ProgressDocV1` ở mọi chỗ dùng; `SyncRequestV1` / `SyncResponseV1` mang
  `ProgressDoc[]` (`packages/content/src/progress/types.ts`).
- `migrateProgress` đọc gói 1 và 2; gói 1 tạo thẻ từ bộ đếm từng từ, tất định (SR-Q12); bỏ thẻ hỏng, bỏ khoá `__proto__`.
  `mergeProgress`: thẻ theo bản sửa sau cùng, bộ đếm lượt ôn theo max (giao hoán, kết hợp, chạy lại không đổi — có test).
- Luật lịch `srs.ts` (1-3-7-14-30 ngày, SR-Q1/Q7), chọn thẻ + trần ngày + xoay trò `review.ts` (SR-Q3/Q4/Q5/Q9), số liệu
  phụ huynh `summary.ts` `srsSummary` (SR-Q11). `recordLevel` cập nhật thẻ ở mọi lượt; phần 1 lượt ôn tăng `runs` và trần ngày
  (chơi lại cùng mã không đếm lại); task ôn của nhiệm vụ xong ở phần 1. `makeMission` lấy thẻ đến hạn cho task ôn.
- App: lượt ôn 1 phần (Mầm) / 2 phần (Chồi, Cây) trong `App.vue`, nút "Tiếp: <trò>" giữa hai phần, Tomo nói lời chuyển phần
  và khen khi ôn hết thẻ đến hạn (một lần / ngày / hồ sơ). Nút "Ôn" trên bản đồ đảo (`components/ReviewButton.vue`): số thẻ
  đến hạn, khoá có 🔒 + nhãn khi 0 thẻ / hết trần, Mầm nghe tên nút + lời mời trước. Thẻ nhiệm vụ ghi "Ôn tập · <trò> · n từ"
  và Tomo đọc số từ cần ôn. Bảng kết quả giữa hai phần không tính cho quảng cáo (`resultCountsForAdsKey`, SR-Q10).
- 7 câu mới trong `phrases.ts`, sửa `missionIntro` ("một lượt ôn tập").
- Máy chủ (việc 15): `SyncService` và test dùng `ProgressDoc` bản 2 (gói 2 không còn bị coi là `'newer'`, gói 1 của app cũ được
  nâng), thêm trần `SYNC_MAX_SRS_CARDS` (4000 thẻ mỗi gói, quá thì 413 `doc_too_large`; chốt 2026-12-02 điểm 6) trong
  `config/env.ts`, `.env.example`, `.env.prod.example`, `docker-compose.prod.yml`. Import tương đối trong `packages/content`
  theo quy ước `.js` của main.
- Lệch nhỏ so với design (`design.md` §10; chủ sản phẩm chốt 2026-12-02, `requirements.md` "Điểm chốt 2026-12-02"): xoay trò trong các trò chơi được, `countsForAds` qua provide thay prop,
  `reviewPlan` ở `progress/map.ts`, trần ngày đếm mục học đã gặp, task nhiệm vụ không tính trần.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Yêu cầu 1–10 + phi chức năng của `requirements.md` có code và test (`srs.test.ts`, `review.test.ts`, `record.test.ts`, `merge.test.ts`, `migrate.test.ts`, `mission.test.ts`, `summary.test.ts`, `App.test.ts`, `IslandView.test.ts`, `MissionCard.test.ts`, `adComponents.test.ts`, `repo.test.ts`, `store.test.ts`, `e2e/review.spec.ts`, `e2e/offline.spec.ts`, `apps/server/test/sync.e2e.test.ts`) |
| 2 | Test xanh | Đạt | `pnpm -r test:coverage`: content 381, content-sources 87, game 777, server 98 passed; `pnpm test:api`: 66 passed (6 file; DB `sg-accounts`); 0 đỏ, không `skip` |
| 2a | Độ phủ 100% file bị đổi | Đạt | `pnpm coverage:changed`: "Đạt: mọi file bị đổi phủ 100%"; không thêm `v8 ignore` |
| 2b | Lint, typecheck | Đạt | `pnpm lint`, `pnpm format:check`, `pnpm typecheck` (4 gói) sạch, không cảnh báo; log test không có cảnh báo Vue |
| 3 | Chơi không cần mạng | Đạt | Tính toán trên máy, không gọi mạng, không loại file mới. E2E `offline.spec.ts` "Mất mạng: thẻ ôn đến hạn hôm sau ôn được, tải lại vẫn giữ lịch ôn" xanh ở desktop + phone |
| 4 | Song ngữ, giọng đọc | Đạt | Câu mới trong `phrases.ts`, test `speech-mvp.test.ts` kiểm có trong `collectSpeech`; `pnpm speech-list` ghi 1102 đoạn. Chưa chạy `tools/tts` cho câu mới: đang dùng giọng của máy tới lần tạo âm thanh sau |
| 5 | Nhóm tuổi | Đạt | Mầm 1 phần, 5 thẻ, trần 10; Chồi / Cây 2 phần, 8 thẻ, trần 24 / 40 (`review.test.ts`); E2E Mầm 1 phần, Chồi 2 phần. Giờ chơi Mầm qua `start()` như cũ |
| 6 | Nội dung bài học | Không đổi | Không đổi bộ từ, câu, hình, giọng |
| 7 | Quảng cáo, mua bán | Đạt | Bảng giữa hai phần không gọi `onResultShown` / `maybeInterstitial`, không `RewardOffer` / `AdBanner` (`adComponents.test.ts`, `App.test.ts`); `rules.ts` không đổi; `pnpm ads:check`: "Đạt: 39 file … không có mã quảng cáo"; E2E `ads.spec.ts` xanh |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Gói chỉ thêm mã mục học, số, ngày, `deviceId` ngẫu nhiên; không log mới; review bảo mật không có Critical / High |
| 9 | Cấu hình, build | Đạt | Biến mới `SYNC_MAX_SRS_CARDS` có trong `.env.example`, `.env.prod.example` (chỉ tên + mặc định), `docker-compose.prod.yml`. `pnpm build` xanh (mọi gói, PWA, không cảnh báo) |
| 10 | Chạy thật, E2E | Đạt | Cấu hình Playwright tạm cổng 4493/4494, cả 4 project, sau khi đưa lên main 95a87da: 94 passed, 0 failed (6,4 phút). Ảnh `shot()` khổ máy tính + điện thoại: `review-mission`, `review-island`, `review-part1-result`, `review-part2`, `review-mam-result` (đã xem, sửa bố cục nút ở máy tính) |
| 11 | Tài liệu | Đạt | Spec `tasks.md` đánh dấu, `design.md` §10; `docs/feature-checklist.md`, `docs/ai/00-overview.md`, `docs/game-design.md` mục 9, `.kiro/specs/mvp-accounts/design.md` (gói 2 + `SYNC_MAX_SRS_CARDS`), `requirements.md` "Điểm chốt 2026-12-02". `README.md` không lệch |
| 12 | Self review | Đạt | Tự sửa 4 chỗ trước review: prop boolean bị Vue ép `false` → dùng provide; dòng `provide` chưa phủ; bố cục nút "Ôn" ở máy tính; test offline mới cần thời gian dài hơn mức mặc định |
| 13 | Review + phản biện | Đạt | 1 vòng, 2 chiều (đúng sai; dữ liệu / đồng bộ): 0 Critical, 0 High → không cần phản biện. Đã sửa 2 Medium + 1 Low (xem bảng) |
| 14 | Bảo mật | Đạt | Reviewer riêng: 0 Critical / High; 2 Low (khoá `__proto__` → đã sửa; `srs` không giới hạn số khoá → đã sửa bằng `SYNC_MAX_SRS_CARDS`) |
| 15 | CI xanh | Chưa đạt | Chưa push — chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | Đúng sai, `git diff main` + file mới | 0 | 0 | 1 | 3 | 0 (không có finding cần phản biện) |
| 1 | Dữ liệu / đồng bộ | 0 | 0 | 1 | 1 | 0 |
| 1 | Bảo mật | 0 | 0 | 0 | 2 | 0 |

Đã sửa: "Chơi lại" phần 1 đếm thêm lượt và trần ngày (Medium, `record.ts` `countReview`); loại thẻ `kind` lạ bị bỏ rồi thắng
khi gộp (Medium, `migrate.ts` `readCard`, `srs.ts` `applyOutcome`); Mầm nghe tổng số thẻ đến hạn thay số từ của lượt (Low,
`IslandView.vue`); khoá `__proto__` (Low, `migrate.ts` `entries`). Chấp nhận, ghi `design.md` §10: thẻ nâng từ gói 1 ở hai máy
rồi gộp có thể khác nâng gói đã cộng (Low); ngày đến hạn khi nâng theo design, khác chữ SR-Q12 (Low); bấm "Chơi lại" trong lúc
Tomo nói lời chuyển phần có thể mở phần 2 nếu trò không đọc gì khi chơi lại (Low, chưa tái hiện được: các trò đọc lời giới
thiệu khi bắt đầu lại).

## Còn lại

- Tạo âm thanh cho 7 câu mới bằng `tools/tts` (`pnpm speech-list` rồi `python generate.py`).
- `offline.spec.ts:70` (test có sẵn) từng hết 30 giây trên phone khi chạy cả bộ lúc máy bận; chạy riêng xanh.
- CI: chưa push.
