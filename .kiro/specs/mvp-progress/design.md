# Tài liệu thiết kế — Tiến độ học MVP (mvp-progress)

> **Cập nhật 2026-11-18:** chủ sản phẩm đồng ý toàn bộ đề xuất — mọi chỗ ghi `(CC-n)` / `[CC-x]` / "Chặn bởi CC-n" nay là **đã chốt** theo đề xuất, trừ các điểm gắn nhãn **Còn mở** ở `requirements.md` (xem `../mvp-open-questions.md`).

> **Cập nhật 2026-11-19:** đồng bộ với code sau PR #5 (`feat/mvp-games`) và chốt CC-22, CC-23, SQLite, kho Đèn Pin
> (`requirements.md` mục "Điểm chốt thêm"). Các mục 1, 2, 3.3–3.5, 4.3, 6, 7, 9, 10 đã viết lại.

> Thiết kế dựa trên các **đề xuất** ở `requirements.md` mục "Chờ chốt". Chỗ nào phụ thuộc một câu chờ chốt thì ghi mã
> (CC-n). Chủ sản phẩm chọn khác thì sửa mục tương ứng trước khi code.

## 1. Tổng quan các lớp

```
packages/content/src/progress/   (CC-21: hàm TS thuần, chạy ở game + máy chủ, Vitest node)
  types.ts      ProgressDocV1, Mission, SyncRequestV1/SyncResponseV1, LevelRecordInput
  day.ts        dayKey(date), addDays, diffDays          — khoá ngày theo giờ máy (CC-15)
  record.ts     recordLevel(doc, input, ctx)             — ghi sao, ngày học, kết quả từng từ, quà Đèn Pin Mầm
  hints.ts      hintCount(doc), useHintIn(doc, ctx), addAdHints(doc, ctx)   — kho Đèn Pin (Yêu cầu 12)
  streak.ts     computeStreak(activeDays, today)         — chuỗi, kỷ lục, vé nghỉ (CC-14, CC-17)
  unlock.ts     levelStates(doc, regions), tierStates(doc, tiers) — khoá / mở / xong (CC-10, CC-11, CC-23)
  mission.ts    makeMission(doc, regions, today, lastSubject) (CC-13)
  merge.ts      mergeProgress(a, b)                      (CC-20)
  migrate.ts    migrateProgress(raw) → ProgressDocV1 | 'newer' | 'invalid'
packages/content/data/regions/*.json                     — vùng + màn (đã có từ mvp-games); thêm `tier`, `status`
packages/content/data/released-level-ids.json            — mã màn đã phát hành, không được mất

apps/game/src/db/                (theo medicine-management frontend/src/offline/db/)
  types.ts      Db (all / get / run / transaction)
  sqljs.ts      openSqlJs (WASM; test dùng bản trong bộ nhớ)
  index.ts      database(): web = sql.js + file lưu IndexedDB (gom ghi sau 300 ms); Android = @capacitor-community/sqlite
                (thêm ở spec mvp-android); useDatabase(db) cho test
  schema.ts     migrate(db): bảng schema_version + các bảng ở §3.3
apps/game/src/progress/          (lớp Vue mỏng)
  repo.ts       đọc / ghi gói qua Db, chuyển phiên bản, bản hỏng, chép localStorage cũ, báo giữa các tab
  store.ts      trạng thái phản ứng của hồ sơ đang chơi + các hành động
  clock.ts      now() thay được trong test
  playTime.ts   đếm phút chơi (CC-18)
apps/game/src/views/  ProfilePickerView, ProfileFormView, IntroView, IslandView (bản đồ + tầng + Chơi tự do), MissionCard, StreakBadge
apps/game/src/components/ParentGate.vue                   (CC-18, CC-19)
```

Nguyên tắc: Vue chỉ hiển thị và gọi hành động; mọi luật nằm ở `packages/content/src/progress/` (`AGENTS.md` mục 6).
Thư viện mới: `sql.js` (web); `@capacitor-community/sqlite` thêm ở spec `mvp-android`. Không router: tiếp tục biến `screen`
trong `App.vue`, thêm màn mới vào kiểu `Screen`.

## 2. Nội dung: vùng và màn

Dùng `Region` / `Level` / `GameKind` đã có (`packages/content/src/types.ts`, `data/regions/*.json`, kiểm bằng
`validateRegions` + `validateRegionShape`). Thêm (cùng kiểu với spec `content-sources` D-2, không bắt buộc để dữ liệu cũ vẫn
hợp lệ):

