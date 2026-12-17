# Vòng lặp học — đồ của tuần, "Bày ngay" của rương tuần (learning-loop việc 9.2, LL-W1…LL-W5)

Ngày 2026-12-17. Feature, bổ sung cho PR #119 (nhiệm vụ tuần, đã merge). Spec `learning-loop` (design §6.2–§6.4, §3.3,
LL-Q12, LL-Q21; quyết định chủ sản phẩm 2026-12-17 LL-W1…LL-W5 ở `docs/game-design.md` 12.1). Nhánh `feat/loop-week-decor`
từ `origin/main` `36cbf68`. Chưa commit. Code của #119 giữ làm nền; phần dưới chỉ là phần thêm.

## Đã làm

1. **Dữ liệu đồ của tuần (9.2, LL-W1, LL-W2).** Nguồn `week` (`WEEK_DECOR_SOURCE`, `WeekDecorItem` không có `regionId`,
   `DecorItem` = `RegionDecorItem | WeekDecorItem`, mã `WEEK_DECOR_ID` `/^week-[1-9]\d*$/` ở `types.ts`). 8 món `week-1…8`
   cuối `data/decor.json` theo đúng thứ tự đã duyệt; đã phát hành thì không đổi mã / thứ tự. `validateDecor` kiểm mã, không
   vùng. `playerEmoji` gom emoji đồ của tuần (SVG đóng gói sẵn).
