# Hạt Sáng và mục tiêu ngày (engagement phần 1)

Ngày 2026-12-15, feature, spec `.kiro/specs/engagement/` (Yêu cầu 1, design §2–§3, việc 1.1–1.6; EN-Q1…EN-Q29 chốt (a)).
Nhánh `feat/engage-xp`, PR #95: commit `08177c7` (gói 6, `xp.ts`, máy chủ giữ cài đặt mới) và commit việc 1.4–1.6 + sửa sau
review (báo cáo này đi cùng).

## Đã làm

- Gói tiến độ 6 (`packages/content/src/progress/`): bộ đếm máy `xp` / `xpTotal` / `skipTries`, `skips`, `energy`, cài đặt
  `dailyGoal` / `energyOn`; đọc có trần, gộp giao hoán / kết hợp; máy chủ (`sync.service.ts`) giữ cài đặt gói 6 khi app cũ gửi
  lên.
- `xp.ts`: điểm mỗi lượt (màn lần đầu `10 + 2 × sao`, chơi lại nửa; ôn phần 1 lần đầu 10; gõ 5; tự do 2; thử thách tuần 15
  lần đầu), thưởng nhiệm vụ 10 tính từ nhiệm vụ đã gộp trong `dayXp` (hai máy cùng xong chỉ một lần), trần ngày / tổng khi ghi.
- Cài đặt: chọn mục tiêu 20 / 40 / 60 / 100 ở Cài đặt (Chồi / Cây) và Góc phụ huynh; bật / tắt Đèn Năng Lượng cho Cây (tính
  năng đèn làm ở phần 4).
- `components/GoalRing.vue` trên trang chủ và góc chữ cái: Hạt chỉ vòng, Mầm thêm số, Chồi / Cây thêm mục tiêu và tổng tuần;
  vùng chạm theo `--touch` của nhóm tuổi; chạm thì Tomo đọc tiến độ; Tomo chúc khi chuyển từ chưa đạt sang đạt.
