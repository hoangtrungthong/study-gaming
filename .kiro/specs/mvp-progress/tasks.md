# Kế hoạch triển khai — Tiến độ học MVP (mvp-progress)

> **Cập nhật 2026-11-18:** chủ sản phẩm đồng ý toàn bộ đề xuất — mọi chỗ ghi `(CC-n)` / `[CC-x]` / "Chặn bởi CC-n" nay là **đã chốt** theo đề xuất, trừ các điểm gắn nhãn **Còn mở** ở `requirements.md` (xem `../mvp-open-questions.md`).

Nhánh `feat/mvp-progress` từ `main` mới nhất. Thứ tự theo phụ thuộc: hỏi chờ chốt → kiểu và luật thuần → nội dung bản đồ
→ lưu trên máy → màn hình → nối trò chơi → E2E → tài liệu → DoD.
Mỗi việc kèm test; file code bị đổi đạt 100% dòng (`pnpm -r test:coverage` rồi `pnpm coverage:changed`). Thư viện mới chỉ
`sql.js` (chốt SQLite). Cập nhật 2026-11-19: theo design đã đồng bộ với code sau PR #5 (`Region`/`Level`, `LevelResult`,
`nextStep`, SQLite, kho Đèn Pin, CC-22 Chơi tự do, CC-23 tầng).

- [x] 0. Hỏi chủ sản phẩm toàn bộ CC-1…CC-21 (`requirements.md`), ghi câu trả lời vào `docs/game-design.md` mục 12.1,
      chuyển các điểm đã chốt sang "Quyết định đã thống nhất" của spec. Chưa có câu trả lời thì không làm việc bị chặn.
- [x] 1. Kiểu dữ liệu và khoá ngày (CC-21)
  - [x] 1.1 `packages/content/src/progress/types.ts`: `ProgressDocV1` (có `hintGiftDays`), `DeviceCounters` (có `hintsUsed`,
        `adHints`), `Mission`, `LevelRecordInput`, `SyncRequestV1`, `SyncResponseV1` (design §3.1, §5.1); xuất qua `index.ts`
  - [x] 1.2 `day.ts`: `dayKey`, `addDays`, `diffDays` theo giờ máy; test qua nửa đêm, cuối tháng, năm nhuận, đổi giờ mùa hè
- [x] 2. Luật thuần (CC-14, CC-15, CC-16, CC-17, CC-20, Yêu cầu 12)
  - [x] 2.1 `record.ts` `recordLevel` (từ `LevelResult`, quà Đèn Pin Mầm); test sao chỉ tăng, ngày học, đếm theo máy, kết quả
        từng từ, màn tự do / ôn tập, cắt dữ liệu cũ
  - [x] 2.2 `hints.ts` `hintCount`, `useHintIn`, `addAdHints`; test kho sau quà / dùng / quảng cáo, không âm
  - [x] 2.3 `streak.ts` `computeStreak`; test bảng: liên tiếp, trống 1/2/3 ngày với 0/1/2 vé, nhận vé ngày 7/14, tối đa 2,
        hôm nay chưa chơi, kỷ lục
  - [x] 2.4 `merge.ts` `mergeProgress`; test từng trường (design §5.2, gồm `hintGiftDays`) và giao hoán / kết hợp / chạy lại
  - [x] 2.5 `migrate.ts` `migrateProgress` + `emptyProgress`; test gói hỏng, thiếu trường, `schema` mới hơn
- [x] 3. Vùng / màn theo tầng (CC-9, CC-23)
  - [x] 3.1 `Region.tier?`, `Region.status?`, `Level.kind?`; `TIERS`, `tiersOf`, `regionsOf` (bỏ vùng `draft`); kiểm hợp lệ;
        test
  - [x] 3.2 `data/released-level-ids.json` (mọi mã màn hiện có) + test mã đã phát hành không mất
  - [x] 3.3 `freePlayContent(subject, game, openLevelIds)` (CC-22); test
- [x] 4. Luật mở và nhiệm vụ (CC-10, CC-11, CC-12, CC-13, CC-23)
  - [x] 4.1 `unlock.ts` `levelStates`, `tierStates`, `nextLevelId`; test màn đầu, mở lần lượt, mở vùng, mở tầng, chèn màn,
        vùng draft, đổi nhóm tuổi
  - [x] 4.2 `mission.ts` `makeMission`; test tất định, ưu tiên đảo gần nhất, thiếu màn, hồ sơ mới, Mầm 5 từ ôn tập
