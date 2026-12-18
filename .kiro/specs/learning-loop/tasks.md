# Kế hoạch triển khai — Vòng lặp học (learning-loop)

Mỗi phần một hoặc vài nhánh từ `main` mới nhất (AGENTS mục 8), mỗi việc một PR nhỏ: `feat/loop-schema5`, `feat/loop-srs`,
`feat/loop-missions`, `feat/loop-chest`, `feat/loop-week`. Thứ tự theo LL-Q18 (a): gói 5 → ôn thích ứng → nhiệm vụ
đa dạng → rương ngày → tuần → câu đọc / âm thanh → E2E → tài liệu → DoD. Bản cửa hàng chỉ phát hành khi đủ cả ba phần (một
lần nâng gói).

Mỗi việc kèm test; file code bị đổi đạt 100% dòng (`pnpm -r test:coverage` rồi `pnpm coverage:changed`). E2E chạy khổ điện thoại
(390 × 844) và máy tính (1280 × 800). Lint, format, typecheck, build, test sạch, không cảnh báo. Không thêm thư viện.

Ký hiệu nơi làm: **[dev]** làm được trên máy dev (Docker); **[CI]** kiểm trên workflow; **chờ chủ sản phẩm** khi cần duyệt âm
thanh / chữ.

LL-Q1…LL-Q18 đã chốt theo đề xuất ngày 2026-12-14 (việc 0), LL-Q19, LL-Q20 ngày 2026-12-15. LL-Q21 (đồ "của tuần", mở
2026-12-16) đã chốt 2026-12-17 (LL-W1…LL-W5). Câu tương ứng của từng phần: 1 (LL-Q4, LL-Q5), 2–3 (LL-Q1…LL-Q3), 4–5 (LL-Q6, LL-Q7, LL-Q20), 6–7 (LL-Q8…LL-Q10, LL-Q15,
LL-Q17, LL-Q19, LL-Q20), 8–9 (LL-Q11…LL-Q14, LL-Q16).

- [x] 0. Hỏi chủ sản phẩm LL-Q1…LL-Q18 (`requirements.md`); ghi câu trả lời vào `docs/game-design.md` mục 12.1, chuyển điểm đã
      chốt sang "Quyết định đã thống nhất" của spec, sửa `design.md` theo câu đã chốt. **Xong 2026-12-14:** chủ sản phẩm chốt
      cả 18 câu theo đề xuất ("chốt theo đề xuất hết, làm learning-loop đi"); ghi ở `requirements.md` mục "Điểm chốt
      2026-12-14", `docs/game-design.md` mục 12.1 (dòng "Vòng lặp học"); `design.md` bỏ nhánh của phương án không chọn (§2.1,
      §12)

## Phần A — Gói 5 (nhánh `feat/loop-schema5`)

