# Nhà của Tomo (phase-2 nhóm P2-D)

Ngày 2026-12-16. Báo cáo cả nhóm P2-D, việc 19.1–19.6 của `.kiro/specs/phase-2/tasks.md` (P2-Q24…P2-Q28, D-1; design §7).
Đây là việc 19.6, chỉ sửa tài liệu. Nhánh `docs/house-dod`, rẽ từ `origin/main` `5389a86`. Mỗi dòng checklist dưới đây lấy
bằng chứng từ báo cáo của từng việc, từ CI của PR (`gh pr view <số> --json statusCheckRollup`) và từ code trên `main`. Việc
19.6 không chạy lại test.

## Đã làm

| Việc | Nội dung | PR | Merge | Báo cáo |
|---|---|---|---|---|
| 19.1 | Dữ liệu: `decor.json` (7 ô, 45 đồ), `validateDecor`, `progress/decor.ts` | #86 | `38fe1f3` (2026-12-14) | [tomo-house-data_2026-12-13.md](tomo-house-data_2026-12-13.md) |
| 19.2 | Màn `house` (`TomoHouseView.vue`), màn nhận đồ `decorReward` (`DecorRewardView.vue`), Mầm nhận luôn đồ thưởng (D-1) | #92 | `d837508` (2026-12-15) | [tomo-house-view_2026-12-14.md](tomo-house-view_2026-12-14.md) |
| 19.2 (sửa) | Đồ chưa có đọc "…, chưa có" (bỏ `aria-disabled`); không đọc "trống" lúc kho chưa nạp | #104 | `24b0ebc` (2026-12-15) | [house-a11y_2026-12-15.md](house-a11y_2026-12-15.md) |
| 19.3 | Nhân đôi: `ads/rewards.ts` nhánh `doubleDecor` → `decor.bonus`; người đã mua nhận ngay | #101 | `3a108eb` (2026-12-16) | [tomo-house-double_2026-12-15.md](tomo-house-double_2026-12-15.md) |
| 19.4 | Hình hoạ sĩ thay emoji | — | — | Chưa làm: **chờ chủ sản phẩm** thuê hoạ sĩ (UI-2) |
| 19.5 | E2E `house.spec.ts`, ca Nhà trong `offline.spec.ts` | #100 | `4d2b4ce` (2026-12-16) | [house-e2e_2026-12-15.md](house-e2e_2026-12-15.md) |
| 19.6 | Tài liệu nhóm (PR này) | — | — | Báo cáo này |

Commit chính của từng PR: `5f85f27` (19.1), `23fe00d` (19.2), `c9a471a` (sửa a11y), `03f2a8e` (19.3), `6457710` (19.5).

Tài liệu của việc 19.6:

- `docs/ads.md` mục 4: phần "Nhân đôi đồ trang trí" viết lại theo code, mỗi luật có `file:dòng`; ghi hai chỗ lệch với
  design §7.3 (xem "Còn lại").
- `docs/feature-checklist.md`: dòng "Nhà của Tomo" đổi ⏳ sang ⚠️, ghi phần đã chạy được, phần chờ chủ sản phẩm, trỏ tới các
  báo cáo DoD.
- `docs/ai/00-overview.md`: dòng màn Nhà ghi đúng lời Tomo khi chạm đồ chưa có (`lockedSegments`,
  `apps/game/src/views/TomoHouseView.vue:107-113`: có câu "Thắng màn trùm của vùng", đồ thưởng của Chồi / Cây không có câu
  đuôi). Các dòng khác về Nhà (màn nhận đồ, `decor.ts`, `decor.json`, `RewardOffer`) đã so với code, không lệch.