```ts
interface Region {
  tier?: string;                 // 'A1' | 'N5' | 'kids' …; thiếu = tầng đầu của đảo (MVP chỉ một tầng)
  status?: 'draft' | 'reviewed'; // thiếu = 'reviewed'; vùng 'draft' không hiện trên bản đồ (CC-23)
}
interface Level { kind?: 'boss' }  // CC-9: chỉ dùng từ giai đoạn 2
```

- Thứ tự tầng: `TIERS[subject]` trong `regions.ts`; `tiersOf(subject)`, `regionsOf(subject, tier)` (chỉ vùng `reviewed`).
- `released-level-ids.json`: test đỏ khi một mã từng phát hành biến mất khỏi `regions/*.json` (tiến độ khoá theo mã). Đổi tên
  màn chỉ đổi `titleVi`, không đổi `id`. Bản đầu ghi mọi mã màn hiện có của 3 đảo.
- **Chơi tự do (CC-22):** `freePlayContent(subject, game, openLevelIds)` gộp nội dung các màn đã mở của đảo cho một trò (như
  `islandContent` nhưng chỉ màn đã mở; chưa mở màn nào thì màn 1); id đuôi `-free`, kết quả không ghi sao màn. Trả `null`
  khi trò chưa chơi được (CC-24: câu / kana / mê cung chưa mở màn nào của trò, hoặc không có gì để chơi) → nút trò khoá.

## 3. Mô hình dữ liệu trên máy

### 3.1. Gói tiến độ của một hồ sơ (`ProgressDocV1`) — cũng là đơn vị đồng bộ

```ts
type DayKey = string;                      // 'YYYY-MM-DD' theo lịch giờ máy (CC-15)
type Iso = string;                         // thời điểm ISO 8601 có múi giờ

interface ProgressDocV1 {
  schema: 1;
  profileId: string;                       // crypto.randomUUID() (có trên https và localhost, kể cả WebView Capacitor)
  createdAt: Iso;
  profile: { ageGroup: AgeGroup; avatar: string; updatedAt: Iso; updatedBy: string };   // CC-3, không có biệt danh
  settings: Settings & { updatedAt: Iso; updatedBy: string };                           // CC-4, Settings của settings.ts:4-14
  levels: Record<string, { bestStars: 1 | 2 | 3; firstDoneAt: Iso }>;
  activeDays: DayKey[];                    // ngày học, tăng dần, không trùng (CC-14)
  missions: Record<DayKey, Mission>;       // giữ 14 ngày gần nhất
  introSeen: boolean;                      // CC-7
  hintGiftDays: DayKey[];                  // Yêu cầu 12: ngày Mầm đã nhận quà 1 Đèn Pin (hợp khi gộp, không nhân đôi)
  /** Bộ đếm theo từng máy: mỗi máy chỉ tăng phần của mình, nên gộp bằng max theo máy, cộng khi hiển thị. */
  byDevice: Record<string, DeviceCounters>;
}
interface DeviceCounters {
  plays: Record<string, number>;           // levelId → số lần xong
  items: Record<string, { seen: number; wrong: number; lastDay: DayKey }>;   // CC-16
  minutes: Record<DayKey, number>;         // CC-18, giữ 30 ngày
  hintsUsed: number;                       // Yêu cầu 12: chỉ tăng; kho = 3 + |hintGiftDays| + Σ adHints − Σ hintsUsed
  adHints: number;                         // Đèn Pin nhận từ quảng cáo có thưởng (spec quảng cáo gọi addAdHints)
}
interface Mission {
  createdAt: Iso;
  tasks: ({ id: string; kind: 'level'; levelId: string } | { id: string; kind: 'review'; itemIds: string[] })[];
  done: string[];                          // id của task đã xong
}
```

Không lưu chuỗi ngày, số vé, kỷ lục, cờ "đã mở": đều **tính lại** từ `activeDays` và `levels` (mục 4). Nhờ vậy gộp giữa
các máy chỉ cần gộp dữ liệu gốc.

### 3.2. Trạng thái riêng của máy (không đồng bộ)

```ts
interface DeviceStateV1 {
  schema: 1;
  deviceId: string;                        // UUID ngẫu nhiên, không gắn phần cứng
  profileIds: string[];                    // thứ tự hiện ở màn chọn hồ sơ, tối đa 4 (CC-2)
  activeProfileId: string | null;
  nicknames: Record<string, string>;       // CC-3: chỉ trên máy
  hints: { safariSaveShown: boolean };     // CC-6
  lastSubject: Record<string, Subject>;    // đảo chơi gần nhất của từng hồ sơ (CC-13)
}
```

