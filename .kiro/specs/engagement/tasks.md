# Kế hoạch triển khai — engagement

Thứ tự theo EN-Q28 (a). Mỗi việc một nhánh từ `main` mới nhất và một PR nhỏ. Mỗi việc kèm test; file code bị đổi đạt 100% dòng
(`pnpm -r test:coverage` rồi `pnpm coverage:changed`). E2E chạy khổ điện thoại và máy tính. Lint, format, typecheck, build,
test sạch, không cảnh báo. Không thêm thư viện. Xong mỗi phần chạy skill `dod-report`.

- [x] 0. Hỏi chủ sản phẩm EN-Q1…EN-Q29. **Xong 2026-12-15:** chốt cả 29 câu theo đề xuất (a) (`requirements.md` "Điểm chốt").

## Phần 1 — Gói 6 + Hạt Sáng + mục tiêu ngày (nhánh `feat/engage-xp`)

- [x] 1.1 `progress/types.ts`: `PROGRESS_SCHEMA = 6`, `DeviceCounters.xp? / xpTotal? / skipTries?`, `ProgressDocV6` (`skips?`,
      `energy?`), `EnergyState`, `SETTINGS_V6_KEYS`, alias `ProgressDoc` (design §2)
- [x] 1.2 `progress/migrate.ts`: đọc 1…6, đọc trường mới có kiểm số (§2.2); `merge.ts`: luật gộp §2.1, `keepNewSettings` hai mốc
- [x] 1.3 `progress/xp.ts` (§3); `recordLevel` cộng điểm, cộng điểm nhiệm vụ ngày một lần; `recordTypingBest` / bài Luyện gõ cộng điểm
- [x] 1.4 `settings.ts` thêm `dailyGoal`, `energyOn`; chọn mục tiêu ở Góc phụ huynh, Cài đặt (Chồi / Cây)
- [x] 1.5 `GoalRing.vue` ở trang chủ theo nhóm tuổi; lời chúc mừng đạt mục tiêu; câu đọc `goal*`
- [x] 1.6 E2E đạt mục tiêu ngày; DoD

## Phần 2 — Làm mới trên từ đã có (nhánh `feat/engage-fresh`)

- [x] 2.1 `wordOfDay.ts` + thẻ "Từ của ngày" ở trang chủ
- [x] 2.2 Chơi tự do ưu tiên từ lâu chưa gặp
- [x] 2.3 `themeWeek.ts`, nút và lượt Thử thách tuần, cộng `XP.theme`. Thưởng một lần dựa vào màn `theme-<thứ Hai>` đã có trong
      `levels` thay cho khoá `theme:` ở `claims` (kết quả như nhau, không đổi cách đọc gói 6)
- [ ] 2.4 Kiểu `examples2`, hiện ở thẻ kiến thức khi đã thuộc, câu đọc; **chờ chủ sản phẩm** duyệt câu thứ hai do AI soạn.
      Code xong 2026-12-16 (nhánh `feat/engage-examples2`): câu ở file riêng mỗi lô vùng `data/examples2/<lô>.json` có `status`
      (chốt 2026-12-17), gắn vào thẻ lúc hiện bằng `withSecondExample`; bản nháp câu vùng đầu mỗi đảo (`en-r1`, `ja-r1`, `it-r1`) ở
      `docs/requirements/engagement-examples2-r1-review.md`. Q1–Q3 đã chốt 2026-12-17; còn chờ duyệt câu
- [x] 2.5 E2E, DoD

## Phần 3 — Kiểm tra vượt vùng (nhánh `feat/engage-skip`)

- [x] 3.1 `skipTest.ts` (`canTrySkip`, `skipPlan`, `recordSkip`), lịch ôn của từ hỏi. Chốt 2026-12-15: bài là 3 phần × 4 từ
      (Ghép Đôi, Nghe Chọn, Đúng Sai) như các phần của lượt ôn, không làm chế độ một câu
