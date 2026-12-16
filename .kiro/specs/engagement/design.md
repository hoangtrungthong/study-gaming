# Thiết kế — engagement

> Viết ngày 2026-12-15, theo `requirements.md` (EN-Q1…EN-Q29 chốt (a)). Mọi hàm luật là hàm thuần trong
> `packages/content/src/progress/`, nhận `now` / `today`, không gọi đồng hồ; lớp Vue ở `apps/game/src/progress/store.ts` gọi chúng.

## 1. Tổng quan

| Phần | Luật (`packages/content`) | Màn / chỗ hiện (`apps/game`) |
|---|---|---|
| Hạt Sáng + mục tiêu ngày | `progress/xp.ts` | Vòng mục tiêu ở `HomeView.vue`; chọn mục tiêu ở Góc phụ huynh, Cài đặt |
| Làm mới trên từ đã có | `progress/wordOfDay.ts`, `progress/themeWeek.ts`, chọn từ Chơi tự do | Thẻ "Từ của ngày" ở trang chủ; nút "Thử thách tuần"; thẻ kiến thức câu thứ hai |
| Kiểm tra vượt vùng | `progress/skipTest.ts`, `unlock.ts` | Nút "Thử vượt" trên bản đồ, màn `SkipTestView.vue` |
| Đèn Năng Lượng | `progress/energy.ts` | Đèn trên đầu màn chơi (Cây), lời nhắc hết đèn |
| Bảng tuần | `progress/xp.ts` (`weekXp`) | Màn `WeekBoardView.vue` |
| Gói nội dung tải về | §7 (thiết kế sau) | — |

## 2. Gói 6 (EN-Q27)

`PROGRESS_SCHEMA = 6`. Gói 1…5 đọc được; mọi trường mới **tuỳ chọn**, thiếu = mặc định, nên gói 5 lên 6 không thêm gì.

```ts
interface DeviceCounters {            // thêm vào bộ đếm theo máy
  /** Hạt Sáng theo ngày của máy này, giữ 30 ngày (như `minutes`). Chỉ tăng. */
  xp?: Record<DayKey, number>;
  /** Tổng Hạt Sáng máy này từng ghi. Chỉ tăng. */
  xpTotal?: number;
  /** Vùng đã thử vượt theo ngày (EN-Q22), giữ 14 ngày. */
  skipTries?: Record<DayKey, string[]>;
}

interface ProgressDocV6 extends Omit<ProgressDocV5, 'schema'> {
  schema: 6;
  /** regionId → lần vượt đạt (EN-Q19, EN-Q20). */
  skips?: Record<string, { at: Iso; score: number }>;
  /** Đèn Năng Lượng (EN-Q9): số đèn còn lúc `at`; hồi tính từ `at`. */
  energy?: EnergyState;
}

interface EnergyState extends EditStamp { lamps: number; at: Iso }
```

Cài đặt mới (trong `settings`, kiểu của game): `dailyGoal?: 20 | 40 | 60 | 100` (thiếu = 40), `energyOn?: boolean` (thiếu = bật,
chỉ có tác dụng với Cây). Thêm `SETTINGS_V6_KEYS = ['dailyGoal', 'energyOn']`, `SETTINGS_V6_SCHEMA = 6`; `keepNewSettings` giữ
cả hai danh sách khi gói gửi lên cũ hơn mốc tương ứng (như phase-2 P2-4).

### 2.1 Gộp

| Trường | Luật | Lý do |
|---|---|---|
| `xp`, `xpTotal`, `skipTries` | theo máy: `xp` max theo ngày, `xpTotal` max, `skipTries` hợp theo ngày | mỗi máy chỉ tăng phần của mình (như `minutes`) |
| `skips` | hợp; cùng vùng giữ lần đạt sớm hơn (so nội dung khi trùng lúc) | thứ tự toàn phần → giao hoán, kết hợp |
| `energy` | bản sửa sau cùng (`latest`) | trạng thái một khối, sai lệch nhỏ giữa máy chấp nhận được (tối đa vài đèn) |

Hạt Sáng hiển thị = tổng theo máy (`Σ byDevice[d].xp[day]`), giống phút chơi.

