# Nhà của Tomo — nhân đôi đồ (phase-2 việc 19.3)

Ngày 2026-12-15. Feature. Spec `phase-2` design §7.3 (chỗ `doubleDecor` / `region-reward`), D-1, CC-15; việc 19.3 trong
`.kiro/specs/phase-2/tasks.md`. Nhánh `feat/tomo-house-double`, một commit trên `origin/main` `6770db0` (đã có 19.2 PR #92, gói 6 và
`engagement`).

## Đã làm

1. **Cộng thưởng (`apps/game/src/ads/rewards.ts`).** `grant(kind, grantId, target?)` có nhánh `doubleDecor`: `target` là mã
   vùng, thiếu thì ném lỗi (lượt không bị tính). Bộ cộng mặc định gọi `grantActiveRegionBonus` (`progress/store.ts`): ghi đồ
   `bonus` của vùng vào `decor.bonus`, lưu ngay. Chưa có hồ sơ hoặc vùng không có đồ thưởng thì ném lỗi, để không tính lượt
   khi không ghi được gì. `grantActiveBonusDecor` thành `async` (nơi gọi cũ dùng `void`).
2. **`adService`.** Mã vùng đi theo `matchId` của lời mời tới `deps.grant(kind, grantId, matchId)`. Luật không đổi:
   `REWARD_SCREEN.doubleDecor = 'region-reward'`, chỉ Chồi / Cây, không khi mất mạng, trần chung 10 lượt/ngày; người đã mua
   nhận ngay (`claimFree`, cả khi offline).
3. **Lời mời (`components/RewardOffer.vue`).** `kind` nhận mọi `RewardKind`, thêm `doubleDecor` với nút "+1 🎁". Có 3 câu
   mới `phrases.adOfferDecor` / `adOfferDecorFree` / `adRewardDecor`, bản nháp.
4. **Màn nhận đồ (`views/DecorRewardView.vue`).** Prop `bonusOffer` nhận đồ thưởng còn thiếu. Tomo đọc xong lời nhận đồ mới
   mời, giống lời mời Đèn Pin ở `ResultPanel`. Đồ mời được chụp lại lúc mở màn. Nhận được thì báo `doubled` và đọc lời báo
   kèm tên đồ. "Thôi" thì ẩn lời mời. Mỗi lần mở màn mời tối đa một lần.
5. **`App.vue`.** `decorBonusOffer` lấy đồ `bonus` chưa có của vùng **vừa xong**, tức là có đồ `region` đang hiện.
   - Trẻ nhỏ nhận rỗng: Mầm đã nhận luôn theo D-1, không nhận hai lần.
   - Khi nhận `doubled`, đồ được thêm vào màn.
6. **Tài liệu.**
   - `docs/ads.md` mục 4: đoạn nhân đôi.
   - `docs/game-design.md` 12.2: mục 14 P2-D2, chờ chốt.
   - `docs/feature-checklist.md`, `docs/ai/00-overview.md`.
   - Spec: design §7.3 ghi phần đã làm; tasks 19.3 đã đánh `[x]`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | `rewards.ts` cộng `decor.bonus` (`rewards.test.ts`); người đã mua nhận ngay (`adService.test.ts` ca nhân đôi; `DecorRewardView.test.ts` "Nhận ngay"); luồng thật RewardOffer → adService → rewards → gói → màn (`App.test.ts` "Chồi nhân đôi") |
