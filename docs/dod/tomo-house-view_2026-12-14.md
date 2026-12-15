# Nhà của Tomo — màn Nhà và màn nhận đồ cuối vùng (phase-2 việc 19.2)

Ngày 2026-12-14. Feature. Spec `phase-2` design §7.2 (dữ liệu §7.1 của việc 19.1), P2-Q24…P2-Q27, D-1; việc 19.2 trong
`.kiro/specs/phase-2/tasks.md`. Nhánh `feat/tomo-house-view` từ `origin/feat/tomo-house-data` (PR #86, việc 19.1, chưa vào
`main`). Chưa commit: mọi thay đổi còn trong cây làm việc.

## Đã làm

1. **Màn `house` (`apps/game/src/views/TomoHouseView.vue`).** Mở bằng nút `open-house` trên trang chủ (ẩn với Hạt, P2-Q24;
   Mầm nghe "Nhà của Tomo" rồi mới mở). Phòng là lưới 7 ô của `decor.json` (trần / tường trái / cửa sổ / tường phải / kệ /
   bàn / sàn). Chạm ô: Tomo đọc tên ô (ô chưa có đồ nào thì thêm lời nhắc), dải đồ hợp ô hiện ra. Đồ đã có đứng đầu, chạm
   thì bày (`placeActiveDecor`) và Tomo đọc tên đồ; "Cất đi" cất đồ. Đồ chưa có thì mờ và có khoá; chạm thì Tomo đọc "Xong
   vùng / Thắng màn trùm của vùng / Quà thêm của vùng" + tên vùng + câu đuôi. Chỉ hiện đồ của vùng người chơi thấy, và đồ đã
   có. Ô, đồ và nút quay lại theo `--touch` (Mầm 80 px). Mầm chỉ thấy hình và nghe giọng, không có chữ tên. Không có quảng
   cáo (nền `home`). Back và "Quay lại" về trang chủ.
2. **Màn nhận đồ `decorReward` (`views/DecorRewardView.vue`).** `App.vue` so `ownedDecor` trước và sau khi ghi lượt
   (`freshDecor`), không dùng `regionState`. Khi có đồ mới:
   - bảng kết quả hiện "Nhận đồ mới" thay cho "Màn tiếp";
   - rời bảng (Về đảo / Back) cũng đi qua màn này.

   Mầm nhận luôn đồ thưởng của vùng vừa xong (D-1, `regionBonusDue` + `grantActiveBonusDecor`, lưu ngay). Màn đọc lời nhận
   đồ và tên đồ. "Bày ngay" mở Nhà ở ô của đồ. Vùng có `<vùng>-l7` chơi được mà chưa thắng thì Tomo mời màn trùm, có nút
   Màn Trùm. "Để sau" và Back về đảo, cuộn tới màn vừa chơi. Hộp nhắc Safari đang chờ thì hiện lúc này, không che màn nhận
   đồ. Nền quảng cáo là `region-reward`; khuôn có chỗ đánh dấu cho lời mời nhân đôi của việc 19.3.
3. **Hạt:** `openHouse` từ chối. `freshDecor` trả rỗng nên không có màn nhận đồ. Watcher `NOT_FOR_HAT` đưa hồ sơ vừa thành
   Hạt từ `typing` / `house` / `decorReward` về trang chủ.
4. **Đề xuất (chờ chốt):** Mầm đã xong vùng trước khi có Nhà thì nhận bù đồ thưởng khi mở Nhà. Hằng `RETRO_LITTLE_BONUS`
   trong `App.vue` (đặt `false` nếu chủ sản phẩm không đồng ý).
5. **Nội dung:**
   - `regionBonusDue` (`progress/decor.ts`);
   - `playerEmoji` lấy emoji đồ của vùng không `draft`; `pnpm twemoji` tải 13 SVG (có `1faad.svg` 🪭 ở bản ghim 17.0.3);
   - `collectSpeech` / `pnpm speech-list` gom tên 7 ô và 45 đồ;
   - 14 câu mới `phrases.house*` / `decorReward*` (bản nháp).
