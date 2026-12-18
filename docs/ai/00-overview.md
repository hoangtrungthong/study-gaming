# study-gaming: Tổng quan code

> Viết ngày 2026-11-17, trước commit đầu tiên. Đây là bản đồ để đọc nhanh, không phải spec: kiểm lại code trước khi dựa
> vào chi tiết quan trọng. Lệch với code thì sửa mục đó cùng commit với code.

## 1. Cấu trúc

pnpm workspace (`pnpm-workspace.yaml`), Node 22, TypeScript 6 strict (`tsconfig.base.json`).

| Thư mục | Vai trò | Ghi chú |
|---|---|---|
| `apps/game/` | Game: Vue 3 + Phaser 4 + Vite 8, PWA (`vite-plugin-pwa`) | App Android bằng Capacitor 8 (`capacitor.config.ts`, `android/`, `src/native/`; [../mobile-app.md](../mobile-app.md)); iOS giai đoạn 2 |
| `packages/content/` | `@study/content`: kiểu dữ liệu, bộ bài, chấm đáp án, danh sách câu đọc, luật tiến độ | Game / Vitest đọc thẳng nguồn TS (điều kiện `source` của `exports`); máy chủ (Node) đọc `dist/` sau `pnpm --filter @study/content build`. Import tương đối phải có đuôi `.js` |
| `tools/tts/` | Python: tạo sẵn file âm thanh, ghi `apps/game/public/audio/manifest.json` | Chạy trên máy nhóm, không chạy lúc chơi |
| `tools/content-sources/` | `@study/content-sources` (Node 22 + tsx): tải nguồn mở, gắn cấp CEFR / JLPT, dựng vùng draft theo tầng và xoay trò mới vào vùng draft (`build-tiers`, `src/buildTiers.ts`, P2-Q23), đối chiếu nội dung → `docs/content-review/`, bảng duyệt vùng draft (`review-sheet [--regions]`), phát hành lô vùng đã duyệt (`release`, `src/release.ts`: ghi `packages/content/data/regions/*`, `released-level-ids.json`), lọc câu đố cờ vua từ kho Lichess (`lichess-puzzles`, `src/board/lichess.ts`: ghi `data/board/chess/puzzles.json`, `credits.json`), xuất và ký gói nội dung tải về (`pack`, `pack-voice`, `pack-keygen`, `pack-sign`, `catalog-sign`, `src/pack.ts`, `src/packCli.ts`, `src/packSign.ts`: ghi `dist-packs/`, `data/packs.json`) | Chạy tay trên máy nhóm, không chạy lúc chơi, không chạy trong CI; nguồn tải về ở `.cache/` (không commit) |
| `docs/` | Kịch bản, tài liệu, báo cáo DoD | |
| `apps/server/` | `@study/server`: NestJS 12 + Drizzle + PostgreSQL 17 — tài khoản (Google, Apple — `auth/apple.verifier.ts` kiểm JWT bằng `node:crypto`, email OTP), phiên, đồng bộ tiến độ, xoá tài khoản, CLI quản trị | Có (spec mvp-accounts). Chạy bằng compose (`docker compose up -d db mailpit server`) |
| `apps/server/src/billing/` | Gói bỏ quảng cáo (spec mvp-purchases): bảng `orders`, `bank_transactions`, `webhook_events`, `store_purchases`, `entitlement_grants` (`db/schema.ts`, `migrations/0001_billing.sql`); `EntitlementService` (nơi duy nhất cấp / thu hồi quyền), `OrderService` (giá, mã đơn, VietQR, hết hạn), `PaymentRecorder` + `SepayDriver` (webhook), `GooglePlayService` (verify / claim / Voided Purchases), `AppStoreService` + `app-store.client.ts` (App Store: giao dịch ký StoreKit 2, thông báo V2 `REFUND` / `REVOKE`, chứng chỉ gốc ở `apps/server/certs/apple/`, migration `0003_app_store`), `AdminBillingService` (duyệt, từ chối, gán, hoàn tiền, cấp tay, chuyển quyền, doanh thu, nhật ký), lệnh định kỳ ở `billing-maintenance.service.ts` | Endpoint: `GET /billing/offer`, `POST /billing/orders`, `GET /billing/orders/:code`, `POST …/cancel`, `POST /billing/webhooks/:provider`, `POST /billing/google/verify`, `/claim`, `POST /billing/apple/verify`, `/apple/notifications`, `GET /me/entitlements`, `/admin/*` (AdminGuard). Cấu hình ở `billing/config.ts`, thiếu biến thì phần đó tắt |
| `apps/admin/` | `@study/admin`: trang quản trị Vue 3 + Vite (không PWA), base `/admin/`; màn Đơn, Giao dịch chưa khớp, Người dùng, Doanh thu, Nhật ký | Build vào image web (`docker/web/Dockerfile`), Caddy phục vụ `/admin/*`; dev / E2E: proxy `/api` đặt Origin = `VITE_APP_ORIGIN` |
| `docker/`, `docker-compose*.yml` | Dev: `db`, `mailpit`, `server`, `game`; chạy thật: Caddy + server + db + backup | `docs/deploy.md` |

## 2. Luồng màn hình

`apps/game/src/App.vue` giữ biến `screen` (không dùng router). Mở app: chưa có hồ sơ → tạo hồ sơ; ≥ 2 hồ sơ mà chưa chọn →
chọn hồ sơ; chưa xem → cảnh mở đầu; rồi `home` → `island` (bản đồ) → `game`, và `settings`, `account` (mở từ mọi nơi bằng
`openAccount({ reason })`, xong quay lại màn đã gọi). Đổi màn thì focus về tiêu đề
màn mới (`App.vue`, `watch`), kể cả màn trò tải lazy.

Hồ sơ Hạt (spec `alphabet`): `hatCorner` (`App.vue:121`) bật khi nhóm là `hat` và file chữ cái hiện (`alphabetHost`,
`packages/content/src/regions.ts:169`: đã duyệt, hoặc bản xem trước). Khi bật, một watcher (`App.vue:133-140`) đổi mọi
lệnh gán `home` / `island` thành màn `abc` (góc chữ cái), hồ sơ khác ở `abc` thì về `home`; `playLevel` (`App.vue:344`) bỏ mã màn
không phải trò chữ cái; Cài đặt của Hạt mở qua cổng phụ huynh (`openSettings`, `App.vue:144`). "Màn tiếp" của màn chữ cái
là `nextAlphabetLevel` (`App.vue:216-225`). File còn `draft` (bản thường) thì `hatCorner` tắt, Hạt dùng trang chủ và bản đồ thường.

