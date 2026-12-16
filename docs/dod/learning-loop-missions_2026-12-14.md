# Nhiệm vụ đa dạng (learning-loop việc 4–5)

Ngày 2026-12-14; sửa 2026-12-15 sau khi rebase lên `origin/main` `6770db0` (gồm #90 gói 5, #92 Nhà của Tomo, spec
`engagement` phần 1–4: gói 6, Hạt Sáng, Từ của ngày / Thử thách tuần, Thử vượt, Đèn Năng Lượng). Feature. Spec `learning-loop`
design §4.1–§4.5, việc 4.1–4.3 và 5.1–5.3 trong `.kiro/specs/learning-loop/tasks.md`; theo LL-Q6 (b), LL-Q7 (a) đã chốt. Nhánh
`feat/loop-missions`, một commit `e8c905f` trên `6770db0` (người điều phối commit, bản sửa sau rebase chưa amend), chưa push.
Rương ngày / tuần (việc 6–9) không thuộc phần này, chỉ có `missionComplete` của việc 4.3.

## Đã làm

1. **Luật nhiệm vụ (4.1).** `packages/content/src/progress/mission.ts`: `MISSION_LEVEL_TASKS = 2`; `VARIETY_KINDS` (Hạt rỗng,
   Mầm `free` / `typing`, Chồi / Cây `stars` / `free` / `typing`); `dayIndex(today)` = số ngày từ thứ Hai 2026-01-05;
   `pickVariety` bắt đầu ở loại `dayIndex % n`, lấy loại đầu có ứng viên: `stars` = màn đã xong chưa đủ 3 sao không trùng hai
   màn đã chọn; `free` = trò của màn đã mở ở đảo vừa chơi, bỏ màn trùm, trò góc, trò không hợp đảo, trò không có nội dung, trò
   xoay theo `⌊dayIndex / n⌋`; `typing` = `nextTypingLesson`. Không loại nào có (gồm Hạt) thì thêm màn thứ ba như luật cũ. Mã
   `stars:<màn>`, `free:<đảo>-<trò>`, `typing:<bài>` chỉ phụ thuộc nội dung việc.
2. **Đánh dấu xong (4.2).** `record.ts`: `markMissions(missions, input, today)` + `taskDoneBy`: `level` / `typing` theo mã,
   `stars` khi lượt đó 3 sao (`toStars`), `free` khi mã lượt là `<đảo>-<trò>-free`. Nhánh ôn giữ nguyên. Không đụng
   `updateCards` / `applyOutcome` (việc 2–3 đang làm ở nhánh khác).
3. **Việc không mở được (4.3).** File mới `progress/rewards.ts`: `taskExists` (màn qua `findPlayableLevel` như `playLevel` của
   app, bài qua `typingLesson`), `taskGone`, `missionComplete(mission, exists)`. App truyền `missionTaskOpens`
   (`apps/game/src/progress/map.ts`): thêm điều kiện Chơi tự do (trò có ở bản này, hợp đảo, không phải trò góc, có nội dung)
   và Hạt không có Luyện gõ. Sửa lỗi cũ: việc có màn đã gỡ làm nút "Chơi" không làm gì cả ngày (`App.vue` `playLevel` trả về
   sớm).
4. **Thẻ nhiệm vụ (5.1).** `MissionCard.vue`: nhãn "⭐⭐⭐ Ba sao · <vùng> · Màn n", "<icon trò> Chơi tự do · <trò>", "⌨️ Luyện
   gõ · Bài n"; sự kiện `playFree(subject, game)`, `playTyping(lessonId)`; việc không mở được hiện mờ "Đã đổi bài", không tính
   vào "còn lại", "Chơi" bỏ qua; Mầm nút lớn mở đúng việc kế tiếp. Tomo đọc câu của việc đổi món kế tiếp và một câu khi có
   việc đổi bài chưa làm.
5. **Nối app (5.2).** `HomeView.vue` chuyển hai sự kiện lên (cả bố cục Mầm); `App.vue` tách `playFreeIn(subject, kind)` khỏi
   `playFree` (Chơi tự do của đảo ghi trong việc, không phải đảo đang xem; không mở khi trò bản này chưa có hoặc Hạt ở góc
   chữ cái), nối `@play-typing="playTyping"`.
6. **Câu đọc (nháp, chờ nghe duyệt ở việc 10).** `phrases.ts`: sửa `missionIntro` ("…làm các việc trong danh sách, có cả một
   lượt ôn tập."), thêm `missionStars`, `missionFree` ("Chơi tự do một lượt trò này nhé." — khác design §9 vì việc chỉ xong
   với đúng trò đó), `missionTyping`, `taskGone`. Câu tặng quà của rương để việc 7.
