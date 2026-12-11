# Quảng cáo

> Spec: [.kiro/specs/mvp-ads/](../.kiro/specs/mvp-ads/). Kịch bản mục 10.5, quyết định Q-11, Q-12, Q-16, Q-22.
> Viết ngày 2026-12-01. **Chưa có provider AdMob cho app** (task 7, chờ dự án Capacitor của `mvp-android`): trên app hiện
> dùng `noop` (không quảng cáo). Web dùng AdSense.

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
| `VITE_ADMOB_*` | Mã AdMob (app) — dùng khi làm task 7 |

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

## 5. Kiểm

| Lệnh | Kiểm |
|---|---|
| `pnpm test` | Bộ luật, cấu hình từ xa, `adService`, provider, giao diện |
| `pnpm build && pnpm ads:check` | Bản mặc định không có `adsbygoogle`, `googlesyndication`, `AdMob`, `ad-fake-` |
| `pnpm e2e` | `e2e/ads-off.spec.ts` trên bản mặc định; `e2e/ads.spec.ts` trên bản `ADS_ENABLED=true ADS_PROVIDER=fake` (cổng 4174, thư mục `apps/game/dist-ads-fake/`) |

### Thử trên máy Android (khi có task 7)

Dùng **mã thử** ở mục 2, không bấm quảng cáo thật. Kiểm: Chồi chỉ có lời mời thưởng; Cây có đủ 3 vị trí; Mầm không có; bật chế
độ máy bay thì không có. Ghi kết quả vào báo cáo DoD.

## 6. Google Play và chính sách Families

- **Đối tượng (CC-6, đã chốt):** khai báo mọi nhóm tuổi, gồm cả "5 tuổi trở xuống" (Target audience and content). App có cả
  trẻ em và người lớn nên phải theo [Families Policy](https://support.google.com/googleplay/android-developer/answer/9893335).
- **Danh sách kiểm Families:**
  - [ ] Chỉ dùng SDK quảng cáo tự chứng nhận Families (AdMob `play-services-ads` 19.0.0+).
  - [ ] Không quảng cáo cá nhân hoá cho mọi nhóm (`npa`, cả Cây — CK-5); Chồi thêm cờ trẻ em, mức G (`treatmentFor` ở `rules.ts`).
  - [ ] Không toàn màn hình khi mở app (không hiện ở lần tổng kết đầu sau khi mở app).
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