| Màn | File | Việc chính |
|---|---|---|
| Hồ sơ | `src/views/ProfilePickerView.vue`, `ProfileFormView.vue` | Chọn / tạo / sửa hồ sơ (tối đa 4); nhóm tuổi, hình đại diện (`components/avatars.ts`), biệt danh chỉ trên máy; rời hồ sơ Hạt / Mầm sang Chồi / Cây qua cổng phụ huynh (`switchNeedsGate`, P2-Q33) |
| Góc phụ huynh | `src/views/ParentCornerView.vue` | Màn `'parent'` (phase-2 §8): báo cáo `parentReport`, chọn giới hạn giờ (`settings.playLimit` / `playExtra`), Tài khoản, Bỏ quảng cáo, Nội dung mới (`packs/PacksCard.vue`: gói đã cài, nút tải có cỡ); mở từ lớp sau cổng của Cài đặt, không quảng cáo |
| Gói nội dung tải về | `src/packs/` (`installer.ts`, `manager.ts`, `PacksCard.vue`), `packages/content/src/packs/`, `packages/content/src/contentOverlay.ts` | Spec engagement §8: `bootPacks` (trong `bootstrap.ts`, trước khi nạp tiến độ) gộp gói đã cài từ Cache Storage (`tomo-packs-v1`) bằng `installPacks` → `setContentOverlay` (getter `deckOf`, `regionsOfSubject`, `allRegions`, `effectiveReleasedLevelIds` đọc lớp phủ này; code mới phải dùng getter, không import thẳng `decks` / `regions` khi cần nội dung có gói); trạng thái `localStorage` `tomo.packs.v1`, cờ quay lui `tomo.packs.booting` (xoá khi màn đầu tiên hiện, `onFirstScreenShown` trong `App.vue`); trang chủ và góc chữ cái gọi `onHomeShown` (kiểm danh mục mỗi ngày, Wi-Fi thì tải) và đọc `newContentSegments`; gói bị từ chối nhớ trong `rejected`; âm thanh gói ở `tomo-audio-v1`, đường `packs/…` phát bằng URL `blob:` (`audio/clipSource.ts`); khoá tin ở `packs/keys.ts` (đang rỗng = không nhận gói) |
| Cảnh mở đầu | `src/views/IntroView.vue` | 4 khung, Tomo đọc, "Bỏ qua"; ghi `introSeen` |
| Cảnh kết đảo | `src/views/IslandEndView.vue` | Màn `islandEnd` (phase-2 P2-Q20, design §5.4): 4 khung "Bóng Quên làm bạn", Tomo đọc 7 câu `phrases.islandEnd*` (phụ đề ghi tên người nói), "Bỏ qua" / "Về đảo" / Back về đảo đó; không ghi gì vào gói. `App.vue` (`complete`) tính `islandEndDue(levelId, gói trước khi ghi)` (`packages/content/src/progress/islandEnd.ts`: thắng lần đầu `<vùng 5>-l7`, `ISLAND_END_REGION`) vào `islandEndPending`; rời màn trò bằng mọi đường ("Về đảo" → `exitGame`, "Màn tiếp", Back, đóng màn Tài khoản / màn mua mở từ màn trò) thì `playPendingIslandEnd` mở cảnh thay cho màn định sang ("Màn tiếp" không vào màn sau, không quảng cáo toàn màn hình trước cảnh), "Chơi lại" giữ cảnh chờ; lượt có đồ mới (đồ màn trùm) thì "Nhận đồ mới" / "Về đảo" vào cảnh trước (`openDecorReward` gọi `playPendingIslandEnd`), xong cảnh mới sang màn nhận đồ; xong cảnh (`closeIslandEnd`) về đảo rồi mới hiện hộp nhắc Safari đang chờ |
| Trang chủ (3 đảo) | `src/views/HomeView.vue` | Tổng sao mỗi đảo (Mầm cộng màn chữ cái khi chúng hiện, `mapAlphabetLevelIds`, AB-Q9), chip hồ sơ, `components/MissionCard.vue` (nhiệm vụ hôm nay: việc màn, việc đổi món Ba sao / Chơi tự do / Luyện gõ phát `playLevel` / `playFree` / `playTyping`, việc có màn đã gỡ hiện mờ "Đã đổi bài" và tính xong qua `missionComplete` với `missionTaskOpens` của `progress/map.ts:108` (bọc `taskOpensFor` ở `progress/missionTask.ts:21`: đích còn trong nội dung, trò có ở bản này, Hạt không gõ; thẻ, rương và thưởng Hạt Sáng dùng chung, LL-Q19); Cây hết Đèn Năng Lượng thì "Chơi" mở việc không bị chặn trước (`next` + `blockedNow`, `MissionCard.vue:84-90`, LL-Q20); Tomo đọc thẻ bằng `readSegments` (`MissionCard.vue:205`, câu hứa quà `missionGift` chỉ khi `DAY_CHEST_HINTS` của nhóm > 0; Mầm, và Hạt ở trang chủ thường, tự đọc lúc mở trang chủ qua `opening()`, `:230`); xong hết thì `claimActiveRewards` nhận rương ngày lúc thẻ gắn (`MissionCard.vue:258`, `progress/store.ts:934`), `components/ChestReveal.vue` (gắn ở `HomeView.vue:277`) mở rương chưa xem trên máy này (`components/chest.ts`, `localStorage` `tomo.chest.seen.v1`), Mầm `big` thấy hộp quà 🎁 chạm để nghe lại; rương tuần hiện sau rương ngày (có đồ của tuần thì hiện hình + tên đồ, "Bày ngay" phát `place` → `HomeView` mở Nhà ở ô của đồ, LL-W5); `components/WeekStrip.vue` (gắn ở `MissionCard.vue:283` cho Mầm, `:321` cho Chồi / Cây; tiến độ nhiệm vụ tuần `weekProgress`: Chồi / Cây dải 7 ô dưới tiêu đề thẻ, Mầm hộp quà có chấm cạnh nút Chơi lớn, chạm thì Tomo đọc `weekSegments` của `chest.ts:72`; Hạt không có); `App.vue` mở Chơi tự do của đảo ghi trong việc bằng `playFreeIn`, `App.vue:576`), `components/StreakBadge.vue` (chuỗi ngày, vé nghỉ), `components/GoalRing.vue` (vòng Hạt Sáng hôm nay / mục tiêu `goalOf`; Hạt chỉ vòng, Mầm thêm số, Chồi / Cây thêm tổng tuần, `goalView`; đạt mục tiêu thì `opening()` chúc một lần mỗi hồ sơ mỗi ngày trong lần mở app; cũng ở `AlphabetHomeView`). Chồi / Cây thêm `components/WordOfDay.vue` (Từ của ngày, `wordOfDay` theo băm hồ sơ + ngày, đảo `lastSubject`) và `components/ThemeWeekCard.vue` (Thử thách tuần, `themeWeek`: chủ đề đổi mỗi thứ Hai trong các chủ đề đã gặp ≥ 10 từ, lượt mã `theme-<thứ Hai>` chơi như Chơi tự do qua `App.playTheme`). Chơi tự do giữ 12 từ lâu chưa gặp nhất (`freshFreePlay`, trừ Dọn Kho / Thư Viện Bay). Mục tiêu chọn ở `SettingsView` (Chồi / Cây) và `ParentCornerView` (kèm bật Đèn Năng Lượng cho Cây). Nhóm Mầm có bố cục riêng (`.home-mam`, ui-redesign UI-7): Tomo + `MissionCard` `big` (một nút "Chơi" lớn), ba đảo chỉ hình và sao, không chuỗi ngày (UI-9) |
| Góc chữ cái (Hạt) | `src/views/AlphabetHomeView.vue` | Màn `abc`: Tomo, nút "Chơi" mở `nextAlphabetLevel` (xong hết thì chơi lại ngẫu nhiên một màn đã xong, AB-Q6), dải 26 chữ (chữ đã học sáng, chạm thì đọc `letterSegments`), bánh răng, đổi hồ sơ |
| Góc Luyện Gõ (Mầm trở lên) | `src/views/TypingHomeView.vue` | Màn `typing` (phase-2 design §2.1), mở bằng nút `open-typing` của trang chủ (ẩn với Hạt): Tomo, "Chơi" vào `nextTypingLesson` (xong hết thì bài tổng hợp 18), dải 18 bài theo `typingStates` (xong có sao, bài kế tiếp mở, bài sau khoá); bài chơi trên màn `game` (`playTyping`, `App.vue`), "Màn tiếp" là `typingLessonAfter`, rời bài / Back về `typing`; quảng cáo nền `island-map` (A-5) |
| Nhà của Tomo (Mầm trở lên) | `src/views/TomoHouseView.vue` | Màn `house` (phase-2 design §7.2), mở bằng nút `open-house` của trang chủ (ẩn với Hạt, P2-Q24) hoặc "Bày ngay": 7 ô của `decor.json` (lưới trần / tường / kệ / bàn / sàn), chạm ô → dải đồ hợp ô (đồ của vùng người chơi thấy; đồ chưa có mờ có khoá, tên đọc "…, chưa có" (không `aria-disabled`, vẫn chạm được), chạm thì Tomo nói cách nhận (`lockedSegments`): "Xong vùng" / "Thắng màn trùm của vùng" + tên vùng + "để nhận món này nhé", đồ "của tuần" luôn hiện, chưa có thì Tomo đọc `houseLockedWeek` (learning-loop LL-W3), đồ thưởng với Chồi / Cây chỉ là "Quà thêm của vùng" + tên vùng; kho tiến độ chưa nạp xong thì phòng chỉ có khung, `aria-busy`, không đọc "trống"), chạm đồ đã có thì bày (`placeActiveDecor`, `progress/store.ts`), "Cất đi"; ô và đồ tối thiểu `--touch`; Mầm chỉ hình + giọng; không quảng cáo (nền `home`); Back về trang chủ. Mầm mở Nhà thì nhận bù đồ thưởng của vùng đã xong (**đề xuất**, `openHouse`). E2E `e2e/house.spec.ts`, mất mạng `e2e/offline.spec.ts` |
| Bảng tuần (mọi nhóm tuổi) | `src/views/WeekBoardView.vue` | Màn `weekBoard` (engagement Yêu cầu 5, design §7), mở bằng nút `open-week-board` của trang chủ (cả bố cục Mầm, cả Hạt khi chưa có góc chữ cái) và của góc chữ cái (Hạt): mỗi hồ sơ trên máy một dòng theo thứ tự màn chọn hồ sơ (`progress.profiles` + `profileDoc` của `progress/store.ts`, đã đăng nhập thì gồm hồ sơ đồng bộ về), luật `weekBoard` ở `@study/content` `progress/weekBoard.ts` (`weekXp` của tuần này, tuần trước chỉ cho hồ sơ đang chơi, thanh so với dòng cao nhất, không xếp hạng); Hạt chỉ thấy thanh (`weekBoardNumbers`), chạm thì nghe `weekBoardCheer`; không gọi máy chủ; không quảng cáo (nền `home`); Back về trang chủ (Hạt: góc chữ cái) |
| Màn nhận đồ cuối vùng | `src/views/DecorRewardView.vue` | Màn `decorReward`: `App.vue` so `ownedDecor` trước / sau khi ghi lượt (`freshDecor`), có đồ mới thì bảng kết quả có "Nhận đồ mới" và rời bảng (về đảo / Back) qua màn này; Mầm nhận luôn đồ thưởng của vùng (D-1, `grantActiveBonusDecor`); "Bày ngay" mở Nhà ở ô của đồ, mời màn trùm khi vùng có `<vùng>-l7` chơi được chưa thắng, "Để sau" / Back về đảo; nền quảng cáo `region-reward`: Chồi / Cây vừa xong vùng thì mời nhân đôi (`decorBonusOffer` → prop `bonusOffer`, `RewardOffer kind="doubleDecor"` với `matchId` = mã vùng, sau khi đọc xong), nhận được thì `ads/rewards.ts` ghi `decor.bonus` (`grantActiveRegionBonus`) và màn báo `doubled` để hiện thêm đồ. E2E `e2e/house.spec.ts` |
| Đảo (bản đồ) | `src/views/IslandView.vue` + `views/mapPath.ts` | Một đường đi cuộn dọc cho cả đảo (UI-6): tầng là biển tên (`tierLabel`, tầng khoá chỉ có biển), vùng là một khúc có biển tên, màn là điểm lệch trái / phải nối bằng nét SVG (`buildPath`, `trailD`; `levelStates`); điểm "Bạn ở đây" (màn chơi tiếp, có Tomo) và nút nổi "Về chỗ của mình" khi cuộn xa (IntersectionObserver); điểm "Ôn" chen ngay trước "Bạn ở đây"; Mầm thấy khúc "Chữ cái · ABC" (màn chữ cái, `islandAbc`) trước khúc `en-r1`, "Bạn ở đây" theo `islandHere` (AB-Q9, chỉ khi file chữ cái hiện); cỡ điểm theo `--touch`; "Chơi tự do" (`freePlayContent`, trò chưa mở thì khoá); Chồi / Cây có nút "Thử vượt" ở biển vùng khoá đầu tiên (`islandSkip` trong `progress/map.ts`: `skipTarget` + `canTrySkip`, engagement Yêu cầu 3), màn của vùng đã vượt là `skipped` (viền đứt, nhãn "đã vượt"). Bài Thử vượt: `App.playSkip` chạy 3 phần `skipPlan` (Ghép Đôi, Nghe Chọn, Đúng Sai × 4 từ, mã `skip-<vùng>-<phần>`, `hintsOff`), lần thử của hôm nay ghi ngay lúc bắt đầu (`markSkipTry` → `startSkip`), mỗi phần đúng 4 câu (`skipRounds` → prop `rounds`), bảng từng phần không sao (`resultShowStarsKey`), ghi `recordSkipResult` một lần ở phần cuối, rồi `views/SkipResultView.vue` (điểm / 12). Đèn Năng Lượng của Cây (engagement Yêu cầu 4): luật ở `@study/content` `progress/energy.ts` (`lampsNow`, `spendLamps` / `refillLamps` gọi trong `recordLevel`), phần app ở `src/progress/energy.ts` (`energyOn`, `lampsLeft`, `energyBlocks`: hết đèn chỉ chặn màn chưa xong, ở `App.playLevel`, `tapLevel` và "Màn tiếp"); nút `components/EnergyLamps.vue` ở hàng công cụ của đảo, trang chủ, thanh đầu trò (`playingLamps`); lời nhắc hết đèn kèm nút Ôn (`energy-empty`); bảng kết quả báo mất / nạp đầy qua `resultEnergyKey` (`App.complete` so số đèn trước / sau khi ghi) |
| Trò chơi | `src/games/<trò>/<Trò>View.vue`, chọn qua `src/games/registry.ts` | 26 trò (kể cả màn trùm `boss`), mỗi trò một chunk tải lazy (`defineAsyncComponent`); ba trò chữ cái và Luyện gõ không có trong Chơi tự do (`gamesFor` lọc `isCornerGame`), màn trùm cũng không (chỉ là màn 7 của vùng), trò mà đảo chưa có nội dung cũng không (`freePlayHasContent`, phase-2 B-4) |
| Cài đặt | `src/views/SettingsView.vue` | Hai lớp (ui-redesign UI-8): lớp bé (âm thanh hiệu ứng, giọng Anh / Mỹ) luôn hiện; phần "Dành cho bố mẹ" mở bằng `components/ParentHoldButton.vue` (giữ 2 giây, chạm nhẹ thì Tomo đọc `phrases.parentHold`) rồi cổng phụ huynh của `App.vue` (`parentUnlocked`, giữ qua các màn con của Cài đặt, về màn của bé thì khoá). Phần bố mẹ: hồ sơ (sửa, phim mở đầu, xoá qua `ParentGate` thêm lần nữa), nhóm tuổi (cổng), chuỗi ngày của Mầm (UI-9), giọng đọc, công tắc "QWERTY cho Mầm" (`settings.littleQwerty`, phase-2 việc 5.3), bỏ quảng cáo, tài khoản, ghi công, "Nguồn dữ liệu" |
| Nguồn dữ liệu | `src/views/CreditsView.vue` | Màn `credits` (không có router: là một màn trong `App.vue`, Back / nút quay lại về Cài đặt): nguồn có dữ liệu trong app + giấy phép (`credits.json`, cả Twemoji; nối thêm ghi chú SM-2 `SRS_CREDIT` và âm thanh hiệu ứng `SFX_CREDIT`), ghi công từng câu Tatoeba có ô tìm; link ra ngoài qua cổng phụ huynh |
| Tài khoản | `src/views/AccountView.vue`, `components/OtpInput.vue` | Đăng nhập Google (web: GIS `account/googleWeb.ts`; app: `account/googleNative.ts`) hoặc email + mã; ô đồng ý của người lớn; cổng phụ huynh khi hồ sơ không phải Cây (Hạt / Mầm / Chồi); đồng bộ ngay, đăng xuất, xoá dữ liệu trên máy, xoá tài khoản |
| Kết quả | `src/components/ResultPanel.vue` | Lớp phủ che màn trò (`role="dialog"`, giữ Tab bên trong, z-index 15 dưới các hộp thoại của App): sao, lời nhắn, chơi lại; nút "Tiếp: Viết Lại Từ" / "Màn tiếp" khi App `provide` bước tiếp (`components/nextStep.ts`) |
| Thành phần dùng chung | `src/components/UiButton.vue`, `UiCard.vue`, `AnswerTile.vue`, `TomoBubble.vue` | Nút ba loại, thẻ giấy, ô đáp án (dùng ở Nghe Chọn, Ghép Đôi, Tìm Chữ / Chọn Hình), bong bóng lời Tomo (lời báo lưu / đồng bộ ở `App.vue`, Tài khoản) — spec `ui-redesign` việc 3 |