- [x] 3.2 `unlock.ts`: vùng đã vượt mở màn, trạng thái `'skipped'`; màn trùm, thưởng cuối vùng giữ luật cũ. Chốt 2026-12-15:
      vùng đã vượt tính như đã xong khi xét cổng (vượt B mở luôn C); "Chơi tiếp" tới màn mở chưa xong trước, hết thì màn đã vượt
- [x] 3.3 Nút "Thử vượt" trên bản đồ (Chồi / Cây), `SkipResultView.vue` (màn kết quả; các phần chạy bằng trò sẵn có), câu đọc `skip*`
- [x] 3.4 E2E đạt / trượt / thử lại ngày mai; DoD

## Phần 4 — Đèn Năng Lượng (nhánh `feat/engage-energy`)

- [x] 4.1 `energy.ts` (`lampsNow`, `spendLamps`, `refillLamps`), gọi từ `recordLevel`
- [x] 4.2 Đèn trên màn chơi (Cây), chặn mở màn mới khi hết đèn, lời nhắc ôn; công tắc ở Góc phụ huynh
- [x] 4.3 E2E Cây hết đèn → ôn → nạp đầy; DoD

## Phần 5 — Bảng tuần gia đình + chính mình (nhánh `feat/engage-board`)

- [x] 5.1 `WeekBoardView.vue`, lối vào từ trang chủ; câu đọc
- [x] 5.2 E2E hai hồ sơ; DoD

## Phần 6 — Gói nội dung tải về (sau phần 1–5)

- [x] 6.1 Viết design §8 chi tiết, hỏi chủ sản phẩm các điểm chưa chốt (nơi đặt máy chủ phát gói, khoá ký). **Xong
      2026-12-16:** chủ sản phẩm chốt CP-Q1…CP-Q13 (`docs/requirements/engagement-content-packs-questions.md`, design §8.10)
- [x] 6.2a **Chặn 6.2** (CP-Q11): đọc và trích nguyên văn chính sách Google Play (Device and Network Abuse, Families) và App
      Store Review Guidelines (2.5.2, 4.7) về nội dung tải về vào design §8; chỗ không rõ hỏi người có chuyên môn pháp lý; chủ sản
      phẩm xác nhận. **Xong 2026-12-16:** design §8.11; chủ sản phẩm chấp nhận cách hiểu "chỉ dữ liệu" (SP-1), hiện cỡ gói ở nút
      tải (SP-3); xem lại Play Console khi phát bản có gói (SP-2, việc của người giữ tài khoản). 5.1.4 của Apple còn phải đối
      chiếu nguyên văn trước khi nộp bản iOS
- [x] 6.2 Làm theo design §8 (6.2a xong; phát gói thật cần máy ảo và tên miền, CC-21 / CC-22). Thêm `@capacitor/network`
      (CP-Q6). Gồm: `packs/` + `installPacks` trong `packages/content`, lệnh `pack` / `pack-voice` / `pack-sign` /
      `catalog-sign`, tải và cài gói trong app, lời Tomo `newContent`, mục nội dung mới ở Góc phụ huynh, `/packs/` trên Caddy,
      `docs/deploy.md`, `.env.example`, `README`; E2E và DoD. **Code + test xong 2026-12-17** (DoD
      `docs/dod/engage-content-packs_2026-12-16.md`): `PACK_KEYS` còn rỗng (chủ sản phẩm tạo khoá, `docs/deploy.md` mục 7b) nên app
      chưa nhận gói; câu `newContent` chờ duyệt; chưa thử máy Android thật; review vòng 1 đã sửa, 4 điểm chủ sản phẩm chốt 2026-12-17 ghi ở design §8.12

## Phần 7 — Bảng bạn bè / công khai, giải đấu (chờ ý kiến pháp lý, EN-Q13 (a))

- [ ] 7.1 Chủ sản phẩm có ý kiến pháp lý về dữ liệu trẻ em; viết thiết kế riêng