**Dấu sửa ở tương lai (chủ sản phẩm chốt 2026-12-15).** Máy chạy giờ trước ghi `updatedAt` ở tương lai; bản đó thắng mọi bản
sửa thật sau nó cho tới ngày đó. Vì vậy `migrateProgress(raw, now)` (`now` bắt buộc) kẹp mọi dấu sửa muộn hơn `now` + 5 phút
(`FUTURE_STAMP_SLACK_MS`) về `now`, giữ `updatedBy`. Áp cho mọi trường gộp theo bản sửa sau cùng: `profile`, `settings`, thẻ
`srs` (cả thẻ gói 2…4), `decor.room`, `energy`. `mergeProgress` không đổi (vẫn giao hoán, kết hợp).

- Máy chủ (`SyncService`) đọc `Clock` một lần cho cả yêu cầu: kẹp gói gửi lên, và trả giờ đó ở `SyncResponseV1.serverNow`
  (trường tuỳ chọn, app cũ bỏ qua). Dòng đang lưu và gói trả về đọc bằng `migrateProgress(raw, now, 'missing')`: dấu tương lai
  của dòng lưu từ trước bản sửa coi như sớm nhất (`MISSING_STAMP_AT`), nên mọi bản gửi lên thắng nó (chốt 2026-12-16).
- Game kẹp gói đọc từ SQLite (`readProgressRows`, `readNewer`) theo giờ máy; gói nhận từ máy chủ kẹp theo `serverNow` khi đọc
  được, không thì giờ máy.
- Máy chạy trước giờ máy chủ (cách (a), chốt 2026-12-15 / 2026-12-16): `account/sync.ts` ghi giờ máy lúc gửi;
  `receiveSyncedDocs` tính độ lệch = giờ máy lúc gửi − `serverNow` (`clockOffset`). `serverNow` thiếu, không phải giờ ISO, hoặc
  lệch quá một năm (`CLOCK_OFFSET_MAX_MS`, cả hai chiều) thì coi như sai: không dời, giữ độ lệch cũ. Lệch không quá 5 phút thì
  bỏ độ lệch. Lệch hơn thì:
  - lưu độ lệch (`clockOffsetMs`) và mốc "đã dời tới đâu" (`clockShiftedTo`, giờ máy) trong trạng thái máy, bền qua lần mở app;
  - dời mọi dấu sửa do chính máy này ghi (`updatedBy` = mã máy) mà chưa dời (muộn hơn mốc, không muộn hơn giờ nhận) đi đúng độ
    lệch (`shiftOwnStamps`), kể cả bản sửa cũ hơn giờ máy chủ (chơi offline nhiều ngày); dấu của máy khác không dời. Rồi mốc
    lên giờ nhận (mốc không lùi), nên nhận lại không dời thêm;
  - đo theo lúc gửi và dời (không kẹp về một mốc) giữ thứ tự bản sửa: bản sửa lúc chờ phản hồi hoặc ở tab khác ra sau bản máy
    chủ vừa lưu, không bị mất;
  - `docsForSync` dời dấu của máy này muộn hơn mốc theo độ lệch đã lưu, nên phản hồi bị mất không làm gửi lại mốc tương lai.
- Hai tab: khi gộp với file, bên có mốc cũ hơn dời phần dấu của máy này nằm giữa hai mốc rồi mới gộp; mốc mới hơn được giữ. Hành
  động chưa lưu của tab chưa biết lần dời được dời trong khoảng (mốc − độ lệch, mốc] sau khi chạy lại.
- Rủi ro còn lại: hành động chưa lưu lâu hơn độ lệch lúc tab kia dời thì không được dời; đồng hồ chỉnh lại rồi lại chạy trước
  nhưng ít hơn lần trước (dấu mới vẫn trước mốc cũ) thì không được dời; lần dời đầu tiên (chưa có mốc) dời cả dấu ghi lúc đồng hồ
  còn đúng; lần đồng bộ đầu tiên (chưa biết độ lệch) vẫn gửi mốc tương lai và máy chủ kẹp về giờ của nó.
- Lỗi 413: máy đặt `account.syncError = 'too_large'` (lưu `account_state`), Góc phụ huynh và màn Tài khoản hiện
  `phrases.accountTooLarge` ("Dữ liệu quá lớn, chưa đồng bộ được."); trẻ không thấy (không vào dải báo của `App.vue`).
- `energy.at` không kẹp: `settle` coi `at` xa hơn một ngày trong tương lai là đầy, gần hơn thì đèn chưa hồi tới mốc đó (như giờ
  máy lùi, §6).
- Trần cỡ gói sau gộp: máy chủ kiểm byte (`SYNC_MAX_DOC_BYTES`) và số thẻ ôn (`SYNC_MAX_SRS_CARDS`) của gói đã gộp trước khi ghi,
  quá thì 413 `doc_too_large`, cả lần đồng bộ không ghi gì (như gói gửi lên quá trần).