Hợp đồng chung của màn trò chơi: nhận `deck` + `level` (`Level` của `@study/content`), phát `exit` và `finish` với
`LevelResult` (`src/games/result.ts`: `stars`, `firstTry`, `wrong`, `usedHint`, `hinted?`; `levelId` bỏ trống khi id màn kết thúc
bằng `-all`, tức đang chơi cả đảo — `levelIdOf`). Sao dùng chung: `starsByMistakes` / `capForHint`; dùng Đèn Pin
(`src/games/hints.ts`, `useHint`, nút `components/HintButton.vue`) thì tối đa 2 sao.

Màn có `newWords`: xong trò chính, bảng kết quả có nút "Tiếp: Viết Lại Từ" (CK-6). Kết quả màn giữ sao trò chính, gộp
thêm từ còn sai và `usedHint` của Viết Lại Từ (`App.vue`, `onFinish`), rồi ghi tiến độ (`recordLevelResult`) trước khi hiện
"Màn tiếp". Lần thắng đầu màn trùm vùng cuối thì rời bảng kết quả là vào cảnh kết đảo trước (màn `islandEnd`, bảng trên).
Chơi tự do (`<môn>-<trò>-free`) và các phần của lượt ôn (`review-<ngày>-<lượt>-<phần>`, mã cũ `review-<ngày>`) không ghi sao màn.
Mọi lượt cập nhật lịch ôn `srs` của gói (spec `review-srs`; luật lịch thích ứng `applyOutcome` ở `srs.ts:89`, learning-loop design §2.1:
sai về 1 ngày và ease −20, Đèn Pin mai ôn lại, đúng khi đến hạn nhân khoảng với ease, chỉ số nguyên): `planReview` (`progress/review.ts:106`) chọn thẻ đến hạn của một đảo (trần ngày theo nhóm
tuổi) và trò cho từng phần (phần 1 nhận ra, Chồi / Cây thêm phần 2 gõ lại; xoay theo tổng số lượt ôn); `App.vue` (`beginReview`, `App.vue:657`) giữ kế hoạch
suốt lượt, nút "Tiếp: <trò>" giữa hai phần, bảng giữa không tính cho quảng cáo (`resultCountsForAdsKey`). Vào ôn từ task ôn
của nhiệm vụ hoặc điểm "Ôn" trên đường đi của bản đồ (`ReviewButton.vue`; `progress/map.ts:62` `reviewPlan`, `:74` `reviewStatus`).

