# Kế hoạch triển khai — Ôn tập lặp lại ngắt quãng (review-srs)

Nhánh `feat/review-srs` từ `main` mới nhất. Thứ tự theo phụ thuộc: hỏi chờ chốt → kiểu + nâng phiên bản → luật thuần → chọn
thẻ và xoay trò → nối vào ghi kết quả và nhiệm vụ → màn hình → câu đọc → E2E → tài liệu → DoD.

Mỗi việc kèm test; file code bị đổi đạt 100% dòng (`pnpm -r test:coverage` rồi `pnpm coverage:changed`). Không thêm thư viện
(SR-Q1). SR-Q1…SR-Q13 đã chốt ngày 2026-12-01 theo đề xuất, không còn việc bị chặn.

- [x] 0. Hỏi chủ sản phẩm SR-Q1…SR-Q13 (`requirements.md`, mục "Chờ chốt"); ghi câu trả lời vào `docs/game-design.md` mục 12.1,
      chuyển điểm đã chốt sang "Quyết định đã thống nhất" của spec. Xong 2026-12-01: chốt cả 13 câu theo đề xuất, spec đã
      cập nhật; dòng ở `docs/game-design.md` mục 12.1 do chủ dự án tự thêm.
- [ ] 1. Kiểu và nâng phiên bản gói
  - [ ] 1.1 `types.ts`: `SrsCard`, `ReviewCounters`, `DeviceCounters.review`, `ProgressDocV2`, alias `ProgressDoc`,
        `PROGRESS_SCHEMA = 2`; `SyncRequestV1` / `SyncResponseV1` dùng `ProgressDoc`; đổi chỗ dùng `ProgressDocV1` trong
        `packages/content` và `apps/game` (design §3.1); test kiểu qua `pnpm typecheck`
  - [ ] 1.2 `migrate.ts`: đọc gói 2 (bỏ thẻ hỏng), nâng gói 1 → 2 tạo thẻ từ bộ đếm (design §3.4), `emptyProgress` có `srs: {}`;
        test gói 1 → 2, nâng hai lần cùng kết quả, thẻ hỏng, `'newer'` cho gói 3, kích thước 2.000 thẻ < 512 KB
- [ ] 2. Luật lịch `srs.ts`: `SRS_INTERVALS`, `isDue`, `applyOutcome`, `outcomesOf`; test bảng 5 dòng
      design §2, bậc cuối lặp, trùng id, id không phải mục học, qua cuối tháng / năm nhuận
- [ ] 3. Gộp (sau việc 1): `merge.ts` thêm `srs` (`latest`) và `review` (`max`); test từng trường + giao hoán / kết hợp /
      chạy lại trên gói có `srs`
- [ ] 4. Ghi kết quả vào lịch (sau việc 2)
  - [ ] 4.1 `review.ts`: `reviewLevelId`, `parseReviewId` (mã mới `review-<ngày>-<lượt>-<phần>` + mã cũ `review-<ngày>`); test
  - [ ] 4.2 `record.ts`: cập nhật `srs` cho mọi lượt; phần 1 của lượt ôn tăng `review.runs`, `review.cards[today]`, cắt `cards`
        cũ hơn 30 ngày; `markMissions` dùng `parseReviewId`; test thẻ tạo / lên / về / giữ bậc, màn thật + Chơi tự do cũng cập
        nhật, phần 2 không tăng bộ đếm, task ôn xong ở phần 1
- [ ] 5. Chọn thẻ đến hạn và trần ngày: `REVIEW_PART_SIZE`, `REVIEW_DAILY_CAP`, `dailyLeft`, `dueCards`;
      test thứ tự (quá hạn lâu nhất, bậc thấp, id), chỉ đảo đó, bỏ id lạ, trần cộng qua máy, hết trần
- [ ] 6. Kế hoạch lượt ôn và xoay trò: `RECOGNIZE_GAMES`, `RECALL_GAMES`, `MIN_ITEMS`, `planReview`;
      test Mầm 1 phần, Chồi / Cây 2 phần khác nhóm, chuỗi trò theo `runs` 0..5, lượt liền nhau khác trò, bỏ trò thiếu thẻ /
      không hợp đảo (`gameAllowed`), 0 thẻ → `parts` rỗng, tất định