- [x] 1. Gói `schema: 5` (design §3) — **[dev]**, sau việc 0 (LL-Q4, LL-Q5). **Xong 2026-12-14** (nhánh `feat/loop-schema5`,
      DoD `docs/dod/learning-loop-schema5_2026-12-14.md`)
  - [x] 1.1 `progress/types.ts`: `PROGRESS_SCHEMA = 5`, `SrsCard` mới (`ivl`, `ease`), `SrsCardV4`, `MissionTask` thêm `stars` /
        `free` / `typing`, `RewardClaim`, `ProgressDocV5.claims?`, alias `ProgressDoc`, `schemaOf` trả 5; sửa comment kho Đèn Pin
        (`types.ts:60`). Đổi chỗ dùng kiểu cũ trong `packages/content` và `apps/game`. Test kiểu qua `pnpm typecheck`.
        **2026-12-14:** thêm `CLAIM_HINTS_MAX` cạnh `RewardClaim`; `ProgressDocV2.srs` dùng `SrsCardV4`. `MissionCard.vue`
        chỉ đổi đủ để kiểu đúng: `stars` mở màn như `level`, `free` hiện bằng mã việc, `free` / `typing` chưa mở (nối ở 5.2)
  - [x] 1.2 `progress/srs.ts`: hằng số `EASE_*`, `IVL_MAX`, `MASTERED_IVL`, `LEGACY_INTERVALS` (chưa đổi luật, việc 2);
        `applyOutcome` tạm ghi thẻ mới bằng thang cũ (`ivl = LEGACY_INTERVALS[bậc]`) để việc 1 merge được riêng.
        **2026-12-14:** bậc suy từ `ivl` (bậc lớn nhất có khoảng ≤ `ivl`), `ease` giữ nguyên, thẻ `ivl` > 30 (của luật sau) đúng
        thì không rút ngắn; `fromV4` / `easeFromLapses` đặt ở `srs.ts`
  - [x] 1.3 `progress/migrate.ts`: đọc 1…5; thẻ 2…4 → `fromV4` (design §3.3); `readCard` gói 5 kẹp số; `readTask` loại mới;
        `readClaims`; `cardsFromCounters` đi qua `fromV4`. Test `migrate.test.ts`: từng bản gói lên 5, 4 mức `lapses`, nâng hai
        lần cùng kết quả, thẻ hỏng, gói 6 `'newer'`, khoá `claims` hỏng, `__proto__`, 2.000 thẻ + 1.250 khoá < 512 KB.
        **2026-12-14:** thẻ gói 5 thiếu `ease` suy từ số lần quên (như `fromV4`), số lẻ làm tròn xuống; thứ Hai kiểm bằng
        `diffDays` tới một thứ Hai cố định (`week.ts` của việc 8 chưa có)
  - [x] 1.4 `progress/merge.ts`: `claims` (`mergeOptional` + `mergeRecord`, giữ lần nhận sớm). Test `merge.test.ts`: cùng khoá,
        khác khoá, giao hoán / kết hợp / chạy lại trên gói có `claims` và thẻ mới
  - [x] 1.5 `progress/review.ts` (`dueCards` sắp theo `ivl`), `progress/summary.ts` (`MASTERED_IVL`). Test thứ tự, 29 / 30 / 60
  - [x] 1.6 Máy chủ: không đổi code; `apps/server/test/sync.e2e.test.ts` thêm ca gói 5 lưu được, gói 4 của app cũ gộp vào dòng
        gói 5 không mất `claims`, gói 6 giữ nguyên (`pnpm test:api`, **[CI]**). **2026-12-14:** thêm cả ca dòng gói 4 đã lưu
        gộp với gói 5; chạy trên PostgreSQL 17 tạm trong Docker (kết quả ở DoD)
  - [x] 1.7 `docs/deploy.md` (mục gói tiến độ đổi `schema`, `:158-168`): gói 5, lên máy chủ trước app, thẻ app cũ ôn mất ease
        đã học (design §3.4). **2026-12-14:** thêm khoảng app cũ không nhận gộp khi deploy `main` trước bản
        cửa hàng, và không hạ bản máy chủ sau gói 5

## Phần B — Ôn tập thích ứng (nhánh `feat/loop-srs`)

- [x] 2. Luật lịch thích ứng `srs.ts` (design §2) — **[dev]**, sau việc 1, LL-Q1…LL-Q3. **Xong 2026-12-14** (nhánh
      `feat/loop-srs`, DoD `docs/dod/learning-loop-srs_2026-12-14.md`)
  - [x] 2.1 `applyOutcome` theo bảng §2.1 (chỉ số nguyên), comment ghi chú bản quyền SuperMemo (SR-Q1). Test `srs.test.ts`:
        bảng §2.1, chuỗi §2.2, trễ ≤ / > `ivl`, sàn / trần ease, trần `ivl`, chưa đến hạn không đổi, giữ `kind`, cuối tháng /
        năm nhuận, mọi trường là số nguyên sau chuỗi dài tất định. **2026-12-14:** bỏ `legacyStep` (luật tạm của 1.2); thêm
        test vét cạn mọi `ivl` 1…60 × `ease` 130…300 × trễ 0…`ivl` so với phép chia `BigInt` (phép chia số thực cho đúng kết
        quả nguyên trên mọi máy); chuỗi 2.000 lần ôn ngẫu nhiên tất định (LCG số nguyên)
  - [x] 2.2 ~~`fuzz` FNV-1a số nguyên + test phân bố và tất định~~ — **bỏ** (2026-12-14): LL-Q3 chốt (a), không rải ngày đến
        hạn