2. **Rương tuần có đồ.** `claimRewards` (`rewards.ts`, hàm của #119) ghi thêm `decor: [nextWeekDecor(...)]`; hết danh sách thì
   chỉ 3 Đèn Pin. `ClaimContext.decor` tuỳ chọn (test). `decor.ts`: `weekDecorItems`, `nextWeekDecor`; `weekDecorByClaim` (rương tuần
   có đồ thứ k theo khoá cho món thứ k), `ownedDecor` = n món đầu với n = số rương tuần có đồ, nên gộp không mất đồ.
   `week.ts` thêm `WEEK_CLAIM_PREFIX`, `isWeekClaimKey`; `weekClaimKey` của #119 giữ ở `rewards.ts`, dùng chung tiền tố.
3. **Đọc gói (bảo mật).** `migrate.ts` `readClaim`: `decor` chỉ giữ ở khoá `week:` và chỉ khi có đúng 1 mã khớp
   `WEEK_DECOR_ID`; khác thì bỏ `decor`, giữ rương. **Không** lọc khoá ngày "tương lai" (LL-Q14 (a), design §6.3: rương đã cộng
   Đèn Pin, gói không xoá). Máy chủ đọc qua cùng hàm.
4. **Nhà của Tomo (LL-W3).** Dải đồ của ô hiện mọi đồ của tuần; chưa có thì khoá, chạm thì Tomo đọc `houseLockedWeek`.
5. **Không qua màn nhận đồ (LL-W4).** `App.vue` `freshDecor` bỏ đồ nguồn `week`.
6. **Hộp mở rương tuần (LL-W5).** `ChestReveal` hiện hình + tên đồ (Mầm chỉ hình, tên là `sr-only`), Tomo đọc thêm
   `weekChestDecor` + tên đồ; nút "Bày ngay" (`decorRewardPlace`, Mầm nghe tên nút trước, chạm lại lúc đang đọc bỏ qua) ghi
   đã xem rồi `emit('place', slot)` → `HomeView` `house(slot)` → `App.vue` `openHouse(slot)` (Nhà mở sẵn ô của đồ). Có "Bày
   ngay" thì "Cảm ơn Tomo" là nút phụ. Hai nút cao tối thiểu `var(--touch)` (Chồi 64 px, Mầm 80 px, Cây 48 px).
7. **Sửa nhỏ trên code của #119.** `WeekStrip` `.week` cao tối thiểu `var(--touch)` thay 48 px; `week.test.ts` kiểm TZ thật sự
   có hiệu lực (`getHours() === 3` dưới `America/New_York`). `weekSegments` của #119 đã chỉ nói `weekDone` khi có rương tuần
   nên không đổi.
8. **Câu nháp (việc 10)**, chờ chủ sản phẩm duyệt chữ và nghe; hiện đọc bằng giọng của máy (chưa có âm thanh tạo sẵn):
   `weekChestDecor` "Thêm một món đồ mới cho Nhà của Tomo:", `houseLockedWeek` "Đủ ngày học trong tuần để mở rương tuần và nhận
   món này nhé!". "Bày ngay" dùng lại `decorRewardPlace`. `speech-mvp.test.ts` kiểm các câu rương / tuần có trong danh sách đọc.
9. **E2E.** `mission.spec.ts` (mới, 3 ca: Chồi chơi xong việc cuối → rương tuần có đồ, Nhà trước đó hiện khoá + lời Tomo,
   "Bày ngay" mở Nhà, bày, món sau vẫn khoá, tải lại không hiện lại; Mầm hình + nút ≥ 80 px, "Bày ngay"; Hạt không có gì).
   `offline.spec.ts` +1 (rương ngày + tuần khi mất mạng, hình đồ có trong precache). `ads.spec.ts` +2 (Chồi / Cây bản bật quảng
   cáo; Cây bấm "Bày ngay" vào Nhà, 0 quảng cáo). Dải tuần, hộp quà Mầm đã có ở `progress.spec.ts` của #119, không lặp lại.
   `helpers.ts` `editSavedDocs` thêm tham số `via` (`STATIC_PAGE`) để sửa gói khi có service worker.
10. **Tài liệu.** `docs/game-design.md` mục 9, 12.1 (LL-Q21 + LL-W1…LL-W5), 12.2 mục 15 gạch; `requirements.md` LL-Q21 đã chốt;
    `design.md` §6.4 bản đã làm, bảng câu chốt; `tasks.md` 9, 9.2 `[x]`; `docs/feature-checklist.md`; `docs/ai/00-overview.md`;
    `docs/ads.md`; DoD của #119 thêm mục "Sửa 2026-12-17" trỏ về file này.

## Khác nhau giữa #119 và bản cũ của phiên này (đã giữ #119)

| Điểm | #119 (giữ) | Bản cũ |
|---|---|---|
| Chỗ đặt `weekClaimKey` | `rewards.ts` | `week.ts` (giờ chỉ thêm `isWeekClaimKey` / `WEEK_CLAIM_PREFIX` ở `week.ts`) |
| Tiêu đề rương tuần `weekChestTitle` | "Quà cả tuần" | "Quà nhiệm vụ tuần" |
| Lời tiến độ khi đủ ngày mà rương chưa lưu | "… Còn 0 ngày nữa là mở rương tuần." | "Tuần này bạn đã xong n ngày." |
| Mầm nghe tiến độ tuần | đọc sau lời nhiệm vụ (Yêu cầu 9.2) | chỉ khi chạm hộp quà |
| `todayIndex` của dải | `(getDay() + 6) % 7` | `weekDays(...).indexOf(today)` (cùng kết quả) |
| Mã test | `data-chest`, `week-goal`, `.got`, prop `little` | `data-kind`, `week-count`, `.on`, prop `big` (E2E đã đổi theo #119) |
| Nút "Cảm ơn Tomo" | cao 48 px cố định | đổi sang `var(--touch)` (UI-7) cùng "Bày ngay": **thay đổi duy nhất trên hành vi của #119** |

## Theo nhóm tuổi

| Nhóm | Phần thêm |
|---|---|
| Hạt | Không rương, không Nhà (E2E) |
| Mầm | Hộp rương tuần: hình đồ, không chữ tên (có cho trình đọc màn hình), "Bày ngay" và "Cảm ơn Tomo" ≥ 80 px, nghe tên nút trước |
| Chồi, Cây | Hình + tên đồ, "Bày ngay" nút chính, "Cảm ơn Tomo" nút phụ; không quảng cáo kể cả Cây |

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | 9.2 + LL-W1…LL-W5 có code + test (`decor.test.ts`, `rewards.test.ts`, `validate-decor.test.ts`, `migrate.test.ts`, `ChestReveal.test.ts`, `HomeView.test.ts`, `TomoHouseView.test.ts`, `App.test.ts`, `store*.test.ts`) |
| 2 | Test xanh | Đạt | Xem "Kết quả chạy" |
| 2a | Độ phủ 100% file bị đổi | Đạt | Xem "Kết quả chạy" |
| 2b | Lint, typecheck, prettier | Đạt | Xem "Kết quả chạy" |
| 3 | Chơi không cần mạng | Đạt | Tính trên máy từ gói; emoji đồ của tuần là SVG đóng gói (`emoji.test.ts`); E2E mất mạng xanh |
| 4 | Song ngữ, giọng đọc | Đạt (chờ âm thanh) | Câu mới qua `viSegment`, có trong danh sách đọc; tên 8 đồ vào danh sách qua `decor`. Hiện giọng của máy |
| 5 | Nhóm tuổi | Đạt | Bảng trên; nút theo `--touch`; Hạt không có |
| 6 | Nội dung bài học | Không đổi bài học | `validateDecor` sạch với `decor.json` mới |
| 7 | Quảng cáo, mua bán | Đạt | Không gọi `adService` (spy); E2E bản bật quảng cáo 0 phần tử `ad-*` ở rương, "Bày ngay", Nhà |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Chỉ thêm `decor` 1 mã trong `claims[week:…]` đã có; `readClaim` bỏ `decor` lạ / ở rương ngày; không log, không dịch vụ mới |
| 9 | Cấu hình, build | Đạt | Không biến mới; E2E build `vue-tsc` + `vite build` hai bản |
| 10 | Chạy thật, E2E | Đạt | Xem "Kết quả chạy" |
| 11 | Tài liệu | Đạt | "Đã làm" mục 10 |
| 12 | Self review | Đạt | Thêm `enableAutoUnmount` cho `TomoHouseView.test.ts` (review vòng 2 Low 3); "Bày ngay" cao 49 px ở lần E2E đầu (CSS scoped đè `--touch`) → sửa |
| 13 | Review + phản biện | Đạt | 3 vòng, không còn Critical / High; mọi Medium / Low đã sửa (xem Review) |
| 14 | Bảo mật | Đạt | Vòng 1 Low chấp nhận (xem "Còn lại" 5), Info đã xử lý; vòng 2 (cả gộp và `readClaim`) không Critical / High, độ dài mã đồ có trần |
| 15 | CI xanh | Chưa đạt — chờ CI | Chưa commit / push |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | Đúng / chất lượng | 0 | 0 | 1 | 5 | 0 |
| 1 | Bảo mật | 0 | 0 | 0 | 1 (+2 Info) | 0 |
| 2 | Đúng / chất lượng + bảo mật | 0 | 0 | 1 | 4 (+1 Info) | 0 |
| 3 | Đúng / chất lượng (cuối) | 0 | 0 | 1 | 2 | 0 |

Sửa sau vòng 1:

- **M1** `merge.ts` `firstClaim`: cùng khoá tuần giữ `at` / `hints` của lần nhận sớm, `decor` là mã nhỏ nhất trong các bản có
  đồ, nên bản sớm không có đồ (app #119) không làm mất đồ đã bày. Không chọn "đồ của bản sớm nhất có đồ" vì không kết hợp được
  (gộp xong không còn biết đồ thuộc lần nhận nào). Test: hai thứ tự, mọi bộ ba theo hai cách nhóm, gộp với chính nó.
- **L1** `weekDecorByClaim` (`decor.ts`, dùng chung với `ownedDecor`): khoá tuần → món thật sự cho; `ChestReveal` hiện và
  "Bày ngay" món đó.
- **L2** `readClaim` kiểm `decor.length === 1` trên mảng gốc trước khi đọc phần tử (O(1)); test `['week-1', 5]`,
  `['week-1', null]`, `[null]` → bỏ `decor`.
- **L3** design §6.4: đồ của rương tuần trước nhận muộn chỉ hiện trong Nhà, không báo, như Đèn Pin.
- **L4** có đồ thì "Bày ngay" đứng trước và có tiêu điểm; "Cảm ơn Tomo" là `UiButton` `ghost` (như "Để sau" của
  `DecorRewardView`), vẫn cao `--touch` (Mầm 80 px); bỏ CSS `button.primary.quiet` tự viết.
- **L5** `place()` / `close()` thoát ngay khi không còn rương (chạm hai lần trước khi vẽ lại); có test.
- **Info bảo mật** (không có E2E quảng cáo cho Mầm): `ads.spec.ts` thêm ca Mầm (bản bật quảng cáo, mở rương ngày + tuần, 0
  quảng cáo).

Sửa sau vòng 2:

- **M1** `firstClaim` chọn bản giữ chỉ theo `at` rồi `hints` (không theo `decor`: `decor` của bản đã gộp có thể là của bản
  khác, so theo nó thì ba bản cùng `at` không kết hợp); `decor` vẫn là mã nhỏ nhất trong các bản có đồ. Vòng kết hợp ba bản thêm
  ca cùng `at` khác `hints`, có / không có đồ.
- **L1** "Còn lại" 6 cũ sai (đã bỏ). Thêm test tính chất: 300 cặp gói sinh tất định, `ownedDecor(gộp a, b)` chứa mọi đồ của
  `a` và `b`, cả hai thứ tự. Test này đỏ với cách tính cũ (cùng khoá tuần mà hai máy ghi hai món khác nhau thì mất một món),
  nên `weekDecorByClaim` đổi thành: rương tuần có đồ thứ k (khoá tăng dần) cho món thứ k trong file; đồ đã có luôn là n món đầu,
  n = số rương tuần có đồ, gộp chỉ làm n tăng. Trên một máy kết quả như cách cũ (máy ghi món kế tiếp).
- **L2** `docs/deploy.md` mục 6: deploy máy chủ trước app cửa hàng (app #119 gộp trên máy bỏ `decor`, máy chủ mới gộp lại có lại).
- **L3** `ads.spec.ts` ca Mầm chờ rương ẩn sau khi đóng.
- **L4** `readClaim` bỏ mã đồ dài hơn `CLAIM_DECOR_ID_MAX` (12, `progress/types.ts`); test 12 ký tự giữ, 13 ký tự bỏ.
- `git fetch` + `git merge origin/main`: "Already up to date" (`origin/main` vẫn `36cbf68`), không xung đột.

Sửa sau vòng 3:

- **M1** hộp mở rương và "Bày ngay" dùng `weekDecorGiven(doc, key)` (`decor.ts`): món có với rương này mà không có nếu bỏ rương
  này (món thứ n), thay cho món thứ k theo khoá. Khi đã có khoá tuần muộn hơn (rương "tương lai" do đồng hồ chỉnh tới, LL-Q14
  (a), hay máy khác) hộp không còn hiện món đã có. Test lặp lại lỗi: đã có `week:2027-01-04` với `week-1`, hôm nay 2026-12-17
  nhận rương tuần → gói ghi `week-2`, hộp hiện và "Bày ngay" `week-2` (`rewards.test.ts`, `decor.test.ts`,
  `ChestReveal.test.ts`). Đúng cả khi tuần trước và tuần này cùng nhận một lần (hộp chỉ hiện tuần này, nhận sau). Comment của
  `weekDecorByClaim` và design §6.4 đã sửa.
- **L2** bộ sinh của test tính chất lấy bit cao, đổi `at` (cả cùng lúc khác chuỗi), `hints`, có `decor: []` và khoá ngày; 500
  cặp; kiểm thêm `ownedDecor(gộp a, b)` = `ownedDecor(gộp b, a)`.
- **L3** comment `firstClaim` và design §6.4: mã nhỏ nhất chỉ để tất định, chỉ việc có đồ là quan trọng.

## Kết quả chạy

- Sau vòng 3: content `58 files, 1056 passed`; game (4 thư mục) `43 files, 617 passed`, 0 lỗi; `apps/server` unit `80 passed`;
  coverage:changed "Đạt" (16 file); lint, typecheck (5 gói), prettier sạch; E2E `mission`, `progress`, `house` × 4 project
  `40 passed` (có build `vue-tsc` + `vite build`), cổng riêng 4185 / 4186.
- Sau vòng 2: content `58 files, 1054 passed`; game (4 thư mục như dưới) `43 files, 616 passed`, 0 lỗi; `apps/server` unit
  `9 files, 80 passed`; coverage:changed "Đạt" (16 file); lint, typecheck (5 gói), prettier sạch; E2E `mission`, `offline`,
  `ads`, `house`, `progress` × 4 project `84 passed` (có build `vue-tsc` + `vite build` hai bản), cổng riêng 4185 / 4186.
- Sau vòng 1: content `58 files, 1053 passed`; game `src/components` + `src/views` + `src/progress` + `src/App.test.ts`
  `43 files, 616 passed`, 0 lỗi; `apps/server` unit `9 files, 80 passed` (`test/sync.e2e.test.ts` cần Docker, chưa chạy).
- `node scripts/coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%" (15 file, thêm `merge.ts`).
- `pnpm lint` sạch, `pnpm typecheck` Done cả 5 gói, `prettier --check .` sạch.
- E2E trên cổng riêng 4185 / 4186 (config tạm, đã xoá) bản build của nhánh này: `mission`, `offline`, `ads`, `house`,
  `progress` × 4 project lần 1 `80 passed, 2 failed` ("Bày ngay" Chồi cao 49 px), sửa CSS rồi chạy lại `mission`, `progress`,
  `ads` `52 passed`. Sau vòng 1: cả 5 spec × 4 project `82 passed, 2 failed` (`progress.spec.ts` của #119 chờ tiêu điểm ở
  "Cảm ơn Tomo"; rương tuần giờ có đồ nên tiêu điểm ở "Bày ngay" theo L4, đã sửa dòng kiểm đó), chạy lại `progress` `20
  passed`. Ảnh đã xem: `home-week-chest-decor` (Chồi, điện thoại), `home-week-chest-decor-mam` (Mầm, chỉ hình).

## Còn lại

1. Câu nháp `weekChestDecor`, `houseLockedWeek` (và các câu tuần của #119) chờ duyệt chữ và nghe; việc 10.2 tạo âm thanh.
2. Việc 11.3 E2E đồng bộ hai máy (`E2E_API=1`) và `apps/server` `test/sync.e2e.test.ts`: cần Docker, máy này không có.
3. Rương tuần trước nhận bù muộn chỉ vào kho, không có hộp mở rương (design §5.4, như #119).
4. Ô "hôm nay" của dải tuần không đổi khi qua nửa đêm lúc app đang mở (cùng cách các thẻ trang chủ).
5. Bảo mật Low (chấp nhận): sửa tay gói thêm nhiều khoá `week:` giả thì mở được mọi đồ của tuần (và thêm Đèn Pin). Chỉ ảnh
   hưởng chính hồ sơ của người sửa; chặn bằng ngày thì trái LL-Q14 (a) (rương ngày "tương lai" vẫn giữ). Như với `day:` /
   `adHints` từ trước.
6. Thứ tự triển khai: máy chủ trước app cửa hàng (`docs/deploy.md` mục 6, "Đồ của tuần").
7. Hai máy cùng nhận một rương tuần với hai món khác nhau: sau gộp vẫn đủ đồ (n món đầu); mỗi máy đã báo món của máy đó lúc
   mở rương, nên món "của tuần đó" có thể khác giữa hai máy (chỉ khác tên món, không mất đồ).