Tiến độ: luật thuần ở `packages/content/src/progress/` (`recordLevel`, `computeStreak`, `levelStates` (mở khoá `unlock.ts`;
màn trùm `kind: 'boss'` qua `isBossLevel`: mở khi màn trước xong, không tính "vùng xong", không là cổng, `nextLevelId` /
`levelAfter` bỏ qua, `LevelStateInfo.boss`; phase-2 §5.3, B-3), `makeMission` (2 màn + việc đổi món `pickVariety` xoay theo
`dayIndex` + ôn, learning-loop §4.2), `missionComplete` / `taskExists` (`rewards.ts:39`, `:17`, việc có đích đã gỡ tính xong, §4.4; `dayXp` dùng cùng hàm, nhận `exists` của app), rương ngày `claimRewards` (`rewards.ts:121`) / `DAY_CHEST_HINTS` / `dayClaimKey` và rương tuần `WEEK_GOAL` / `WEEK_CHEST_HINTS` / `weekProgress` (`:84`) / `weekClaimKey` (`rewards.ts`, §5.2, §6.2; đồ "của tuần" `weekDecorItems` / `nextWeekDecor` ở `decor.ts`, `ownedDecor` tính cả đồ trong rương tuần, việc 9.2; tuần thứ Hai → Chủ nhật `weekStart` / `weekDays` ở `week.ts:8`, `:21`, `mondayOf` của `xp.ts` dùng lại; kho Đèn Pin `hintCount` cộng `claims`; store gọi qua `withRewards` (`progress/store.ts:925`) trong `recordLevelResult`, sau `receiveSyncedDocs` và khi thẻ nhiệm vụ gắn),
`mergeProgress`, `migrateProgress(raw, now)` (dấu sửa muộn hơn `now` + 5 phút kẹp về `now`, `shiftOwnStamps` dời dấu sửa của chính máy theo độ lệch giờ máy − `SyncResponseV1.serverNow` (`clockOffset`, trần một năm; lưu `clockOffsetMs` + mốc `clockShiftedTo` trong trạng thái máy, áp cả ở `docsForSync`), `migrateProgress(raw, now, 'missing')` cho dòng lưu trên máy chủ, `skipTries` bỏ ngày tương lai, giữ 14 ngày / 20 mã mỗi ngày (mã vùng thật trước) / mã ≤ 32 ký tự: engagement design §2.1–2.2; gói `schema: 6` cho mọi hồ sơ, đọc gói 1…6; gói 6 của engagement design §2: Hạt Sáng theo máy `xp` / `xpTotal`, `skipTries`, `skips`, `energy`, cài đặt `dailyGoal` / `energyOn` (`SETTINGS_V6_KEYS`, `keepNewSettings(upload, stored, uploadSchema)`); Hạt Sáng `xp.ts` (`xpForRun`, `dayXp`, `weekXp`, `goalOf`, cộng trong `recordLevel`); trường giai đoạn 2 `typingBest`, `decor` và cài đặt `playLimit` / `playExtra` / `littleQwerty` (`SETTINGS_V4_KEYS`), phase-2 design §3; gói app cũ (< 4) gửi lên thì
máy chủ giữ các trường cài đặt đó theo dòng đang lưu bằng `keepNewSettings`, P2-4; gói 5 của learning-loop design §3: thẻ ôn `ivl` / `ease`
(số nguyên) thay `step`, thẻ gói 1…4 đổi bằng `fromV4` trong `srs.ts`, việc nhiệm vụ `stars` / `free` / `typing`, rương đã nhận `claims`
gộp giữ lần nhận sớm), lịch ôn `srs.ts` / `review.ts` / `summary.ts`, báo cáo Góc phụ huynh `report.ts` (`parentReport`, phase-2 §8.2), Nhà của Tomo `decor.ts` (`ownedDecor` suy đồ từ `levels` + `decor.bonus`, `placeDecor`, `placedDecor`, `grantBonusDecor`, `regionDecor`, `regionBonusDue` (đồ thưởng còn thiếu của vùng đã xong, D-1); phase-2 §7.1, việc 19.1, 19.2), kho Đèn Pin
`hintCount`); lớp Vue ở `src/progress/` (`store.ts` hồ sơ + hành động,
`repo.ts` đọc / ghi SQLite, `playTime.ts` thời gian chơi, giới hạn theo `settings.playLimit` / `playExtra` của hồ sơ); SQLite ở `src/db/` (sql.js, file lưu IndexedDB).