- [x] 3. Nối vào app và màn Nguồn dữ liệu — **[dev]**, sau việc 2. **Xong 2026-12-14**
  - [x] 3.1 `record.ts` dùng `applyOutcome` mới (không đổi luồng `updateCards`, `record.ts:96-106`); test `record.test.ts`: màn thật,
        Chơi tự do, lượt ôn phần 1 / 2 cập nhật thẻ đúng bảng. **2026-12-14:** `record.ts` không phải sửa (đã gọi
        `applyOutcome` cùng chữ ký), chỉ đổi `record.test.ts` (thêm ca ôn trễ và ca phần 1 / phần 2 cùng ngày)
  - [x] 3.2 Màn Nguồn dữ liệu (`views/CreditsView.vue`, `credits.ts`): dòng ghi chú SM-2 (SR-Q1). Test hiện dòng.
        **2026-12-14:** hằng `SRS_CREDIT` ở `packages/content/src/credits.ts` (không nằm trong `credits.json` sinh tự động),
        nối trước `SFX_CREDIT`; test `credits.test.ts`, `CreditsView.test.ts`, `offline.spec.ts` (mất mạng vẫn thấy dòng)
  - [x] 3.3 `review.spec.ts` (E2E) chạy lại với thẻ mới: ôn đúng → thẻ thưa ra, sai → mai đến hạn (đồng hồ giả).
        **2026-12-14:** khoảng 1 → 2 → 5 ngày (lượt ôn thứ hai vào ngày 03-05 thay 03-06), gõ sai một từ ở phần 2 → thẻ đó
        đến hạn hôm sau, nút "Ôn" hôm sau chỉ đếm thẻ đến hạn; `offline.spec.ts` đổi hạn tương ứng

## Phần C — Nhiệm vụ đa dạng (nhánh `feat/loop-missions`)

- [x] 4. Luật nhiệm vụ (design §4.1–§4.4) — **[dev]**, sau việc 1, LL-Q6, LL-Q7. **Xong 2026-12-14** (nhánh
      `feat/loop-missions`, DoD `docs/dod/learning-loop-missions_2026-12-14.md`)
  - [x] 4.1 `mission.ts`: `MISSION_LEVEL_TASKS = 2`, `pickVariety`, `dayIndex`, mã `stars:` / `free:` / `typing:`. Test
        `mission.test.ts`: từng nhóm tuổi, xoay 7 ngày, không ứng viên → màn thứ ba, `free` bỏ boss / trò góc / trò không hợp
        đảo, `typing` hết bài, tất định, nhiệm vụ đã có giữ nguyên. **2026-12-14:** `VARIETY_KINDS` theo nhóm (Hạt rỗng → thêm
        màn thứ ba); `dayIndex(today)` = số ngày từ thứ Hai 2026-01-05; trò Chơi tự do xoay theo `⌊dayIndex / số loại⌋` (sửa
        design §4.2 sau review: chia thẳng thì có trò không bao giờ được chọn)
  - [x] 4.2 `record.ts` `markMissions` nhận `input`: `stars` (3 sao), `free` (`-free`), `typing`. Test: một lượt xong hai task,
        2 sao không xong `stars`, lượt ôn giữ luật cũ
  - [x] 4.3 `rewards.ts` `missionComplete(mission, exists)` (design §4.4). Test màn bị gỡ tính xong. **2026-12-14:**
        `taskExists` dùng `findPlayableLevel` (như `playLevel` của app) thay `findLevel`; app truyền `missionTaskOpens`
        (`apps/game/src/progress/map.ts`): thêm trò có ở bản này / hợp đảo / có nội dung cho `free`, Hạt không có `typing`