### 3.3. Bảng SQLite (thay `localStorage`, chốt thêm 2026-11-18)

| Bảng | Cột | Ghi chú |
|---|---|---|
| `schema_version` | `version INTEGER` | `migrate()` chạy khi mở DB |
| `device_state` | `id = 1`, `doc TEXT` | `DeviceStateV1` dạng JSON |
| `progress` | `profile_id TEXT PRIMARY KEY`, `doc TEXT`, `updated_at TEXT` | `ProgressDocV1` dạng JSON, một dòng mỗi hồ sơ |
| `progress_corrupt` | `profile_id`, `raw TEXT`, `saved_at TEXT` | bản gốc không đọc được (Yêu cầu 8.2) |

Gói vẫn là JSON (đơn vị đồng bộ với máy chủ, §5): lưu nguyên gói, không tách bảng con. Dung lượng ước tính như bản đầu:
khoảng 12 KB / hồ sơ / năm ở MVP, vài trăm KB khi đủ nội dung — nhỏ với SQLite.

### 3.4. Ghi và giữa các tab (cập nhật 2026-11-20 sau review vòng 2)

- Mỗi tab có bản sql.js riêng trong bộ nhớ; cả file DB lưu vào IndexedDB. **Mọi lần lưu chạy trong khoá chung giữa các tab**
  (Web Locks `tomo-progress`, không có thì chạy thẳng): đọc file mới nhất → `mergeProgress` từng hồ sơ + trạng thái máy →
  áp lại các thao tác đang chờ của tab này (bộ đếm tăng được phát lại trên bản đã gộp, nên hai tab cùng tăng không mất lượt)
  → ghi các dòng đổi → lưu file → báo `BroadcastChannel('tomo-progress')`. Tab mở mới nghe kênh trước khi đọc file.
- Kết quả màn (`recordLevelResult`), xoá hồ sơ, Đèn Pin từ quảng cáo: lưu ngay và chờ lưu xong IndexedDB rồi mới trả về
  (Yêu cầu 5.3), chờ tối đa 5 giây (`RESULT_SAVE_WAIT_MS`) để IndexedDB treo không chặn bảng kết quả; lưu lỗi thì `unsaved`.
  Thao tác khác (cài đặt, chọn hồ sơ…) gom ghi 300 ms; `pagehide` / trang ẩn thì lưu ngay phần đang chờ.
- Một lần lưu giữ khoá tối đa 10 giây (`SAVE_TIMEOUT_MS`): IndexedDB treo (đọc file hoặc ghi) thì lần lưu đó báo lỗi, nhả
  khoá cho lần lưu sau / tab khác, bật `unsaved` (dải "chưa lưu được"); phần treo xong muộn không đụng phiên nữa (file đọc
  muộn được đóng, không gộp), thao tác vẫn giữ để lần sau lưu lại. Còn lại một rủi ro hiếm: lần ghi treo mà sau đó IndexedDB
  vẫn chốt thì lần lưu sau phát lại thao tác đó trên file đã có nó (bộ đếm có thể tính hai lần), như khi IndexedDB báo lỗi sau
  khi đã ghi.
- Rủi ro còn lại khi đóng trang: lần lưu lúc `pagehide` vẫn phải qua hàng lưu, khoá, đọc + gộp file rồi mới ghi IndexedDB;
  trang đóng hẳn (đóng tab, iOS tắt PWA) trước khi xong thì mất các thao tác "gom 300 ms" cuối (vd. hồ sơ vừa tạo, Đèn Pin,
  cài đặt). Kết quả màn và xoá hồ sơ đã lưu ngay nên không thuộc rủi ro này. Chưa rút ngắn đường này vì ghi thẳng mà bỏ qua
  khoá + gộp có thể ghi đè lần lưu của tab khác.
- Kho file IndexedDB dùng chung một kết nối cho DB của tab và mỗi lần đọc file mới nhất (`deviceFileStore`); tab khác cần nâng
  phiên bản IndexedDB thì kết nối này tự đóng.
