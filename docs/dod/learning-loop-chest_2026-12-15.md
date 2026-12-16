# Vòng lặp học — rương ngày (learning-loop việc 6–7)

Ngày 2026-12-15. Feature. Spec `learning-loop` (`tasks.md` Phần D, design §5.1–§5.4, LL-Q8, LL-Q9, LL-Q10, LL-Q15, LL-Q17; chốt
thêm LL-Q19, LL-Q20 ngày 2026-12-15). Nhánh `feat/loop-chest`, rebase lên nhánh của PR #103 (`597879f`, việc 4–5); PR vào `main`, cần merge #103 trước.

## Đã làm

1. **Luật rương (6.1, `packages/content/src/progress/rewards.ts`).** `DAY_CHEST_HINTS` (Hạt 0, Mầm / Chồi / Cây 1), `dayClaimKey`,
   `CLAIM_DAYS = 14`, `claimRewards(doc, { today, now, ageGroup, exists })`: nhận mọi ngày có nhiệm vụ xong hết
   (`missionComplete(mission, exists)`), không sau `today`, trong 14 ngày gần nhất, chưa có khoá `day:<ngày>`. Hạt không nhận.
   Không có gì mới thì trả đúng gói cũ. Kiểu `TaskCheck`.
2. **Kho Đèn Pin (6.2, `hints.ts`).** `hintCount` cộng `Σ claims[*].hints`; rương gộp theo khoá (giữ lần nhận sớm, `merge.ts`
   của gói 5) nên hai máy cùng nhận chỉ +1; vẫn chặn ở 0.
3. **Một hàm "việc mở được" (LL-Q19).** `apps/game/src/progress/missionTask.ts` `taskOpensFor(doc, ageGroup)` (tách từ
   `missionTaskOpens`, `map.ts` giờ bọc nó). Thẻ nhiệm vụ, rương, thưởng Hạt Sáng dùng cùng hàm:
   - `dayXp` / `weekXp` nhận `exists` (mặc định `taskExists` của nội dung cho máy chủ / test);
   - `GoalRing`, `ParentCornerView` truyền `missionTaskOpens`;
   - thưởng nhiệm vụ = rương ngày đã nhận **hoặc** `missionComplete(mission, exists)`.
4. **Store (6.3, `store.ts`).** `withRewards(d, at)` (nhóm tuổi và `exists` của chính gói đó):
   - trong `recordLevelResult` (cùng op, cùng lần lưu);
   - trong `receiveSyncedDocs` cho mọi hồ sơ vừa gộp / thêm;
   - `claimActiveRewards()` khi `MissionCard` gắn (chỉ lưu khi có rương mới).
5. **Màn mở rương (7.1).** `components/ChestReveal.vue` (cuối `HomeView`):
   - hộp thoại `role="dialog"`, Esc đóng, tiêu điểm vào nút "Cảm ơn Tomo";
   - Tomo đọc "Bạn đã xong nhiệm vụ hôm nay! Tomo tặng bạn 1 Đèn Pin." trong lượt đọc chung của trang chủ, hoặc ngay khi rương
     tới lúc trang chủ đang mở (đọc một lần);
   - Mầm: nút ≥ 80 px, đọc tên nút rồi mới đóng;
   - giảm chuyển động: bỏ lắc hộp và nắp bay;
   - đóng ghi đã xem ở `localStorage` `tomo.chest.seen.v1` theo hồ sơ (`components/chest.ts`, chỉ giữ khoá hôm nay);
   - không `adService`, không liên kết.
6. **Mầm `big` (7.2, `MissionCard.vue`).** Xong hết có rương: nút 🎁 thay 🎉, chạm thì Tomo đọc lại quà. Lời khen "xong nhiệm vụ" bỏ
   khi rương chưa mở trên máy này (lời tặng quà thay); đã mở rồi (mở lại app) thì khen như cũ. Hạt giữ lời khen.
