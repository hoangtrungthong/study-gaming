# Tài liệu yêu cầu — Vòng lặp học: ôn thích ứng, nhiệm vụ đa dạng, nhiệm vụ tuần (learning-loop)

> Viết ngày 2026-12-14. Chưa code. **Cập nhật 2026-12-14:** chủ sản phẩm chốt LL-Q1…LL-Q18 theo đề xuất; cả 18 câu đã chuyển
> sang "Quyết định đã thống nhất" (mục "Điểm chốt 2026-12-14"). Không còn câu chờ chốt (`tasks.md` việc 0 xong).
> **Cập nhật 2026-12-15:** chủ sản phẩm chốt thêm LL-Q19, LL-Q20 (hai câu mở ra khi làm việc 4–5, PR #103), mục "Điểm chốt
> 2026-12-15".

## Giới thiệu

Chủ sản phẩm muốn mở rộng vòng lặp học hằng ngày (`docs/game-design.md` mục 9) theo ba hướng:

1. **Ôn tập thích ứng:** thay lịch cố định 1 → 3 → 7 → 14 → 30 ngày (spec `review-srs`, SR-Q1) bằng lịch **theo từng từ**: từ
   bé hay sai thì gặp lại dày hơn, từ bé luôn đúng thì thưa dần. Vẫn giữ trần thẻ mỗi ngày (SR-Q3).
2. **Nhiệm vụ đa dạng + rương thưởng ngày:** nhiệm vụ hôm nay hiện luôn là "3 màn + 1 lượt ôn" (CC-13); thêm vài loại việc
   khác cho đỡ nhàm và một **rương quà** khi xong hết việc trong ngày.
3. **Nhiệm vụ tuần:** một mục tiêu cho cả tuần, thưởng lớn hơn rương ngày.

Cả ba đụng cùng một chỗ: **gói tiến độ** (`ProgressDoc`) đồng bộ và gộp với máy chủ. Vì vậy spec gom ba phần để chỉ tăng
`schema` một lần (LL-Q4), như phase-2 đã gom các trường của giai đoạn 2 vào gói 4 (phase-2 X-2).

**Ngoài phạm vi:**

| Phần | Thuộc |
|---|---|
| Hình và dữ liệu đồ trang trí, màn Nhà của Tomo | phase-2 P2-D (việc 19, chưa làm); spec này chỉ để sẵn chỗ thưởng đồ (LL-Q12) |
| Huy hiệu, album sticker | spec sau (phase-2 P2-Q24 (a)) |
| Đổi trò của lượt ôn, trần ngày, nút "Ôn" trên bản đồ | spec `review-srs` (giữ nguyên) |
| Trò mới, vùng mới | phase-2 P2-B, P2-C |
| Bảng xếp hạng, thi đấu | giai đoạn 3 (`docs/game-design.md` mục 11) |
| Nhắc học bằng thông báo đẩy | chưa có trong kịch bản; cần câu hỏi riêng về dữ liệu trẻ em |

## Hiện trạng đã rà trong code (main `aa1d169`)

### Lịch ôn

- Khoảng ngày cố định `SRS_INTERVALS = [1, 3, 7, 14, 30]`, bậc cuối lặp (`packages/content/src/progress/srs.ts:6-8`).
- Thẻ `SrsCard { step, due, lapses, kind?, updatedAt, updatedBy }` (`progress/types.ts:80-88`); `step` là chỉ số trong
  `SRS_INTERVALS`. Không có gì riêng cho từng từ ngoài `lapses` (chỉ dùng cho số liệu phụ huynh).
- Luật `applyOutcome` (`srs.ts:35-46`): thẻ mới → bậc 0, hạn mai; sai → bậc 0, `lapses + 1`; nhờ Đèn Pin → giữ bậc, hạn mai;
  đúng khi chưa đến hạn → không đổi; đúng khi đến hạn → lên một bậc. Một kết quả cho mỗi id trong lượt (`outcomesOf`,
  `srs.ts:49-55`). Hàm thuần nhận `today`, không gọi đồng hồ.
- Mọi lượt (màn thật, Chơi tự do, lượt ôn) cập nhật thẻ trong `recordLevel` (`progress/record.ts:96-106`, `:159`).
- Chọn thẻ đến hạn: `dueCards` sắp quá hạn lâu nhất, rồi **bậc thấp**, rồi id (`progress/review.ts:78-86`). Trần ngày
  `REVIEW_DAILY_CAP` Hạt / Mầm 10, Chồi 24, Cây 40; mỗi phần `REVIEW_PART_SIZE` 5 / 5 / 8 / 8 (`review.ts:9-11`); số còn lại
  `dailyLeft` cộng qua mọi máy (`review.ts:69-72`).
- Số liệu phụ huynh: "đang học" = `step < 4`, "đã thuộc" = `step === 4` (`progress/summary.ts:38-39`).
- Thẻ nâng từ gói 1: đã sai → bậc 0 hạn `lastDay + 1`, chưa sai → bậc 1 hạn `lastDay + 3`, dấu sửa sớm nhất, không dùng giờ
  hiện tại (`progress/migrate.ts:124-132`). Thẻ có `step` ngoài 0…4 bị bỏ khi đọc (`migrate.ts:110-117`).

### Nhiệm vụ hôm nay

- `makeMission` (`progress/mission.ts:63-94`): đã có `missions[today]` thì giữ nguyên; không thì tạo 3 task màn
  (`MISSION_LEVEL_TASKS`, `mission.ts:10`: màn mở chưa xong → màn chưa đủ 3 sao → màn sao thấp nhất) + 1 task ôn (thẻ đến
  hạn của đảo chơi gần nhất, không có thì từ hay sai). Tất định, không `Math.random`.
- Kiểu task chỉ có hai loại `level` / `review` (`types.ts:90-91`); mã task ổn định `level:<levelId>`, `review:<ngày>`
  (`mission.ts:19-20`) vì `done` gộp bằng hợp, không lọc theo `tasks` (`progress/merge.ts:90-94`). Khi gộp, `tasks` lấy của
  nhiệm vụ tạo sớm hơn (`merge.ts:90-94`).
- Đánh dấu xong trong `recordLevel` → `markMissions` (`record.ts:68-83`): task màn khớp đúng `levelId` của hôm nay; task ôn
  xong ở phần 1 của lượt ôn, theo ngày ghi trong mã `review-<ngày>-…`. Nhiệm vụ giữ 14 ngày (`MISSION_KEEP_DAYS`,
  `record.ts:21`, `:172`).
- Đọc gói: task loại lạ bị bỏ (`readTask`, `migrate.ts:67-74`).
- Giao diện: `apps/game/src/components/MissionCard.vue`. Nhiệm vụ tạo khi mở trang chủ lần đầu trong ngày (`:162-168`); bấm
  "Chơi" mở task chưa xong đầu tiên (`:98-103`); Mầm có nút "Chơi" lớn (`big`, `:174-181`), nhóm khác có thẻ gọn mở ra danh
  sách (`:182-231`). Xong hết: Tomo khen một lần mỗi ngày mỗi hồ sơ trong lần mở app (`:148-159`), không có phần thưởng.
- Chỗ gắn: `HomeView.vue:140-146` (Mầm, `big`), `HomeView.vue:216-221` (Chồi / Cây, `v-if="activeDoc && !little"`). Góc
  chữ cái của Hạt (`AlphabetHomeView.vue`) **không** có nhiệm vụ.
- Mở trò từ nhiệm vụ: `App.vue` `playLevel` (`:399-406`), `playReview` (`:461-464`). Chơi tự do mở bằng `playFree(kind)` theo
  đảo đang xem (`App.vue:433-436`), mã màn `<đảo>-<trò>-free` (`FREE_PLAY_SUFFIX`, `packages/content/src/regions.ts:306`).
  Bài Luyện gõ ghi vào `levels` với mã `typing-l<n>` (`packages/content/src/typing.ts:6-8`).
- Lời Tomo về nhiệm vụ: `phrases.missionIntro` … `missionDoneToday` (`packages/content/src/phrases.ts:97-101`).

### Phần thưởng đang có

- **Đèn Pin:** kho = `3 + |hintGiftDays| + Σ adHints − Σ hintsUsed`, chặn ở 0 (`progress/hints.ts:17-21`). Mầm (và Hạt, tạm)
  được 1 Đèn Pin mỗi ngày học (`record.ts:173-174`); quảng cáo có thưởng +3 (`hints.ts:7`, `:38-44`), mời ở màn tổng kết
  khi kho ≤ 1, tối đa 3 lần / ngày (`docs/ads.md:109-111`).
- **Chuỗi ngày + vé nghỉ:** tính lại từ `activeDays`, bỏ ngày sau `today` (đồng hồ từng bị chỉnh tới) (`progress/streak.ts:28-56`).
- **Nhà của Tomo:** gói 4 đã có trường `decor { bonus, room }` (`types.ts:158-163`, gộp ở `merge.ts:113-116`), nhưng **chưa
  có** `progress/decor.ts`, `data/decor.json`, màn nhà (phase-2 `tasks.md` việc 19 còn `[ ]`; `docs/feature-checklist.md:83`
  "⏳ giai đoạn 2"). `decor.bonus` hiện dành cho "đồ nhân đôi" bằng quảng cáo (P2-Q25).

### Ngày, tuần, đồng hồ

- Ngày là `DayKey` `YYYY-MM-DD` theo lịch giờ máy, đổi ngày lúc 00:00 (`progress/day.ts:9-11`, CC-15); cộng trừ ngày bằng UTC
  để giờ mùa hè không lệch (`day.ts:22-36`). **Chưa có khái niệm tuần** trong code.
- Đồng hồ của app đi qua `apps/game/src/progress/clock.ts` (`now()`), test đặt giờ giả được.

### Gói tiến độ, phiên bản, máy chủ

- `PROGRESS_SCHEMA = 4` (`types.ts:14`); `schemaOf` luôn trả 4 (`types.ts:191-193`). `migrateProgress` đọc 1…4, gói lớn
  hơn → `'newer'` (`migrate.ts:175-203`). Đọc là **dựng lại** gói từ các trường biết: trường lạ bị bỏ.
- Máy chủ không biết trường của gói: mọi gói qua `migrateProgress` rồi `mergeProgress` của `@study/content`
  (`apps/server/src/sync/sync.service.ts:71`, `:134-143`). Gói `'newer'` chỉ ghi log, dòng mang gói mới hơn máy chủ thì giữ
  nguyên (`sync.service.ts:74`, `:137-140`). Trần `SYNC_MAX_DOC_BYTES` 512 KB, `SYNC_MAX_SRS_CARDS` 4.000
  (`apps/server/src/config/env.ts:51-53`).
- App nhận gói `'newer'` thì báo "Cập nhật game để đồng bộ" (`apps/game/src/App.vue:108`, `account/sync.ts:69`).
- Luật vận hành: đổi `schema` thì **máy chủ lên bản mới trước** khi app cửa hàng phát hành bản đó; ngay khi máy chủ lên, app
  cửa hàng bản cũ báo "Cập nhật game để đồng bộ" cho mọi hồ sơ (`docs/deploy.md:158-168`).

### Quảng cáo và dữ liệu trẻ em

- Hạt / Mầm không quảng cáo; Chồi chỉ quảng cáo có thưởng tự bấm; Cây thêm toàn màn hình và banner (`docs/game-design.md`
  mục 10.5, `docs/ads.md` mục 3). Có thưởng đổi được: +3 Đèn Pin, hồi chậu hoa, nhân đôi đồ trang trí
  (`apps/game/src/ads/rules.ts:21-28`). "Không bao giờ bắt buộc để qua màn".
- App theo chính sách Families của Google Play (`docs/ads.md` mục 6). Báo cáo phụ huynh chỉ tính trên máy, không gửi đi
  (`docs/game-design.md` mục 9, dòng "Góc phụ huynh").

### Tra cứu bên ngoài (2026-12-14)

| Nguồn | Điều liên quan |
|---|---|
| [SuperMemo — thuật toán SM-2](https://super-memory.com/english/ol/sm2.htm) | Hệ số dễ EF bắt đầu 2,5, sàn 1,3; khoảng mới = khoảng cũ × EF; chấm 0–5 đổi EF. Chấm 4 giữ EF, chấm 5 tăng 0,1, chấm < 3 về khoảng đầu |
| [SuperMemo World — điều kiện dùng SM-2](https://www.supermemo.com/en?p=34058) | Cho dùng SM-2 trong phần mềm khác nếu kèm ghi chú bản quyền (chính sách trên blog, đã ghi ở `review-srs` SR-Q1) |
| [Anki manual — Deck options, "Lapses", "Easy bonus", fuzz](https://docs.ankiweb.net/deck-options.html) | Biến thể SM-2: ease bắt đầu 250 %, sai −20 %, khoảng tối đa chỉnh được, "fuzz" rải ngày đến hạn để không dồn thẻ |
| [open-spaced-repetition / FSRS](https://github.com/open-spaced-repetition/fsrs4anki/wiki/The-Algorithm) | Mô hình độ khó / độ bền / khả năng nhớ, dùng hàm mũ và 17–21 tham số học từ dữ liệu; cần chấm 4 mức |
| [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) | Thư viện MIT, bản v6 cần Node ≥ 24 (dự án Node 22); thư viện mới phải hỏi (`AGENTS.md` mục 6) |
| [ECMAScript — `Math.exp`, `Math.pow`](https://tc39.es/ecma262/#sec-math.exp) | Kết quả "xấp xỉ, tuỳ bản cài đặt": V8 (máy chủ, Android WebView) và JavaScriptCore (iOS) có thể khác ở chữ số cuối, nên luật cần tất định giữa các máy không nên dùng hàm mũ |
| [Google Play — Families Policy](https://support.google.com/googleplay/android-developer/answer/9893335) | App có trẻ em: không gây bấm nhầm, quảng cáo phải tự chứng nhận Families; không dùng cơ chế thúc ép trẻ xem quảng cáo |
| [Google Play — Paid / random items (loot box)](https://support.google.com/googleplay/android-developer/answer/9858738) | Vật phẩm ngẫu nhiên **mua bằng tiền** phải công bố tỉ lệ; rương của spec này không bán và không ngẫu nhiên (LL-Q8) nên không vướng, nhưng là lý do giữ phần thưởng tất định |

Kết luận tra cứu: các thuật toán thích ứng phổ biến đều cần **chấm nhiều mức**; trò của dự án chỉ biết đúng / sai / nhờ Đèn
Pin (`srs.ts:11`). Một biến thể SM-2 rút gọn dùng **số nguyên** (ease theo phần trăm) giữ được ý "từ khó gặp dày, từ dễ gặp
thưa", tất định trên mọi máy, không cần thư viện (LL-Q1).

## Quyết định đã thống nhất (ràng buộc đầu vào)

Chỉ gồm điều đã chốt ở kịch bản mục 12.1, spec trước, hoặc chủ sản phẩm nói trực tiếp:

1. **Yêu cầu của chủ sản phẩm (2026-12-14):** mở rộng ba phần ôn thích ứng, nhiệm vụ đa dạng + rương thưởng, nhiệm vụ tuần.
   Giữ trần thẻ ôn mỗi ngày.
2. Nguyên tắc sản phẩm `AGENTS.md` mục 2: chơi được khi không có mạng; nghe thay vì đọc; song ngữ; dễ cho mọi tuổi (Hạt chỉ
   góc chữ cái, không bản đồ; trẻ nhỏ không đếm giờ, không quảng cáo); **không phạt nặng**; dữ liệu trẻ em không gửi ra
   ngoài khi chưa cần.
3. Gộp gói giao hoán, kết hợp, chạy lại không đổi; không hỏi người chơi "giữ bản nào" (mvp-progress CC-20). Code dùng chung
   với máy chủ đặt ở `packages/content/src/progress/` (CC-21). Thêm trường vào gói thì tăng `schema` và thêm bước
   `migrateProgress` (mvp-progress design §5.3; `types.ts:8-13`).
4. Ngày theo lịch giờ máy, chuỗi `YYYY-MM-DD` (CC-15); luật là hàm thuần nhận ngày / giờ, không gọi đồng hồ (review-srs
   Yêu cầu 1.2).
5. Ôn: lượt ôn 1–2 phần xoay trò, Mầm 1 phần, trần ngày và cỡ phần theo nhóm tuổi (SR-Q3, SR-Q4, SR-Q5, SR-Q9); mọi lượt
   cập nhật thẻ (SR-Q7); chỉ `LearnItem` có thẻ (SR-Q6). Spec này **không** đổi các điểm đó, chỉ đổi cách tính khoảng ngày
   (SR-Q1).
6. Quảng cáo có thưởng "không bao giờ bắt buộc để qua màn"; không quảng cáo cho Hạt, Mầm, Góc phụ huynh (kịch bản 10.5).
7. Đèn Pin dùng ở mọi màn, dùng thì tối đa 2 sao; Mầm được 1 / ngày học (kịch bản 12.1, mvp-progress Yêu cầu 12).
8. Nhà của Tomo: nhận đồ khi xong vùng và thắng màn trùm, nhân đôi bằng quảng cáo ở mốc nhận đồ (P2-Q25 (a)); Hạt không có
   Nhà (P2-Q24 (a)).
9. Đổi `schema`: máy chủ lên trước app cửa hàng (`docs/deploy.md:158-168`).
10. Không thêm thư viện khi chưa hỏi (`AGENTS.md` mục 6).

### Điểm chốt 2026-12-14 (LL-Q1…LL-Q18)

Chủ sản phẩm chốt cả 18 câu theo phương án đề xuất, ngày 2026-12-14 (nguyên văn: "chốt theo đề xuất hết, làm learning-loop
đi"). Giữ các phương án khác và lý do để biết vì sao chọn. "Việc" trỏ tới `tasks.md`.

| Mã | Câu hỏi | Chốt |
|---|---|---|
| LL-Q1 | Thuật toán lịch ôn | (b) SM-2 rút gọn, số nguyên (`ivl`, `ease` phần trăm), không thêm thư viện |
| LL-Q2 | Thông số lịch thích ứng | (a) ease 250, sàn / trần 130 / 300; sai về 1 ngày, ease − 20; đúng hạn ease + 5; khoảng tối đa 60; "đã thuộc" khi khoảng ≥ 30 |
| LL-Q3 | Rải ngày đến hạn | (a) không rải |
| LL-Q4 | Nâng phiên bản gói | (a) gói 5 một lần cho cả ba phần |
| LL-Q5 | Chuyển thẻ cũ | (a) giữ hạn, khoảng theo bậc cũ, ease = 250 − 20 × min(`lapses`, 3), giữ dấu sửa |
| LL-Q6 | Loại việc mới | (b) Ba sao, Chơi tự do, Luyện gõ; mỗi việc xong bằng một lượt |
| LL-Q7 | Số việc mỗi ngày | (a) 4 việc: 2 màn + 1 việc đổi món + 1 ôn |
| LL-Q8 | Thưởng rương ngày | (a) 1 Đèn Pin, tất định |
| LL-Q9 | Cách nhận rương | (a) tự nhận khi việc cuối xong; Tomo mở rương ở trang chủ |
| LL-Q10 | Quảng cáo quanh rương | (a) không có, kể cả Cây; không "nhân đôi rương" |
| LL-Q11 | Mục tiêu tuần | (a) số ngày nhận rương ngày ≥ Mầm 3, Chồi 4, Cây 4 |
| LL-Q12 | Thưởng tuần | (a) 3 Đèn Pin; thêm 1 đồ "của tuần" khi Nhà của Tomo có dữ liệu đồ |
| LL-Q13 | Tuần bắt đầu | (a) thứ Hai theo lịch giờ máy; mã tuần = `DayKey` thứ Hai |
| LL-Q14 | Đồng hồ máy bị chỉnh | (a) chấp nhận; tính tuần bỏ rương của ngày sau `today` |
| LL-Q15 | Nhóm Hạt | (a) không rương ngày, không nhiệm vụ tuần |
| LL-Q16 | Hiển thị tiến độ tuần | (a) Chồi / Cây dải 7 ô; Mầm hộp quà nhỏ, Tomo đọc |
| LL-Q17 | Trần kho Đèn Pin | (a) không trần |
| LL-Q18 | Thứ tự làm, phát hành | (a) gói 5 → ôn → nhiệm vụ → rương → tuần; cửa hàng phát hành một bản khi đủ ba phần |

### Điểm chốt 2026-12-15 (LL-Q19, LL-Q20)

Hai câu mở ra khi làm việc 4–5 (DoD `docs/dod/learning-loop-missions_2026-12-14.md`, mục "Còn lại" 5 và 6), chủ sản phẩm chốt
ngày 2026-12-15 khi giao việc 6–7.

| Mã | Câu hỏi | Chốt |
|---|---|---|
| LL-Q19 | "Việc này mở được không" dùng hàm nào | Hàm của bản app (`missionTaskOpens`) ở mọi chỗ: thẻ nhiệm vụ, rương ngày, thưởng nhiệm vụ Hạt Sáng (`dayXp`). Nơi không có app (máy chủ, test nội dung) giữ `taskExists` của nội dung làm mặc định |
| LL-Q20 | Cây hết Đèn Năng Lượng giữa nhiệm vụ | "Chơi" mở việc không bị chặn trước (Chơi tự do, Luyện gõ, ôn); việc màn bị chặn vẫn là chưa xong, rương chỉ mở khi mọi việc thật sự xong |

**LL-Q19. Kiểm "việc mở được".** Trước 2026-12-15 thẻ nhiệm vụ dùng `missionTaskOpens` của app
(`apps/game/src/progress/map.ts`: thêm trò có ở bản này, hợp đảo, có nội dung; Hạt không gõ), còn thưởng `dayXp`
(`packages/content/src/progress/xp.ts`) dùng `taskExists` của nội dung: việc Chơi tự do của trò bản này chưa có hiện "xong" trên
thẻ mà chưa có thưởng.

- (a) **Một hàm của app cho cả ba** (thẻ, rương, Hạt Sáng); nội dung giữ `taskExists` làm mặc định.
- (b) Một hàm của nội dung cho cả ba (bỏ phần kiểm theo bản app; thẻ có thể giữ nút Chơi ở việc bấm không ra gì).
- **Đã chốt (2026-12-15):** (a). Hệ quả chấp nhận: thưởng nhiệm vụ tính trên từng máy, hai bản app khác nhau có thể lệch nhẹ.
  Cách giữ gộp an toàn (design §5.2): thưởng vẫn suy từ gói, không ghi vào bộ đếm, nên không trả hai lần; rương đã nhận
  (`claims['day:<ngày>']`, gộp giữ lần sớm) cũng tính là đã thưởng, nên thưởng đã hiện không mất khi bản app khác thấy việc
  đó chưa xong.
- Việc: 6.1, 6.3, 7.

**LL-Q20. Cây hết Đèn Năng Lượng** (engagement EN-Q10 (a): màn mới tạm khoá, ôn / Chơi tự do / Luyện gõ vẫn chơi).

- (a) **Chơi việc không bị chặn trước**; việc màn / Ba sao bị chặn vẫn chưa xong (đèn hồi trong ngày, ôn nạp đầy), chỉ còn việc
  bị chặn thì "Chơi" về việc màn và App đọc lời nhắc hết đèn (`MissionCard.vue` `blockedNow`, bản của PR #103).
- (b) Tính việc màn bị chặn là xong như "Đã đổi bài" (dễ hơn nhưng nhiệm vụ / rương / thưởng không cần chơi màn).
- **Đã chốt (2026-12-15):** (a). Rương ngày không mở tới khi mọi việc thật sự xong.
- Việc: 5 (đã làm), 6.

#### Ôn tập thích ứng

**LL-Q1. Thuật toán lịch ôn.**

- (a) Giữ như hiện nay: thang cố định 1, 3, 7, 14, 30 ngày (SR-Q1).
- (b) **SM-2 rút gọn, số nguyên:** mỗi thẻ có `ivl` (khoảng ngày) và `ease` (hệ số dễ, phần trăm nguyên). Đúng khi đến hạn:
  khoảng mới = khoảng cũ × ease / 100 (làm tròn xuống), ease tăng nhẹ; sai: về 1 ngày, ease giảm; Đèn Pin: hạn mai, giữ
  nguyên. Không có chấm nhiều mức; bé không phải tự chấm.
- (c) FSRS rút gọn tự viết (độ bền, độ khó, khả năng nhớ mục tiêu): dùng hàm mũ (`Math.exp` / `Math.pow`).
- (d) FSRS qua thư viện `ts-fsrs`.
- **Đã chốt (2026-12-14):** (b). Lý do: thích ứng theo từng từ đúng yêu cầu mà chỉ cần đúng / sai / Đèn Pin như trò đang có; số nguyên nên
  máy Android, iOS, máy chủ cho cùng kết quả (hàm mũ ở (c) có thể lệch giữa V8 và JavaScriptCore, xem tra cứu); dễ test
  bằng bảng; dễ giải thích cho phụ huynh ("từ này hay sai nên ôn lại sau 2 ngày"). (c) và (d) cần chấm 4 mức và tham số học
  từ dữ liệu mà dự án không thu (dữ liệu trẻ em); (d) thêm thư viện và cần Node 24. Ghi chú bản quyền SuperMemo theo SR-Q1
  ghi trong comment và màn Nguồn dữ liệu.
- Việc: 2, 3.

**LL-Q2. Thông số của lịch thích ứng** (theo LL-Q1 (b)).

| Thông số | Đã chốt | Ghi chú |
|---|---|---|
| Ease khởi đầu | 250 % | như SM-2 / Anki |
| Sàn / trần ease | 130 % / 300 % | sàn 130 như SM-2; trần để từ "quá dễ" không biến mất quá lâu |
| Sai | khoảng về 1 ngày, ease − 20 | như Anki; không về sàn ngay (không phạt nặng) |
| Đèn Pin | hạn mai, giữ khoảng và ease | giữ đúng tinh thần SR-Q7 hiện nay |
| Đúng khi đến hạn | ease + 5 | SM-2 chấm 5 là +10; +5 cho đi chậm, bé ít "nhảy" quá xa |
| Đúng khi chưa đến hạn | không đổi | như SR-Q7: chơi lại nhiều lần không làm từ "thuộc giả" |
| Ôn trễ | cộng một nửa số ngày trễ vào khoảng gốc, trễ tính tối đa bằng khoảng cũ | trẻ hay ôn trễ vì trần ngày; nhớ được sau khi trễ là nhớ tốt |
| Khoảng tối thiểu khi đúng | khoảng cũ + 1 | để thẻ luôn tiến |
| Khoảng tối đa | **60 ngày** | thang cũ dừng ở 30; trẻ quên nhanh hơn người lớn nên không lên 180 / 365 như Anki |
| "Đã thuộc" (phụ huynh) | khoảng ≥ 30 ngày | khớp nghĩa cũ "bậc 30" (`summary.ts:38-39`) |

- (a) Theo bảng đề xuất. (b) Khoảng tối đa 30 ngày (giữ trần cũ). (c) Khoảng tối đa 90 ngày.
- **Đã chốt (2026-12-14):** (a). Lý do: với ease 250 một từ luôn đúng đúng hạn đi 1 → 2 → 5 → 13 → 34 → 60 ngày, gần thang cũ ở đầu (bé
  quen nhịp); từ hay sai (ease 190) đi 1 → 2 → 3 → 6 → 12 ngày, tức dày gần gấp ba ở bước thứ năm (design §2.2); trần 60 giữ
  "nhắc thưa" cho từ đã thuộc.
- Việc: 2.

**LL-Q3. Rải ngày đến hạn (fuzz).** Nhiều từ học cùng ngày sẽ đến hạn cùng ngày.

- (a) Không rải; trần ngày (SR-Q3) và thứ tự `dueCards` lo phần dồn.
- (b) Rải tất định ±10 % cho khoảng ≥ 7 ngày, theo băm số nguyên của `itemId` + ngày (không `Math.random`).
- **Đã chốt (2026-12-14):** (a). Lý do: đơn giản, test dễ; lịch thích ứng đã tự tách các từ theo ease; khi số liệu cho thấy dồn thẻ thì
  thêm (b) sau mà không đổi gói.
- Việc: 2.

**LL-Q4. Nâng phiên bản gói.**

- (a) **Gói 5 một lần** cho cả ba phần (thẻ ôn mới, loại task mới, rương và tuần). Mọi hồ sơ ghi `schema: 5`. Máy chủ lên
  trước; app cửa hàng bản cũ báo "Cập nhật game để đồng bộ" tới khi cập nhật (như gói 4).
- (b) Không nâng: thêm trường tuỳ chọn vào gói 4. App cũ và máy chủ cũ **dựng lại gói khi đọc nên bỏ trường lạ**
  (`migrate.ts:175-203`): ease của thẻ và rương đã nhận mất âm thầm khi máy cũ ghi lại.
- (c) Nâng hai lần: gói 5 cho ôn thích ứng, gói 6 cho nhiệm vụ / rương / tuần.
- **Đã chốt (2026-12-14):** (a). Lý do: (b) mất dữ liệu mà không báo; (c) bắt người dùng hai lần qua khoảng "Cập nhật game để đồng bộ";
  phase-2 đã làm đúng cách (a) (X-2). Khai báo đủ trường ngay việc 1, phần chưa làm thì để trống.
- Việc: 1.

**LL-Q5. Chuyển thẻ cũ sang lịch mới.**

- (a) Giữ ngày đến hạn; khoảng = khoảng của bậc cũ (1, 3, 7, 14, 30); ease = 250 − 20 × min(`lapses`, 3); giữ dấu sửa. Tất
  định, không dùng giờ hiện tại.
- (b) Mọi thẻ ease 250, khoảng theo bậc, giữ hạn.
- (c) Đặt lại mọi thẻ về hạn mai.
- **Đã chốt (2026-12-14):** (a). Lý do: không thẻ nào đổi ngày đến hạn nên bé không bị dồn bài ngay hôm cập nhật; từ đã từng quên bắt
  đầu "khó" hơn, đúng ý thích ứng; giữ dấu sửa để hai máy (và máy chủ) nâng cùng một thẻ ra cùng một kết quả. (c) phá công
  sức học trước đó.
- Việc: 1, 3.

#### Nhiệm vụ đa dạng và rương ngày

**LL-Q6. Loại việc mới trong nhiệm vụ hôm nay.**

- (a) Như hiện nay: chỉ "màn" và "ôn".
- (b) Thêm ba loại, mỗi loại xong bằng **một lượt chơi** (không cần đếm dồn):
  - **Ba sao:** lấy đủ 3 sao ở một màn đã chơi chưa đủ sao (Chồi / Cây).
  - **Chơi tự do:** chơi một lượt Chơi tự do của một trò ở một đảo đã mở (trò bé ít chơi gần đây).
  - **Luyện gõ:** làm bài Luyện gõ tiếp theo (Mầm trở lên; P2-A).
- (c) (b) + loại "đếm dồn" như "học 5 từ mới", "ôn 10 thẻ" (cần bộ đếm trong nhiệm vụ).
- **Đã chốt (2026-12-14):** (b). Lý do: mỗi việc vẫn mở bằng **một nút Chơi** (Mầm chỉ có nút lớn, `MissionCard.vue:174-181`); xong / chưa
  xong là một mã task, gộp bằng hợp như hiện nay; không thêm bộ đếm cần luật gộp mới. (c) để sau nếu cần.
- Việc: 4, 5.

**LL-Q7. Số việc và cấu trúc mỗi ngày.**

- (a) Giữ **4 việc** (~10 phút, CC-13): 2 màn + 1 "việc đổi món" + 1 ôn. Việc đổi món xoay theo ngày trong các loại chơi được
  với nhóm tuổi (Mầm: Chơi tự do, Luyện gõ; Chồi / Cây: Ba sao, Chơi tự do, Luyện gõ); không loại nào chơi được thì là màn
  thứ ba như cũ.
- (b) 5 việc: 3 màn + 1 đổi món + 1 ôn.
- (c) Mầm 3 việc (1 màn + 1 đổi món + 1 ôn), Chồi / Cây theo (a).
- **Đã chốt (2026-12-14):** (a). Lý do: giữ thời lượng đã chốt; bé thấy việc khác mỗi ngày mà không dài thêm; luôn có ít nhất 2 màn để
  tiến trên bản đồ.
- Việc: 4.

**LL-Q8. Phần thưởng của rương ngày.**

- (a) **1 Đèn Pin** cho mỗi ngày xong hết nhiệm vụ (Mầm, Chồi, Cây; Mầm vẫn có quà 1 Đèn Pin / ngày học như cũ).
- (b) 2 Đèn Pin.
- (c) 1 Đèn Pin + 1 đồ trang trí mỗi ngày (chờ P2-D).
- Mọi phương án: phần thưởng **tất định** (không quay số, không "may mắn"), không mua được, không gắn quảng cáo (LL-Q10).
- **Đã chốt (2026-12-14):** (a). Lý do: Đèn Pin đã có kho, đã đồng bộ, dùng ở mọi trò; 1 / ngày không phá giá trị của sao (dùng Đèn Pin
  tối đa 2 sao); bé có Đèn Pin thì lời mời xem quảng cáo +3 (chỉ hiện khi kho ≤ 1) ít xuất hiện hơn. Đồ trang trí mỗi ngày
  cần rất nhiều hình (P2-Q27).
- Việc: 6.

**LL-Q9. Cách nhận rương.**

- (a) **Tự nhận** ngay khi việc cuối xong (hoặc khi gộp từ máy khác làm nhiệm vụ đủ); lần tới về trang chủ Tomo mở rương cho
  bé xem và đọc phần quà. Không mở thì quà vẫn đã vào kho.
- (b) Bé phải bấm mở rương trong ngày; qua ngày chưa mở thì mất.
- **Đã chốt (2026-12-14):** (a). Lý do: không phạt nặng, không tạo cảm giác "lỡ mất"; ghi trong cùng lần lưu với kết quả màn nên không
  thêm lần ghi; hai máy cùng nhận một ngày vẫn chỉ tính một lần (design §5.2).
- Việc: 6, 7.

**LL-Q10. Quảng cáo quanh rương và nhiệm vụ tuần.**

- (a) **Không có** quảng cáo nào ở rương ngày, rương tuần, thẻ nhiệm vụ (kể cả Cây); không "nhân đôi rương".
- (b) Cây (và Chồi) được "nhân đôi rương" bằng quảng cáo có thưởng.
- **Đã chốt (2026-12-14):** (a). Lý do: rương là phần thưởng cho việc học; gắn quảng cáo vào đó là thúc trẻ xem quảng cáo (Families
  Policy); ba phần thưởng quảng cáo hiện có đã đủ (`rules.ts:21`).
- Việc: 7, 9.

#### Nhiệm vụ tuần

**LL-Q11. Mục tiêu tuần.**

- (a) **Số ngày xong nhiệm vụ (nhận rương ngày) trong tuần ≥ N:** Mầm 3, Chồi 4, Cây 4.
- (b) Số ngày học (`activeDays`) trong tuần ≥ N.
- (c) Nhiều mục tiêu (ôn X thẻ, xong Y màn mới, gõ Z bài).
- **Đã chốt (2026-12-14):** (a). Lý do: tính thẳng từ rương ngày đã nhận (không thêm bộ đếm, gộp an toàn); khuyến khích làm trọn nhiệm vụ
  mà không đòi đủ 7 ngày (không ép trẻ chơi mỗi ngày); (b) dễ đạt bằng một lượt chơi ngắn; (c) khó nghe hiểu với Mầm.
- Việc: 8.

**LL-Q12. Phần thưởng tuần.**

- (a) **3 Đèn Pin**; khi Nhà của Tomo (P2-D) có dữ liệu đồ, thêm **1 đồ trang trí "của tuần"** lấy theo thứ tự cố định trong
  danh sách đồ riêng cho rương tuần.
- (b) Chỉ Đèn Pin (3).
- (c) Chỉ đồ trang trí, chờ P2-D xong mới làm nhiệm vụ tuần.
- **Đã chốt (2026-12-14):** (a). Lý do: làm được ngay với Đèn Pin; đồ trang trí là phần thưởng "nhìn thấy" hợp với tuần, thêm vào khi có
  hình mà không đổi gói (chỗ ghi đồ đã có trong bản ghi rương, design §5.1). Đồ của tuần là danh sách riêng, không lẫn với
  `decor.bonus` (đồ nhân đôi bằng quảng cáo, P2-Q25).
- Việc: 8, 9; phần đồ sau phase-2 việc 19.1.

**LL-Q13. Tuần bắt đầu ngày nào.**

- (a) **Thứ Hai**, theo lịch giờ máy (như ngày, CC-15). Mã tuần = `DayKey` của thứ Hai.
- (b) Chủ nhật.
- **Đã chốt (2026-12-14):** (a). Lý do: lịch Việt Nam và ISO 8601 bắt đầu tuần từ thứ Hai; mã tuần là một `DayKey` nên dùng lại
  `isDayKey`, `addDays`, không phải xử lý "tuần 53" của ISO.
- Việc: 8.

**LL-Q14. Đồng hồ máy bị chỉnh.** Bé có thể chỉnh ngày của máy để "làm" nhiệm vụ của ngày mai.

- (a) **Chấp nhận** như chuỗi ngày hiện nay: khi tính tuần bỏ rương của ngày sau `today` (`streak.ts:29` làm vậy với
  `activeDays`); không kiểm giờ máy chủ.
- (b) (a) + không nhận rương khi `today` nhỏ hơn ngày lớn nhất đã có trong gói (đồng hồ bị lùi).
- **Đã chốt (2026-12-14):** (a). Lý do: chơi không cần mạng nên không có giờ tin cậy; phần thưởng nhỏ (Đèn Pin) nên gian lận không đáng
  chặn; (b) chặn nhầm khi đi máy bay qua múi giờ hoặc khi một máy để sai giờ rồi đồng bộ.
- Việc: 6, 8.

#### Chung

**LL-Q15. Nhóm Hạt.** Góc chữ cái của Hạt không có nhiệm vụ (`AlphabetHomeView.vue`).

- (a) Hạt **không** có rương ngày, nhiệm vụ tuần trong spec này. Hạt vẫn có lịch ôn thích ứng nếu đang dùng trang chủ thường
  (file chữ cái còn `draft`).
- (b) Hạt có "rương" sau 1 lượt chữ cái mỗi ngày.
- **Đã chốt (2026-12-14):** (a). Lý do: AB-2 giữ góc chữ cái tối giản; trò chữ cái không dùng Đèn Pin (AB-Q5) nên phần thưởng Đèn Pin vô
  nghĩa với Hạt.
- Việc: 5, 7, 9.

**LL-Q16. Hiển thị tiến độ tuần trên trang chủ.**

- (a) Chồi / Cây: dải 7 ô (thứ Hai → Chủ nhật) dưới thẻ nhiệm vụ, ô có rương đã nhận tô màu, kèm "2/4 ngày"; Mầm: một hộp quà
  nhỏ cạnh nút "Chơi" lớn với số chấm, chạm thì Tomo đọc "Tuần này bạn đã xong 2 ngày, còn 1 ngày nữa là mở rương tuần".
- (b) Chỉ hiện trong Góc phụ huynh.
- **Đã chốt (2026-12-14):** (a). Lý do: bé cần thấy mục tiêu mới có động lực; Mầm không đọc chữ nên có lời Tomo; không đồng hồ đếm ngược,
  không "sắp mất" (không tạo áp lực).
- Việc: 9.

**LL-Q17. Trần kho Đèn Pin.** Rương làm kho tăng đều.

- (a) Không trần (như hiện nay, `hints.ts:17-21`).
- (b) Trần 20: đủ 20 thì rương không cộng thêm (vẫn mở, Tomo nói kho đã đầy).
- **Đã chốt (2026-12-14):** (a). Lý do: phần thưởng nhỏ (tối đa ~10 / tuần); dùng Đèn Pin đã bị giới hạn bởi luật 2 sao; thêm trần là
  thêm một luật bé khó hiểu. Xem lại khi có số liệu.
- Việc: 6.

**LL-Q18. Thứ tự làm và phát hành.**

- (a) Việc 1 (gói 5, khai báo đủ trường) → ôn thích ứng (2–3) → nhiệm vụ đa dạng (4–5) → rương ngày (6–7) → tuần (8–9);
  **phát hành một bản** sau khi đủ cả ba (một lần qua khoảng "Cập nhật game để đồng bộ").
- (b) Phát hành từng phần (mỗi phần tự nâng gói).
- **Đã chốt (2026-12-14):** (a). Lý do: theo LL-Q4 (a); các PR vẫn nhỏ, merge dần vào `main`, chỉ bản cửa hàng chờ đủ.
- Việc: tất cả.

## Chờ chốt

LL-Q1…LL-Q18 đã chốt ngày 2026-12-14, LL-Q19…LL-Q20 ngày 2026-12-15 (các mục "Điểm chốt" ở trên). LL-Q21 (dưới) đã chốt
ngày 2026-12-17; không còn câu chờ chốt.

**LL-Q21. Đồ trang trí "của tuần" là những món nào.** LL-Q12 (a) đã chốt "thêm 1 đồ trang trí 'của tuần' lấy theo thứ tự cố
định trong danh sách đồ riêng cho rương tuần" khi Nhà của Tomo có dữ liệu đồ. Hiện trạng: phase-2 việc 19.1 đã có
`packages/content/data/decor.json` (7 ô, 45 đồ) nhưng mọi đồ gắn với một vùng (`source` ∈ `region` / `boss` / `bonus`,
`DECOR_SOURCES` ở `packages/content/src/types.ts:497`; `DecorItem.regionId` bắt buộc), chưa có đồ nào "của tuần"; danh sách 45
đồ cũng còn là bản nháp chờ duyệt (`docs/game-design.md` mục 12.2, P2-D1 (b)). Chỗ ghi đồ trong rương đã có
(`RewardClaim.decor`, đọc / gộp được từ việc 1). Cần chủ sản phẩm chọn:

- (a) **Đề xuất:** thêm nguồn `week` vào `DECOR_SOURCES` và một danh sách riêng trong `decor.json` (không `regionId`), ví dụ 12
  đồ (khoảng 3 tháng chơi đều), mỗi đồ có tên, emoji Twemoji đóng gói, ô; rương tuần thứ n của hồ sơ nhận đồ thứ n chưa có
  (thứ tự cố định, tất định); hết danh sách thì rương tuần chỉ còn Đèn Pin. Cần chủ sản phẩm duyệt: số đồ, tên / emoji / ô của
  từng đồ, có lặp lại từ đầu khi hết không.
- (b) Lấy đồ tuần từ đồ `bonus` của các vùng (không thêm đồ mới) — trái với LL-Q12 ("không lẫn với `decor.bonus`").
- (c) Bỏ đồ tuần, chỉ 3 Đèn Pin (đổi LL-Q12 sang (b)).
- Câu phụ: Mầm (không có quảng cáo) và Chồi / Cây nhận cùng danh sách không; màn mở rương tuần hiện đồ thế nào (hình đồ + "Bày
  ngay" như màn nhận đồ của vùng, hay chỉ hình).
- **Đã chốt (2026-12-17):** (a), chi tiết ở `docs/game-design.md` 12.1 (LL-W1…LL-W5): 8 món `week-1`…`week-8` theo thứ tự,
  đã phát hành thì không đổi mã / thứ tự; hết danh sách chỉ Đèn Pin; mọi nhóm tuổi cùng danh sách; Nhà hiện đồ tuần chưa có ở
  dạng khoá; hộp mở rương tuần có hình + tên đồ và nút "Bày ngay".
- Việc: 9.2.

## Thuật ngữ

- **Thẻ ôn:** trạng thái lịch ôn của một mục học (`SrsCard`).
- **Khoảng (`ivl`):** số ngày từ lần ôn đúng gần nhất tới lần đến hạn kế tiếp.
- **Hệ số dễ (`ease`):** phần trăm nguyên; khoảng mới = khoảng cũ × ease / 100. Từ hay sai có ease thấp.
- **Việc đổi món:** task thứ ba của nhiệm vụ, loại xoay theo ngày (LL-Q7).
- **Rương ngày:** phần thưởng khi xong hết việc của nhiệm vụ một ngày.
- **Rương tuần:** phần thưởng khi đạt mục tiêu tuần (LL-Q11).
- **Bản ghi nhận thưởng (`claims`):** danh sách rương đã nhận trong gói, khoá `day:<DayKey>` / `week:<DayKey thứ Hai>`.
- **Mã tuần:** `DayKey` của thứ Hai đầu tuần (LL-Q13).

## Yêu cầu

### Yêu cầu 1 — Lịch ôn thích ứng theo từng từ

**User story:** Là trẻ, tôi muốn từ mình hay quên được hỏi lại sớm hơn và từ mình đã thuộc không bị hỏi mãi, để ôn ít mà nhớ
lâu.

1. Thuật toán theo LL-Q1, thông số theo LL-Q2, rải ngày theo LL-Q3.
2. Luật là hàm thuần nhận `today` và kết quả; **chỉ dùng số nguyên** (không `Math.exp`, `Math.pow`, số thực lưu vào gói), nên
   cùng đầu vào cho cùng thẻ trên mọi máy và máy chủ.
3. Đúng khi chưa đến hạn không đổi thẻ; sai đưa thẻ về hạn mai; nhờ Đèn Pin theo LL-Q2 (không phạt nặng hơn sai).
4. Khoảng không vượt khoảng tối đa; ease luôn trong [sàn, trần].
5. Trần thẻ mỗi ngày, cỡ phần, xoay trò, trò theo nhóm tuổi giữ như `review-srs`.
6. Thứ tự thẻ đến hạn: quá hạn lâu nhất trước, rồi khoảng ngắn hơn (thay cho "bậc thấp"), rồi id.

### Yêu cầu 2 — Chuyển thẻ cũ

1. Thẻ của gói 2…4 chuyển theo LL-Q5 trong bước `migrateProgress`; gói 1 đi qua bước tạo thẻ từ bộ đếm hiện có rồi chuyển.
2. Chuyển tất định: không dùng giờ hiện tại, giữ dấu sửa; nâng cùng một gói hai lần (hoặc trên hai máy) cho cùng kết quả.
3. Không thẻ nào bị mất; thẻ hỏng xử lý như hiện nay (bỏ thẻ thiếu hạn hợp lệ), số ngoài khoảng thì kẹp vào khoảng.

### Yêu cầu 3 — Gói tiến độ, phiên bản, đồng bộ

1. Phiên bản gói theo LL-Q4. Gói cũ hơn đọc được và nâng lên; gói mới hơn → `'newer'` (chỉ đọc, ngừng đồng bộ hồ sơ đó).
2. Gộp giao hoán, kết hợp, chạy lại không đổi, kể cả với bản ghi nhận thưởng: **một rương chỉ tính một lần** dù hai máy cùng
   nhận khi chưa đồng bộ.
3. Máy chủ không đổi code đồng bộ (vẫn `migrateProgress` + `mergeProgress`); có test API gói mới lưu được, gói mới hơn giữ
   nguyên. Gói 2.000 thẻ + 3 năm rương vẫn dưới `SYNC_MAX_DOC_BYTES`.
4. `docs/deploy.md` ghi bước lên máy chủ trước app cho gói mới.

### Yêu cầu 4 — Nhiệm vụ đa dạng

**User story:** Là trẻ, tôi muốn mỗi ngày có việc hơi khác hôm qua, để không chán.

1. Loại việc theo LL-Q6, số việc và cấu trúc theo LL-Q7, theo nhóm tuổi.
2. Mỗi việc mở bằng một lần bấm "Chơi" (nút lớn của Mầm mở đúng việc tiếp theo).
3. Mỗi việc xong bằng một lượt chơi, đánh dấu trong cùng lần ghi kết quả (`recordLevel`).
4. Mã task ổn định theo nội dung (vd. `stars:<levelId>`), để hai máy cùng ngày ra cùng mã; nhiệm vụ đã tạo không đổi trong ngày.
5. `makeMission` tất định, không `Math.random`; loại việc đổi món xoay theo ngày.
6. Mỗi việc có nhãn và lời đọc (nghe thay vì đọc).
7. Việc không còn chơi được (vd. màn bị gỡ khỏi bản đồ) không chặn rương. Hiện nay task màn như vậy không bao giờ xong:
   `playLevel` dừng khi không tìm thấy màn (`App.vue:400-402`) và thẻ chỉ hiện mã màn (`MissionCard.vue:83-84`). Luật xử lý ở
   design §4.4.

### Yêu cầu 5 — Rương ngày

**User story:** Là trẻ, tôi muốn được quà khi làm xong nhiệm vụ hôm nay.

1. Phần thưởng theo LL-Q8, cách nhận theo LL-Q9, kho Đèn Pin theo LL-Q17; "nhiệm vụ xong" theo LL-Q19, LL-Q20.
2. Một ngày tối đa một rương; nhận một lần dù chơi trên mấy máy.
3. Phần thưởng tất định, không ngẫu nhiên, không mua được.
4. Tomo đọc phần quà; có hiệu ứng nhẹ, tôn trọng "giảm chuyển động".
5. Hạt theo LL-Q15.

### Yêu cầu 6 — Nhiệm vụ tuần

**User story:** Là trẻ, tôi muốn có một mục tiêu cả tuần với quà to hơn.

1. Mục tiêu theo LL-Q11, phần thưởng theo LL-Q12, tuần theo LL-Q13, đồng hồ theo LL-Q14.
2. Tiến độ tuần tính lại từ gói (không lưu số đếm riêng); chỉ rương tuần đã nhận được lưu.
3. Đạt mục tiêu thì rương tuần tự nhận như rương ngày (LL-Q9); một tuần tối đa một rương.
4. Hiển thị theo LL-Q16, có lời đọc; không đếm ngược, không câu gây áp lực.

### Yêu cầu 7 — Nhóm tuổi

1. Hạt theo LL-Q15. Mầm: không loại "Ba sao" (LL-Q7), giao diện nút lớn, mọi thứ được đọc. Chồi / Cây: thẻ nhiệm vụ gọn
   như hiện nay, thêm dải tuần.
2. Đổi nhóm tuổi giữa ngày không đổi nhiệm vụ đã tạo (như hiện nay); mục tiêu tuần lấy theo nhóm tuổi lúc tính.

### Yêu cầu 8 — Quảng cáo và dữ liệu trẻ em

1. Quảng cáo theo LL-Q10. Không thêm vị trí quảng cáo mới.
2. Không gửi dữ liệu mới ra ngoài: lịch ôn, rương, tuần tính trên máy, chỉ đi qua gói đồng bộ đã có (tài khoản của phụ
   huynh). Không thêm sự kiện phân tích.
3. Không cơ chế thúc ép: không đếm ngược, không "sắp mất", không phạt khi bỏ ngày.

### Yêu cầu 9 — Nghe và song ngữ

1. Mọi chữ mới (nhãn việc, lời rương, lời tuần) có câu đọc `viSegment` trong `phrases.ts` và âm thanh tạo sẵn
   (`docs/audio.md`).
2. Mầm: Tomo tự đọc nhiệm vụ như hiện nay (`MissionCard.vue:158`), thêm việc đổi món và tiến độ tuần.

### Yêu cầu 10 — Không cần mạng

1. Mọi phần tính trên máy; không có hình / âm thanh mới ngoài precache (`apps/game/vite.config.ts`).
2. Chơi nhiều ngày không mạng rồi đồng bộ: rương và tuần gộp đúng, không nhân đôi.

### Yêu cầu 11 — Góc phụ huynh

1. "Đang học / đã thuộc" theo định nghĩa mới (LL-Q2, dòng "Đã thuộc"); "10 từ hay sai" giữ như cũ.
2. Không thêm thẻ mới trong Góc phụ huynh ở spec này.

### Yêu cầu phi chức năng

1. Không thêm thư viện.
2. File code bị đổi đạt 100% dòng (`pnpm coverage:changed`); lint, typecheck, build, test sạch, không cảnh báo.
3. Luật ở `packages/content/src/progress/` (dùng chung với máy chủ), có unit test; giao diện có E2E khổ điện thoại và máy tính.