6. **Store:** `placeActiveDecor` (dấu sửa của máy cho cả phòng) và `grantActiveBonusDecor` (lưu ngay). `backButton.ts` thêm
   `house` → trang chủ và `decorReward` → nút của màn.
7. **Tài liệu:**
   - `tasks.md` 19.2 `[x]`;
   - `docs/ai/00-overview.md`: hai dòng màn mới và `regionBonusDue`;
   - `docs/feature-checklist.md`;
   - `docs/content-authoring.md` 9f;
   - `docs/game-design.md` 12.2: thêm P2-D1.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Việc 19.2 có đủ: màn Nhà, nút trang chủ ẩn với Hạt, màn nhận đồ cuối vùng, vùng chạm theo tuổi. Test: `TomoHouseView.test.ts` (6 ca, có ca kiểm `min-height` / `min-width: var(--touch)` của ô và đồ), `DecorRewardView.test.ts` (3), `App.test.ts` mô tả "Nhà của Tomo" (7 ca: Chồi / Mầm / màn trùm / Safari / đề xuất bù / Hạt), `HomeView.test.ts`, `backButton.test.ts`, `store.test.ts`, `decor.test.ts`, `emoji.test.ts`, `validate-decor.test.ts` |
| 2 | Test xanh | Đạt | Docker (`verify.sh house hse`, `--maxWorkers=1`): content `870 passed`; game `143 files, 1467 passed`; content-sources `183 passed, 1 failed`. Ca đỏ là `decompress.test.ts` bzip2: ảnh Docker thiếu `bzip2`, lỗi môi trường có từ trước. Không thêm `skip` / `todo` |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%" (gồm cả file của 19.1 vì nhánh chồng lên #86) |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch; `pnpm -r typecheck`: 5 gói Done; `pnpm format:check`: "All matched files use Prettier code style!" |
| 3 | Chơi không cần mạng | Đạt | Màn mới là code + JSON trong bản build. 13 SVG mới ở `public/emoji/` được precache: `pnpm --filter @study/game build` ra "precache 501 entries", có `dist/emoji/1faad.svg`. Chưa có E2E offline cho Nhà (việc 19.5) |
| 4 | Song ngữ, giọng đọc | Đạt | Mọi lời của Tomo đọc bằng `viSegment`, gồm tên ô, tên đồ, tên vùng và 14 câu mới. Các câu này vào `pnpm speech-list` (test `validate-decor.test.ts` kiểm tên ô và tên đồ; `phrases` luôn được gom). Chưa chạy `tools/tts`: máy dùng giọng của máy tới khi tạo âm thanh |
| 5 | Nhóm tuổi | Đạt | Hạt không có Nhà và không có màn nhận đồ (test App + HomeView). Mầm: chỉ hình + giọng, nghe tên nút rồi mới đi, nhận đồ thưởng luôn (test). Chồi / Cây: có chữ tên, đồ thưởng để dành cho 19.3. Vùng chạm theo `--touch` (Mầm 80 / Chồi 64 / Cây 48; `tokens.test.ts` + ca CSS) |
| 6 | Nội dung bài học | Không đổi | Không đổi bài học. `decor.json` không đổi. Twemoji CC-BY đã có ghi công |
| 7 | Quảng cáo, mua bán | Đạt | Nhà dùng nền `home`, nơi bộ luật không có vị trí nào. Màn nhận đồ dùng `region-reward`: chỉ có `rewarded` cho Chồi / Cây trên app, và chưa có lời mời nào (19.3). `pnpm ads:check`: "Đạt: 70 file … không có mã quảng cáo". Không đụng `billing/` |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Chỉ ghi mã đồ, lúc nhận và mã máy vào gói tiến độ sẵn có. Không gọi mạng mới, không `console`. Chữ hiện ra đều từ dữ liệu đóng gói, không có `v-html` |
| 9 | Cấu hình, build | Đạt | Không có biến mới. `pnpm --filter @study/game build` xanh (PWA) |
| 10 | Chạy thật, E2E | Chưa đạt | Chưa có E2E `house.spec.ts` và ảnh chụp điện thoại / máy tính: là việc 19.5 |
| 11 | Tài liệu | Đạt | `tasks.md`, `docs/ai/00-overview.md`, `docs/feature-checklist.md`, `docs/content-authoring.md` 9f, `docs/game-design.md` 12.2 (P2-D1) |
| 12 | Self review | Đạt | Tự sửa 3 chỗ: kiểu `placed` (`computed<Record<…>>`), khai báo state của Nhà đưa lên trước `nextStep`, test Mầm "bấm lại khi đang đọc" (dùng lời đọc treo như `TypingHomeView.test.ts`) |
| 13 | Review + phản biện | Đạt | 1 vòng (xem mục Review): 0 Critical, 0 High; Medium đã sửa |
| 14 | Bảo mật | Đạt | Reviewer riêng: 0 Critical, 0 High, 0 Medium, 1 Low có từ trước (mục Còn lại). 13 SVG không có script / liên kết ngoài |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff origin/feat/tomo-house-data` + file mới (đúng sai / thiết kế / test: 1 reviewer; bảo mật: 1 reviewer) | 0 | 0 | 2 | 8 | — (không có Critical / High) |

- **Medium đã sửa:**
  1. Hộp nhắc Safari che màn nhận đồ, hoặc bị dời sang một lượt sau. Nay chờ tới khi rời màn nhận đồ (`showSafariIfDue`,
     `leaveDecorReward`), có test.
  2. Đề xuất bù đồ thưởng đã ghi vào gói mà không có công tắc. Nay đặt sau hằng `RETRO_LITTLE_BONUS`, ghi rõ là đề xuất và
     không thu lại được sau khi đồng bộ.
- **Low đã sửa:** nút quay lại của Nhà theo `--touch`; Mầm không thấy chữ tên ở màn nhận đồ; test Hạt nay kiểm trò đã mở và
  đã ghi màn.
- **Low ghi lại, không sửa:** xem mục "Còn lại".

## Còn lại

1. **Cần chủ sản phẩm quyết:** `docs/game-design.md` 12.2, mục P2-D1 (a)–(g). Có thêm danh sách ô / đồ của 19.1.
2. **Rời bảng kết quả qua màn mua / Tài khoản thì bỏ qua màn nhận đồ.** Đồ vẫn có, Mầm vẫn đã nhận đồ thưởng, chỉ không thấy
   màn chúc mừng và lời mời màn trùm. Bé rời màn trong lúc đang ghi cũng vậy. Mức Low.
3. **Bản xem trước hiện đồ của vùng `draft`** (`playableRegions`), nhưng emoji của các đồ đó chưa đóng gói. `EmojiIcon` khi
   đó dùng emoji của máy. Chỉ ảnh hưởng bản xem trước. Mức Low.
4. **`decor.bonus` nhận mọi khoá có giá trị ngày** (`migrate.ts` `readDecor`). Gói giả có thể làm gói phình ra. Không hiện
   ra màn và không khai thác được. Lỗi này có từ 19.1. Mức Low.
5. **Việc sau:**
   - 19.3: lời mời nhân đôi ở chỗ đánh dấu trong `DecorRewardView.vue`;
   - 19.5: E2E `house.spec.ts` và `offline.spec.ts`, ảnh chụp;
   - chạy `tools/tts` cho 14 câu mới, tên ô và tên đồ;
   - nối cảnh kết đảo (15.3) với màn nhận đồ của màn trùm vùng 5: chưa quyết thứ tự hai màn.