7. **Cây hết Đèn Năng Lượng (LL-Q20).** Giữ hành vi của #103; việc màn bị chặn chưa xong nên rương chờ (test `MissionCard.test.ts`).
8. **Câu nháp** `chestOpen`, `chestHints`, `chestTitle`, `chestThanks` (`phrases.ts`, chờ nghe duyệt ở việc 10).
9. **Tài liệu.**
   - Quyết định: `docs/game-design.md` 12.1 (dòng LL-Q19, LL-Q20); `requirements.md` mục "Điểm chốt 2026-12-15".
   - Spec: `design.md` §4.4, §5.1, §5.2, §5.4, §10, §12; `tasks.md` 6, 7 `[x]`; engagement `design.md` §3 (`dayXp(…, exists)`).
   - DoD #103: mục 5, 6 và "Đề xuất (EN-Q10)" ghi đã chốt.
   - `docs/feature-checklist.md`, `docs/ai/00-overview.md`.

## Theo nhóm tuổi

| Nhóm | Rương ngày |
|---|---|
| Hạt | Không rương (cả khi gói còn rương của nhóm cũ); thẻ nhiệm vụ thường vẫn khen như cũ; thưởng Hạt Sáng theo nhiệm vụ |
| Mầm | 1 Đèn Pin; trang chủ mở rương nút lớn, Tomo đọc; sau đó nút Chơi lớn thành 🎁 chạm nghe lại |
| Chồi, Cây | 1 Đèn Pin; trang chủ mở rương; thẻ "🎉 Đã xong hôm nay". Cây hết đèn: rương chờ việc màn |

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | 6.1–6.3, 7.1–7.2 có code + test: `rewards.test.ts` (đủ / thiếu, Hạt, tương lai, 14 ngày, một lần, hai máy, `exists`), `hints.test.ts`, `xp.test.ts`, `store.test.ts`, `storeSync.test.ts`, `ChestReveal.test.ts`, `MissionCard.test.ts`, `HomeView.test.ts`; 7.3 ảnh chụp (mục 10) |
| 2 | Test xanh | Đạt | `verify.sh ll6` (sau rebase lên `597879f`): content 988 passed; game 151 files / 1567 passed; content-sources 183 passed + 1 đỏ đã biết của môi trường (bzip2 `decompress.test.ts`, không liên quan) |
| 2a | Test sau merge #103 đã gộp main (2026-12-16) | Đạt | Merge `feat/loop-missions` (đã gộp `origin/main` #100 #102 #107 #110 #112), sửa xung đột `progress/store.ts` (giữ cả rương ngày lẫn dời dấu theo giờ máy chủ: `receiveSyncedDocs` dùng một mốc `at`, rương nhận bằng `claimAt = new Date(at)`), `store.test.ts` (gộp import), `docs/ai/00-overview.md`: content `55 files, 1004 passed`; game chỉ chạy phần xung đột `src/App.test.ts src/progress` `7 files, 236 passed`; typecheck, lint, prettier sạch. Merge tiếp `origin/main` sau khi #103, #101, #108, #113 vào main (xung đột `docs/game-design.md`: giữ cả hai dòng quyết định): content `55 files, 1004 passed`; game `src/App.test.ts src/progress src/ads` + `ChestReveal` / `MissionCard` / `DecorRewardView` / `HomeView` `19 files, 400 passed`; typecheck, lint sạch |
| 2a | Độ phủ 100% file bị đổi | Đạt | `coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%" |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch; `pnpm -r typecheck` Done cả 5 gói; `format:check` sạch |
| 3 | Chơi không cần mạng | Đạt | Tính trên máy từ gói; không hình / âm thanh / phông mới (🎁 🎀 🔦 là ký tự emoji như thẻ nhiệm vụ đang dùng); luật thuần, không gọi mạng. E2E mất mạng của rương để việc 11.2 |
| 4 | Song ngữ, giọng đọc | Đạt (chờ âm thanh) | Lời rương đọc bằng `viSegment` + `numberSegments`; câu mới có trong `collectSpeech` (mọi `phrases`). Chưa tạo âm thanh: việc 10 (chủ sản phẩm nghe duyệt) |
| 5 | Nhóm tuổi | Đạt | Hạt không rương (`rewards.test.ts`, `store.test.ts`, `ChestReveal.test.ts`, `MissionCard.test.ts`); Mầm nút ≥ 80 px (E2E đo `boundingBox`), 🎁; Chồi / Cây |
| 6 | Nội dung bài học | Không đổi | Không đổi file bài học |
| 7 | Quảng cáo, mua bán | Đạt | `ChestReveal` không gọi hàm nào của `adService` (test spy mọi hàm); không liên kết (E2E `getByRole('link')` 0); `ads-off.spec.ts` 4 nhóm × 2 khổ xanh; review bảo mật: trang chủ không có vị trí quảng cáo |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Chỉ thêm `claims[day:<ngày>] = { at, hints }` trong gói đồng bộ đã có; danh sách đã xem chỉ trên máy; không log, không dịch vụ mới |
| 9 | Cấu hình, build | Đạt | Không biến mới; E2E chạy `vue-tsc` + `vite build` + `vite preview` (PWA) xanh |
| 10 | Chạy thật, E2E | Đạt | `progress.spec.ts` 2 ca mới (Chồi: việc cuối xong → rương vào gói cùng lần lưu, mở một lần, tải lại không hiện, kho 4; Mầm giảm chuyển động: rương khi mở trang chủ, nút ≥ 80 px, 🎁). Chạy `progress`, `goal`, `energy`, `ads-off`, `layout`: 42 passed (`--workers=2`), chạy lại 2 ca rương: 4 passed. Ảnh đã xem: `home-chest` (điện thoại, máy tính), `home-chest-mam` (điện thoại, máy tính), `home-mam-gift` (điện thoại, máy tính) |
| 11 | Tài liệu | Đạt | Xem "Đã làm" mục 9 |
| 12 | Self review | Đạt | Tự sửa 4 chỗ: tách `taskOpensFor` để tránh vòng import store ↔ map; lời tặng quà đọc hai lần (`watch` + `opening`) → `firstAnnounce`; test để lại component đang gắn (`enableAutoUnmount`); ảnh chụp lúc hộp thoại còn mờ dần → chờ `opacity 1` |
| 13 | Review + phản biện | Đạt | 1 vòng, reviewer đúng sai / test: 0 Critical, 0 High, 2 Medium, 5 Low (xem bảng). Không có Critical / High nên không cần phản biện |
| 14 | Bảo mật | Đạt | Reviewer bảo mật riêng: 0 Critical, 0 High, 2 Low (gói giả làm phình kho — đã có trước với `adHints`; chỉnh đồng hồ tới — như `hintGiftDays`) |
| 15 | CI xanh | Chưa đạt | Chờ CI của PR |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff 63714e5` + file mới (đúng sai, test) | 0 | 0 | 2 | 5 | — |
| 1 | cùng phạm vi (bảo mật) | 0 | 0 | 0 | 2 | — |