- [ ] 7. Nhiệm vụ hôm nay: `makeMission` lấy `dueCards` cho task ôn, không có thì `reviewItems` như cũ; test
- [ ] 8. Luồng lượt ôn trong app (sau việc 4–6)
  - [ ] 8.1 `progress/store.ts`: `reviewPlan(subject)` từ `activeDoc` + `clock`; test với `memoryDb()`
  - [ ] 8.2 `App.vue`: `playReview` dùng `planReview`; chạy từng phần, ghi từng phần trước khi hiện bảng; `nextStep` "Tiếp: <trò>";
        rời giữa phần 1 không ghi; Mầm hết giờ qua cổng phụ huynh; lời khen hết thẻ một lần / ngày / hồ sơ; test
- [ ] 9. Chỗ vào ôn
  - [ ] 9.1 `MissionCard.vue`: nhãn "Ôn tập · <trò phần 1> · n từ" thay chữ cứng (`MissionCard.vue:58`); test
  - [ ] 9.2 `components/ReviewButton.vue` trên `IslandView.vue`: số thẻ đến hạn, khoá khi 0 thẻ / hết trần, `aria-label`, Mầm đọc tên
        nút trước khi mở; test
- [ ] 10. Quảng cáo ở lượt ôn: `ResultPanel.vue` prop `countsForAds`; bảng giữa hai phần không gọi
      `onResultShown`, không `RewardOffer` / `AdBanner`; test bảng giữa / bảng cuối; `pnpm ads:check` vẫn sạch
- [ ] 11. Số liệu phụ huynh: `summary.ts` `srsSummary`; test
- [ ] 12. Câu đọc: thêm `review*` vào `phrases.ts`, sửa `missionIntro`; test `collectSpeech` có câu mới;
      `pnpm speech-list` chạy được
- [ ] 13. E2E (khổ máy tính + điện thoại)
  - [ ] 13.1 `apps/game/e2e/review.spec.ts`: chơi màn → `page.clock` sang ngày sau → task ôn → phần 1 → "Tiếp: <trò>" → phần 2
        khác trò → task xong; lượt sau bắt đầu trò khác; nút "Ôn" trên bản đồ; hồ sơ Mầm 1 phần; ảnh chụp `shot()`
  - [ ] 13.2 `offline.spec.ts`: tắt mạng → ôn được, tải lại vẫn giữ lịch
  - [ ] 13.3 Sửa test đang chờ chữ "Mưa Chữ ôn tập" (`apps/game/src/components/MissionCard.test.ts:77`) và chú thích ở
        `apps/game/e2e/progress.spec.ts:128` theo nhãn mới
- [ ] 14. Gộp hai tab và đồng bộ: test `repo.ts` / `store.ts` gói 1 trong SQLite được nâng lên 2 khi đọc, lần lưu sau ghi bản 2;
      hai tab cùng ôn gộp đúng `srs`
- [ ] 15. Tài liệu (cùng commit): `docs/feature-checklist.md` (dòng "Ôn tập lặp lại ngắt quãng"), `docs/ai/00-overview.md` (lịch
      ôn, mã lượt ôn, luồng nhiều phần), `docs/ai/40-conventions.md` nếu có file mẫu mới, `docs/game-design.md` mục 9 và 12.1
      theo câu trả lời SR-Q, `.kiro/specs/mvp-accounts/design.md` (máy chủ phải có `migrateProgress` gói 2 trước khi app phát
      hành bản này), spec này (đánh dấu `- [x]`)
- [ ] 16. DoD: lint, format, typecheck, test, `coverage:changed`, build, `ads:check`, E2E đều sạch không cảnh báo; skill
      `dod-report`, báo cáo `docs/dod/review-srs_<ngày>.md`; mở PR vào `main` khi người dùng bảo
