# Quảng cáo

> Spec: [.kiro/specs/mvp-ads/](../.kiro/specs/mvp-ads/). Kịch bản mục 10.5, quyết định Q-11, Q-12, Q-16, Q-22.
> Viết ngày 2026-12-01. Cập nhật 2026-12-11: app Android dùng AdMob (`@capacitor-community/admob`, task 7.1–7.3, mục 7);
> chưa thử trên máy thật (task 7.4). Web dùng AdSense. Cập nhật 2026-12-15: nhân đôi đồ trang trí (mục 4). Cập nhật 2026-12-16:
> viết lại phần nhân đôi theo code, có `file:dòng` và chỗ lệch với spec (phase-2 việc 19.6).

## 1. Hai tầng công tắc

| Tầng | Ở đâu | Tác dụng |
|---|---|---|
| 1 — lúc build | biến môi trường `ADS_ENABLED` | Chỉ đúng `true` mới có quảng cáo. Không đặt / khác `true`: bản build **không có mã quảng cáo nào** (hằng `__ADS_ENABLED__` trong `apps/game/vite.config.ts`, nhánh `import()` thành mã chết). Kiểm bằng `pnpm ads:check` |
| 2 — từ xa | file `ads-config.json` ở địa chỉ `VITE_ADS_CONFIG_URL` | Tắt chung, tắt từng vị trí / phần thưởng / nền tảng, làm chặt tần suất. Chỉ có tác dụng khi tầng 1 bật |

Không đọc được file thì giữ bản đọc được lần trước (lưu ở `localStorage` khoá `tomo.ads.config.v1`); **chưa từng đọc được thì
không quảng cáo**. Game đọc file khi mở app và khi quay lại từ nền nếu lần trước đã quá 6 giờ (không đọc khi mất mạng / đang
chơi màn).

## 2. Biến build

Mẫu: [`apps/game/.env.example`](../apps/game/.env.example). Mã thật chỉ đặt ở biến của CI phát hành, không commit.

| Biến | Ý nghĩa |
|---|---|
| `ADS_ENABLED` | `true` để bật quảng cáo (không có tiền tố `VITE_`: đọc lúc build) |
| `ADS_PROVIDER` | `fake` chỉ cho bản E2E (lớp phủ `ad-fake-*`); không bao giờ đặt ở bản phát hành. Thiếu `ADS_E2E=1` thì build lỗi |
| `ADS_E2E` | `1` chỉ do `apps/game/playwright.config.ts` đặt, cho phép build nhà cung cấp giả (`src/ads/buildFlags.ts`) |
| `VITE_ADS_CONFIG_URL` | Địa chỉ **tuyệt đối** `https://` của `ads-config.json` (app Capacitor chạy ở gốc `https://localhost`). Địa chỉ khác `https:` (trừ `http://localhost`, `http://127.0.0.1` khi dev / E2E) thì game không đọc, coi như chưa có cấu hình = không quảng cáo |
| `VITE_ADSENSE_CLIENT`, `VITE_ADSENSE_SLOT_MAP`, `VITE_ADSENSE_SLOT_RESULT` | Mã AdSense (web): khối ở bản đồ đảo, khối ở màn tổng kết |
| `VITE_ADMOB_UNIT_BANNER`, `VITE_ADMOB_UNIT_INTERSTITIAL`, `VITE_ADMOB_UNIT_REWARDED` | Mã đơn vị AdMob (app). Bản dev (`import.meta.env.DEV`) thiếu mã thì dùng mã thử của Google; bản build thiếu mã thì không xin quảng cáo (cảnh báo `[ads] Chưa đặt mã AdMob`) |
| `VITE_ADMOB_APP_ID` | Mã **ứng dụng** AdMob, đọc lúc build Gradle (biến môi trường của shell / CI, hoặc `-PadmobAppId=…`), không phải biến Vite. Chỉ dùng khi `cap sync` đã đưa plugin AdMob vào; thiếu thì bản debug dùng mã thử, còn `assembleRelease` / `bundleRelease` báo lỗi khi thiếu hoặc là mã thử |