7. **Tài liệu.** `docs/game-design.md` mục 9 (sơ đồ vòng lặp, dòng "Nhiệm vụ hôm nay"), `docs/feature-checklist.md`,
   `docs/ai/00-overview.md` (giữ phần `decor.ts` của #86), design §4.2 (trò xoay theo `⌊dayIndex / n⌋`) và §4.4
   (`missionTaskOpens`), `tasks.md` đánh dấu 4, 4.1–4.3, 5, 5.1–5.3.
8. **Gộp với engagement (rebase 2026-12-15).**
   - `missionComplete` chỉ còn một hàm (`rewards.ts`, nhận `Mission | undefined`); `xp.ts` bỏ bản riêng và dùng hàm này cho
     thưởng nhiệm vụ `dayXp` — việc có màn đã gỡ cũng không khoá thưởng Hạt Sáng. Thưởng vẫn suy từ nhiệm vụ đã gộp nên một
     lần, kể cả nhiệm vụ có việc đổi món và hai máy (`xp.test.ts`, ca mới). `xp.test.ts` đổi mã màn giả `a` / `b` sang màn
     thật vì màn không có trong nội dung giờ tính là xong.
   - Màn đã vượt (EN-Q20, không sao) đứng sau màn mở như engagement chốt; không thành việc "Ba sao" (chỉ màn `done` thiếu sao).
     Ca engagement "màn đã vượt" trong `mission.test.ts` sửa theo 2 màn (Hạt vẫn thấy cả 3 màn).
   - `playFreeIn` giữ `freshFreePlay` (ưu tiên từ lâu chưa gặp); mã lượt vẫn `<đảo>-<trò>-free` nên việc "Chơi tự do" khớp.
   - **Đã chốt 2026-12-15 (LL-Q20, EN-Q10):** Cây hết Đèn Năng Lượng — việc màn / Ba sao bị chặn vẫn là chưa xong (đèn hồi trong ngày), "Chơi"
     mở việc không bị chặn trước (Chơi tự do, Luyện gõ, ôn — ôn nạp đầy đèn); chỉ còn việc bị chặn thì "Chơi" về việc màn và
     App đọc lời nhắc hết đèn (`MissionCard.vue` `blockedNow`). Ba sao nhắm màn đã xong nên thường không bị chặn.
   - `decor.test.ts` lấy `schema: 6` của main.

## Theo nhóm tuổi

| Nhóm | Nhiệm vụ hôm nay |
|---|---|
| Hạt (trang chủ thường khi góc chữ cái chưa bật) | 3 màn + 1 ôn, không việc đổi món; ở góc chữ cái không có nhiệm vụ, việc cũ ngoài chữ cái không mở |
| Mầm | 2 màn + Chơi tự do / Luyện gõ xen ngày + 1 ôn; nút "Chơi" lớn mở đúng việc |
| Chồi, Cây | 2 màn + Ba sao / Chơi tự do / Luyện gõ xoay 3 ngày + 1 ôn |

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Design §4.1–§4.5. Test: `mission.test.ts` (từng nhóm, xoay 7 ngày Chồi / Cây / Mầm, ngày trước mốc, Hạt thêm màn, không ứng viên → màn thứ ba, `free` bỏ trùm / trò góc / trò không hợp đảo, trò xoay theo vòng, `typing` hết bài, tất định, nhiệm vụ đã có giữ nguyên), `record.test.ts` (2 sao không xong `stars`, một lượt 3 sao xong hai việc, `-free`, bài gõ, lượt ôn giữ luật cũ), `rewards.test.ts`, `MissionCard.test.ts`, `App.test.ts` |
| 2 | Test xanh | Đạt | `verify.sh ll4 ll4` (Docker) 2026-12-15 sau rebase: content `968 passed`; game `150 files, 1547 passed`; content-sources `183 passed, 1 failed` (`decompress.test.ts` bzip2, lỗi môi trường đã biết). Không thêm `skip` / `todo` |
| 2a | Test sau merge main (2026-12-16) | Đạt | Merge `origin/main` (#100 #102 #107 #110 #112), sửa xung đột `App.test.ts` (giữ cả hai nhóm ca) + `docs/ai/00-overview.md`: content `55 files, 992 passed`; game chỉ chạy phần xung đột `src/App.test.ts src/progress` `7 files, 230 passed`; typecheck, lint sạch |
| 2a | Độ phủ 100% file bị đổi | Đạt | `coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%" |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch, `pnpm format:check` sạch; `pnpm -r typecheck` 5 gói xanh (lần chạy sau rebase đỏ một chỗ ở `MissionCard.test.ts`: trạng thái đèn thiếu `updatedAt` / `updatedBy`, đã sửa, typecheck game chạy lại xanh) |
| 3 | Chơi không cần mạng | Không đổi | Không thêm file tĩnh; luật chạy trên máy từ gói |
| 4 | Song ngữ, giọng đọc | Chưa đạt | 5 câu mới / sửa trong `phrases.ts`, có trong danh sách đọc (`speech-mvp.test.ts`); chưa tạo âm thanh, chủ sản phẩm chưa nghe duyệt (việc 10) |
| 5 | Nhóm tuổi | Đạt | Bảng trên; test từng nhóm ở `mission.test.ts`, Mầm nút lớn ở `MissionCard.test.ts`, Hạt ở `App.test.ts` |
| 6 | Nội dung bài học | Không đổi | Không đụng dữ liệu bài học |
| 7 | Quảng cáo, mua bán | Không đổi | Không đụng `ads/`, `billing/`; `MissionCard` không gọi `adService` |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không dữ liệu mới rời máy, không log; việc mới chỉ là mã màn / trò / bài trong gói đồng bộ đã có |
| 9 | Cấu hình, build | Đạt | Không biến mới. Build PWA chạy trong E2E |
| 10 | Chạy thật, E2E | Đạt | Docker, khổ máy tính + điện thoại. Sau rebase (`--workers=2`): `progress`, `age`, `review`, `goal`, `fresh`, `energy` `26 passed, 2 failed` (điện thoại: `energy.spec.ts:29` hết giờ lúc đóng context, `review.spec.ts:42` hết giờ 30 s khi máy chung tải nặng); chạy lại hai spec đó riêng ở điện thoại `--workers=1`: `3 passed`. Trước rebase: ca nhiệm vụ mới cần `waitSaved` trước khi tải lại (đã sửa). Ảnh đã xem: `home-mission-free-{phone,desktop}`, `home-mission-typing-{phone,desktop}` (nhãn "Chơi tự do · Ghép Đôi", "⌨️ Luyện gõ · Bài 1", không tràn ngang) |
| 11 | Tài liệu | Đạt | Mục 7 ở trên |
| 12 | Self review | Đạt | Tự sửa 2 chỗ: thẻ đổ khi việc đã xong có màn bị gỡ (`levelView` đọc màn không còn, test đỏ ở lần chạy đầu); E2E tải lại trước khi lưu |
| 13 | Review + phản biện | Đạt | 1 vòng, 1 reviewer (đúng sai, tất định / gộp, quảng cáo / dữ liệu trẻ em): 0 Critical, 1 High, 1 Medium, 3 Low. High được nhận và sửa thẳng (không qua 3 phản biện) |
| 14 | Bảo mật | Đạt | Cùng reviewer, chiều dữ liệu trẻ em / quảng cáo: không có finding |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff` + `rewards.ts` | 0 | 1 | 1 | 3 | — (High nhận, sửa) |

- Đã sửa: (High) việc Chơi tự do không mở được ở bản / hồ sơ này (trò của bản app mới hơn, trò không có nội dung, Hạt với
  Luyện gõ) làm nút "Chơi" đứng mãi và nhiệm vụ không bao giờ xong → `missionTaskOpens`; (Medium) trò Chơi tự do xoay theo
  `dayIndex % số trò` cùng số dư với ngày đến lượt loại đó, có trò không bao giờ được chọn → `⌊dayIndex / n⌋`, sửa design
  §4.2; (Low) câu "đã đổi bài" đọc cả khi việc đã làm xong trước lúc gỡ.
- Để lại: (Low) nhãn Chơi tự do không ghi tên đảo (chưa có tên đảo dùng chung trong code); (Low) `stars:x` có thể phải chơi lại
  nếu máy B được 3 sao màn x trước khi nhận nhiệm vụ của máy A (cùng loại với việc `level` hiện có).

## Còn lại

1. **Chờ chủ sản phẩm (việc 10):** nghe duyệt `missionIntro` (sửa), `missionStars`, `missionFree` (đã đổi khỏi câu đề xuất
   "Chơi tự do một trò bạn thích." vì việc chỉ xong với đúng trò ghi trong việc), `missionTyping`, `taskGone`; tạo âm thanh.
2. **Rương (việc 6):** `claimRewards` nên dùng cùng `exists` với thẻ nhiệm vụ (xem mục 6).
3. Low để lại ở mục Review.
4. Lệch nhỏ với design: `taskExists` dùng `findPlayableLevel` thay `findLevel` (màn vùng trở lại `draft` cũng không mở được ở
   `playLevel`); đã ghi ở `tasks.md` 4.3.
5. **Đã chốt 2026-12-15 (LL-Q20, EN-Q10 × nhiệm vụ):** Cây hết đèn thì "Chơi" của nhiệm vụ mở việc không bị chặn trước,
   việc màn bị chặn vẫn chờ đèn (không tính xong). Phương án khác: tính việc màn bị chặn là xong như "Đã đổi bài" (dễ hơn
   nhưng làm nhiệm vụ / thưởng Hạt Sáng không cần chơi màn).
6. **Đã chốt 2026-12-15 (LL-Q19), sửa ở việc 6:** thưởng nhiệm vụ của `dayXp` dùng `taskExists` của nội dung, thẻ nhiệm vụ dùng `missionTaskOpens` của
   app: việc Chơi tự do của trò bản này chưa có (nhiệm vụ đồng bộ từ bản app mới hơn) hiện "xong" trên thẻ nhưng chưa có thưởng
   Hạt Sáng ở máy này. Rương (việc 6) nên chốt dùng hàm nào cho cả hai.