- Giới hạn hồ sơ khi gộp: thao tác "thêm hồ sơ" được phát lại trên bản vừa gộp và bỏ nếu máy đã đủ 4 hồ sơ (CC-2), nên hai
  tab cùng thêm lúc 3/4 vẫn chỉ 4. Hồ sơ chép từ cài đặt bản cũ (CC-4) chỉ thêm khi máy chưa có hồ sơ nào, nên hai tab cùng
  mở lần đầu chỉ tạo một hồ sơ; tab kia vẫn xoá khoá cũ.
- Hồ sơ đã xoá: dấu xoá `DeviceStateV1.deleted` (id → thời điểm, chỉ trên máy, giữ mãi) để gộp không làm hồ sơ sống lại.
- `device_state` hỏng: chép bản gốc vào `progress_corrupt` với id `device_state` rồi mới tạo mới; `device_state` của bản mới hơn
  thì chỉ đọc, không ghi đè.
- `migrate()` không ghi khi DB đã mới nhất; lớp DB không tự lưu theo hẹn giờ (chỉ store quyết định khi lưu).
- Mở app: `main.ts` tải sql.js + `.wasm` trước (lần đầu qua mạng, sau đó từ precache), **rồi** mới tính 8 giây
  (`INIT_TIMEOUT_MS`) cho việc mở IndexedDB và nạp hồ sơ: giới hạn này dành cho IndexedDB treo, mạng chậm ở lần mở đầu không
  làm cả phiên chạy không lưu. Tải bộ máy quá 60 giây (`ENGINE_TIMEOUT_MS`), mở kho quá 8 giây, hoặc mở lỗi thì vẫn mở app ở
  chế độ "kho chưa sẵn sàng" (chơi được, không lưu) và bật `progress.storeOff`: dải báo đầu trang hiện
  `phrases.saveOff` ("Lần chơi này chưa lưu được tiến độ trên máy. Tải lại game để thử lại nhé.") suốt phiên, không im lặng.
  Kho mở xong muộn thì vẫn bỏ (không gắn giữa lúc đang chơi: bé đang chơi không hồ sơ, gắn vào sẽ đổi màn đột ngột).

### 3.5. Đọc, ghi, chuyển phiên bản (`repo.ts`)

1. Mở app: `database()` + `migrate()`; đọc `device_state`, chưa có thì tạo `deviceId`.
2. Lần đầu có DB mà còn `localStorage` cũ (`tomo.settings.v1`): tạo hồ sơ đầu từ cài đặt cũ (CC-4), ghi DB, xoá khoá cũ sau
   khi ghi thành công.
3. Đọc gói: `migrateProgress(JSON.parse(doc))`: `'invalid'` → chép vào `progress_corrupt`, dùng gói trống, `console.warn` mã
   hồ sơ (không nội dung); `'newer'` → chỉ đọc, không ghi đè, báo cập nhật game (Yêu cầu 9.5).
4. Mỗi hành động (`recordLevel`, dùng Đèn Pin, đổi cài đặt…): gói mới bằng hàm thuần → `run` ngay, **trước khi** hiện bảng
   kết quả (Yêu cầu 5.3); lưu file IndexedDB theo §3.4.
5. Sau màn đầu tiên xong: `navigator.storage?.persist?.()` một lần; kết quả không ảnh hưởng luồng chơi.

## 4. Luật (hàm thuần)

### 4.1. Ghi kết quả màn — `recordLevel(doc, input, { deviceId, now, ageGroup })`

- `input` lấy từ `LevelResult` (§6): `{ levelId, stars, firstTry, wrong, hinted }`; màn tự do / ôn tập không có sao màn.
- `levels[id].bestStars = max(cũ, input.stars)`; `firstDoneAt` giữ lần đầu (chỉ màn thật).
- Thêm `dayKey(now)` vào `activeDays` (CC-14).
- `byDevice[deviceId].plays[id] += 1`; mỗi id trong `firstTry ∪ wrong ∪ hinted`: `seen += 1`; trong `wrong`: `wrong += 1`;
  `lastDay` (CC-16).
- Quà Đèn Pin (Yêu cầu 12): nhóm Mầm, `dayKey(now)` chưa có trong `hintGiftDays` → thêm vào (kho +1).
- Đánh dấu task của nhiệm vụ hôm nay: task `level` cùng `levelId`, hoặc task `review` khi `result.levelId` là mã ôn tập
  (`review-<DayKey>`).
- Cắt `missions` cũ hơn 14 ngày, `minutes` cũ hơn 30 ngày (cắt ở lúc ghi, không cắt trong `mergeProgress`).