Ví dụ build bản web có quảng cáo:

```bash
ADS_ENABLED=true VITE_ADS_CONFIG_URL=https://<tên miền>/ads-config.json \
VITE_ADSENSE_CLIENT=ca-pub-… VITE_ADSENSE_SLOT_MAP=… VITE_ADSENSE_SLOT_RESULT=… pnpm build
```

Bản build mặc định (`pnpm build`) không có quảng cáo; CI chạy `pnpm ads:check` sau `pnpm build`.

### Mã thử của Google (dev, E2E, thử trên máy)

| Dạng | Mã thử Android |
|---|---|
| App ID | `ca-app-pub-3940256099942544~3347511713` |
| Banner thích ứng | `ca-app-pub-3940256099942544/9214589741` |
| Toàn màn hình | `ca-app-pub-3940256099942544/1033173712` |
| Có thưởng | `ca-app-pub-3940256099942544/5224354917` |

Nguồn: [AdMob test ads](https://developers.google.com/admob/android/test-ads). Bản dev của web tự gắn `data-adtest="on"`.

## 3. File `ads-config.json`

Đặt **cùng tên miền với bản web nhưng không nằm trong `apps/game/public/`** (file trong `public/` bị service worker precache
và không bao giờ đọc lại). Service worker có luật `NetworkOnly` cho mọi đường dẫn kết thúc bằng `/ads-config.json`.

```json
{
  "schema": 1,
  "enabled": true,
  "placements": {
    "rewarded": { "enabled": true },
    "interstitial": { "enabled": true, "everyLevels": 3, "minGapSeconds": 180 },
    "banner": { "enabled": true }
  },
  "rewards": { "hint": true, "revive": true, "doubleDecor": true },
  "dailyCaps": { "hint": 3, "total": 10 },
  "platforms": { "android": true, "ios": false, "web": true }
}
```

- Trường bắt buộc: `schema` (= 1), `enabled`, `placements.*.enabled`, `rewards.*`, `platforms.*`. Thiếu / sai kiểu thì game bỏ
  cả file (giữ bản trước).
- Giá trị chỉ được **chặt hơn** mức đã chốt: `everyLevels` ≥ 3, `minGapSeconds` ≥ 180, `dailyCaps.hint` ≤ 3,
  `dailyCaps.total` ≤ 10. Ghi lỏng hơn thì game tự kẹp về mức đã chốt.
- Không chứa mã đơn vị quảng cáo (mã nằm ở biến build).

### Tắt khẩn cấp

Sửa file trên máy chủ thành `"enabled": false` (hoặc tắt riêng vị trí / nền tảng). Có hiệu lực ở lần mở app kế tiếp, hoặc khi
người chơi quay lại app sau hơn 6 giờ. Muốn bỏ hẳn mã quảng cáo khỏi app: build lại với `ADS_ENABLED` không đặt.

## 4. Luật hiện quảng cáo

Một hàm thuần `decide()` (`apps/game/src/ads/rules.ts`) quyết định, màn hình chỉ gọi qua `adService`
(`apps/game/src/ads/adService.ts`).

| Nhóm | Quảng cáo |
|---|---|
| Hạt, Mầm, hoặc chưa có hồ sơ | Không có |
| Chồi | Chỉ quảng cáo có thưởng, tự bấm xem; cờ trẻ em, nội dung G, không cá nhân hoá. Web chưa có (MVP) |
| Cây | Không gắn cờ trẻ em (mức T) nhưng **không cá nhân hoá** (CK-5; web: `requestNonPersonalizedAds`). Có thưởng + toàn màn hình **chỉ khi bấm "Màn tiếp"** ở màn tổng kết (tối đa 1 lần mỗi 3 màn, cách nhau ≥ 3 phút, không ở lần tổng kết đầu sau khi mở app) + banner ở đáy bản đồ đảo. Web: khối trong trang ở tổng kết thay cho toàn màn hình |
| Cài đặt, cổng phụ huynh | Không có |

Hạt và Mầm bị từ chối vì tuổi ngay đầu `decide()` (`isLittle`, spec `alphabet` AB-2). Góc chữ cái của Hạt (màn `abc`)
báo cho bộ luật là màn `home` (`AD_SCREEN` trong `App.vue`), nên dù luật màn có đổi, quảng cáo vẫn bị chặn ở bước tuổi;
bảng kết quả màn chữ cái của Hạt không có lời mời thưởng (`RewardOffer` tự ẩn khi bị từ chối).

Toàn màn hình (CC-16, đổi 2026-12-10 theo `ui-redesign` UI-12, UI-14): chỉ nút "Màn tiếp" (sang màn sau trên bản đồ) mới
hiện, sau khi bé bấm (không hiện ngay khi tổng kết vừa mở, không cắt lời đọc). "Về đảo" (thoát), "Chơi lại" (bé muốn ở lại
tập), "Tiếp: Viết Lại Từ" (vẫn màn đó), phần sau của lượt ôn và chơi tự do (không có "Màn tiếp") không bao giờ có. Bộ đếm
vẫn tính mọi màn tổng kết: đủ điều kiện thì hiện ở lần bấm "Màn tiếp" kế tiếp. Code: cờ `interstitial` của `NextStep`
(`apps/game/src/components/nextStep.ts`), `ResultPanel.vue` chỉ gọi `adService.maybeInterstitial()` ở nút đó.

Không bao giờ hiện khi đang chơi màn, đang gõ, đang nghe Tomo đọc, đang mất mạng, hay khi đã mua gói bỏ quảng cáo
(`billing/entitlement.ts`, của `mvp-purchases`: quyền lưu trong SQLite, nạp trước khi khởi tạo quảng cáo; liên kết "Bỏ quảng cáo"
cạnh quảng cáo gọi `openAdFreeOffer()` của `billing/offer.ts`). Người đã mua thấy "Nhận ngay" thay cho "Xem quảng cáo", cùng trần mỗi ngày.

Phần thưởng: hồi 1 chậu hoa trong Mưa Chữ khi hết chậu hoa (mỗi trận 1 lần, hết giờ thì không mời); +3 Đèn Pin vào kho của
hồ sơ (tối đa 3 lần/ngày), mời ở màn tổng kết khi kho còn ≤ 1, sau khi đọc xong kết quả (CK-1). Tạo hồ sơ chọn Cây phải qua
cổng phụ huynh (CK-4). Tổng tối đa 10 lượt có thưởng mỗi ngày. Bộ đếm lưu ở
`localStorage` khoá `tomo.ads.counters.v1`.

**Rương nhiệm vụ, nhiệm vụ tuần, đồ của tuần** (learning-loop LL-Q10, LL-W5): rương ngày, rương tuần
(`components/ChestReveal.vue`, cả hình + tên đồ của tuần và nút "Bày ngay" mở Nhà), dải tuần (`components/WeekStrip.vue`) và
thẻ nhiệm vụ không có quảng cáo, không lời mời thưởng, không liên kết mua, ở mọi nhóm kể cả Cây; không gọi `adService` (test
`ChestReveal.test.ts`, `WeekStrip.test.ts`; E2E `ads.spec.ts` Mầm / Chồi / Cây với bản bật quảng cáo, Cây bấm "Bày ngay", Cây
chơi xong việc cuối rồi về trang chủ mở rương: không phần tử quảng cáo, nhật ký nhà cung cấp giả không có quảng cáo có thưởng /
toàn màn hình, bản đồ vẫn có banner; `ads-off.spec.ts` bản
mặc định, Mầm / Chồi / Cây chơi xong việc cuối: không phần tử quảng cáo, không yêu cầu mạng tới quảng cáo). Rương và
đồ của tuần không nhân đôi bằng quảng cáo (nhân đôi chỉ cho đồ `bonus` của vùng). Luật `ads/rules.ts` không đổi.

### Nhân đôi đồ trang trí (Nhà của Tomo)

Phase-2 việc 19.3, design §7.3. Viết lại 2026-12-16 (việc 19.6) theo code trên `main` `5389a86`. Đường dẫn dưới đây tính
từ `apps/game/src/` nếu không ghi khác. Các điểm "đề xuất" còn chờ chủ sản phẩm chốt ở
[game-design.md](game-design.md) 12.2 mục 14 (P2-D2); tài liệu này chỉ tả code, không chốt thay.

**Mỗi vùng có một đồ thưởng.** Đồ `bonus` của vùng nằm trong `packages/content/data/decor.json` (mã `<vùng>-bonus`). Đồ
thưởng chỉ "có" khi mã của nó nằm trong `decor.bonus` của gói tiến độ (`packages/content/src/progress/decor.ts:44`). Ghi
vào đó bằng `grantBonusDecor` (`decor.ts:117`): đã có thì giữ lúc nhận cũ.

**Ai được mời, ở đâu.**

- Chỉ màn nhận đồ cuối vùng (màn `decorReward`, báo cho bộ luật là màn `region-reward`, `App.vue:891`). Màn Nhà là `home`
  (`App.vue:889`), bộ luật không có vị trí nào ở đó, nên trong Nhà không có quảng cáo và không có lời mời.
- Đồ được mời: đồ `bonus` còn thiếu của vùng **vừa xong**, tức vùng có đồ `region` đang hiện ở màn (`decorBonusOffer`,
  `App.vue:819-830`). Màn nhận đồ của màn trùm không mời.
- Hạt và Mầm không được mời: `decorBonusOffer` trả rỗng khi `isLittle` (`App.vue:821`), và `decide()` cũng từ chối vì tuổi
  (`ads/rules.ts:122`). Mầm đã nhận luôn đồ thưởng khi xong vùng (D-1, `freshDecor`, `App.vue:787-792`).
- Quảng cáo có thưởng chỉ cho Chồi / Cây trên Android / iOS (`ads/rules.ts:39`). Web chưa có quảng cáo có thưởng. iOS
  chưa có nhà cung cấp thật, vẫn là `noop` (`ads/providers/index.ts:14`).
- Lời mời chờ Tomo đọc xong lời nhận đồ mới hiện (`views/DecorRewardView.vue:56-58`). Mỗi lần mở màn mời tối đa một lần;
  "Thôi" thì ẩn (`DecorRewardView.vue:88-95`). Đồ mời được chụp lại lúc mở màn (`DecorRewardView.vue:53`).

**Xem quảng cáo.** `RewardOffer kind="doubleDecor"` với `matchId` là mã vùng (`DecorRewardView.vue:88-93`) hỏi
`adService.rewardOffer` một lần khi mở (`components/RewardOffer.vue:27`). Bộ luật từ chối khi đang chơi / gõ / nghe
(`ads/rules.ts:125`), khi mất mạng (`rules.ts:126`), khi cấu hình tắt `rewards.doubleDecor`, hoặc khi hết trần ngày
(`rules.ts:92-100`); từ chối thì lời mời tự ẩn (`RewardOffer.vue:57-61`). Xem đủ thì `adService` gọi
`rewards.grant('doubleDecor', grantId, matchId)` (`ads/adService.ts:262-272`).

**Người đã mua gói bỏ quảng cáo** thấy "Nhận ngay" thay "Xem quảng cáo" (`adService.ts:242`, `claimFree` ở
`adService.ts:296-299`). Điều kiện ở `canGrantWithoutAd` (`ads/rules.ts:155-161`): Chồi / Cây, đúng màn `region-reward`, chưa
hết trần. Không xét mạng, nên nhận được cả khi mất mạng.

**Cộng đồ.** `ads/rewards.ts:57-61`: thiếu mã vùng thì ném lỗi; có thì gọi `grantActiveRegionBonus`
(`progress/store.ts:1098-1104`), ghi đồ `bonus` của vùng vào `decor.bonus` và lưu ngay. Chưa có hồ sơ hoặc vùng không có đồ
thưởng thì cũng ném lỗi. Ném lỗi thì lượt không bị tính, người chơi được báo chưa cộng được quà (`adService.ts:262-271`). Mã
lượt chống cộng hai lần như Đèn Pin (`rewards.ts:52-53`). Nhận xong, màn hiện thêm đồ (`App.vue:833-835`) và Tomo đọc
`phrases.adRewardDecor` kèm tên đồ (`DecorRewardView.vue:61-64`).

**Trần.** Không có trần riêng. Mỗi lượt tính vào trần chung 10 lượt có thưởng mỗi ngày (`DAILY_CAPS.total`,
`ads/rules.ts:19`). Mỗi vùng chỉ có một đồ thưởng nên tự giới hạn.

**Lệch giữa spec và code** (ghi lại, không chọn bên nào):

- Design §7.3 viết "Người đã mua nhận ngay (CC-15)". Code chỉ làm vậy khi bản build bật quảng cáo: `rewardOffer` trả `'none'`
  khi `ADS_ENABLED` không đặt (`adService.ts:241`), `canGrantWithoutAd` cũng cần tầng 1 bật (`rules.ts:157`). Ở bản mặc định
  không ai nhận được đồ thưởng, kể cả người đã mua. Ở bản bật quảng cáo, Chồi / Cây chưa mua trên web (không có vị trí có
  thưởng) và iOS (`noop`) cũng không có cách nhận. Đây là câu (e) của P2-D2, chờ chốt.
- Design §7.3 trỏ `createRewards` ở `ads/rewards.ts:19`; trên `main` hàm ở `rewards.ts:24` (dòng 18–23 là chú thích).

## 5. Kiểm

| Lệnh | Kiểm |
|---|---|
| `pnpm test` | Bộ luật, cấu hình từ xa, `adService`, provider, giao diện |
| `pnpm build && pnpm ads:check` | Bản mặc định không có `adsbygoogle`, `googlesyndication`, `AdMob`, `ad-fake-` |
| `pnpm e2e` | `e2e/ads-off.spec.ts` trên bản mặc định; `e2e/ads.spec.ts` trên bản `ADS_ENABLED=true ADS_PROVIDER=fake` (cổng 4174, thư mục `apps/game/dist-ads-fake/`) |

### Thử trên máy Android (task 7.4, chưa làm)

Dùng **mã thử** ở mục 2, không bấm quảng cáo thật. Kiểm: Chồi chỉ có lời mời thưởng; Cây có đủ 3 vị trí; Mầm không có; bật chế
độ máy bay thì không có. Ghi kết quả vào báo cáo DoD.

## 6. Google Play và chính sách Families

- **Đối tượng (CC-6, đã chốt):** khai báo mọi nhóm tuổi, gồm cả "5 tuổi trở xuống" (Target audience and content). App có cả
  trẻ em và người lớn nên phải theo [Families Policy](https://support.google.com/googleplay/android-developer/answer/9893335).
- **Danh sách kiểm Families:**
  - [ ] Chỉ dùng SDK quảng cáo tự chứng nhận Families (AdMob `play-services-ads` 19.0.0+).
  - [ ] Không quảng cáo cá nhân hoá cho mọi nhóm (`npa`, cả Cây — CK-5); Chồi thêm cờ trẻ em, mức G (`treatmentFor` ở `rules.ts`).
  - [ ] Không toàn màn hình khi mở app (không hiện ở lần tổng kết đầu sau khi mở app).
  - [ ] Không gửi AAID: manifest bản quảng cáo bỏ quyền `AD_ID` (mục 7); kiểm manifest đã gộp.
  - [ ] Không bố cục gây bấm nhầm: banner ở đáy, cách nút gần nhất ≥ 16px; lời mời thưởng có "Thôi" ngang hàng.
  - [ ] Quảng cáo toàn màn hình đóng được (SDK AdMob lo).
  - [ ] Không nhiều vị trí quảng cáo trên một trang.
  - [ ] Hỏi tuổi trung lập: hồ sơ chọn nhóm tuổi không chọn sẵn; lên nhóm Cây trong Cài đặt phải qua cổng phụ huynh.
- AdSense không dùng trong app (WebView) — CC-11.
- **Tài khoản AdSense phải tắt Auto ads** (cả anchor / vignette): script `adsbygoogle.js` theo cài đặt của tài khoản, bật Auto
  ads thì quảng cáo có thể hiện ở mọi màn, mọi nhóm tuổi, kể cả lúc đang chơi — game không chặn được.
- Bản phát hành **không bao giờ** đặt `ADS_PROVIDER` (giá trị `fake` chỉ cho E2E). `vite.config.ts` từ chối build
  `ADS_PROVIDER=fake` khi thiếu `ADS_E2E=1` (chỉ `playwright.config.ts` đặt). Kiểm thêm trước khi đưa lên: tìm `ad-fake-` trong
  `apps/game/dist` phải không thấy (`pnpm ads:check` trên bản tắt quảng cáo).
- `VITE_ADS_CONFIG_URL` phải là `https://`; game bỏ qua địa chỉ khác (trừ localhost).
- Hồ sơ chép từ cài đặt bản cũ (trước khi có hồ sơ) mang nhóm tuổi mặc định, không phải câu trả lời: quảng cáo coi như Mầm cho
  tới khi người dùng chọn lại nhóm tuổi ở Cài đặt (qua cổng phụ huynh) — CC-7, `progress/ageAnswer.ts`.

## 7. App Android: AdMob

- **Plugin (CC-1, chủ sản phẩm duyệt thêm thư viện 2026-12-11):** `@capacitor-community/admob` **8.5.1**, ghim đúng bản (MIT,
  plugin cộng đồng chính thức của Capacitor). 8.5.1 là bản mới nhất của dòng 8.x (2026-11-28) và chạy với Capacitor 8
  (`@capacitor/core ^8.0.0`; app đang ở 8.6.3). Bản 9.0.0 (2026-12-02) đòi `@capacitor/core >= 9`, nên giữ 8.5.1 tới khi app
  lên Capacitor 9. Plugin mang Google Mobile Ads SDK 25.4.x (`play-services-ads`, SDK tự chứng nhận Families) và UMP 4.0.
- **Không có trong bản tắt quảng cáo:**
  - JS: `providers/index.ts` chỉ `import('./admob')` sau nhánh hằng `__ADS_ENABLED__`; `pnpm ads:check` tìm `AdMob` /
    `capacitor-community/admob` trong `dist`.
  - Android: `capacitor.config.ts` liệt kê plugin bằng `includePlugins` (`NATIVE_PLUGINS`), chỉ thêm AdMob khi
    `ADS_ENABLED=true` **lúc `cap sync`** (`build:app`). Không có thì `capacitor.settings.gradle` không có
    `:capacitor-community-admob`, app không có SDK AdMob. Thêm plugin Capacitor mới phải thêm vào `NATIVE_PLUGINS`
    (`scripts/capacitor-config.test.ts` báo lỗi khi lệch `package.json`).
  - `app/build.gradle` chỉ gộp `app/src/ads/AndroidManifest.xml` (khai `com.google.android.gms.ads.APPLICATION_ID` =
    `VITE_ADMOB_APP_ID`) khi `cap sync` đã đưa plugin vào. Thiếu `APPLICATION_ID` mà có SDK thì app thoát khi mở.
- **Quyền:** manifest quảng cáo bỏ `com.google.android.gms.permission.AD_ID` (`tools:node="remove"`): chính sách Families
  không cho gửi AAID của trẻ, và mọi nhóm đều không cá nhân hoá (CK-5) nên không cần. SDK thêm
  `ACCESS_NETWORK_STATE` (quyền thường, SDK cần để kiểm mạng trước khi xin quảng cáo): đây là quyền thứ hai ngoài `INTERNET`
  được phép, **chỉ** ở bản bật quảng cáo (docs/mobile-app.md mục 3).
- **Build bản có quảng cáo** (ở gốc repo, máy có Android SDK):

  ```bash
  ADS_ENABLED=true VITE_ADS_CONFIG_URL=https://<tên miền>/ads-config.json \
  VITE_ADMOB_UNIT_BANNER=… VITE_ADMOB_UNIT_INTERSTITIAL=… VITE_ADMOB_UNIT_REWARDED=… \
  pnpm --filter @study/game build:app
  cd apps/game/android && VITE_ADMOB_APP_ID=ca-app-pub-…~… ./gradlew bundleRelease
  ```

  Thử trên máy: dùng mã thử ở mục 2 cho cả 4 biến. Đổi `ADS_ENABLED` thì phải chạy lại `build:app` (cả `vite build` lẫn
  `cap sync`).
- **Provider** (`apps/game/src/ads/providers/admob.ts`):
  - Chỉ Android; iOS vẫn `noop` (chưa có dự án, chưa xử lý hỏi theo dõi ATT).
  - Không khởi tạo SDK lúc mở app: Hạt / Mầm / chưa có hồ sơ không bao giờ chạm SDK; Cây chỉ khởi tạo sau khi UMP cho phép.
    Cờ theo nhóm (CC-8) đặt bằng `AdMob.initialize` ngay trước mỗi yêu cầu khi cờ khác cờ đang áp: Chồi
    `tagForChildDirectedTreatment` + `tagForUnderAgeOfConsent`, mức `G`; Cây không cờ trẻ em, mức `T`. Gọi lại `initialize`
    thì plugin đặt lại `RequestConfiguration` (`AdMob.java` `setRequestConfiguration`), nên đổi nhóm tuổi có hiệu lực từ yêu
    cầu kế tiếp.
  - Mọi yêu cầu gửi `npa: true` (CK-5). Không gửi dữ liệu người chơi (không `ssv`, không từ khoá).
  - Có thưởng: `prepareRewardVideoAd` → `showRewardVideoAd`; chỉ báo `rewarded` khi plugin báo đã được thưởng, rồi chờ quảng
    cáo đóng mới trả lại âm thanh / màn chơi. Đóng sớm (`REWARDED_AD_CANCELLED`) hay sự kiện đóng / lỗi hiện đến trước →
    không thưởng.
  - Toàn màn hình: chờ sự kiện đóng (hoặc không hiện được); `ResultPanel` vẫn đi tiếp sau tối đa 60 giây.
  - Mất sự kiện đóng: provider vẫn trả sau tối đa 120 giây (`ADMOB_CLOSE_MAX_MS`), để âm thanh / màn chơi được trả lại và nút
    xem quảng cáo không bị khoá.
  - Quảng cáo toàn màn hình chỉ tải khi bé bấm "Màn tiếp" (chưa tải trước); mạng chậm thì nút chờ tới khi quảng cáo hiện.
  - Banner: thích ứng neo đáy (CC-5); `AdBanner.vue` được đặt chiều cao bằng banner theo sự kiện `bannerAdSizeChanged`, gỡ
    (`removeBanner`) khi rời bản đồ, mất mạng, mở Cài đặt / cổng phụ huynh.
  - UMP (CC-9), chỉ nhóm Cây: `requestConsentInfo` → `showConsentForm` khi cần → `canRequestAds`. `false` hoặc lỗi thì bộ
    luật trả `consent` (không quảng cáo). Vừa chuyển sang Cây thì chặn ngay tới khi UMP trả lời; UMP lỗi lúc mất mạng thì hỏi
    lại khi có mạng. UMP báo cần thì Cài đặt có nút "Tuỳ chọn quyền riêng tư quảng cáo"
    (`showPrivacyOptionsForm`, rồi đọc lại quyết định). Lưu ý: ở vùng có form, người dùng từ chối mục đích quảng cáo thì UMP
    vẫn có thể trả `canRequestAds = true` (Google phục vụ quảng cáo giới hạn); game theo đúng `canRequestAds` như CC-9.
- **Kiểm sau khi build bật quảng cáo** (máy có SDK): `capacitor.settings.gradle` có `:capacitor-community-admob`; manifest
  đã gộp (docs/mobile-app.md mục 3) có `APPLICATION_ID`, có `ACCESS_NETWORK_STATE`, **không** có `AD_ID`; app mở không thoát.
  Bản tắt quảng cáo: `capacitor.settings.gradle` không có AdMob, manifest đã gộp chỉ có `INTERNET`.