Tài khoản phía game ở `src/account/`: `api.ts` (`apiFetch`: web cookie cùng origin, app Bearer; mất mạng → `offline`, 401 →
`onSessionExpired`), `session.ts` (trạng thái `account`, đăng nhập / đăng xuất / xoá, `onAuthChange` cho mvp-purchases),
`sync.ts` (`syncNow`, lịch CC-14, hàng chờ xoá hồ sơ), `state.ts` (bảng SQLite `account_state`, `sync_outbox`),
`tokenStore.ts` (mã phiên app trong Keystore).

Mua hàng phía game ở `src/billing/` (spec mvp-purchases): `entitlement.ts` (store `entitlement` — `mvp-ads` đọc
`entitlement.value.noAds`; lưu ở bảng SQLite `entitlement_state` qua `entitlementDb.ts`; làm mới từ `GET /me/entitlements` khi mở
app, có mạng lại, đăng nhập; đăng xuất bỏ quyền nguồn tài khoản, giữ quyền Google Play trên máy), `offer.ts`
(`openAdFreeOffer()` mở màn `buy` của `App.vue`), `BuyAdFree.vue` (màn mua: cổng phụ huynh Hạt / Mầm / Chồi, chọn luồng theo hằng
`__STORE_BUILD__`), `WebPurchase.vue` + `TransferOrder.vue` + `order.ts` (chỉ bản web: QR SVG bằng `qrcode`, hỏi trạng thái 3 giây,
đơn chờ lưu `localStorage` `tomo.order.v1`), `GooglePlayPurchase.vue` + `playStore.ts` (chỉ bản cửa hàng: bọc
`capacitor-plugin-cdv-purchase`, máy chủ xác minh rồi mới `finish`). `__STORE_BUILD__` = mode `capacitor` hoặc
`STORE_BUILD=true` (`vite.config.ts`); `pnpm store:check` kiểm bản cửa hàng không có mã chuyển khoản. Máy chủ: `POST /api/sync/progress` gộp bằng `mergeProgress` của `@study/content`, kiểm trần cỡ gói cả sau gộp (413 `doc_too_large`), trả `serverNow`.

Quảng cáo (`src/ads/`, [docs/ads.md](../ads.md)): bộ luật thuần `rules.ts` (`decide`), cấu hình từ xa `remoteConfig.ts`, cổng
duy nhất `adService.ts` (gom ngữ cảnh: nhóm tuổi của hồ sơ, màn `activity.ts`, `speaker.speaking`, mạng, quyền
`billing/entitlement.ts`, nạp từ SQLite trước khi `adService.init()`), nhà cung cấp `providers/` (`noop`, `adsense` cho web, `admob` cho app, `fake` cho E2E; plugin `@capacitor-community/admob` chỉ vào dự án Android khi
`ADS_ENABLED=true`, qua `includePlugins` của `capacitor.config.ts`). Giao diện:
`components/RewardOffer.vue` (lời mời thưởng: `hint`, `revive`, `doubleDecor`; cộng ở `rewards.ts`), `components/AdBanner.vue` (banner bản đồ, khối web ở tổng kết). `App.vue` đặt màn
nền, `ResultPanel` / `RewardOffer` / `ParentGate` chồng lớp màn (`useAdScreen`). Toàn màn hình chỉ ở nút "Màn tiếp" của
`ResultPanel` (`NextStep.interstitial`, CC-16 / UI-12). Tầng 1 tắt (mặc định) thì không có mã nào.