### 4.2. Chuỗi và vé nghỉ — `computeStreak(activeDays, today)` (CC-14, CC-15, CC-17)

```
vé = 1; chuỗi = 0; kỷ lục = 0; bù = []
duyệt các ngày học d theo thứ tự:
  khoảng trống g = số ngày giữa ngày học trước và d (không kể hai đầu)
  nếu g > 0: nếu g ≤ vé thì vé -= g, thêm các ngày trống vào bù; ngược lại chuỗi = 0
  chuỗi += 1; kỷ lục = max(kỷ lục, chuỗi)
  nếu chuỗi > 0 và chuỗi % 7 == 0 thì vé = min(2, vé + 1)
sau ngày học cuối: khoảng trống tới HÔM QUA (hôm nay chưa chơi không làm đứt chuỗi) xử lý như trên
trả { current: chuỗi, best: kỷ lục, tickets: vé, coveredDays: bù, playedToday }
```

- Ngày được vé bù giữ chuỗi nhưng không cộng vào số chuỗi.
- `coveredDays` mới (so với lần mở trước, lưu ở bộ nhớ phiên) → Tomo báo "Vé nghỉ đã giữ chuỗi" (Yêu cầu 7.3).
- Hàm chạy O(số ngày học); 10 năm ≈ 3.650 phần tử, không đáng kể.
- Đổi luật vé sau này thì chuỗi cũ được tính lại theo luật mới: chấp nhận, ghi vào ghi chú phát hành.

### 4.3. Luật mở — `levelStates(doc, map)` (CC-10, CC-11, CC-12)

- Màn `i` của vùng mở khi `i = 0` và vùng mở, hoặc màn `i − 1` có trong `doc.levels`.
- Vùng 1 mở; vùng `k` mở khi màn cuối của vùng `k − 1` có trong `doc.levels`.
- Màn đã có trong `doc.levels` luôn là "xong" (không bao giờ khoá lại, Yêu cầu 4.2), kể cả khi nó không còn thoả luật trên
  vì nội dung chèn thêm màn.
- Không đọc `ageGroup`: đổi nhóm tuổi không đổi trạng thái (CC-12).
- Tầng (CC-23): `tierStates` — tầng đầu mở; tầng `t` mở khi màn cuối của vùng cuối tầng `t − 1` có trong `doc.levels`; luật
  màn / vùng ở trên áp trong từng tầng (vùng đầu của tầng mở khi tầng mở). Vùng `draft` bỏ qua khi tính.
- Trả thêm `nextLevelId` (màn mở đầu tiên chưa xong) cho nút "chơi tiếp" và "Màn tiếp".

### 4.4. Nhiệm vụ hôm nay — `makeMission(doc, maps, today, lastSubject)` (CC-13)

- Đã có `missions[today]` thì trả lại, không tạo lại.
- 3 task `level`: duyệt đảo `lastSubject` trước rồi các đảo còn lại theo `subjects` (`decks.ts:12`); lấy màn mở chưa xong,
  thiếu thì màn mở chưa đủ 3 sao, thiếu nữa thì màn có sao thấp nhất. Không lặp màn.
- 1 task `review`: tối đa 8 từ (Mầm 5, theo `MATCH_CONFIG`/`RAIN_CONFIG` của nhóm) từ các màn đã chơi, xếp theo
  `wrong / seen` giảm dần rồi `lastDay` cũ trước; chưa chơi màn nào thì lấy từ màn 1 của đảo `lastSubject`.
- Tất định: cùng đầu vào cho cùng kết quả (không dùng `Math.random`), để test được và hai máy cùng ngày ra gần giống nhau.

### 4.5. Thời gian chơi (CC-18)

`playTime.ts` cộng giây khi đang ở màn chơi và `document.visibilityState === 'visible'`, ghi vào
`byDevice[deviceId].minutes[today]` mỗi phút. Luật nhắc là hàm thuần `playLimit(ageGroup, minutesToday, extraGranted)` →
`'none' | 'remind' | 'gate'`.

Qua cổng phụ huynh (`grantExtraTime`) chỉ cộng 20 phút thêm khi lúc đó hồ sơ còn bị khoá (`playLocked()`): khoá giữa lượt
lúc gần nửa đêm mà qua cổng sau nửa đêm thì ngày mới chưa hết giờ, chỉ mở khoá, không cộng phút thêm vào ngày mới.

## 5. Hợp đồng đồng bộ với `mvp-accounts`

### 5.1. Gói gửi