- [x] 5. Giao diện việc mới (design §4.5) — **[dev]**, sau việc 4. **Xong 2026-12-14**
  - [x] 5.1 `MissionCard.vue`: nhãn, icon, sự kiện `playFree` / `playTyping`, việc "Đã đổi bài" mờ, Mầm nút lớn mở đúng việc.
        Test `MissionCard.test.ts`. **2026-12-14:** nhãn "⭐⭐⭐ Ba sao · <vùng> · Màn n" (chữ "Ba sao" cho trình đọc màn
        hình), "Chơi tự do · <trò>", "⌨️ Luyện gõ · Bài n"; Tomo đọc câu của việc đổi món kế tiếp và `taskGone` (câu nháp, việc 10)
  - [x] 5.2 `HomeView.vue`, `App.vue` (`playFreeIn`, nối `playTyping`). Test `App.test.ts` mở đúng trò / bài; Hạt ở góc chữ cái
        không mở được việc ngoài chữ cái (`App.vue:404`)
  - [x] 5.3 Xem ảnh chụp khổ điện thoại và máy tính (`apps/game/test-results/`). **2026-12-14:** E2E mới trong
        `progress.spec.ts` (ngày Chơi tự do, ngày Luyện gõ), ảnh `home-mission-free`, `home-mission-typing` (kết quả ở DoD)

## Phần D — Rương ngày (nhánh `feat/loop-chest`)

- [x] 6. Luật rương (design §5.1–§5.3) — **[dev]**, sau việc 4, LL-Q8, LL-Q9, LL-Q15, LL-Q17, LL-Q19, LL-Q20. **Xong
      2026-12-15** (nhánh `feat/loop-chest`, DoD `docs/dod/learning-loop-chest_2026-12-15.md`)
  - [x] 6.1 `rewards.ts`: `DAY_CHEST_HINTS`, khoá, `claimRewards` (phần ngày). Test: đủ / thiếu việc, Hạt không, ngày tương lai
        không, nhận một lần, hai máy cùng nhận → gộp một. **2026-12-15:** `ClaimContext.exists` (LL-Q19), kiểu `TaskCheck`;
        `dayXp` / `weekXp` nhận `exists`, thưởng nhiệm vụ tính cả rương đã nhận (không mất thưởng đã hiện khi bản app khác thấy
        việc chưa xong; test `xp.test.ts`)
  - [x] 6.2 `hints.ts` cộng `claims[*].hints`. Test `hints.test.ts`: kho sau rương, sau gộp hai máy, chặn 0
  - [x] 6.3 `store.ts`: `claimRewards` trong `recordLevelResult` (cùng lần lưu) và sau `receiveSyncedDocs`; `MissionCard` gọi khi
        gắn. Test `store.test.ts`, `storeSync.test.ts` với `memoryDb()`. **2026-12-15:** `withRewards` dùng `taskOpensFor(gói,
        nhóm tuổi)` (`progress/missionTask.ts`, tách từ `missionTaskOpens` của `map.ts`); `claimActiveRewards()` cho thẻ gắn;
        `GoalRing`, `ParentCornerView` truyền `missionTaskOpens` cho `dayXp` / `weekXp`
- [x] 7. Màn mở rương (design §5.4) — **[dev]**, sau việc 6, LL-Q10. **Xong 2026-12-15**
  - [x] 7.1 `components/ChestReveal.vue` + `HomeView.vue`: rương chưa xem của hôm nay, đọc lời, đóng ghi đã xem (`localStorage`
        theo hồ sơ), giảm chuyển động, vùng chạm Mầm. Test `ChestReveal.test.ts`; không gọi `adService`. **2026-12-15:**
        `components/chest.ts` (đã xem, lời tặng quà); câu nháp `chestOpen`, `chestHints`, `chestTitle`, `chestThanks` (việc 10)
  - [x] 7.2 Mầm `big`: 🎁 thay 🎉, chạm đọc lại quà; lời khen cũ gộp vào lời rương. Test `MissionCard.test.ts`
  - [x] 7.3 Xem ảnh chụp khổ điện thoại và máy tính. **2026-12-15:** E2E `progress.spec.ts` "rương ngày" (kết quả ở DoD)

## Phần E — Nhiệm vụ tuần (nhánh `feat/loop-week`)