### 2.2 Đọc gói (`migrate.ts`)

`readCounters` đọc `xp` (số nguyên 0…`XP_DAY_MAX` = 2.000 mỗi ngày, bỏ số lạ), `xpTotal` (0…10⁷), `skipTries` (khoá ngày hợp lệ,
mã vùng dạng chuỗi; chốt 2026-12-15: bỏ khoá ngày muộn hơn ngày của `now` + 1, rồi chỉ giữ 14 khoá ngày gần nhất
`SKIP_TRIES_KEEP_DAYS`, mỗi ngày tối đa 20 mã `SKIP_TRIES_DAY_IDS_MAX` (mã vùng có trong nội dung `regions` giữ trước, mã lạ bị
bỏ trước; kết quả tăng dần), bỏ mã dài hơn 32 ký tự `SKIP_TRIES_ID_MAX_LEN`; cắt khi đọc, gộp vẫn là hợp). `readSkips` kiểm `score` 0…`SKIP_QUESTIONS`, `at` ISO. `readEnergy` kẹp `lamps` 0…`ENERGY_MAX`.

## 3. Hạt Sáng (`progress/xp.ts`)

```ts
export const XP = { level: 10, perStar: 2, review: 10, typing: 5, mission: 10, free: 2, theme: 15 } as const;
export const DAILY_GOALS = [20, 40, 60, 100] as const;
export const DEFAULT_DAILY_GOAL = 40;

/** Điểm của một lượt, theo loại lượt (mã màn) và việc màn đã xong trước đó chưa. */
export function xpForRun(input: LevelRecordInput, firstTime: boolean): number;
export function dayXp(doc, day): number;           // Σ theo máy
export function weekXp(doc, monday): number;       // 7 ngày từ thứ Hai
export function goalOf(settings): DailyGoal;       // kẹp vào DAILY_GOALS
```

- `xpForRun`: màn thật / màn trùm `10 + 2 × sao`, chơi lại `floor(/2)`; `review-…` phần 1 → 10, phần khác → 0; `typing-…` bài →
  5, `typing-speed` → 5; `-free` → 2; thử thách tuần → `XP.theme`; kiểm tra vượt vùng → 0 (không "cày").
- `recordLevel` cộng `xpForRun` vào `byDevice[máy].xp[today]` và `xpTotal`; cắt ngày cũ hơn 30 ngày.
- Nhiệm vụ ngày xong lần đầu trong ngày (chỗ `markMissions` làm task cuối thành xong) cộng `XP.mission` một lần: kiểm trước / sau.
- Mục tiêu đạt = `dayXp(today) ≥ goalOf(settings)`. Lời chúc mừng phát ở lớp Vue khi chuyển từ chưa đạt sang đạt (nhớ theo ngày
  trong bộ nhớ, không cần lưu).

### 3.1 Hiện

`components/GoalRing.vue`: vòng SVG đầy theo `min(1, xp / goal)`; prop `ageGroup` quyết định có số (Mầm trở lên), có tổng tuần
(Chồi / Cây). Đặt cạnh thẻ nhiệm vụ ở `HomeView.vue`. Góc phụ huynh, thẻ Cài đặt có 4 nút chọn mục tiêu; Cài đặt chỉ hiện chọn
mục tiêu với Chồi / Cây (EN-Q4).

## 4. Làm mới trên từ đã có (EN-Q24)

- **Từ của ngày** (`wordOfDay(doc, subject, items, today)`): danh sách từ đã có thẻ ôn của đảo, sắp theo id, chọn theo băm
  `profileId + today` → cùng kết quả trên mọi máy, không lưu gì. Rỗng thì từ đầu tiên của vùng mở đầu tiên.
- **Chơi tự do:** hàm chọn từ hiện có nhận thêm `items` bộ đếm; xếp từ theo `lastDay` cũ nhất trước (từ chưa gặp xếp sau từ đã gặp
  lâu nhất), lấy đủ số cần, xáo trong nhóm cùng ngày.
- **Thử thách tuần** (`themeWeek.ts`): chủ đề = `TOPICS` theo số tuần từ mốc cố định, chỉ chủ đề có ≥ 10 từ đã có thẻ; lượt 10 từ, mã
  `theme-<thứ Hai>`; xong thì `claims['theme:<thứ Hai>']` (khoá mới, `isClaimKey` nhận) và cộng `XP.theme` một lần.