| Mã | Trò | Thư mục `src/games/` | Ghi chú |
|---|---|---|---|
| G1 | Ghép Đôi | `match/` | |
| W2 | Mưa Chữ | `rain/` | Phaser (`RainScene.ts`); nhóm Mầm dùng `components/VirtualKeyboard.vue` |
| G2 | Hứng Sao | `star/` | Phaser (`StarScene.ts`); nút trợ năng `star-catch-<id>` thay cho kéo giỏ |
| G3 | Xếp Câu | `sentence/` | Kéo-thả Pointer Events (`drag.ts`) |
| G4 | Nghe Chọn | `listen/` | |
| G5 | Lật Thẻ Nhớ | `memory/` | |
| W1 | Viết Lại Từ | `write/` | Chế độ chép / nghe viết; số lượt `WRITE_ROUNDS` |
| G7 | Đúng Sai Siêu Tốc | `truefalse/` | Câu "từ = nghĩa" sinh từ `LearnItem` của màn (`TrueFalseGame.ts`: nửa đúng nửa sai, không lặp); vuốt Pointer Events `swipe.ts` + hai nút ✓ / ✗; Đèn Pin hiện nghĩa thật; trò từ vựng (`ITEM_GAMES`) nên chơi được ở Chơi tự do |
| J1 | Vẽ Kana | `kana/` | SVG + Pointer Events; so nét `strokeMatch.ts` |
| J2 | Tiệm Bánh Ông Haru | `bakery/` | Luật `BakeryGame.ts` (đơn 1–2 món × số đếm theo tuổi, chạm món để đặt lên khay, giao sai thì sửa khay giao lại, Đèn Pin chỉ món + hiện phụ đề); phụ đề 2 khách đầu, sau đó chạm giữ để xem; thực đơn `bakeryShop` (`packages/content/src/bakery.ts`), file còn `draft` thì chỉ chơi ở bản xem trước |
| E4 | Tô Chữ | `trace/` | Luật `TraceGame.ts:11` (dùng chung với `KanaTrace`), bảng tô `TraceBoard.vue` (dùng chung với `KanaView`); nét chấm i / j (`DOT_MAX`, `packages/content/src/letterStrokes.ts:13`) |
| E5 | Tìm Chữ | `find/` | Luật chung `LetterChoiceGame.ts:23`, màn chung `LetterChoiceView.vue`; `FindView.vue` là vỏ |
| E6 | Chữ và Hình | `picture/` | `PictureView.vue` là vỏ của `find/LetterChoiceView.vue` |
| I1 | Đưa Bit Về Nhà | `maze/` | Khối lệnh `blocks.ts`, chương trình `MazeProgram.vue`; chạy bằng `runMaze` |
| G8 | Điền Chỗ Trống | `blank/` | `GameKind` `'blank'` (en, ja; không ở IT, `gameAllowed`); dùng câu Xếp Câu của màn (`level.sentences`, dòng `blank` ở `LEVEL_CONTENT`), che một khối; luật `BlankGame.ts` (nhiễu: khối nhiễu soạn sẵn với Cây, khối cùng vị trí của câu khác, rồi mọi khối; không trùng chữ / cách đọc); chọn bằng `AnswerTile`, Đèn Pin loại một lựa chọn sai; `BLANK_CONFIG`. Chưa có màn `blank` trong dữ liệu vùng nên chưa hiện ở Chơi tự do (`freePlayHasContent`) |
| I2 | Đèn Nhị Phân | `binary/` | Luật `BinaryGame.ts` (số sinh trong luật, không cần nội dung; Đèn Pin bật bóng lớn nhất cần sáng), số bóng theo tuổi `BINARY_CONFIG`; chỉ đảo IT (`gameAllowed`), Chơi tự do luôn mở (`freePlayContent`); `finish` có `firstTry` / `wrong` rỗng |
| I6 | Gửi Thư Qua Mạng | `network/` | Luật `NetworkGame.ts` (đi từng chặng theo `path`, Đèn Pin chỉ nút kế), kéo lá thư bằng `useDrag` hoặc chạm nút; bản đồ `levelNetwork` (`packages/content/src/network.ts`). Chỉ có file mẫu `draft`, nội dung chờ tầng IT sau (P2-Q17) |
| I3 | Săn Bọ | `bug/` | Phase-2 việc 14.5: chạm dòng code có lỗi (`BugGame.ts`, Đèn Pin loại nửa số dòng không lỗi, luôn chừa một dòng sai), code hiện thành chữ trong `<ol>` (phông `--font-code`, xuống dòng thay vì cuộn ngang, không `v-html`); số đoạn `BUG_CONFIG`. Chưa màn nào dùng (P2-Q17) |
| J3 | Ghép Bộ Kanji | `kanji/` | `GameKind` `'kanji'` (chỉ ja, `gameAllowed`); chữ của màn ở `level.kanjiSet` (dòng `kanji` ở `LEVEL_CONTENT`), tra bảng ghép `packages/content/data/kanji-parts/ja.json` (`src/kanjiParts.ts`: `levelKanji`, `validateKanjiParts`, `validateKanjiLevels`, lời đọc `kanjiSpeech`); luật `KanjiGame.ts` (ô bộ phận + ô nhiễu từ chữ khác của màn rồi bảng ghép; chạm theo thứ tự nào cũng được; Đèn Pin loại một ô nhiễu); `KANJI_CONFIG` (Cây không thấy chữ trước). Bảng ghép còn `draft` và chưa có màn `kanji` trong dữ liệu vùng nên chưa hiện ở Chơi tự do |
| I4 | Phòng Lắp Máy | `assemble/` | `GameKind` `'assemble'` (chỉ IT, `gameAllowed`); màn trỏ tới hình máy (`level.board`, dòng `assemble` ở `LEVEL_CONTENT`) trong `packages/content/data/assembly/it.json` (`assemblies`, `levelBoard`, `validateAssembly`; file `draft` thì chỉ mở ở bản xem trước). Luật `AssembleGame.ts`: trống ngẫu nhiên `parts` ô, còn lại lắp sẵn; khay = linh kiện của ô trống + nhiễu lấy từ máy khác (không trùng emoji / chữ); Đèn Pin lắp hộ một ô (`hinted`). Màn kéo bằng `useDrag` hoặc chạm linh kiện rồi chạm ô (bàn phím: Enter trên linh kiện rồi ô); `ASSEMBLE_CONFIG`. Chưa có màn `assemble` trong dữ liệu vùng nên chưa hiện ở Chơi tự do |
| §5.6 | Màn Trùm | `boss/` | Màn 7 `<vùng>-l7` (`game`/`kind` `boss`, không nội dung riêng). `bossPlan` (`BossGame.ts`) chọn đợt từ trò của vùng có trong `WAVE_GAMES` (Mầm 2, Chồi / Cây 3) + đợt Mưa Chữ với từ của vùng; `BossView.vue` gắn lần lượt `view` của registry với prop `wave` (`games/wave.ts`: ít lượt hơn, Bóng Quên che hình; Mưa Chữ luôn từ gốc, theo giây, hết chậu hoa phát `lose` → chơi lại đợt mưa). Đèn Pin tối đa `BOSS_HINTS` = 3 mỗi trận, trừ kho chung (`hintLimit` trong `hints.ts`); `BOSS_CONFIG`; Hạt không có. Trò mới muốn làm đợt: nhận prop `wave` rồi thêm vào `WAVE_GAMES` |
| G6 | Ai Nói Gì | `dialog/` | Phase-2 việc 14.3: nhân vật nói (`dialogueLineSegments`), chọn câu đáp (`DialogGame.ts`: câu đúng + câu sai ngẫu nhiên theo `DIALOG_CONFIG`, Đèn Pin loại một câu sai); Mầm chọn bằng hình, Chồi hình + chữ, Cây chỉ chữ; đúng thì đọc lại câu đáp. Lời thoại còn `draft` nên chưa màn nào dùng |
| I5 | Dọn Kho Của Byte | `sort/` | `GameKind` `'sort'` (chỉ IT, `gameAllowed`); trò từ vựng (`ITEM_GAMES`) chia thẻ theo `LearnItem.topic`: luật `SortGame.ts` chọn 2–3 nhóm làm giỏ, lấy thẻ đều từng nhóm; thả sai thì thẻ ở lại khay, tính lỗi. Kéo bằng `useDrag` (`data-drop="bin-<nhóm>"`), chạm thẻ rồi chạm giỏ, hoặc bàn phím; Đèn Pin sáng giỏ đúng. Màn / Chơi tự do cần từ của ít nhất `SORT_MIN_TOPICS` nhóm (`itemTopics`, kiểm ở `validateRegions` và `freePlayContent`); tên giỏ (`TOPICS`) vào `collectSpeech`; `SORT_CONFIG` |
| E3 | Truyện Nghe Chọn Nhánh | `story/` | Phase-2 việc 14.6: nghe đoạn truyện (câu tiếng Anh + dòng dịch + câu Tomo hỏi), chọn 1 trong 2 (Mầm bằng hình, Chồi / Cây bằng câu, `STORY_CONFIG`); sai thì quay về chỗ rẽ, Đèn Pin chỉ lựa chọn đúng (`StoryGame.ts`). Truyện lấy qua `levelStory` (file `draft` chỉ ở bản xem trước). Chưa màn nào dùng |
| E1 | Thư Viện Bay | `library/` | `GameKind` `'library'` (chỉ en, `gameAllowed`); trò từ vựng (`ITEM_GAMES`) dùng từ có nhóm chủ đề (`libraryItems`: bỏ từ thiếu `topic` và nhóm `function`), cần ít nhất `LIBRARY_MIN_TOPICS` = 2 nhóm (`validateRegions`, `freePlayContent`); luật `LibraryGame.ts` (Mầm cả màn một nhóm, Chồi / Cây mỗi lượt một nhóm; chạm nhầm thì sách bị loại; Đèn Pin tô một sách đúng); sách là `AnswerTile` bay ngang bằng CSS (`.flight`, dừng khi hover / focus; giảm chuyển động thì đứng yên); Tomo đọc "Tìm sách về nhóm" + tên nhóm (`TOPICS`, có trong `collectSpeech`); `LIBRARY_CONFIG` |

Cấu hình theo nhóm tuổi của mọi trò: `src/games/ageConfig.ts`.

Khung chung cho trò mới (phase-2 P2-B, việc 11): trò dùng loại nội dung khác `items` thêm một dòng ở `LEVEL_CONTENT`
(`packages/content/src/validate.ts`, luật "màn có đủ nội dung" của `validateRegions`, đọc qua `levelHasContent`); trò mà đảo
chưa có nội dung (mở hết màn vẫn không có gì) không hiện ở Chơi tự do (`gamesFor` lọc `freePlayHasContent`,
`packages/content/src/regions.ts`); loại nội dung mới vào bảng duyệt qua `LEVEL_REVIEW_ROWS`, `REVIEW_KINDS`, `REVIEW_TABLES`
(`tools/content-sources/src/reviewSheet.ts`, mỗi loại nội dung một bảng Markdown có cột riêng).

Nhóm chủ đề (phase-2 P2-Q13, việc 13): `LearnItem.topic` là mã của `TOPICS` (`packages/content/src/types.ts`, mã → tên
tiếng Việt; `validateDeck` báo lỗi mã lạ, test `validate-topic.test.ts`). Từ của vùng 1–5 mỗi đảo đã có nhóm do AI gắn, chờ
chủ sản phẩm duyệt; bảng duyệt có cột Chủ đề (`ReviewRow.topic`). Trò dùng nhóm: E1 `library` (việc 13.1, `games/library/`), I5 `sort` (việc 13.2).