```ts
interface SyncRequestV1  { schema: 1; deviceId: string; docs: ProgressDocV1[] }
interface SyncResponseV1 { schema: 1; docs: ProgressDocV1[] }   // mọi hồ sơ của tài khoản, đã gộp
// Chốt 2026-11-18 (mvp-accounts CC-13): hồ sơ đã bị xoá ở máy khác; máy nhận hỏi người chơi, không tự xoá
//   interface SyncResponseV1 { schema: 1; docs: ProgressDocV1[]; deletedProfileIds?: string[] }
```

Đường dẫn, xác thực, giới hạn tần suất, lưu trữ (một dòng `jsonb` cho mỗi cặp tài khoản + `profileId`) thuộc `mvp-accounts`.
Spec này chỉ cam kết kiểu và hàm:

- Máy chủ, với mỗi gói nhận: `migrateProgress` → `mergeProgress(bản đang lưu, gói nhận)` → lưu → trả mọi hồ sơ của tài khoản.
- Máy, với mỗi gói nhận về: `mergeProgress(bản trên máy, gói về)`; hồ sơ chưa có trên máy thì thêm vào `profileIds` (vượt
  4 hồ sơ thì vẫn lưu, màn chọn cuộn được; giới hạn 4 chỉ chặn tạo mới).
- **Đăng nhập lần đầu** (quyết định 2): cùng một lời gọi, gửi mọi hồ sơ trên máy. Không có bước riêng.
- Gửi lại cùng gói nhiều lần không đổi kết quả (hàm gộp chạy lại không đổi), nên mạng chập chờn cứ gửi lại.
- Máy chủ nên kiểm kích thước gói (đề xuất cho `mvp-accounts`: ≤ 512 KB mỗi gói) và giữ nguyên `levelId` / `itemId` lạ
  (nội dung bản mới hơn).

### 5.2. Quy tắc gộp `mergeProgress(a, b)` (CC-20, cùng `profileId`)

| Trường | Cách gộp |
|---|---|
| `createdAt` | sớm hơn |
| `profile`, `settings` | bản có `updatedAt` sau hơn; bằng nhau thì `updatedBy` (deviceId) lớn hơn theo thứ tự chuỗi |
| `levels[id]` | `bestStars` lớn hơn, `firstDoneAt` sớm hơn |
| `activeDays` | hợp, sắp xếp |
| `missions[day]` | `tasks` của bản `createdAt` sớm hơn; `done` = hợp, bỏ id không có trong `tasks` đã chọn |
| `introSeen` | hoặc (OR) |
| `hintGiftDays` | hợp, sắp xếp (quà một ngày không bị nhân đôi khi hai máy cùng tặng) |
| `byDevice[dev]` | từng số đếm lấy **max** (mỗi máy chỉ tăng phần của nó, gồm `hintsUsed`, `adHints`); `lastDay` lấy muộn hơn |

Tính chất phải có test: `merge(a,b) = merge(b,a)`, `merge(a, merge(b,c)) = merge(merge(a,b), c)`, `merge(a,a) = a`; gộp không
làm giảm `bestStars`, không bớt `activeDays`. Test bảng bằng các gói mẫu dựng tay (không thêm thư viện kiểm tính chất).

### 5.3. Phiên bản

- `schema` là số nguyên; bản sau thêm trường thì tăng số và thêm một bước vào `migrateProgress` (chỉ nâng lên, không hạ xuống).
- Máy chủ luôn chạy bản `@study/content` mới nhất, nên nhận được gói cũ. Máy cũ nhận gói mới hơn: `'newer'`, không ghi đè.
- Xoá hồ sơ đã đồng bộ (bản ghi "đã xoá" để máy khác không gửi lên lại) thuộc `mvp-accounts`; spec này chỉ xoá trên máy.

### 5.4. Quyền riêng tư

Gói đồng bộ chỉ có: mã ngẫu nhiên (`profileId`, `deviceId`), nhóm tuổi, mã hình đại diện, cài đặt, mã màn, sao, ngày học,
số đếm theo từ. Không có biệt danh (CC-3), email, số điện thoại, vị trí, thông tin máy. Có cần phụ huynh đồng ý trước khi gửi
gói của hồ sơ Mầm/Chồi lên máy chủ hay không phụ thuộc **Q-5**; `mvp-accounts` phải xử lý trước khi bật đồng bộ.
Spec này không gửi gì ra mạng.

## 6. Hợp đồng với các trò chơi (`mvp-games`)