- `tasks.md`: ghi chú việc 19.6, chưa đánh dấu xong.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Chưa đạt | 19.1, 19.2, 19.3, 19.5 có code và test (mục 1 của từng báo cáo: `decor.test.ts`, `validate-decor.test.ts`, `TomoHouseView.test.ts`, `DecorRewardView.test.ts`, `App.test.ts`, `rewards.test.ts`, `adService.test.ts`, `house.spec.ts`). Còn thiếu: 19.4 hình hoạ sĩ (P2-Q27) |
| 2 | Test xanh | Đạt | Job "Lint, kiểu, unit + API test + độ phủ, build" xanh ở cả hai lượt CI của #86, #92, #100, #101, #104. Số test từng nhánh ở mục 2 của từng báo cáo. Việc 19.6 không đổi code |
| 2a | Độ phủ 100% file bị đổi | Đạt | Mỗi báo cáo ghi `coverage-changed`: "Đạt: mọi file bị đổi phủ 100%"; CI chạy lại lệnh này ở job trên |
| 2b | Lint, typecheck | Đạt | Sạch ở mục 2b của từng báo cáo và ở CI. Việc 19.6: `prettier --check` các file md đã sửa sạch |
| 3 | Chơi không cần mạng | Đạt | `offline.spec.ts` có ca Nhà: mở được khi mất mạng, hình mọi món đồ của vùng đang chơi tải từ precache (`house-e2e_2026-12-15.md`); job E2E xanh ở CI #100. Mất mạng thì không mời xem quảng cáo (`apps/game/src/ads/rules.ts:126`); người đã mua vẫn nhận được (test `adService`, `tomo-house-double_2026-12-15.md` mục 3) |
| 4 | Song ngữ, giọng đọc | Chưa đạt | Tên 7 ô, 45 đồ, 14 câu `house*` / `decorReward*`, 3 câu `adOfferDecor` / `adOfferDecorFree` / `adRewardDecor` đều đọc bằng `viSegment` và có trong `pnpm speech-list`. Chưa chạy `tools/tts`: đang dùng giọng của máy |
| 5 | Nhóm tuổi | Đạt | Hạt không có Nhà, không có màn nhận đồ; Mầm chỉ hình + giọng, nhận luôn đồ thưởng; Chồi / Cây được mời nhân đôi; vùng chạm theo `--touch` (unit test ở 19.2, 19.3; E2E nút Nhà theo bốn nhóm ở 19.5) |
| 6 | Nội dung bài học | Chưa đạt | Không đổi bài học. `decor.json` qua `validateDecor` (test). Emoji Twemoji CC-BY đã ghi công. Còn thiếu: 7 ô, 45 emoji / tên đồ là bản nháp chờ chủ sản phẩm duyệt (P2-D1 (b)); hình hoạ sĩ 19.4 chưa có, chưa ghi nguồn ở màn Nguồn dữ liệu |
| 7 | Quảng cáo, mua bán | Đạt | Nhà là màn `home` (`apps/game/src/App.vue:889`), không có vị trí quảng cáo. Màn nhận đồ là `region-reward` (`App.vue:891`), chỉ có lời mời có thưởng tự bấm cho Chồi / Cây. Mầm, đang chơi, mất mạng: bị từ chối (`rules.ts:122`, `:125`, `:126`). `pnpm ads:check` "Đạt: 70 file … không có mã quảng cáo" (19.2, 19.3). Không đụng `billing/` |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Chỉ ghi mã đồ, lúc nhận, mã máy vào gói tiến độ sẵn có; mã vùng của lời mời không tới nhà cung cấp quảng cáo; không gọi mạng mới, không log dữ liệu cá nhân (mục 8 của từng báo cáo) |
| 9 | Cấu hình, build | Đạt | Không biến mới. `pnpm --filter @study/game build` xanh, 13 SVG Twemoji mới trong precache (19.2); build xanh ở CI mọi PR |
| 10 | Chạy thật, E2E | Chưa đạt | Có `house.spec.ts` 7 ca × máy tính + điện thoại, ảnh `decor-reward`, `house-placed`, `house-empty` (19.5), xanh ở CI #100. Còn thiếu: E2E nhân đôi (bản `ADS_PROVIDER=fake`), E2E luồng Mầm nhận đồ thưởng, lời mời màn trùm ở màn nhận đồ (chưa vùng nào có `-l7`); chưa thử trên máy Android thật |
| 11 | Tài liệu | Đạt | Xem "Đã làm" |
| 12 | Self review | Đạt | Đọc lại các file md đã sửa, so `file:dòng` với code trên `main`. Sửa 4 chỗ trong bản nháp: ba số dòng lệch một hai dòng trong `docs/ads.md`, và câu "iOS không ai nhận được" (người đã mua vẫn nhận được khi bản build bật quảng cáo, vì `canGrantWithoutAd` không xét nền tảng) |
| 13 | Review + phản biện | Chưa đạt | Mỗi việc có 1 vòng review, không còn finding Critical / High mở. Nhưng chưa đúng mục 4.2: Critical của 19.5 và High của 19.3 không qua 3 phản biện (xác nhận bằng đọc code / test tái hiện); 19.3 chỉ có 2 reviewer gộp chiều; house-a11y chỉ 1 reviewer. Việc 19.6 chỉ sửa tài liệu |
| 14 | Bảo mật | Chưa đạt | 19.1, 19.2, 19.3, 19.5 có reviewer bảo mật riêng: 0 Critical / High. house-a11y gộp lượt bảo mật vào cùng reviewer (0 finding), chưa tách riêng như mục 4.3 |
| 15 | CI xanh | Chưa đạt | CI của #92, #100, #101, #104 xanh mọi job. #86: job E2E có một lượt đỏ (run `49304284340`), lượt còn lại xanh; các PR sau chạy lại cùng code và xanh. Chờ CI của PR này |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| — | Việc 19.6 chỉ sửa tài liệu, không có review riêng. Số liệu review từng PR nằm trong báo cáo của PR đó | — | — | — | — | — |