Luyện gõ (phase-2 P2-A): `GameKind` `'typing'` (chỉ ở góc Luyện Gõ, `isCornerGame`; `validateRegions` báo lỗi khi màn vùng
dùng), màn một bài `src/games/typing/TypingView.vue` (lời đọc "Tìm phím" + tên chữ `letterNameSegment` + ngón, bài từ đọc từ +
nghĩa; sai thì phím đúng nhấp nháy; `finish` có `firstTry` / `wrong` rỗng), luật `TypingGame.ts` (lượt, sai không trừ,
`mistakes`, sao, Đèn Pin), số lượt `TYPING_CONFIG` (`ageConfig.ts`); bài và ngón ở `packages/content/src/typing.ts`
(`TYPING_LESSONS`, `FINGER_OF`, `keysUpTo`, `typingWords` / `lessonWords`, `typingStates`, `nextTypingLesson`,
`typingLessonAfter`, `qwertyDone`), bàn phím QWERTY dùng chung `src/components/QwertyKeyboard.vue` (phím thật đọc theo
`event.code` qua `components/qwerty.ts` `keyFromEvent`). Tốc độ (phase-2 design §2.5): Chồi có công tắc "Đếm giờ" ở góc
(`typing-clock-switch`, mặc định tắt) — bật thì `TypingView` hiện thời gian (từ phím đầu, `TypingGame.elapsedMs` với `now`
tiêm được) và kỷ lục giờ của bài, sao vẫn theo lỗi (A-3); công tắc và kỷ lục giờ chỉ lưu trên máy (`DeviceStateV1.typingClock`,
`setTypingClock` / `saveLessonTime` ở `store.ts`). Cây có "Thử thách tốc độ" (`typing-speed`): màn
`src/games/typing/TypingSpeedView.vue` (mở qua `typingSpeedView` của `registry.ts`, `playTypingSpeed` của `App.vue`, chế độ
`'free'`), luật `TypingSpeed.ts` (60 giây từ phím đầu, từ của `learnedTypingKeys`, `wordsPerMinute` = (chữ đúng / 5) / phút
tối đa 200, `typingAccuracy` phân số 0…1); kỷ lục `typingBest` ghi bằng `recordTypingBest` (`progress/merge.ts`, cùng luật
gộp) qua `saveTypingBest`; mã `TYPING_SPEED_ID` không ghi sao (`isStarLevel`). Mưa Chữ / Viết Lại Từ của trẻ nhỏ chọn bàn phím trên màn bằng
`src/games/keyboardMode.ts` `littleKeyboard(activeDoc, settings)`: `'qwerty'` khi đã xong chặng QWERTY và `littleQwerty !== false` (công tắc ở phần bố mẹ của Cài đặt),
còn lại `'letters'` (`VirtualKeyboard.vue`).

## 3. Dữ liệu bài học

- Bộ bài JSON: `packages/content/data/{en,ja,it}.json`, nạp ở `packages/content/src/decks.ts`.
- Vùng và màn: `data/regions/<môn>/<tầng>.json` (`en/A1`, `ja/N5`, `it/kids`), gộp theo `TIERS` ở `TIER_FILES` /
  `mergeTiers`; câu: `data/sentences/{en,ja}.json`; mê cung: `data/mazes.json`; bản đồ mạng (mẫu `draft`):
  `data/networks/it.json` (`src/network.ts`); đoạn code Săn Bọ: `data/bugs/it.json`
  (`status: draft`, chỉ có đoạn mẫu, nạp và kiểm ở `src/bugs.ts`: `bugFile`, `levelSnippets`, `validateBugFile`; vùng đã duyệt
  không được dùng đoạn của file còn `draft`, `validateRegions` khi có `bugs`, lệnh `release`); lời thoại Ai Nói Gì: `data/dialogues/{en,ja}.json`
  (`status: draft`, nạp và kiểm ở `src/dialogue.ts`: `dialogueFiles`, `levelDialogues` rỗng khi file `draft` trừ bản xem trước,
  `validateDialogueFile`, `validateDialogueLevels` chặn vùng đã duyệt dùng file `draft`, cả ở lệnh `release`); truyện: `data/stories/en.json` (`status: draft`, nạp và kiểm ở
  `src/stories.ts`: `storyFile`, `levelStory`, `validateStoryFile` gồm kiểm "chỉ dùng từ đã học tới vùng", `validateStoryLevels`; lệnh `release` chạy `validateStoryLevels` / `validateStoryFile` / `validateNetworkLevels` / `validateNetworkFile` cho lô); thực đơn Tiệm Bánh (`draft`):
  `data/bakery/ja.json` (`src/bakery.ts`); tra cứu ở `packages/content/src/regions.ts`
  (`findLevel`, `findPlayableLevel` bỏ vùng `draft`, `playableRegions`, `levelItems`, `levelSentences`, `levelMaze`,
  `islandContent`, `gameAllowed`). Khuôn vùng và quy tắc "mỗi màn một trò khác": `validateRegionShape` / `gameOrderErrors`
  (`src/validate.ts`).
- Câu ví dụ Tatoeba đã chọn: `data/examples/{ja,en}.json`; ghi công nguồn + từng câu: `data/credits.json` (sinh bởi
  `pnpm content-sources examples`, đọc qua `src/credits.ts`).
- Nét kana: `data/kana-strokes.json` (sinh từ `vendor/kanjivg/` bằng `pnpm kana-strokes`), nạp lazy `loadKanaStrokes`
  (`src/kana.ts`) để trang chủ không phải tải.
- Chữ cái (spec `alphabet`): `data/alphabet/en.json` (26 chữ + 52 màn `en-r1-abc*`, `status: draft`), nạp ở
  `src/regions.ts:158` (`alphabets`), tra cứu `src/alphabet.ts` (`alphabetLevels`, `letterById`, `learnedLetters`);
  `findPlayableLevel` (`src/regions.ts:202`) tìm cả màn chữ cái. Trạng thái màn: `src/progress/alphabet.ts`
  (`alphabetStates`, `nextAlphabetLevel`; AB-Q9: `islandNext`, `mapAlphabetStates`, `mapAlphabetLevelIds`, nối vào bản đồ
  qua `islandAbc` / `islandHere` ở `apps/game/src/progress/map.ts`). Nét tô: `data/letter-strokes.json`
  (sinh từ `art/letters/*.svg` bằng `pnpm letter-strokes`, `scripts/build-letter-strokes.ts`), nạp lazy
  `loadLetterStrokes` (`src/letterStrokes.ts:56`).
- Đồ trang trí Nhà của Tomo (phase-2 §7.1): `data/decor.json` (ô `slots`, đồ `items` mã `<vùng>-<nguồn>`, đồ "của tuần" mã
  `week-<n>` không có vùng, learning-loop LL-W1: đã phát hành thì không đổi mã / thứ tự; emoji tạm),
  kiểm bằng `validateDecor` (`src/validate.ts`), nạp ở `src/progress/decor.ts` (`decorFile`); `docs/content-authoring.md` mục 9f.
- Emoji đóng gói (ui-redesign UI-15): SVG Twemoji ở `apps/game/public/emoji/<mã>.svg` (precache), tải bằng `pnpm twemoji`
  (`scripts/vendor-twemoji.ts`); danh sách emoji người chơi thấy và tên file ở `src/emoji.ts` (`playerEmoji`,
  `twemojiCode`), test `src/emoji.test.ts` báo thiếu / thừa. Game vẽ bằng `apps/game/src/components/EmojiIcon.vue`.
- Chạy mê cung: `packages/content/src/maze.ts` (`parseMaze`, `runMaze`, `shortestPlainProgram`), dùng chung cho game và
  kiểm dữ liệu.