Dùng `LevelResult` đã có (`apps/game/src/games/result.ts`): `levelId?`, `game`, `stars`, `firstTry`, `wrong`, `usedHint`,
`hinted?`. Không đổi các trò.

- `App.vue` truyền `level` thật (`findLevel`) thay cho `islandContent`; màn có từ mới vẫn nối Viết Lại Từ và gộp kết quả như
  hiện nay; **ghi tiến độ khi màn xong hẳn** (sau Viết Lại Từ nếu có, mvp-games CK-6): `recordLevel(doc, { levelId, stars,
  firstTry, wrong, hinted }, ctx)`.
- Kết quả từng từ (CC-16): `seen` cho mọi id trong `firstTry ∪ wrong ∪ hinted`, `wrong` cho id trong `wrong`.
- Đèn Pin: `hints.ts` của game đọc / trừ qua `store` (kho của hồ sơ, Yêu cầu 12) thay cho biến trong bộ nhớ.
- "Màn tiếp": `App.vue` `provide` bước tiếp `{ label: 'Màn tiếp', go }` khi màn sau đã mở (dùng `components/nextStep.ts`, như
  "Tiếp: Viết Lại Từ" và "Tiếp: Mê cung sau"); "Về đảo" quay lại bản đồ, cuộn tới màn vừa chơi.
- Chơi tự do (CC-22) và trận ôn tập (`review-<DayKey>`, CC-13): không ghi sao màn; ghi ngày học + kết quả từng từ.
- Thời gian chơi (CC-18) do `playTime.ts` đếm khi đang ở màn trò, không lấy từ `LevelResult`.

## 7. Màn hình

| Màn | Thành phần | Ghi chú |
|---|---|---|
| Chọn hồ sơ | `ProfilePickerView.vue` | Lưới hình đại diện to (≥ 96px), biệt danh dưới hình; Mầm chạm thì chọn hồ sơ, đọc biệt danh (hoặc tên hình) xong mới sang màn sau (tối đa 1,5 giây). Nút "Thêm hồ sơ" (ẩn khi đủ 4) |
| Tạo / sửa hồ sơ | `ProfileFormView.vue` | Bước 1 nhóm tuổi (dùng lại danh sách `ages`, `SettingsView.vue:9-13`), bước 2 hình đại diện, bước 3 biệt danh (tuỳ chọn) |
| Cảnh mở đầu | `IntroView.vue` | Khung hình theo lượt đọc `speaker.say`, phụ đề, nút "Bỏ qua" (CC-7) |
| Trang chủ | `HomeView.vue` | Thêm: chip hồ sơ (đổi hồ sơ), `StreakBadge` (chuỗi, kỷ lục, vé), `MissionCard`, tổng sao mỗi đảo thay cho "n từ" (`HomeView.vue:44`) |
| Bản đồ đảo | `IslandView.vue` | Hàng nút tầng ở đầu (CC-23); vùng và nút màn của tầng đang chọn; dọc trên điện thoại (đường đi zigzag), ngang trên máy tính; vùng xong có màu, vùng chưa xong xám nhạt; nút "Chơi tự do" (CC-22) mở danh sách trò hiện có (`gamesFor`) |
| Kết quả | `ResultPanel.vue` | Nút "Màn tiếp" qua `nextStep` (§6), không thêm prop |
| Cài đặt | `SettingsView.vue` | Cài đặt của hồ sơ đang chơi; "Xem lại phim mở đầu"; "Xoá hồ sơ" qua `ParentGate` |
| Cổng phụ huynh | `ParentGate.vue` | Phép cộng / nhân hai chữ số, đọc to câu "Nhờ bố mẹ giúp nhé"; dùng cho CC-18, CC-19 |

Luồng `App.vue`: mở app → (chưa có hồ sơ) tạo hồ sơ → (chưa xem) cảnh mở đầu → trang chủ; (≥ 2 hồ sơ) chọn hồ sơ trước.
Đổi màn vẫn đưa focus về tiêu đề (`App.vue:22-26`), trừ khi đang mở hộp thoại (lớp nghỉ, cổng phụ huynh, hộp nhắc Safari):
màn bên dưới `inert`, focus ở hộp thoại. Hộp nhắc Safari mở lúc về đảo; đóng thì focus về nút màn vừa chơi, không có (Chơi
tự do, ôn tập) thì về tiêu đề đảo.