- [x] 8. Luật tuần (design §6.1–§6.3) — **[dev]**, sau việc 6, LL-Q11…LL-Q14. **Xong 2026-12-16** (nhánh `feat/loop-week`,
      DoD `docs/dod/learning-loop-week_2026-12-16.md`)
  - [x] 8.1 `week.ts`: `weekStart`, `weekDays`. Test mọi thứ trong tuần, qua năm 2026 → 2027, năm nhuận, giờ mùa hè (đặt `TZ`).
        **2026-12-16:** `mondayOf` của `xp.ts` (vòng Hạt Sáng tuần, Thử thách tuần) và kiểm khoá `week:` của `migrate.ts` dùng
        lại `weekStart` (bỏ hai bản tính riêng theo thứ Hai mốc)
  - [x] 8.2 `WEEK_GOAL`, `weekProgress`, phần tuần của `claimRewards` (tuần này + tuần trước). Test đủ / thiếu, ngày tương lai
        không tính, nhận một lần, nhóm tuổi đổi giữa tuần. **2026-12-16:** đặt ở `rewards.ts` cùng `WEEK_CHEST_HINTS`,
        `weekClaimKey` (để `week.ts` chỉ là lịch, không vòng import); `weekProgress` nhận thêm `monday` tuỳ chọn; rương tuần xét
        sau rương ngày trong cùng lần gọi (ngày thứ đủ mục tiêu nhận cả hai rương cùng lần lưu)
- [x] 9. Dải tuần (design §6.4) — **[dev]**, sau việc 8, LL-Q16. 9.1, 9.3 xong 2026-12-16; 9.2 xong 2026-12-17
  - [x] 9.1 `components/WeekStrip.vue` trong `MissionCard.vue` (Chồi / Cây) và hộp quà Mầm; `ChestReveal` cho rương tuần. Test
        `WeekStrip.test.ts` (ô, `aria-label`, đọc), không quảng cáo. **2026-12-16:** dải là một nút (chạm thì Tomo đọc tiến độ,
        cả Chồi / Cây); Mầm tự nghe tiến độ tuần sau lời nhiệm vụ (Yêu cầu 9.2); `ChestReveal` hiện lần lượt rương ngày rồi
        rương tuần chưa mở, danh sách đã xem giữ khoá hôm nay + tuần này (`markChestSeen(…, current)`); câu nháp
        `weekChestOpen`, `weekChestTitle`, `weekProgress*`, `weekDone` (việc 10)
  - [x] 9.2 Khi phase-2 việc 19.1 đã xong (LL-Q12 (a)): danh sách đồ "của tuần" trong `data/decor.json`, `claims[...].decor`,
        `ownedDecor` tính cả đồ tuần. Test gộp không mất đồ. Không thì để việc này mở. **2026-12-16:** 19.1 đã có trên `main`
        nhưng `data/decor.json` chỉ có đồ của vùng (`region` / `boss` / `bonus`), chưa có đồ nào "của tuần"; chọn đồ (số
        lượng, tên, emoji, ô, thứ tự, hết danh sách thì sao) là quyết định của chủ sản phẩm → **LL-Q21** ("Chờ chốt" của
        `requirements.md`); việc này mở tới khi chốt. **2026-12-17 (nhánh `feat/loop-week-decor`, DoD
        `docs/dod/learning-loop-week-decor_2026-12-17.md`):** LL-Q21 chốt (LL-W1…LL-W5); 8 món `week-1…8`, `nextWeekDecor`,
        `ownedDecor` bù đồ khi gộp, `validateDecor` kiểm nguồn `week`, Nhà hiện đồ tuần khoá (`houseLockedWeek`), hộp mở rương
        tuần có hình + tên đồ và "Bày ngay"; `readClaim` chỉ giữ `decor` đúng 1 mã `week-<n>` ở khoá `week:`
  - [x] 9.3 Xem ảnh chụp khổ điện thoại và máy tính. **2026-12-16:** E2E `progress.spec.ts` "Nhiệm vụ tuần" (Chồi: dải 2/4,
        rương ngày rồi rương tuần, "🎁 Đã mở"; Mầm: hộp quà có chấm), ảnh `home-week-*` (kết quả ở DoD)

## Kết thúc