Đã sửa:
- Low 3: nhiệm vụ cũ hơn 14 ngày gộp từ máy khác → `CLAIM_DAYS`.
- Low 5: mở lại app khi rương đã xem thì im lặng → chỉ bỏ lời khen khi rương chưa xem.
- Low 6: Mầm đổi hồ sơ trong lúc đọc tên nút → lấy hồ sơ trước khi chờ.

Để lại: Medium 1, 2 và Low 4 (câu hỏi chủ sản phẩm ở "Còn lại"); Low 7 (trang chủ mở qua nửa đêm thì rương ngày mới hiện ở lần
gắn sau, nhỏ).

## Còn lại

1. **Câu hỏi chủ sản phẩm (đề xuất: giữ như design §5.2, nhận bù trong 14 ngày):**
   - (a) Lần mở đầu sau khi cập nhật, ngày đã xong nhiệm vụ trong 14 ngày trước đều nhận rương một lần (tối đa ~14 Đèn Pin).
     Phương án khác: chỉ nhận bù hôm nay và hôm qua (mất rương của hai máy gộp muộn hơn một ngày).
   - (b) Hồ sơ đổi Hạt → Mầm giữa tuần: ngày học khi còn là Hạt cũng nhận rương (gói không ghi nhóm tuổi theo ngày, trái LL-Q15
     cho các ngày đó). Phương án khác: chỉ nhận bù từ ngày đổi nhóm (cần ghi ngày đổi).
   - (c) Ngày cũ có việc "Chơi tự do" mà bản app này không có trò: tính là xong theo LL-Q19 cả cho ngày cũ (rương nhận vĩnh
     viễn). Phương án khác: ngày cũ chỉ dùng `taskExists` của nội dung.
2. **Việc 10:** nghe duyệt và tạo âm thanh `chestOpen`, `chestHints`, `chestTitle`, `chestThanks`.
3. **Việc 11:** `mission.spec.ts` đủ 4 việc thật, `offline.spec.ts` (rương khi mất mạng), đồng bộ hai máy `E2E_API=1`.
4. CI (mục 15).