## Còn lại

**Việc còn lại của nhóm:**

- 19.4: hình hoạ sĩ thay emoji, ghi nguồn ở màn Nguồn dữ liệu (**chờ chủ sản phẩm** thuê hoạ sĩ, UI-2). Xong thì sửa lại dòng
  1, 6 của báo cáo này và đánh dấu 19.6.
- E2E nhân đôi đồ trên bản `ADS_ENABLED=true ADS_PROVIDER=fake`, và ảnh chụp lời mời.
- E2E luồng Mầm xong vùng nhận đồ thưởng; E2E lời mời màn trùm khi có `<vùng>-l7` (việc 15.4).
- Tạo âm thanh (`pnpm speech-list` → `tools/tts`) cho tên ô, tên đồ và các câu mới; chủ sản phẩm nghe duyệt.
- Thử nhân đôi trên máy Android thật với mã thử (task 7.4 của `mvp-ads`).
- `apps/game/e2e/house.spec.ts:164-165` vẫn `click({ force: true })` với chú thích "đồ khoá mang `aria-disabled`", dù PR #104
  đã bỏ `aria-disabled`. Cần sửa test (không thuộc việc 19.6 vì là code).
- Review lại theo đúng mục 4.2, 4.3 cho các dòng 13, 14 nếu chủ sản phẩm cần.

**Chờ chủ sản phẩm quyết** (`docs/game-design.md` 12.2):

1. Mục 11, P2-D1: (a) Mầm nhận bù đồ thưởng khi mở Nhà (hằng `RETRO_LITTLE_BONUS = true`, `apps/game/src/App.vue:853`);
   (b) 7 ô, 45 đồ / emoji / tên; (c) 14 câu Tomo; (d)–(g) quảng cáo, đồ `draft`, nút "Nhận đồ mới", Back của Nhà.
2. Mục 14, P2-D2 (nhân đôi đồ): (a) lời 3 câu và nút "+1 🎁"; (b) chỉ mời một lần ngay sau khi xong vùng; (c) không có trần
   riêng; (d) Mầm không được mời; (e) bản không có quảng cáo có thưởng thì Chồi / Cây không có đồ thưởng. Việc 19.6 không chốt
   điểm nào.
3. Mục 10, P2-E1 (f): thứ tự cảnh kết đảo và màn nhận đồ của màn trùm vùng 5.

**Lệch spec / code chưa sửa** (ghi lại, không chọn bên nào):

- Design §7.3 viết "Người đã mua nhận ngay (CC-15)". Code chỉ làm vậy khi bản build bật quảng cáo (`apps/game/src/ads/adService.ts:241`,
  `apps/game/src/ads/rules.ts:157`); bản mặc định không ai có đồ thưởng, kể cả người đã mua. Trùng câu (e) của P2-D2.
- Design §7.3 trỏ `createRewards` ở `ads/rewards.ts:19`; trên `main` là `apps/game/src/ads/rewards.ts:24`.
- Design §7.2 ghi lời đồ chưa có là "Xong vùng … để nhận". Code nói ba kiểu theo nguồn đồ (`TomoHouseView.vue:107-113`); đồ
  thưởng của Chồi / Cây là "Quà thêm của vùng" + tên vùng, không có câu đuôi.
- Design §7.2 ghi màn nhận đồ hiện "sau `ResultPanel` của màn 6". Code hiện khi lượt chơi cho đồ mới (`freshDecor`,
  `App.vue:783`): màn nào làm vùng xong (không nhất thiết màn 6), và cả lần thắng đầu màn trùm (đồ `boss`).