| 2 | Test xanh | Đạt | game 150 file / 1548 test, content 955 test xanh (sau khi rebase lên `origin/main` `6770db0`). content-sources 183/184: `decompress.test.ts` (bzip2) đỏ do môi trường, như mọi lần, file không bị đổi. Sau khi merge `origin/main` `ac03061` (2026-12-16): 17 file / 362 test của `src/progress`, `App.test.ts`, `TomoHouseView`, `DecorRewardView`, `src/ads` xanh; typecheck, lint xanh |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%." (gồm cả 19.2) |
| 2b | Lint, typecheck | Đạt | `pnpm lint`, `pnpm -r typecheck` sạch; `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Đạt | Không thêm file tĩnh. Khi mất mạng, lời mời xem quảng cáo bị ẩn (`decide` → `offline`); người đã mua vẫn nhận được (test `adService` ca nhân đôi). Không chạy E2E offline (19.5) |
| 4 | Song ngữ, giọng đọc | Đạt | Lời mời, lời báo và tên đồ đọc bằng `viSegment`; 3 câu ở `phrases` (được `speech-list` gom). Chưa chạy `tools/tts`: dùng giọng của máy |
| 5 | Nhóm tuổi | Đạt | Mầm không được mời: `App.test` `offerIds` = `[]` và `adService.test` (`rewardOffer`/`claimFree` cho Mầm). Hạt không có Nhà (19.2). Chồi / Cây được mời (`App.test`) |
| 6 | Nội dung bài học | Không đổi | Không đổi dữ liệu bài / đồ |
| 7 | Quảng cáo, mua bán | Đạt | `pnpm ads:check`: "Đạt: 70 file trong apps/game/dist không có mã quảng cáo." Luật tuổi / mạng / trần không đổi, nhân đôi tính vào trần chung (test) |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Mã vùng chỉ đi tới bộ cộng trên máy, không tới nhà cung cấp; log mới chỉ là câu lỗi, không có dữ liệu cá nhân |
| 9 | Cấu hình, build | Đạt | `pnpm --filter @study/game build` xanh (precache 502 mục); không thêm biến |
| 10 | Chạy thật, E2E | Chưa đạt | Chưa có E2E nhân đôi (để việc 19.5 `house.spec.ts`, cần bản `ADS_PROVIDER=fake`); chưa chụp ảnh khổ điện thoại / máy tính |
| 11 | Tài liệu | Đạt | Xem "Đã làm" mục 6 |
| 12 | Self review | Đạt | Tự sửa 2 chỗ: comment quá dài trong `rewards.ts`; câu hỏi (e) của P2-D2 (bản tắt quảng cáo không ai có đồ thưởng) |
| 13 | Review + phản biện | Đạt | Một vòng (bảng dưới). Finding High đã sửa |
| 14 | Bảo mật | Đạt | Reviewer bảo mật riêng: 0 Critical / High, 2 Low |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff` (19.3 trên `23fe00d`): đúng sai + test + thiết kế + offline | 0 | 1 | 1 | 3 | 0 |
| 1 | bảo mật | 0 | 0 | 0 | 2 | 0 |

- **High (đã sửa): màn nhận đồ nhận được mà không hiện đồ.**
  - Ghi đồ làm `activeDoc` đổi ngay, nên `bonusOffer` của `App.vue` thành rỗng trước khi lời mời báo `granted`. Màn báo
    `doubled` với `[]`.
  - Không chạy 3 phản biện. Lỗi được xác nhận bằng test tái hiện: `DecorRewardView.test.ts` đổi prop trong lúc xem, và
    `App.test.ts` đi qua bộ cộng thật.
  - Sửa: chụp lại đồ mời lúc mở màn.
- **Medium (đã sửa):** test App trước đó tự giả lập `doubled`, nay đi qua `rewards.grant` thật.
- **Low (đã sửa): lượt được tính dù không ghi gì** (chưa có hồ sơ / vùng lạ). Nay `grantActiveRegionBonus` ném lỗi.
- **Low (giữ nguyên):**
  - `matchId` đổi trong lúc xem: không còn sau khi chụp lại.
  - `kind` của `RewardOffer` mở rộng.
  - Bấm đúp "Nhận ngay": nút đã khoá khi `busy`.
- Chỉ chạy 2 reviewer gộp chiều (đúng sai / test / thiết kế / offline, và bảo mật), không tách mỗi chiều một reviewer như
  mục 4.2.

## Còn lại

- E2E nhân đôi và ảnh chụp: việc 19.5.
- Chờ chủ sản phẩm chốt P2-D2 (`docs/game-design.md` 12.2):
  - (a) lời 3 câu;
  - (b) chỉ mời một lần ngay sau khi xong vùng;
  - (c) không có trần riêng;
  - (d) Mầm không được mời;
  - (e) bản không có quảng cáo có thưởng (mặc định, web, iOS): Chồi / Cây không có đồ thưởng.
- Thử trên máy Android thật với mã thử (task 7.4 của `mvp-ads`).