- [ ] 10. Câu đọc và âm thanh (design §9) — **[dev]**, sau việc 5, 7, 9
  - [x] 10.1 `phrases.ts` thêm / sửa câu; test câu có trong danh sách đọc (`speech-mvp.test.ts` hoặc test tương ứng)
        **Xong 2026-12-17** (nhánh `docs/loop-finish`, DoD `docs/dod/learning-loop-finish_2026-12-17.md`): câu của §9 đã có
        từ việc 5, 7, 9 (cả `weekChestDecor`, `houseLockedWeek` của 9.2); thêm `missionGift` "Làm xong hết thì Tomo tặng quà nhé."
        (`MissionCard.vue` đọc sau `missionIntro`, chỉ nhóm có rương ngày; Hạt không nghe, test `MissionCard.test.ts`). Test thêm: lời thẻ nhiệm vụ, "Bày ngay", tên 8 đồ tuần, số Đèn Pin / số ngày ≤ 100
        có trong danh sách đọc. Mọi câu vẫn là bản nháp (kịch bản 12.2 mục 15, 16)
  - [ ] 10.2 `pnpm speech-list`, `cd tools/tts && python generate.py`; nghe duyệt **chờ chủ sản phẩm**; file mới nằm trong
        precache (`apps/game/vite.config.ts`)
- [ ] 11. E2E — **[dev]**, sau việc 10. 11.1, 11.2 xong (nhánh `feat/loop-chest`, `feat/loop-week`, `feat/loop-week-decor`);
      11.3 viết xong 2026-12-18, chờ CI (DoD `docs/dod/learning-loop-sync-e2e_2026-12-18.md`)
  - [x] 11.1 `apps/game/e2e/mission.spec.ts` (mới): đồng hồ giả, đủ 4 việc → rương, kho +1, tải lại không hiện lại; Mầm 3 ngày
        → rương tuần; Chồi thấy dải tuần; Hạt không có rương. **Xong** (rà 2026-12-18): xong việc cuối → rương, kho 3 + 1, tải
        lại không hiện ở `progress.spec.ts` "Rương ngày (learning-loop §5)"; Mầm 2 ngày đã nhận + hôm nay (3/3) → rương tuần ở
        `mission.spec.ts` "Mầm: rương tuần có đồ"; Chồi thấy dải 7 ô ở `progress.spec.ts` "Nhiệm vụ tuần"; Hạt không rương,
        không dải ở `mission.spec.ts` "Hạt (…)"; rương tuần không hiện lại sau tải lại ở `mission.spec.ts` "Chồi: chơi xong việc
        cuối của ngày thứ 4" (DoD `learning-loop-chest_2026-12-15.md`, `learning-loop-week_2026-12-16.md`,
        `learning-loop-week-decor_2026-12-17.md`)
  - [x] 11.2 `offline.spec.ts`: rương khi mất mạng; `ads-off.spec.ts` / `ads.spec.ts`: không quảng cáo ở rương, Cây cũng không.
        **Xong** (rà 2026-12-18): `offline.spec.ts` "Mất mạng: rương ngày và rương tuần"; `ads.spec.ts` "Mầm / Chồi / Cây (app):
        rương ngày, rương tuần, "Bày ngay", dải tuần không có quảng cáo nào" (bản bật quảng cáo, Cây vẫn có banner ở bản đồ)
        Thêm 2026-12-18 (nhánh `test/loop-e2e`, DoD `docs/dod/learning-loop-e2e_2026-12-17.md`): ca chơi thật việc cuối thay
        vì ghi sẵn: `mission.spec.ts` "Chồi làm thật đủ 4 việc", "Mầm ba ngày liền"; `offline.spec.ts`, `ads-off.spec.ts`
        (Mầm / Chồi / Cây bản mặc định), `ads.spec.ts` (Cây app) chơi xong việc cuối → rương, không quảng cáo
  - [ ] 11.3 Đồng bộ hai máy (`E2E_API=1`, `account.spec.ts` hoặc spec mới): mỗi máy nửa nhiệm vụ → sau đồng bộ một rương
        (**[CI]** nếu cần compose). **2026-12-18 (nhánh `test/loop-sync-e2e`):** spec mới `e2e/mission-sync.spec.ts` (hai
        context cùng tài khoản Google giả, cùng hồ sơ Cây; mỗi máy đánh dấu một nửa nhiệm vụ hôm nay khi bị chặn đồng bộ; máy
        chủ, hai máy đều chỉ một khoá `day:<hôm nay>` 1 Đèn Pin, giữ bản nhận sớm; rương hiện một lần mỗi máy), thêm vào job
        `account-e2e` (bước riêng sau khi khởi động lại máy chủ vì giới hạn đăng nhập Google theo IP; `SYNC_PER_10_MIN=120` cho job). Máy dev không có Docker: chỉ kiểm lint / kiểu / bỏ qua khi thiếu
        `E2E_API`; đánh dấu khi job `account-e2e` xanh