- **Câu ví dụ thứ hai:** `LearnItem.examples2?: { text, reading?, textVi }` trong dữ liệu đảo, `status` theo file như các file khác
  (bản nháp AI soạn, chủ sản phẩm duyệt; chỉ hiện khi file / vùng đã duyệt). Thẻ kiến thức hiện câu thứ hai khi thẻ ôn
  `ivl ≥ MASTERED_IVL`. Câu đọc vào `pnpm speech-list`.

## 5. Kiểm tra vượt vùng (`progress/skipTest.ts`)

```ts
export const SKIP_QUESTIONS = 12;
export const SKIP_PASS = 10;
export const skipAllowed = (age: AgeGroup) => age === 'choi' || age === 'cay';
export function canTrySkip(doc, regionId, today): boolean;   // chưa vượt, chưa thử hôm nay (mọi máy)
export function skipPlan(region, items, seed): SkipQuestion[]; // 12 câu, xoay trò match / listen / rain-chọn
export function recordSkip(doc, regionId, score, ctx): ProgressDoc;
```

- `recordSkip`: ghi `skipTries[today]` của máy; đạt thì `skips[regionId]`; mọi từ hỏi vào lịch ôn: đúng → thẻ `ivl = 7`
  (đã biết), sai → `applyOutcome(…, 'wrong')`. Không cộng Hạt Sáng, không đổi `levels`.
- `unlock.ts`: vùng có `skips[regionId]` coi như vùng trước đã xong → các màn thường của vùng mở; màn bị vượt chưa có trong
  `levels` hiện trạng thái mới `'skipped'` (mở, không sao). Màn trùm giữ luật cũ (mở khi màn trước nó xong hoặc bị vượt). Thưởng
  cuối vùng (đồ, rương) vẫn tính theo `levels` nên chỉ nhận khi chơi thật.
- Bản đồ: nút "Thử vượt" ở đầu vùng kế tiếp đang khoá, chỉ Chồi / Cây, ẩn khi `!canTrySkip`.
- Màn `SkipTestView.vue` dùng lại các trò từ vựng ở chế độ "một câu" (không Đèn Pin, không Đèn Năng Lượng), cuối lượt hiện điểm
  và kết quả.
- **Chốt 2026-12-15 (khi làm phần 3), thay các ý trên ở chỗ khác nhau:** (1) vùng đã vượt tính như đã xong khi xét cổng, nên
  vượt B thì vùng C ngay sau mở luôn; (2) 12 câu là 3 phần × 4 từ: Ghép Đôi, Nghe Chọn, Đúng Sai (`SKIP_GAMES`), chạy như các
  phần của lượt ôn với `hintsOff`, điểm = từ đúng ngay lần đầu và không sai, "Chơi lại" một phần không đổi điểm; màn kết quả là
  `SkipResultView.vue`; (3) "Chơi tiếp" tới màn mở chưa xong trước, hết thì tới màn `skipped` đầu tiên.
- **Chốt sau review 2026-12-15:** (4) lần thử của hôm nay ghi lúc bắt đầu bài (`startSkip`), thoát giữa bài vẫn mất lượt;
  (5) mỗi phần đúng 4 câu (Nghe Chọn, Đúng Sai nhận `rounds` cố định); (6) bảng kết quả từng phần không có sao; (7) nút chỉ nhắm
  vùng khoá trong tầng đã mở; (8) nhiệm vụ ngày chọn màn `skipped` như màn mở, sau các màn mở.

## 6. Đèn Năng Lượng (`progress/energy.ts`)

```ts
export const ENERGY_MAX = 5;
export const ENERGY_REFILL_MIN = 30;
export const energyActive = (age, settings) => age === 'cay' && settings.energyOn !== false;
export function lampsNow(state: EnergyState | undefined, now: Date): number; // thiếu = đầy; hồi theo phút, kẹp 0…5; giờ lùi thì không hồi thêm
export function spendLamps(doc, wrongCount, ctx): ProgressDoc;              // chỉ màn thật / màn trùm
export function refillLamps(doc, ctx): ProgressDoc;                         // xong phần 1 lượt ôn
```

- `recordLevel` của màn thật / màn trùm gọi `spendLamps` với số từ sai (không trùng) khi `energyActive`, lúc xong màn (chốt
  2026-12-15: không ngắt màn giữa chừng, không xuống dưới 0); bảng kết quả báo "mất n đèn, còn x/5" hoặc "đã nạp đầy".