- Câu đọc mới `goalRingLabel`, `goalTarget`, `goalWeek`, `goalUnit`, `goalKeepGoing`, `goalReached`.
- Sửa thêm: `mergeRecord` chỉ đọc khoá của chính bản ghi (khoá `constructor` / `toString` từng làm phép gộp mất giao hoán).

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Yêu cầu 1.1–1.5 có code + test: `xp.test.ts` (điểm, chơi lại, nhiệm vụ hai máy, trần), `migrate.test.ts` / `merge.test.ts` (gói 6), `GoalRing.test.ts` (theo tuổi, lời chúc), `SettingsProfile.test.ts`, `ParentCornerView.test.ts`, `e2e/goal.spec.ts`. Lỗi `mergeRecord`: test đỏ trước bản sửa (1 failed), xanh sau |
| 2 | Test xanh | Đạt | Chạy từng phần trên máy: `packages/content` `src/progress` 540 passed; `apps/game` các file đổi + `src/progress` 189 passed. Bộ đầy đủ xanh trên CI (job "Lint, kiểu, unit + API test + độ phủ, build") |
| 2a | Độ phủ 100% file bị đổi | Đạt (cục bộ) | v8: `xp.ts`, `record.ts`, `merge.ts`, `migrate.ts`, `GoalRing.vue`, `HomeView.vue`, `AlphabetHomeView.vue`, `SettingsView.vue`, `ParentCornerView.vue`, `settings.ts` 100% dòng. `coverage:changed` chờ CI |
| 2b | Lint, typecheck | Đạt | eslint các file đổi sạch; `tsc --noEmit` của `packages/content`, `apps/server` sạch; `vue-tsc --noEmit` của `apps/game` sạch |
| 3 | Chơi không cần mạng | Đạt | Không có file tĩnh mới; điểm tính và lưu trên máy, đồng bộ sau. Gộp hai máy mất mạng có test (`xp.test.ts`) |
| 4 | Song ngữ, giọng đọc | Đạt | Câu `goal*` trong `phrases.ts` (vào `pnpm speech-list`), Tomo đọc mọi thứ vòng hiện. Chưa tạo file giọng: đọc bằng giọng máy tới lần chạy `tools/tts` sau |
| 5 | Nhóm tuổi | Đạt | `goalView` + test 4 nhóm; Hạt không thấy số (`GoalRing.test.ts`, `HomeView.test.ts`, `AlphabetHomeView.test.ts`); chọn mục tiêu ở Cài đặt chỉ Chồi / Cây; vùng chạm `--touch` |
| 6 | Nội dung bài học | Không đổi | Không đổi bộ bài |
| 7 | Quảng cáo, mua bán | Không đổi | Điểm không mua / bán được, không quảng cáo |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Trường mới chỉ trong gói tiến độ, không gửi dịch vụ ngoài, không log mới; review bảo mật mục 14 |
| 9 | Cấu hình, build | Đạt | Không có biến mới. `vite build` (PWA) chạy trong `pnpm e2e` xanh |
| 10 | Chạy thật, E2E | Đạt | `e2e/goal.spec.ts` desktop + phone 2 passed (ảnh `home-goal-ring`, `home-goal-reached`); chạy lại sau sửa cùng `age.spec.ts`, `parent.spec.ts`: 12 passed |
| 11 | Tài liệu | Đạt | `docs/ai/00-overview.md` (gói 6, `GoalRing`), `docs/feature-checklist.md`. Đánh dấu việc 1.1–1.6 ở `tasks.md` trên nhánh spec (PR #94) |
| 12 | Self review | Đạt | Đọc lại diff; 1 chỗ tự sửa (thiếu test Mầm chuyển tiếp lượt ôn ở `HomeView`) |
| 13 | Review + phản biện | Đạt | 1 vòng, không có Critical / High nên không cần phản biện; Medium / Low đã sửa trừ mục "Còn lại" |
| 14 | Bảo mật | Đạt | Reviewer riêng: 0 Critical / High; `mergeRecord` (Low) đã sửa |
| 15 | CI xanh | Đạt | PR #95 run sau `21392c2`: mọi job pass (lint/unit/độ phủ/build, E2E máy tính + điện thoại + offline, E2E tài khoản, image, APK) |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `main...HEAD` + chưa commit (đúng sai) | 0 | 0 | 3 | 3 | 0 |
| 1 | như trên (test, nhóm tuổi, hiệu năng) | 0 | 0 | 2 | 5 | 0 |
| 1 | như trên (bảo mật) | 0 | 0 | 1 | 1 | 0 |

Đã sửa: ôn phần 1 chơi lại được điểm; thưởng nhiệm vụ cộng hai lần khi hai máy; thử thách tuần chơi lại được điểm; vượt trần
ngày làm mất cả ngày; lời chúc lặp khi mở lại app; vòng nhỏ hơn vùng chạm nhóm nhỏ; chữ tuần chạm viền; ngôi sao nhỏ; thiếu
test Hạt ở trang chủ thường; chọn 40 ở Cài đặt làm Góc phụ huynh mất "Mặc định"; `mergeRecord` với khoá kế thừa.

## Còn lại

- `GoalRing` lấy `today` lúc dựng (như `StreakBadge` / `MissionCard`): để trang chủ mở qua nửa đêm thì vòng còn số của hôm qua
  tới khi rời trang.
- Hiệu ứng vòng đầy dần chỉ thấy khi điểm đổi lúc trang chủ đang mở (đồng bộ); về từ màn chơi thì vòng dựng với số cuối.
- Gói lưu trên máy chủ không kiểm lại kích thước sau khi gộp (đã có từ trước với `plays`, `levels`); trường mới làm rộng thêm
  đường đó. Nên chặn kích thước gói đã gộp ở `sync.service.ts` trong một việc riêng.
- Thưởng nhiệm vụ suy ra từ nhiệm vụ (khác câu chữ design §3 "cộng một lần trong `recordLevel`") để không cộng hai lần; cần ghi
  lại vào design trên nhánh spec.
- File giọng tạo sẵn cho câu `goal*`.