Mầm "đọc tên rồi mới làm" (Yêu cầu 11.2: nút rời màn, nút màn, chọn hồ sơ, "Chơi" của nhiệm vụ; `components/readLabel.ts`):
chờ đọc xong tên, tối đa 1,5 giây (tên màn 4 giây); bấm lại nút đó trong lúc đọc thì bỏ qua; bấm một nút biết nói khác (lời đó
cắt tên đang đọc) thì lần bấm sau thắng, việc đang chờ bỏ; rời màn thì bỏ.

Trợ năng: nút màn là `<button>` có `aria-label` "Màn 3, 2 trên 3 sao" / "Màn 4, đang khoá"; khoá có biểu tượng 🔒 và nhãn,
không chỉ dựa vào màu; bàn phím đi được qua các nút theo thứ tự vùng.

## 8. Nghe và song ngữ

- Câu mới thêm vào `phrases.ts`: chào hồ sơ, chọn nhóm tuổi, chọn hình, màn đang khoá, màn tiếp, nhiệm vụ hôm nay, xong nhiệm
  vụ, chuỗi ngày, vé nghỉ đã giữ chuỗi, chuỗi về 0 (động viên), nhắc nghỉ, cổng phụ huynh, nhắc giữ tiến độ, hết chỗ lưu, lời
  cảnh mở đầu. Số đọc ghép từ câu có sẵn (ví dụ "Chuỗi" + số) để không phải tạo âm thanh cho mọi con số; số chưa có file thì
  dùng giọng của máy (kịch bản 10.3).
- `collectSpeech` gom thêm tên vùng (`titleVi` đọc tiếng Việt, `titleTarget` đọc bằng ngôn ngữ đảo).
- Biệt danh do người chơi gõ: đọc bằng giọng của máy (kịch bản 10.3), không tạo sẵn.

## 9. Offline

- Mọi file mới (hình đại diện, khung cảnh mở đầu) nằm trong precache (`apps/game/vite.config.ts`, đuôi json / png / svg đã có).
  Thêm đuôi `wasm` vào `globPatterns` cho file của sql.js; E2E offline kiểm mở DB khi mất mạng.
- Không có lời gọi mạng nào trong spec này.

## 10. Test

| Lớp | Công cụ | Nội dung chính |
|---|---|---|
| `progress/*.ts` | Vitest (node) | `dayKey` qua nửa đêm và đổi giờ; `recordLevel` (sao chỉ tăng, ngày học, đếm theo máy, đánh dấu nhiệm vụ, cắt dữ liệu cũ); `computeStreak` (liên tiếp, trống 1/2/3 ngày với 0/1/2 vé, nhận vé ở ngày 7/14, tối đa 2, hôm nay chưa chơi); `levelStates` (màn đầu, mở lần lượt, mở vùng, chèn màn mới, đổi nhóm tuổi); `makeMission` (tất định, thiếu màn, hồ sơ mới); `mergeProgress` (từng trường + ba tính chất); `migrateProgress` (hỏng, mới hơn, thiếu trường); `tierStates`; kho Đèn Pin (quà Mầm một lần mỗi ngày, gộp không nhân đôi); mã đã phát hành không mất |
| `apps/game/src/db/*`, `apps/game/src/progress/*` | Vitest (jsdom) + sql.js trong bộ nhớ (`useDatabase`) | `migrate()`; chuyển `tomo.settings.v1`; bản hỏng vào `progress_corrupt`; `QuotaExceededError` khi lưu IndexedDB (giả); `BroadcastChannel` gộp hai tab; `persist()` có / không có / từ chối; kho Đèn Pin sau tải lại |
| Màn Vue | Vitest (jsdom), `vi.mock('../audio')` theo `games.test.ts` | chọn / tạo / xoá hồ sơ, cổng phụ huynh, bản đồ (khoá, sao, chơi tiếp), nhiệm vụ, chuỗi, kết quả có "Màn tiếp", câu đọc cho Mầm |
| E2E | Playwright (`desktop` + `phone`) | `progress.spec.ts`: tạo hồ sơ → chơi màn 1 → sao → mở màn 2 → tải lại vẫn còn; hai hồ sơ tách biệt; nhiệm vụ; chuỗi với đồng hồ giả (`page.clock`); `offline.spec.ts` mở rộng: tắt mạng → tạo hồ sơ, chơi, tải lại vẫn còn sao |

Đồng hồ: logic nhận `today`/`now` làm tham số; Vue lấy từ `clock.ts` để test thay được; E2E dùng `page.clock.setFixedTime`.