- Mở màn mới khi `lampsNow = 0`: `HomeView` / bản đồ hiện lời nhắc "Đèn hết rồi, ôn một lượt để nạp đầy nhé" kèm nút Ôn; màn đã
  mở vẫn hiện nhưng chạm thì Tomo đọc câu ngắn `energyEmptyTap` (chốt 2026-12-15; lời nhắc đầy đủ `energyEmpty` vẫn ở
  thẻ nhắc, bảng kết quả, nút đèn). Chỉ chặn màn chưa xong (mở, đã vượt, màn trùm chưa thắng; chốt 2026-12-15), màn
  đã xong chơi lại được. Ôn tập, Chơi tự do, Luyện gõ, Nhà, kiểm tra vượt vùng không bị chặn. Nút Ôn của lời nhắc ở bản đồ
  đảo (lượt ôn theo đảo); trang chủ chỉ có lời nhắc.
- Không có chỗ mua / quảng cáo nào gắn với đèn (EN-Q11).

## 7. Bảng tuần (`WeekBoardView.vue`)

- Nguồn: các gói tiến độ đang có trên máy (hồ sơ trên máy; đã đăng nhập thì gồm mọi hồ sơ cùng tài khoản đã đồng bộ về). Mỗi
  dòng: ảnh đại diện + biệt danh trên máy + `weekXp(thứ Hai này)`; dòng của hồ sơ đang chơi kèm "Tuần trước: N".
- Không gọi máy chủ mới, không gửi thêm dữ liệu. Không có hạng, lên / xuống hạng (để phần công khai sau).
- Mọi nhóm tuổi (chốt 2026-12-15). Hạt: lối vào ở góc chữ cái, chỉ thấy thanh (dài theo dòng nhiều điểm nhất), không số;
  chạm dòng thì Tomo đọc lời động viên. Mầm / Chồi / Cây: lối vào ở trang chủ, thấy số. Hạt còn dùng trang chủ thường (góc
  chữ cái còn `draft`) cũng có nút ở trang chủ, làm đường dự phòng (chốt 2026-12-16). Dòng giữ thứ tự màn chọn hồ sơ, không
  sắp theo điểm (chốt 2026-12-16).
- Tên dòng: biệt danh trên máy; không có thì tên hình, trùng hình thì thêm số theo thứ tự dòng ("Mèo", "Mèo 2"), cả ở chữ hiện
  và nhãn đọc màn hình (chốt 2026-12-16). Luật: `weekBoard`, `weekBoardNumbers` (`progress/weekBoard.ts`).

## 8. Gói nội dung tải về (EN-Q25, EN-Q26) — thiết kế sau

Viết thành mục riêng của spec này trước khi làm việc tương ứng ở `tasks.md`: định dạng gói (vùng, câu, âm thanh), chữ ký số
(khoá công khai đóng trong app), giới hạn kích thước, tải khi Wi-Fi, chỗ lưu (Cache Storage / file app), cách `content-sources
release` xuất gói, cách app gộp gói với dữ liệu đóng gói, quay lui khi gói hỏng. Nhịp mỗi tháng; nội dung vẫn đi `draft` →
`reviewed`.

## 9. Câu đọc mới (`phrases.ts`)

`goalReached`, `goalRingLabel`, `wordOfDayTitle`, `themeWeekIntro`, `themeWeekDone`, `skipIntro`, `skipPassed`, `skipFailed`,
`skipTomorrow`, `energyEmpty`, `energyEmptyTap`, `energyRefilled`, `weekBoardName`, `weekBoardTitle`, `weekBoardMine`,
`weekBoardLast`, `weekBoardOther`, `weekBoardCheer`. Chữ tiếng Việt, đọc bằng giọng Tomo, vào `pnpm speech-list`.

## 10. Kiểm thử

- Hàm luật: test đơn vị 100% dòng; gộp: giao hoán, kết hợp, gộp lại chính nó cho `xp`, `skips`, `energy`; đọc gói 1…6, gói 7
  `'newer'`, số hỏng.
- Lớp Vue: test thành phần cho `GoalRing`, thẻ Từ của ngày, nút Thử vượt, đèn, Bảng tuần theo từng nhóm tuổi.
- E2E (điện thoại + máy tính, offline): đạt mục tiêu ngày; vượt vùng (đạt / trượt / thử lại ngày mai); Cây hết đèn rồi ôn để
  nạp; Bảng tuần hai hồ sơ.