- [x] 5. Lưu trên máy bằng SQLite (CC-2, CC-4, chốt SQLite)
  - [x] 5.1 Thêm `sql.js`; `apps/game/src/db/` (`types.ts`, `sqljs.ts`, `index.ts` web = sql.js + IndexedDB gom ghi, `schema.ts`
        `migrate()`) theo medicine-management `frontend/src/offline/db/`; `.wasm` vào precache; test với sql.js trong bộ nhớ
  - [x] 5.2 `progress/repo.ts`, `clock.ts`: `DeviceStateV1`, đọc / ghi gói, `progress_corrupt`, `'newer'` chỉ đọc,
        `QuotaExceededError`, `BroadcastChannel` gộp hai tab, `persist()` một lần; test từng nhánh
  - [x] 5.3 `store.ts` + sửa `settings.ts` để `settings` là cài đặt của hồ sơ đang chơi (giữ tên xuất), chép
        `tomo.settings.v1` vào hồ sơ đầu; `games/hints.ts` đọc / trừ kho của hồ sơ; sửa test liên quan
- [x] 6. Hồ sơ (CC-2, CC-3, CC-19)
  - [x] 6.1 `ProfilePickerView.vue`, `ProfileFormView.vue`, luồng trong `App.vue`; test giao diện (tạo, chọn, đổi, đủ 4)
  - [x] 6.2 `ParentGate.vue` + xoá hồ sơ trong Cài đặt; test sai / đúng phép tính, xác nhận hai lần
- [x] 7. Cảnh mở đầu (CC-7): `IntroView.vue`, "Bỏ qua", ghi `introSeen`, xem lại trong Cài đặt; test thứ tự đọc
- [x] 8. Bản đồ đảo (CC-9, CC-10, CC-11, CC-22, CC-23)
  - [x] 8.1 `IslandView.vue` thành bản đồ: hàng nút tầng, vùng / màn của tầng, chạm màn / tầng khoá thì Tomo nhắc, vùng xong có
        màu, `aria-label`; nút "Chơi tự do" mở danh sách trò (thay lối vào tạm `islandContent` / `mazeIndex` trong `App.vue`);
        test
  - [x] 8.2 `HomeView.vue`: tổng sao mỗi đảo, chip hồ sơ; test
- [x] 9. Nối trò chơi với tiến độ (CC-16)
  - [x] 9.1 `App.vue` truyền `level` thật (`findLevel`), ghi `recordLevel` khi màn xong hẳn (sau Viết Lại Từ nếu có); chơi tự
        do / ôn tập chỉ ghi ngày học + từng từ; test
  - [x] 9.2 "Màn tiếp" qua `nextStep` khi màn sau đã mở; "Về đảo" về bản đồ, cuộn tới màn vừa chơi; test
- [x] 10. Nhiệm vụ hôm nay (CC-13): `MissionCard.vue`, trận ôn tập Mưa Chữ với mã `review-<ngày>`, lời khen khi xong; test
- [x] 11. Chuỗi ngày (CC-17): `StreakBadge.vue`, báo vé đã giữ chuỗi / chuỗi về 0 một lần mỗi lần mở; test với đồng hồ giả
- [x] 12. Thời gian chơi và nhắc giữ tiến độ (CC-6, CC-18)
  - [x] 12.1 `playTime.ts` + `playLimit`; nhắc nghỉ Chồi, cổng phụ huynh Mầm; test với hẹn giờ giả và `visibilitychange`
  - [x] 12.2 Nhắc "Thêm vào màn hình chính" một lần trên Safari chưa cài; test nhận diện Safari / standalone
- [x] 13. Câu đọc: thêm vào `phrases.ts`, `collectSpeech` gom tên vùng / tầng; test; `pnpm speech-list` chạy được
- [x] 14. E2E (khổ máy tính + điện thoại)
  - [x] 14.1 `apps/game/e2e/progress.spec.ts`: tạo hồ sơ → màn 1 → sao → màn 2 mở → tải lại còn sao và Đèn Pin; hai hồ sơ
        tách biệt; nhiệm vụ; chuỗi + vé với `page.clock`; Chơi tự do; ảnh chụp `shot()` các màn mới
  - [x] 14.2 `offline.spec.ts` mở rộng: tắt mạng → tạo hồ sơ, chơi màn, tải lại vẫn còn sao và chuỗi (sql.js `.wasm` từ precache)
  - [x] 14.3 Sửa `play.spec.ts`, `mvp-games.spec.ts` theo luồng mới (hồ sơ, bản đồ, Chơi tự do)
- [x] 15. Tài liệu (cùng commit): `docs/feature-checklist.md`, `docs/ai/00-overview.md` (luồng màn mới, cài đặt theo hồ sơ,
      SQLite), `docs/ai/40-conventions.md` (file mẫu cho luật tiến độ, lớp `Db`), `docs/ai/50-stack-patterns.md` (sql.js +
      IndexedDB), `docs/content-authoring.md` (`tier`, `status`, quy tắc không đổi mã màn), `docs/game-design.md` mục 12
- [x] 16. DoD: lint, format, typecheck, test, `coverage:changed`, build, E2E đều sạch không cảnh báo; skill `dod-report`, báo
      cáo `docs/dod/mvp-progress_<ngày>.md`; mở PR vào `main` khi người dùng bảo
