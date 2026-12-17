# Vòng lặp học — nhiệm vụ tuần (learning-loop việc 8–9)

Ngày 2026-12-16. Feature. Spec `learning-loop` (`tasks.md` Phần E, design §5.2, §5.4, §6.1–§6.4, LL-Q11…LL-Q16). Nhánh
`feat/loop-week`, tạo từ `origin/feat/loop-chest` (PR #109 rương ngày, chồng trên #103; gốc `e896a25`); PR vào `main`, cần
merge #103 và #109 trước. Việc 9.2 (đồ trang trí "của tuần") **để mở**, chờ chủ sản phẩm (LL-Q21).

## Đã làm

1. **Lịch tuần (8.1, `packages/content/src/progress/week.ts`, mới).** `weekStart(day)` (thứ Hai, tính thứ bằng UTC của
   `DayKey` nên không lệch múi giờ / giờ mùa hè), `weekDays(monday)`. `mondayOf` của `xp.ts` (vòng Hạt Sáng tuần, Thử thách
   tuần) là `weekStart`; `migrate.ts` kiểm khoá `week:` bằng `weekStart(d) === d` (bỏ hai bản tính theo thứ Hai mốc).
2. **Luật tuần (8.2, `rewards.ts`).** `WEEK_GOAL` (Hạt 0, Mầm 3, Chồi 4, Cây 4), `WEEK_CHEST_HINTS` (Hạt 0, còn lại 3),
   `weekClaimKey`, `WeekProgress`, `weekProgress(doc, today, ageGroup, monday?)`: tính lại từ `claims['day:…']`, ngày sau
   `today` không tính (LL-Q14), mục tiêu theo nhóm lúc tính. `claimRewards` thêm phần tuần **sau** phần ngày (ngày thứ đủ mục
   tiêu nhận cả hai rương trong cùng lần lưu), xét tuần này và tuần trước. Store không đổi (`withRewards` đã gọi
   `claimRewards`); kho Đèn Pin `hintCount` đã cộng mọi `claims`.
3. **Dải tuần (9.1, `components/WeekStrip.vue`, mới).** Một nút, chạm thì Tomo đọc tiến độ (`weekSegments`, `chest.ts`):
   - Chồi / Cây: 7 ô T2…CN ngay dưới tiêu đề thẻ nhiệm vụ (hiện cả khi danh sách gập), ô có rương ngày tô `--leaf-soft`, ô hôm
     nay viền, cuối dải "🎁 2/4" / "🎁 Đã mở"; `aria-label` "Tuần này đã xong 2 trên 4 ngày";
   - Mầm: hộp quà cạnh nút "Chơi" lớn (≥ 80 px), chấm theo mục tiêu; Tomo đọc thêm tiến độ tuần sau lời nhiệm vụ (Yêu cầu 9.2);
   - Hạt: không hiện. Không đếm ngược, không "sắp hết tuần".
4. **Màn mở rương tuần (9.1, `ChestReveal.vue`).** Xét `day:<hôm nay>` rồi `week:<thứ Hai>`, hiện từng rương chưa mở; đóng
   rương ngày thì rương tuần hiện và Tomo đọc "Cả tuần bạn chăm quá! Rương tuần có 3 Đèn Pin." (tiêu đề "Quà cả tuần"). Mầm:
   chạm trong lúc Tomo đọc quà tuần không đóng. `markChestSeen(hồ sơ, khoá, current)` giữ khoá hôm nay + tuần này. Thẻ nhiệm
   vụ bỏ lời khen khi rương ngày hoặc rương tuần này chưa mở. Không `adService`, không liên kết.
5. **Câu nháp** `weekChestOpen`, `weekChestTitle`, `weekProgress`, `weekProgressDays`, `weekProgressLeft`, `weekDone`
   (`phrases.ts`; âm thanh ở việc 10).
6. **Tài liệu.** `tasks.md` 8, 8.1, 8.2, 9.1, 9.3 `[x]`, 9.2 mở; `design.md` §5.1, §5.2, §5.4, §6.2, §6.3, §6.4, §9, §12;
   `requirements.md` "Chờ chốt" LL-Q21; `docs/game-design.md` mục 9 (dòng "Rương nhiệm vụ, nhiệm vụ tuần"), 12.2 mục 15;
   `docs/feature-checklist.md`, `docs/ai/00-overview.md`.

## Theo nhóm tuổi

| Nhóm | Nhiệm vụ tuần |
|---|---|
| Hạt | Không (không dải, không rương tuần, kể cả gói còn rương của nhóm cũ) |
| Mầm | 3 ngày → 3 Đèn Pin; hộp quà có 3 chấm cạnh nút Chơi; Tomo tự đọc tiến độ |
| Chồi, Cây | 4 ngày → 3 Đèn Pin; dải 7 ô dưới tiêu đề thẻ |

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | 8.1, 8.2, 9.1, 9.3 có code + test: `week.test.ts` (mọi thứ, qua năm, năm nhuận, `TZ` New York / Kiritimati), `rewards.test.ts` (bảng, đủ / thiếu theo nhóm, ngày tương lai, nhận một lần, đổi nhóm giữa tuần, tuần trước nhận bù, tuần trước nữa không, hai máy gộp +3 một lần), `xp.test.ts`, `migrate.test.ts` (không đổi, xanh), `WeekStrip.test.ts`, `ChestReveal.test.ts`, `MissionCard.test.ts`. 9.2 để mở (LL-Q21) |
| 2 | Test xanh | Đạt | `verify.sh ll8 ll8`: content 1000 passed; game 152 files / 1579 passed; content-sources 183 passed + 1 đỏ đã biết của môi trường (bzip2 `decompress.test.ts`, không liên quan) |
| 2a | Độ phủ 100% file bị đổi | Đạt | `coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%." |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch; `pnpm -r typecheck` Done cả 5 gói; `format:check` sạch |
| 3 | Chơi không cần mạng | Đạt | Tính trên máy từ gói; không hình / âm thanh / phông mới (🎁 là emoji đang dùng); không gọi mạng. E2E mất mạng của rương / tuần để việc 11.2 |
| 4 | Song ngữ, giọng đọc | Đạt (chờ âm thanh) | Lời tuần đọc bằng `viSegment` + `numberSegments`; câu mới nằm trong `phrases` (danh sách đọc gom mọi `phrases`). Chưa tạo âm thanh: việc 10 |
| 5 | Nhóm tuổi | Đạt | Hạt không có (`rewards.test.ts`, `WeekStrip.test.ts`, `MissionCard.test.ts`); Mầm hộp ≥ 80 px (E2E đo `boundingBox`), chạm đúp không bỏ quà (`ChestReveal.test.ts`); Chồi / Cây dải 7 ô |
| 6 | Nội dung bài học | Không đổi | Không đổi file bài học |
| 7 | Quảng cáo, mua bán | Đạt | `WeekStrip`, `ChestReveal` không gọi hàm nào của `adService` (test spy mọi hàm); màn rương tuần không có liên kết (E2E `getByRole('link')` 0) |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Chỉ thêm `claims['week:<thứ Hai>'] = { at, hints }` trong gói đồng bộ đã có; danh sách đã xem chỉ trên máy; không log, không dịch vụ mới |
| 9 | Cấu hình, build | Đạt | Không biến mới; E2E chạy `vue-tsc` + `vite build` + `vite preview` (PWA) xanh |
| 10 | Chạy thật, E2E | Đạt | `progress.spec.ts` 2 ca mới (Chồi: dải 2/4 → ngày thứ tư xong → rương ngày rồi rương tuần +3 → "🎁 Đã mở", tải lại không hiện lại, kho 10; Mầm: hộp quà 1/3 chấm, ≥ 80 px) + 2 ca rương ngày: `--workers=1` 8 passed (desktop + phone). Lần chạy đầu 2 đỏ do test kỳ vọng kho 7 (quên 3 rương ngày cài sẵn), sửa thành 10. Ảnh đã xem: `home-week-strip`, `home-week-chest`, `home-week-done`, `home-week-mam` (điện thoại, máy tính) |
| 11 | Tài liệu | Đạt | Xem "Đã làm" mục 6 |
| 12 | Self review | Đạt | Tự sửa 4 chỗ: `weekProgress` / `WEEK_GOAL` đặt ở `rewards.ts` (tránh vòng import với `week.ts`); bỏ câu `weekTitle` không dùng; hai bản tính "thứ Hai" riêng (`xp.ts`, `migrate.ts`) dùng `weekStart`; ghi tệp bằng Python làm tài liệu thành CRLF → đổi lại LF |
| 13 | Review + phản biện | Đạt | 1 vòng, reviewer đúng sai / test: 0 Critical, 0 High, 3 Medium, 6 Low. Không có Critical / High nên không cần phản biện |
| 14 | Bảo mật | Đạt | Reviewer bảo mật riêng: 0 Critical, 0 High, 0 Medium, 2 Low (có từ trước) |
| 15 | CI xanh | Chưa đạt | Chờ CI của PR |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff e896a25` + file mới (đúng sai, test) | 0 | 0 | 3 | 6 | — |
| 1 | cùng phạm vi (bảo mật) | 0 | 0 | 0 | 2 | — |

Đã sửa:
- Medium 1: E2E kỳ vọng kho 7, đúng là 10 (3 + 3 rương ngày cài sẵn + 1 + 3).
- Medium 3: Mầm chạm đúp đóng mất rương tuần chưa nghe → khoá nút trong lúc đọc quà (tối đa 6 giây), test Mầm hai rương.
- Low 4: lời khen "xong nhiệm vụ" và lời rương tuần cùng đọc → thẻ nhiệm vụ bỏ lời khen khi rương tuần này chưa mở (Hạt vẫn khen).
- Bảo mật Low 2: `readSeen` bỏ khoá `__proto__` từ `localStorage` bị sửa tay.

Giữ, ghi lại:
- Medium 2: rương tuần trước nhận bù chỉ vào kho, không hiện màn mở rương (đúng câu chữ §5.4 "hôm nay / tuần này") → câu hỏi 2 bên dưới.
- Low 5: trang chủ mở qua nửa đêm Chủ nhật vẫn hiện tuần cũ tới khi dựng lại (rương ngày cũng vậy từ trước).
- Low 6: đổi nhóm tuổi vào thứ Hai có thể nhận bù rương tuần trước theo mục tiêu nhóm mới (đúng Yêu cầu 7.2 "nhóm lúc tính").
- Low 7: rương tuần của tuần tương lai (đồng hồ chỉnh tới) ở lại, tuần đó hiện "Đã mở" ngay (LL-Q14 (a), ghi ở design §6.3).
- Low 8: Mầm xong ngày thấy hai 🎁 cạnh nhau (quà hôm nay, hộp tuần) → câu hỏi 3.
- Low 9: khoảng test (thứ tự hai rương trong `HomeView` khi mở lần đầu; bố cục Hạt `:only-child`) — E2E rương tuần phủ thứ tự ở khổ thật.
- Bảo mật Low 1: gói giả nhiều khoá `week:` làm phình kho Đèn Pin — đã có với `day:` / `adHints` từ trước, chỉ ảnh hưởng chính người sửa.

## Còn lại

- **Việc 9.2 mở** — chờ LL-Q21 (đồ "của tuần").
- Việc 10 (âm thanh 6 câu mới, nghe duyệt), 11 (E2E `mission.spec.ts`, mất mạng, quảng cáo, đồng bộ hai máy), 12, 13 phần chung.
- Câu hỏi chờ chủ sản phẩm:
  1. **LL-Q21** — đồ trang trí "của tuần" là món nào (`requirements.md` "Chờ chốt", `docs/game-design.md` 12.2 mục 15). Đề
     xuất: thêm nguồn `week` và khoảng 12 đồ riêng, rương tuần thứ n nhận đồ thứ n chưa có, hết thì chỉ Đèn Pin.
  2. Rương tuần trước nhận bù (sau đồng bộ vào thứ Hai) có cần màn mở rương + lời Tomo không? Hiện chỉ cộng vào kho.
  3. Mầm xong nhiệm vụ ngày thấy hai hộp quà 🎁 (quà hôm nay, quà tuần) cạnh nhau: giữ, hay đổi hình hộp tuần?
  4. Câu đọc nháp của tuần (`weekChestOpen`, `weekChestTitle` "Quà cả tuần", `weekProgress*`, `weekDone`) — duyệt cùng việc 10.

## Sửa 2026-12-17

Chủ sản phẩm trả lời câu 1 (LL-Q21, cùng LL-W1…LL-W5) và câu 3 (giữ cả hai hộp quà, LL-W4) ngày 2026-12-17. Việc 9.2, đồ
của tuần trong Nhà, "Bày ngay" của rương tuần, E2E `mission.spec.ts` / mất mạng / quảng cáo làm ở nhánh
`feat/loop-week-decor`; DoD riêng `docs/dod/learning-loop-week-decor_2026-12-17.md`. Câu 2 vẫn như design §5.4 (rương tuần
trước nhận bù chỉ vào kho); câu 4 vẫn chờ duyệt cùng việc 10.
