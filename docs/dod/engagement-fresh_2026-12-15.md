# Làm mới trên từ đã có (engagement phần 2)

Ngày 2026-12-15, feature, spec `.kiro/specs/engagement/` (Yêu cầu 2.1–2.3, design §4, việc 2.1–2.3 và 2.5; EN-Q23 bước 1,
EN-Q24 chốt (a)). Nhánh `feat/engage-fresh`, tách từ `feat/engage-xp` (PR #95) vì cần gói 6 và `XP.theme`.

## Đã làm

- `progress/wordOfDay.ts`: Từ của ngày, một từ đã có thẻ ôn của đảo, chọn bằng băm xếp hạng `profileId + ngày`
  (`pickStable`), cùng từ trên mọi máy; gặp thêm từ trong ngày chỉ đổi khi chính từ mới lọt vào. Chưa gặp từ nào thì từ đầu
  của màn đầu vùng đầu.
- `progress/freshWords.ts`: Chơi tự do trò từ vựng giữ 12 từ lâu chưa gặp nhất (ngày gặp gần nhất của mọi máy, chưa gặp
  xếp cuối, xáo trong nhóm cùng ngày); Dọn Kho, Thư Viện Bay giữ nguyên. Gọi ở `App.playFree`.
- `progress/themeWeek.ts`: Thử thách tuần, chủ đề xoay trên toàn bộ `TOPICS` bắt đầu theo số tuần, lấy chủ đề đầu tiên đã gặp
  ≥ 10 từ ở đảo; 10 từ chọn bằng băm xếp hạng hồ sơ + tuần; trò đổi theo tuần (Nghe Chọn, Ghép Đôi, Đúng Sai); mã
  `theme-<thứ Hai>`, thưởng `XP.theme` một lần nhờ `levels` (khác design §4 dùng `claims['theme:…']`, xem "Còn lại").
- Trang chủ Chồi / Cây: `components/WordOfDay.vue` (chạm thì Tomo đọc "Từ của ngày hôm nay là" + thẻ kiến thức),
  `components/ThemeWeekCard.vue` (chạm thì chơi; đã xong thì Tomo nhắc thứ Hai có chủ đề mới); `App.playTheme` chơi như
  Chơi tự do (không "Màn tiếp").
- Câu đọc mới `wordOfDayTitle`, `themeWeekDone`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | 2.1: `wordOfDay.test.ts`, `WordOfDay.test.ts`; 2.2: `freshWords.test.ts`; 2.3: `themeWeek.test.ts`, `ThemeWeekCard.test.ts`, `App.test.ts` (lượt `theme-…` chơi như tự do, ghi vào `levels`), `xp.test.ts` (thưởng một lần); `e2e/fresh.spec.ts`. 2.4 chưa làm (chờ duyệt câu) |
| 2 | Test xanh | Chưa đạt | Chạy từng phần: `packages/content` `src/progress` + `phrases` + `speech` 580 passed; `apps/game` thẻ mới + `HomeView` 16 passed, `App.test.ts` lọc "Thử thách tuần / Chơi tự do" 4 passed. Bộ đầy đủ OOM trên máy này, chờ CI |
| 2a | Độ phủ 100% file bị đổi | Đạt (cục bộ) | v8: `wordOfDay.ts`, `freshWords.ts`, `themeWeek.ts`, `WordOfDay.vue`, `ThemeWeekCard.vue`, `HomeView.vue` 100% dòng; `App.vue` dòng mới có test. `coverage:changed` chờ CI |
| 2b | Lint, typecheck | Đạt | eslint các file đổi sạch; `tsc --noEmit` `packages/content` sạch; `vue-tsc --noEmit` chạy trong `pnpm e2e` sạch |
| 3 | Chơi không cần mạng | Đạt | Không có file tĩnh mới; mọi thứ tính trên máy từ gói tiến độ |
| 4 | Song ngữ, giọng đọc | Đạt | Câu mới trong `phrases.ts` (vào `pnpm speech-list`); tên chủ đề đã có trong danh sách câu (`TOPICS`). Chưa tạo file giọng: giọng máy tới lần chạy `tools/tts` sau |
| 5 | Nhóm tuổi | Đạt | Thẻ chỉ ở Chồi / Cây (`HomeView.test.ts` kiểm Mầm không thấy); vùng chạm `--touch`; 390 px một cột (`minmax(240px, 1fr)`) |
| 6 | Nội dung bài học | Không đổi | Không đổi bộ bài |
| 7 | Quảng cáo, mua bán | Không đổi | Không chạm |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | `profileId` chỉ băm trên máy, không gửi đi; không log mới |
| 9 | Cấu hình, build | Đạt | Không có biến mới. `vite build` (PWA) chạy trong `pnpm e2e` xanh |
| 10 | Chạy thật, E2E | Đạt | `e2e/fresh.spec.ts` desktop + phone 2 passed (ảnh `home-fresh`) |
| 11 | Tài liệu | Đạt | `docs/ai/00-overview.md`, `docs/feature-checklist.md`. Đánh dấu việc ở `tasks.md` trên nhánh spec (PR #94) |
| 12 | Self review | Đạt | 2 chỗ tự sửa: thẻ không có emoji, gọi `hear` không cần kiểm từ rỗng |
| 13 | Review + phản biện | Đạt | 1 vòng, không Critical / High; 2 Medium đã sửa |
| 14 | Bảo mật | Đạt | Cùng lượt review (chiều bảo mật riêng trong yêu cầu): không có dữ liệu ngoài vào, không gửi dữ liệu trẻ em đi |
| 15 | CI xanh | Chưa đạt | Chưa push |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `feat/engage-xp...` + chưa commit | 0 | 0 | 2 | 3 | 0 |

Đã sửa: Từ của ngày đổi khi gặp thêm từ trong ngày; chủ đề / bộ từ tuần đổi giữa tuần (cả hai chuyển sang băm xếp hạng, chủ
đề xoay trên toàn bộ `TOPICS`); câu `themeWeekIntro` không dùng (bỏ).

## Còn lại

- Thưởng tuần dùng `levels['theme-<thứ Hai>']` thay `claims['theme:…']` của design §4: cùng tác dụng, không đổi cách đọc gói
  6; mỗi tuần thêm một mục `levels`, mục này được tính vào ngưỡng nhắc lưu của Safari. Cần ghi lại vào design.
- Hai máy cùng chơi thử thách tuần khi mất mạng thì mỗi máy được +15 (như mọi điểm ghi theo máy).
- Băm xếp hạng giữ Từ của ngày / chủ đề tuần gần như không đổi, nhưng không tuyệt đối: từ mới gặp có số băm nhỏ hơn thì thay.
- Chơi tự do chỉ cắt `items`; trò Viết Lại Từ dùng `newWords` nên chưa được ưu tiên từ cũ.
- 2.4 câu ví dụ thứ hai: chờ chủ sản phẩm duyệt câu AI soạn.
- Từ của ngày / Thử thách tuần cho Mầm, Hạt: spec chưa nói, đang chỉ Chồi / Cây — chờ chủ sản phẩm.