- [ ] 12. Tài liệu — cùng PR với phần tương ứng, rà lại ở PR cuối
  - [x] 12.1 `docs/game-design.md` mục 9 (dòng "Ôn tập thông minh" theo lịch thích ứng; thêm "Rương nhiệm vụ", "Nhiệm vụ tuần"),
        mục 12.1 / 12.2 (LL-Q). **Xong 2026-12-17:** mục 9, 12.1 đã đúng code (sửa ở PR từng phần); thêm 12.2 mục 16 (câu đọc
        nháp của vòng lặp học)
  - [x] 12.2 `docs/feature-checklist.md`: dòng "Lưu sao, chuỗi ngày + vé nghỉ, nhiệm vụ hôm nay" (`:78`), "Ôn tập lặp lại ngắt
        quãng" (`:82`), thêm dòng rương / tuần. **Xong 2026-12-17:** tách dòng "Rương nhiệm vụ và nhiệm vụ tuần"; dòng ôn sửa
        máy chủ (gói 1…6) và Góc phụ huynh (`srsSummary` đã dùng)
  - [x] 12.3 `docs/ai/00-overview.md`: `MissionCard` (`:41`), lượt ôn (`:63`), các file mới `rewards.ts`, `week.ts`,
        `ChestReveal.vue`, `WeekStrip.vue`. **Xong 2026-12-17:** các file đã có trong bản đồ; thêm `file:dòng` theo code hiện tại
        (`MissionCard.vue`, `ChestReveal`, `WeekStrip`, `rewards.ts`, `week.ts`, `missionTask.ts`, lượt ôn), "Bày ngay" của
        rương tuần
  - [x] 12.4 `.kiro/specs/review-srs/requirements.md`: ghi ở SR-Q1 "thay bởi learning-loop LL-Q1" (không sửa nội dung đã chốt).
        **2026-12-14** (cùng PR việc 2–3). Phần SRS của 12.1 (dòng "Ôn tập thông minh"), 12.2 (dòng `:82`), 12.3 (lượt ôn) cũng
        đã sửa ở PR này
  - [x] 12.5 `docs/ads.md`: rương / tuần không có quảng cáo (LL-Q10); `docs/deploy.md` (việc 1.7). **Xong** (rà 2026-12-18):
        `docs/ads.md` đoạn "Rương nhiệm vụ, nhiệm vụ tuần, đồ của tuần" (LL-Q10, LL-W5); `docs/deploy.md` mục gói tiến độ đổi
        `schema` có "Gói 5" (việc 1.7) và "Đồ của tuần" (luật gộp `claims`)
- [x] 13. DoD — skill `dod-report` cho mỗi phần khi xong: `docs/dod/learning-loop-schema5_<ngày>.md`,
      `learning-loop-srs_<ngày>.md`, `learning-loop-missions_<ngày>.md`, `learning-loop-chest_<ngày>.md`,
      `learning-loop-week_<ngày>.md`; đánh dấu `- [x]` trong file này; mở PR vào `main` khi người dùng bảo. **Xong** (rà
      2026-12-18): đủ DoD của năm phần (`learning-loop-schema5_2026-12-14.md`, `-srs_2026-12-14.md`, `-missions_2026-12-14.md`,
      `-chest_2026-12-15.md`, `-week_2026-12-16.md`), thêm `-week-decor_2026-12-17.md` (9.2), `-finish_2026-12-17.md` (10.1,
      12.1–12.3), `-sync-e2e_2026-12-18.md` (11.3). Còn mở: 10.2 (âm thanh, **chờ chủ sản phẩm** nghe duyệt), 11.3 (chờ job
      `account-e2e` của CI)