- Kiểu: `packages/content/src/types.ts`.
- Kiểm hợp lệ: `validateDeck`, `validateSentence`, `validateMaze`, `validateKanaStrokes`, `validateRegions`,
  `validateAlphabet` (`:346`), `validateLetterStrokes` (`:170`); bản đồ mạng `validateNetworkFile`, `validateNetworkLevels`
  (`src/network.ts`); thực đơn Tiệm Bánh `validateBakeryFile`, `validateBakeryLevels` (`src/bakery.ts`)
  (`packages/content/src/validate.ts`), chạy trong test của `packages/content` và hook pre-commit.
- Cách viết nội dung: [docs/content-authoring.md](../content-authoring.md).

## 4. Chấm đáp án

`packages/content/src/answer.ts`:
- Tiếng Anh / IT: `normalizeLatin` (bỏ hoa thường, dấu câu, khoảng trắng thừa).
- Tiếng Nhật: `japaneseReadings` (`:44`) trả 1–2 cách đọc: romaji kiểu Hepburn và kiểu bộ gõ (`nn` = ん, `n` cuối = ん),
  katakana → hiragana, kéo dài `ー` theo nguyên âm trước (`expandLongVowels`).
- `isCorrectAnswer` (`:73`): đúng khi một cách đọc trùng một đáp án chấp nhận (`reading ?? term` + `accept`).
- `romajiPreview` (`:83`): xem trước kiểu bộ gõ khi đang gõ.

## 5. Giọng đọc

- Câu cần đọc: `cardSegments` (`packages/content/src/speech.ts:55`) theo thứ tự từ → nghĩa → Hán Việt → ví dụ → dịch → ví dụ thứ
  hai → dịch → giải thích (câu thứ hai chỉ khi `KnowledgeCard` gắn `examples2` qua `withSecondExample` của `examples2.ts`: từ có
  thẻ ôn `ivl` ≥ `MASTERED_IVL`, file lô `data/examples2/<lô>.json` (`en-r1`…) đã duyệt hoặc đang xem trước, từ thuộc vùng người chơi thấy);
  câu cố định của Tomo ở `phrases.ts`; chữ cái: `letterSegments` / `letterIntroSegments` ("B … ball", "B is for ball").
  `collectSpeech` gom tất cả cho công cụ tạo âm thanh (`extra.alphabet` gom chữ cái; đoạn tên chữ mang `say`, chữ đọc thay
  theo giọng UK / US mà `tools/tts/generate.py` đưa cho bộ đọc).
- Phát: `Speaker` (`apps/game/src/audio/speaker.ts:51`). Có file tạo sẵn trong manifest thì phát file
  (`browserBackend.ts`, `<audio>`); không có file hoặc phát lỗi thì đọc bằng giọng của máy (`speechSynthesis`, ưu tiên giọng
  chạy trên máy). Lượt đọc mới huỷ lượt cũ.
- Manifest: `apps/game/public/audio/manifest.json` (rỗng cho tới khi chạy `tools/tts`). Nạp ở `src/audio/index.ts`.
- Chi tiết: [docs/audio.md](../audio.md).

## 6. Chơi không cần mạng

`apps/game/vite.config.ts`:
- Precache Workbox: js, css, html, svg, png, woff2, json, wasm (file `.wasm` của sql.js). Phông Noto Sans + Noto Sans JP đóng gói qua `@fontsource`.
- Âm thanh hiệu ứng (`public/sfx/*.{ogg,m4a}`, `src/audio/sfx.ts`): **có** precache, vì phát bằng Web Audio (`fetch` cả file,
  không Range). Không đặt trong `public/audio/` (thư mục của giọng đọc, `split-audio-pack` báo lỗi file lạ).
- Giọng đọc: **không** precache; `runtimeCaching` CacheFirst có `rangeRequests` (`:112`) vì Safari tải `<audio>` bằng Range.
  `warmAudioCache` (`src/audio/offlineCache.ts`) tải sẵn mọi file trong manifest khi có mạng.
- Cập nhật: chế độ hỏi trước (`registerType: 'prompt'`), banner "Đã có bản mới" (`src/pwa.ts`, `App.vue`);
  `clientsClaim: true` để lần cài đầu chơi offline được ngay.
- E2E kiểm: `apps/game/e2e/offline.spec.ts`.

**Bản app Android** (`vite build --mode capacitor`, spec `mvp-android`): không có service worker (`VitePWA({ disable })`),
mọi file nằm trong app. `dist/audio` chỉ giữ giọng mặc định của mỗi ngôn ngữ (`src/audio/bundle.ts`, plugin `bundleAudio`
trong `vite.config.ts`), rồi `scripts/split-audio-pack.mjs` chuyển file âm thanh sang asset pack `audio_bundled`
(`android/audio_bundled/`, giao lúc cài, cùng URL; spec `play-asset-delivery`), không `warmAudioCache`; giọng tải thêm phát từ Cache Storage bằng URL `blob:` (`src/audio/clipSource.ts`).
Tiến độ lưu bằng SQLite gốc (`src/db/capacitor.ts`). Mọi nhánh web / app đi qua `isNativeApp()` (`src/platform.ts`);
khởi động ở `src/bootstrap.ts`, plugin (Back, vào nền, splash) ở `src/native/`. App / tab ẩn giữa Mưa Chữ, Hứng Sao thì
trò dừng và chờ "Chơi tiếp" (`src/lifecycle.ts`, `App.vue`).

## 7. Cài đặt người chơi

`apps/game/src/settings.ts`: cài đặt của **hồ sơ đang chơi** (nhóm tuổi, tự đọc, tốc độ 0.75–1.5, hiện tiếng Việt, giọng, giọng tiếng Anh Anh / Mỹ `englishAccent`),
lưu trong gói tiến độ của hồ sơ (SQLite, `src/progress/store.ts`). Khoá cũ `tomo.settings.v1` được chép vào hồ sơ đầu một
lần rồi xoá. Tốc độ mặc định theo nhóm: `DEFAULT_RATE`. Nhóm tuổi chỉ một nguồn: `profile.ageGroup`.

## 8. Gotchas

- Node mặc định trên máy là 16: dùng Node 22 (`AGENTS.md` mục 4).
- Phaser không chạy trong jsdom: test giao diện mock `./rain/RainScene`, `./star/StarScene` (xem `src/games/games.test.ts`,
  `star/StarView.test.ts`).
- jsdom không có `getScreenCTM`: Vẽ Kana đổi toạ độ con trỏ bằng `getBoundingClientRect` của khung SVG.
- Một từ có thể lặp ở nhiều lượt (màn ít từ hơn số lượt): `firstTry` chỉ giữ từ chưa từng sai trong cả lượt chơi.
- Import JSON trong `packages/content` phải có `with { type: 'json' }` vì Playwright chạy file theo ESM của Node.
- Ổ C của máy dev gần đầy: cài mô hình giọng (VieNeu, Kokoro + PyTorch, VOICEVOX) cần khoảng 5 GB trống.
- `tools/tts/speech-list.json` là file sinh ra (`pnpm speech-list`), không commit.
- Máy chủ trong container không thấy file đổi trên ổ Windows: sửa `apps/server` xong thì `docker compose restart server`.
- `pnpm test` không cần Docker; `pnpm test:api` và `pnpm -r test:coverage` cần `docker compose up -d db` (tệp môi trường chép từ `.env.example`).
- Plugin Capacitor (Google gốc, lưu bảo mật) nạp bằng `import()` động theo tên gói; spec mvp-android cài gói và đổi sang import tĩnh.
- Test cần kho tiến độ: dùng `src/test/progress.ts` (`memoryDb()`: sql.js trong bộ nhớ + `useDatabase`).
- Mỗi tab có bản SQLite riêng trong bộ nhớ: lưu xong thì báo `BroadcastChannel('tomo-progress')`, tab kia đọc lại và gộp
  (`mergeProgress`).
