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
| Gói nội dung tải về | `packs/` (§8, CP-Q1…CP-Q13 đã chốt) | `apps/game/src/packs/`, lời Tomo ở trang chủ, Góc phụ huynh (CP-Q6, CP-Q12) |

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
export function dayXp(doc, day, exists?): number;  // Σ theo máy + thưởng nhiệm vụ (exists: learning-loop LL-Q19)
export function weekXp(doc, monday, exists?): number; // 7 ngày từ thứ Hai
export function goalOf(settings): DailyGoal;       // kẹp vào DAILY_GOALS
```

- `xpForRun`: màn thật / màn trùm `10 + 2 × sao`, chơi lại `floor(/2)`; `review-…` phần 1 → 10, phần khác → 0; `typing-…` bài →
  5, `typing-speed` → 5; `-free` → 2; thử thách tuần → `XP.theme`; kiểm tra vượt vùng → 0 (không "cày").
- `recordLevel` cộng `xpForRun` vào `byDevice[máy].xp[today]` và `xpTotal`; cắt ngày cũ hơn 30 ngày.
- Nhiệm vụ ngày xong lần đầu trong ngày (chỗ `markMissions` làm task cuối thành xong) cộng `XP.mission` một lần: kiểm trước / sau.
  **Bản đã làm:** thưởng suy từ gói đã gộp trong `dayXp` (không ghi vào bộ đếm): rương ngày `claims['day:<ngày>']` đã nhận, hoặc
  `missionComplete(mission, exists)` với `exists` của app (`missionTaskOpens`, như thẻ nhiệm vụ và rương; learning-loop LL-Q19,
  2026-12-15). Mỗi máy có thể tính lệch khi bản app khác nhau; khoá rương gộp giữ thưởng đã hiện, không trả hai lần.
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
- **Câu ví dụ thứ hai** (`examples2.ts`, làm 2026-12-16, chốt Q1–Q3 2026-12-17): câu **không** nằm trong file bộ từ
  (`validateDeck` báo lỗi nếu có `examples2`) mà ở file riêng **mỗi lô vùng một file** `data/examples2/<lô>.json` (`en-r1`,
  `ja-r1`, `it-r1`; lô sau là file mới, vd. `en-r2-r5`), dạng `{ status, subject, examples: [{ itemId, text, reading?, textVi }] }`.
  Mỗi file có `status` riêng (bản nháp AI soạn, chủ sản phẩm duyệt từng file); một từ chỉ có câu ở một file
  (`validateExamples2Files`). `LearnItem.examples2?: { text, reading?, textVi }` chỉ được gắn lúc hiện bằng `withSecondExample`:
  file chứa câu đã duyệt (hoặc bản xem trước `VITE_SHOW_DRAFTS=1`), từ thuộc vùng người chơi thấy (`playableDeck`), thẻ ôn
  `ivl ≥ MASTERED_IVL` (đọc một lần mỗi từ khi thẻ hiện). Thẻ kiến thức đọc câu sau câu thứ nhất, trước giải thích; tiếng Nhật
  đọc theo `reading` (bắt buộc, cả câu かな/カナ). Câu đảo IT bằng tiếng Anh ngắn + dịch (Q1); từ chưa có câu thứ nhất vẫn chỉ hiện câu
  này khi đã thuộc (Q2). `pnpm speech-list` gom câu của mọi file, kể cả `draft`.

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

## 8. Gói nội dung tải về (EN-Q25, EN-Q26)

> Viết ngày 2026-12-16 (việc 6.1). **Cập nhật 2026-12-16:** chủ sản phẩm chốt CP-Q1…CP-Q13 (mục 8.10); thiết kế dưới đây đã
> theo các câu trả lời. CP-Q4 và CP-Q5 **khác đề xuất** của người viết (gói mang âm thanh mọi giọng, mọi máy tải đủ; trần
> 100 MB). CP-Q13 (giọng chỉ có trong gói, trên app) chốt (a) cùng ngày. Bản để trả
> lời: `docs/requirements/engagement-content-packs-questions.md`. Trước khi code (việc 6.2) phải làm bước chính sách cửa hàng
> (CP-Q11, việc 6.2a).

### 8.1 Đã chốt

| Điểm | Chốt | Nguồn |
|---|---|---|
| Có gói tải về, không cần cập nhật app | Bước 2 của làm mới nội dung | EN-Q23 (a) |
| Gói gồm vùng, câu, âm thanh; có chữ ký số; app chỉ nhận gói ký đúng | Âm thanh của **mọi giọng đang có**; **mọi máy (web và app) tải đủ mọi giọng** của gói (chốt thêm 2026-12-16) | EN-Q25 (a), CP-Q4 |
| Giới hạn kích thước | **100 MB** mỗi gói; đợt lớn hơn tách nhiều gói (8.5) | EN-Q25 (a), CP-Q5 |
| Tải khi có Wi-Fi, chơi offline sau khi tải | Thêm `@capacitor/network`; tự tải khi biết là Wi-Fi, còn lại chờ bố mẹ bấm ở Góc phụ huynh | EN-Q25 (a), CP-Q6 |
| Nội dung vẫn qua duyệt `draft` → `reviewed` | Gói chỉ chứa vùng đã qua `content-sources release` | EN-Q25 (a), CS-11 |
| Mỗi tháng một đợt, AI soạn, chủ sản phẩm duyệt | Đợt đầu: vùng thường gom theo chủ đề trên bản đồ; danh sách từ ngoài bản đồ để spec sau | EN-Q26 (a), CP-Q10 |
| Nơi phát | Máy ảo của dự án, cùng tên miền (`/packs/`); tệp gói chuyển sang R2 khi băng thông lớn | CP-Q1 |
| Khoá ký | Khoá riêng trên máy của chủ sản phẩm + bản sao mã hoá `age` cất ngoài máy | CP-Q2 |
| Đổi khoá | App mang 2 khoá công khai (đang dùng + dự phòng); chỉ đổi khi lộ / mất khoá | CP-Q3 |
| Chỗ lưu trên máy | Cache Storage cho cả web và app | CP-Q7 |
| Id đã phát | Chỉ thêm, không đổi / bỏ; thu hồi gói thì ẩn vùng, sao và lịch ôn giữ nguyên | CP-Q8, `released.test.ts` |
| Tải gói | Không đăng nhập, không gửi định danh nào | CP-Q9, `AGENTS.md` mục 2.7 |
| Chính sách cửa hàng | Trích nguyên văn chính sách Google Play / App Store vào spec trước khi code; chỗ không rõ hỏi người có chuyên môn pháp lý | CP-Q11 |
| Báo nội dung mới | Tomo nói một câu ở trang chủ sau khi cài gói + Góc phụ huynh hiện nội dung mới đã cài | CP-Q12 |
| Làm sau phần 1–5 | Việc 6.2 | EN-Q28 (a) |

### 8.2 Hiện trạng đã rà (`main` 6bebc7f)

- **Dữ liệu chữ import tĩnh:** `packages/content/src/regions.ts:1-7` (vùng theo tầng `data/regions/<môn>/<tầng>.json`, câu
  `data/sentences/<môn>.json`), `src/decks.ts:1-10` (bộ từ `data/<môn>.json`). `regions`, `decks`, `sentenceDecks` là hằng cấp
  module; các hàm luật (`progress/review.ts:79` `dueCards`, `mission.ts`, `skipTest.ts`, `srs.ts`, `themeWeek.ts`,
  `wordOfDay.ts`) đọc thẳng `decks[subject]`.
- **Vùng `draft` đã nằm sẵn trong app**, chỉ bị ẩn (`regionShown`, `regions.ts:96-99`): `en` 50, `ja` 32, `it` 4 vùng `draft`.
  `content-sources release <môn> <vùng…>` (`tools/content-sources/src/release.ts`) đổi `status` sang `reviewed` và nối mã màn
  vào cuối `data/released-level-ids.json`; kiểm thứ tự vùng và mọi `validate*` trước khi đổi. Nay nội dung mới tới người chơi
  bằng bản app mới (Android) hoặc bản web mới (service worker hỏi cập nhật, `src/pwa.ts`).
- **Tiến độ giữ id lạ:** `progress/migrate.ts` chỉ lọc theo môn, không lọc mã màn / mã từ theo dữ liệu đang có; `dueCards` bỏ qua
  thẻ có id không còn trong bộ từ nhưng giữ thẻ trong gói (learning-loop Yêu cầu 1.5). Hai máy có / không có gói vẫn gộp tiến
  độ không mất gì.
- **Âm thanh:** `apps/game/src/audio/index.ts:13` tải một `audio/manifest.json` (`AudioManifest`: `voices`, `clips` giọng →
  `lang|chữ` → đường file, `speaker.ts:19-23`); tên file là băm SHA-1 16 ký tự của nội dung (`tools/tts/generate.py:75`).
  Bản web: service worker phục vụ `audio/` bằng `CacheFirst` + `rangeRequests` trong `tomo-audio-v1` (`vite.config.ts`),
  `warmAudioCache` tải sẵn và **xoá file không có trong manifest** (`offlineCache.ts`). Bản app: manifest chỉ còn giọng
  `bundled` (`audio/bundle.ts:19-29`), đọc từ asset; giọng khác đọc Cache Storage `tomo-audio-v1`, phát bằng `blob:`
  (`clipSource.ts`). Không có service worker trong app.
- **Giọng đang có:** `tools/tts/voices.json` bật 3 giọng (`vi-vieneu-1`, `en-kokoro-emma`, `ja-voicevox-3`), tắt 2
  (`en-kokoro-heart`, `en-vieneu-1`).
- **Precache web:** `globPatterns` gồm mọi `json` của bản build; tệp tải về sau không vào precache.
- **Máy chủ:** NestJS `account`, `auth`, `billing`, `sync`, `health`… (`apps/server/src`); chưa có gì về nội dung. File tĩnh
  phục vụ bằng Caddy cùng tên miền (game, `/admin/`, `ads-config.json` gắn từ `deploy/config/`, `docs/deploy.md` mục 1). Tên
  miền (CC-21) và nhà cung cấp máy ảo (CC-22) vẫn chờ chủ sản phẩm. Sao lưu chép ra Cloudflare R2 (CC-23).
- **App gọi máy chủ** bằng `${VITE_WEB_ORIGIN}/api` (`account/api.ts:23`).
- **Mạng:** app chưa có plugin mạng (`apps/game/package.json`); chỉ biết có / mất mạng qua `navigator.onLine`. Web chỉ biết loại
  mạng trên trình duyệt nhân Chromium (Network Information API, **cần kiểm tra** lại ở 6.2).
- **iOS:** chưa có project (`apps/game` chỉ có `android/`); phase-2 P2-F làm sau.
- **Cỡ (ước, đo lại khi có gói thật):** một vùng ≈ 2,3 KB JSON (`regions/en/A1.json` 120 KB / 52 vùng); âm thanh tầng đầu
  ≈ 170–250 MB cho ≈ 13.000 đoạn (`content-sources/design.md`), tức ≈ 15 KB / đoạn AAC 48 kbps. Một đợt 5 vùng × 20 từ × khoảng
  6 đoạn ≈ 600 đoạn ≈ **9 MB với một giọng mỗi ngôn ngữ** (hiện trạng 3 giọng bật). Nếu bật cả 2 giọng tiếng Anh đang tắt, phần
  tiếng Anh (khoảng một nửa số đoạn của đảo tiếng Anh) nhân 3 → gói đảo tiếng Anh ≈ **18 MB / 5 vùng**. Trần 100 MB ≈ 25–50 vùng
  mỗi gói tuỳ số giọng.

### 8.3 Định dạng gói

Một gói = một thư mục tĩnh dưới `/packs/` của tên miền game (CP-Q1), tên `<packId>` dạng `2027-01-en-1` (tháng + môn + số thứ
tự trong đợt, 8.5):

```text
packs/
  catalog.json                 danh mục gói đang phát + gói thu hồi, có chữ ký
  catalog.json.sig
  2027-01-en-1/
    pack.json                  chỉ mục: thông tin gói + SHA-256 từng tệp, có chữ ký
    pack.json.sig
    content.json               vùng, từ, câu (cùng kiểu dữ liệu với packages/content)
    audio/<giọng>/<băm>.m4a    âm thanh chữ mới, mọi giọng đang có (CP-Q4)
```

```ts
interface PackIndex {
  format: 1;                       // tăng khi đổi định dạng; app không biết số này thì bỏ gói
  id: string;                      // '2027-01-en-1'
  seq: number;                     // tăng dần trên mọi gói, chống phát lại gói cũ
  keyId: string;                   // khoá đã ký (8.4)
  createdAt: Iso;
  subject: Subject;
  requires: string[];              // gói phải có trước (từ dùng lại, phần trước của cùng đợt)
  minContent: string;              // mã nội dung đóng gói tối thiểu (8.6): app cũ hơn thì không nhận
  games: GameKind[];               // trò gói dùng; app thiếu trò nào thì không nhận
  size: number;                    // tổng byte mọi tệp, ≤ 100 MB (CP-Q5)
  /** Đường tệp → băm, cỡ, giọng (tệp âm thanh); máy tải đủ mọi tệp (CP-Q4). */
  files: Record<string, { sha256: string; size: number; voice?: string }>;
}

interface PackContent {
  regions: Region[];               // status luôn 'reviewed'; id nối tiếp `<môn>-r<số>`
  items: LearnItem[];              // từ mới của bộ từ `<môn>`; không sửa từ đã có (CP-Q8)
  sentences?: Sentence[];
  levelIds: string[];              // mã màn phát hành, đúng thứ tự `release` đã nối
  voices: VoiceInfo[];             // mọi giọng có tệp trong gói (ghi công VOICEVOX theo giọng)
  clips: AudioManifest['clips'];   // giọng → `lang|chữ` → 'packs/<id>/audio/<giọng>/<băm>.m4a'
}
```

- Chỉ dữ liệu (JSON, `.m4a`). Không có JS, HTML, SVG chạy được, hay tệp thực thi (CP-Q11).
- Không có trò mới, tầng mới, phông, hình mới trong gói: những thứ đó cần code và đi theo bản app. Tầng của vùng trong gói phải có
  trong `TIERS` của app. Danh sách từ ngoài bản đồ không thuộc định dạng này (CP-Q10, spec sau).

### 8.4 Chữ ký số và khoá (CP-Q2, CP-Q3)

- Ký `pack.json` và `catalog.json` (byte nguyên văn); `content.json` và âm thanh được bảo vệ qua SHA-256 ghi trong `pack.json`.
- Thuật toán (đề xuất kỹ thuật): **ECDSA P-256 + SHA-256** qua WebCrypto (`crypto.subtle.verify`) trên app và web, không thêm
  thư viện; ký bằng `node:crypto` trong `tools/content-sources`. Ed25519 chỉ có ở WebCrypto bản mới (**cần kiểm tra** WebView
  Android API 24), nên không dùng.
- App đóng sẵn **2 khoá công khai** `PACK_KEYS: Record<keyId, JWK>` trong `packages/content/src/packs/keys.ts`: khoá đang dùng và
  khoá dự phòng (chưa từng dùng ký). `keyId` lạ hoặc chữ ký sai → bỏ gói, không báo người chơi, ghi một dòng log không có dữ liệu
  cá nhân.
- **Khoá riêng** (CP-Q2): chỉ trên máy của chủ sản phẩm, đường tệp đọc từ biến `PACK_SIGNING_KEY` khi chạy `pack-sign`; một bản
  sao mã hoá bằng `age` cất ngoài máy (cách giữ bản sao ghi ở `docs/deploy.md`). Khoá riêng dự phòng tạo cùng lúc, cất riêng, chỉ
  ở dạng mã hoá. Không vào git, không lên máy ảo (máy ảo chỉ chứa tệp đã ký).
- **Đổi khoá** (CP-Q3), chỉ khi lộ hoặc mất khoá: ký gói mới bằng khoá dự phòng; `catalog.json` (ký bằng khoá dự phòng) ghi
  `retiredKeys: [keyId cũ]` để app thôi tin khoá cũ; bản app kế tiếp bỏ khoá cũ, thêm một khoá dự phòng mới. Không đổi định kỳ.
  Thứ tự trong `PACK_KEYS` là thứ tự đổi khoá: khoá đang dùng trước, khoá dự phòng sau. Danh mục chỉ được cho thôi dùng khoá
  đứng **trước** khoá ký nó, không bao giờ chính khoá ký; sai thì app bỏ cả danh mục (khoá đang dùng bị lộ không khoá được khoá
  dự phòng).

### 8.5 Xuất gói và tách gói (`tools/content-sources`)

Đường duyệt giữ nguyên: `build-tiers` → AI soạn → `review-sheet` → chủ sản phẩm duyệt → `release <môn> <vùng…>` (đổi
`status`, nối `released-level-ids.json`, commit như nay). Thêm:

- `pnpm content-sources pack <môn> <vùng…> --id 2027-01-en`: chỉ nhận vùng đã `reviewed` và có mã màn trong
  `released-level-ids.json`; chép vùng, từ mới (từ chưa có trong bản đóng gói tối thiểu `minContent`), câu, `levelIds` theo đúng
  thứ tự trong file; lấy âm thanh từ `tools/tts` cho **mọi giọng `enabled`** trong `voices.json` (CP-Q4), thiếu đoạn nào thì lỗi;
  chạy mọi `validate*` như `release`; ghi `dist-packs/<id>-<n>/` (không commit) + `pack.json` chưa ký.
- **Luật tách khi quá 100 MB** (CP-Q5): lệnh tự chia lô theo **nhóm vùng liền nhau theo `order`**: thêm lần lượt từng vùng
  (chữ + âm thanh mọi giọng của vùng đó) vào gói đang dựng, vùng kế tiếp làm gói vượt 100 MB thì mở gói mới `<id>-<n+1>`. Mỗi gói
  tự đủ để chơi (đủ chữ và âm thanh mọi giọng cho vùng của nó); từ dùng chung chỉ nằm ở gói đầu tiên có nó, gói sau ghi gói trước
  vào `requires`. Một vùng riêng lẻ đã vượt 100 MB (không xảy ra với ước ở 8.2) thì lệnh báo lỗi, không tách theo giọng.
- **Giọng bật thêm sau khi gói đã phát:** lệnh `pack-voice <giọng> --id 2027-03-voice-en-heart` ra gói chỉ có âm thanh của giọng
  đó cho mọi gói đã phát (cùng luật tách 100 MB, `requires` là các gói gốc).
- `pnpm content-sources pack-sign <id>` và `catalog-sign`: ký bằng khoá riêng (8.4), ghi `.sig`. Chép lên máy ảo
  (`deploy/packs/` gắn vào Caddy ở `/packs/`, như `deploy/config/`); bước ghi ở `docs/deploy.md`.
- Mỗi gói đã phát được ghi vào `packages/content/data/packs.json` (id, seq, vùng, mã màn) để lần build app sau biết vùng nào đã
  phát qua gói; test kiểm id gói không trùng, `seq` tăng, mã màn của gói là đoạn liên tục trong `released-level-ids.json`.

### 8.6 App nhận và gộp gói

**Kiểm và tải** (`apps/game/src/packs/`):

1. Khi có mạng và mở trang chủ, tối đa một lần mỗi ngày: tải `/packs/catalog.json` + `.sig` (vài KB), kiểm chữ ký. Yêu cầu không
   kèm cookie, mã máy hay mã hồ sơ (CP-Q9; `fetch` với `credentials: 'omit'`).
2. Chọn gói chưa có, hợp lệ với app (`format`, `minContent`, `games`, `requires` đủ), `seq` mới hơn, không bị thu hồi. Máy còn chỗ
   (`navigator.storage.estimate()`, giữ lại ít nhất gấp đôi phần sẽ tải).
3. **Điều kiện mạng** (CP-Q6): app đọc loại mạng bằng `@capacitor/network` (`connectionType === 'wifi'`); web dùng
   `navigator.connection.type` khi trình duyệt có. Biết là Wi-Fi → tự tải nền. Không phải Wi-Fi hoặc không biết (web không có API)
   → không tải; Góc phụ huynh hiện "Có nội dung mới (≈ N MB)" và nút "Tải nội dung mới" (qua cổng phụ huynh như mọi nút ở đó).
4. Tải `pack.json` + `.sig`, kiểm chữ ký; tải từng tệp vào bộ nhớ tạm, kiểm `size` và SHA-256. Mất mạng giữa chừng thì lần sau tải
   tiếp tệp còn thiếu. **Mọi máy, web và app như nhau, tải đủ âm thanh mọi giọng của gói** (CP-Q4, chốt thêm 2026-12-16): lượng
   tải và chỗ cần trên mỗi máy bằng `size` của gói (≤ 100 MB). Gói `pack-voice` (8.5) cũng được mọi máy tải.
5. Kiểm nội dung trên máy bằng chính hàm của `packages/content` (`validateRegions`, `validateDeck`, `validateSentence`…), gộp
   thử với dữ liệu hiện có; có lỗi thì bỏ gói.
6. Đủ hết mới **chuyển một lần**: ghi gói vào danh sách gói đang dùng (`tomo.packs.v1`: id, seq, `installedAt`, vùng). Trước đó
   gói không có tác dụng gì.

**Chỗ lưu** (CP-Q7): Cache Storage cho cả web và app. Chỉ mục + `content.json` trong `tomo-packs-v1`; âm thanh trong
`tomo-audio-v1` (đã có) với đường `packs/<id>/audio/…`; danh sách gói đang dùng lưu cạnh cài đặt (`localStorage`). Web gọi
`navigator.storage.persist()` như CS-Q20. Cache Storage bị dọn thì lần kiểm sau tải lại; tiến độ không mất. WebView Android có
dọn Cache Storage khi máy thiếu chỗ không: **cần thử** trên máy thật ở 6.2.

**Gộp lúc khởi động** (trước khi dựng màn, như cách nạp tiến độ ở `bootstrap.ts`):

- `packages/content` thêm `installPacks(list: PackContent[])` (hàm thuần + một chỗ giữ trạng thái như `showDraftRegions`): tạo
  `regions`, `decks`, `sentenceDecks`, danh sách mã màn phát hành **hiệu lực** = dữ liệu đóng gói + gói. Các hàm đang đọc
  thẳng `decks[subject]` / `regions[subject]` đổi sang đọc qua hàm lấy (`deckOf(subject)`, `regionsOfSubject(subject)`) để
  thấy gói; test cũ giữ nguyên kết quả khi không có gói.
- Luật gộp vùng: vùng của gói **thay** vùng cùng id đang `draft` trong app (nội dung đã duyệt thắng bản nháp cũ đóng trong app);
  vùng cùng id đã `reviewed` trong app thì **giữ bản trong app**, bỏ bản của gói (app mới đã đóng gói vùng đó); vùng id mới thì
  nối vào cuối tầng theo `order`. Từ: chỉ thêm id chưa có; id đã có thì giữ từ của app. Câu: như từ.
- Mã màn phát hành hiệu lực: `released-level-ids.json` của app, rồi `levelIds` của từng gói theo `seq`, bỏ mã đã có. Luật mở
  vùng / màn đọc danh sách này như nay.
- Âm thanh: `clips` và `voices` của gói gộp vào `manifest`. Trên app, manifest đóng gói chỉ có giọng `bundled` (8.2), nên gói mang
  thêm giọng app chưa có (vd. giọng tiếng Anh thứ hai khi được bật): giọng đó **chưa hiện** ở danh sách chọn giọng cho tới khi có
  đủ âm thanh giọng đó (CC-9); âm thanh của gói vẫn tải và nằm sẵn trên máy (CP-Q13 (a)). Bản app: `resolveClipUrl` đọc
  Cache Storage cho mọi đường bắt đầu bằng `packs/` (kể cả giọng `bundled`). Bản web: `warmAudioCache` nhận manifest đã gộp nên
  không xoá âm thanh của gói. Ghi công giọng (màn Nguồn dữ liệu) gồm giọng của gói.
- Gói mà mọi vùng đã `reviewed` trong dữ liệu đóng gói của app (sau khi cập nhật app) thì xoá tệp gói để lấy lại chỗ.

**Tiến độ, lịch ôn** (CP-Q8): không đổi gói tiến độ (vẫn gói 6). Màn, từ của gói dùng id mới nên `levels`, `srs`,
`byDevice[].items` ghi như mọi màn. Máy chưa có gói vẫn giữ và đồng bộ các id đó (8.2). Id đã phát không bao giờ đổi / bỏ; sửa
chữ chỉ qua bản app hoặc gói thay thế giữ nguyên id. Gói bị thu hồi: vùng biến khỏi bản đồ, sao và thẻ ôn vẫn nằm trong tiến độ
(thẻ không đến hạn vì `dueCards` bỏ id không có trong bộ từ), có lại khi gói trở lại.

**Báo nội dung mới** (CP-Q12):

- Lần mở trang chủ đầu tiên sau khi một gói được bật, Tomo nói một câu (`phrases.newContent`, ví dụ "Có vùng mới trên đảo …
  rồi đấy!", chữ chờ chủ sản phẩm duyệt như mọi câu mới), đọc bằng giọng Tomo, vào `pnpm speech-list`. Mỗi gói nói một lần (nhớ
  `announced` trong `tomo.packs.v1`). Nhóm tuổi: như mọi lời Tomo ở trang chủ.
- Góc phụ huynh, thẻ Báo cáo (hoặc thẻ Cài đặt, chọn chỗ khi làm theo UI-1..16): danh sách "Nội dung mới đã cài" (ngày cài, đảo,
  tên các vùng), nút "Tải nội dung mới" khi có gói chờ (bước 3). Không gửi gì ra ngoài.

### 8.7 Quay lui khi gói hỏng

| Tình huống | Xử lý |
|---|---|
| Chữ ký sai, SHA-256 sai, thiếu tệp, `validate*` báo lỗi | Bỏ gói lúc cài (bước 2–5), giữ nguyên các gói đang dùng; thử lại ở lần kiểm sau |
| Tải dở, hết chỗ, mất mạng | Tệp tạm không có tác dụng; lần sau tải tiếp; hết chỗ thì dừng, không xoá gì của người chơi |
| Gói đã cài làm app lỗi lúc khởi động | Đặt cờ `tomo.packs.booting = <seq>` trước khi gộp, xoá sau khi màn đầu tiên hiện (kể cả màn chọn hồ sơ, chốt 2026-12-17, §8.12); lần mở sau còn cờ thì tắt gói `seq` mới nhất (và gói `requires` nó), mở lại bằng dữ liệu đóng gói + gói cũ hơn |
| Nội dung sai phát hiện sau khi phát | Thêm id gói vào `catalog.revoked` (đã ký); app tắt gói ở lần kiểm sau, sao và lịch ôn giữ nguyên (CP-Q8); sửa thì phát gói thay thế (id mới, `seq` mới, cùng id vùng / màn / từ) |
| Gói cần trò / tầng app chưa có | Không nhận (`games`, `minContent`); app mới thì nhận |
| Lộ / mất khoá riêng | 8.4 "Đổi khoá" |

### 8.8 Nơi phát (CP-Q1)

- Thư mục `deploy/packs/` trên máy ảo, Caddy phục vụ ở `https://<tên-miền>/packs/` (cùng tên miền với game: web không cần CORS;
  app gọi bằng URL tuyệt đối `VITE_PACKS_ORIGIN`, mặc định bằng `VITE_WEB_ORIGIN`). Thêm biến vào `.env.example`, `README`,
  `docs/deploy.md`. App gọi từ `https://localhost` nên Caddy trả CORS cho origin của app (như `/api` của bản app).
- Tên tệp theo id, không ghi đè: `Cache-Control: public, max-age=31536000, immutable` cho thư mục gói; `no-cache` cho
  `catalog.json`.
- Phụ thuộc CC-21 / CC-22 (tên miền, máy ảo chưa chọn): chưa có máy ảo thì chưa phát gói thật.
- **Sau này**, khi băng thông máy ảo thành vấn đề: chép thư mục gói sang Cloudflare R2 + tên miền con, `catalog.json` vẫn ở máy ảo;
  `pack.json` mang đường tệp tương đối với gốc gói ghi trong `catalog.json`, nên đổi nơi để tệp không phải ký lại `content.json`.
  Khi đó mới xem giá R2.

### 8.9 Kiểm thử (việc 6.2)

- Hàm thuần `packages/content/src/packs/`: đọc chỉ mục (định dạng lạ, số hỏng), `installPacks` (gói thay vùng `draft`, không thay
  vùng `reviewed`, `requires`, thứ tự `seq`, mã màn hiệu lực, gói bị thu hồi), 100% dòng; test có sẵn xanh khi không có gói.
- Chữ ký: cặp khoá thử trong test (không phải khoá thật), chữ ký đúng / sai / `keyId` lạ / khoá đã thôi dùng / phát lại `seq` cũ.
- `tools/content-sources`: `pack` chặn vùng `draft`, vùng chưa có mã phát hành, thiếu âm thanh một giọng; luật tách 100 MB (biên
  đúng 100 MB, vùng đơn quá trần); `pack-voice`; `pack-sign` đọc khoá từ tệp.
- Điều kiện mạng: Wi-Fi → tự tải; dữ liệu di động / không biết → chỉ tải khi bấm ở Góc phụ huynh.
- E2E (điện thoại + máy tính) với máy phát giả trong Playwright: tải gói → vùng mới hiện, Tomo báo một lần, Góc phụ huynh liệt kê,
  chơi offline có tiếng; gói ký sai bị bỏ; gói bị thu hồi biến mất mà sao / lịch ôn còn; tắt gói sau khởi động lỗi.
- Bản app: thử tay trên máy thật (`@capacitor/network`, Cache Storage của WebView, phát `blob:`), ghi vào DoD.

### 8.10 Câu hỏi cho chủ sản phẩm (6.1) — đã chốt 2026-12-16

Giữ nguyên câu và lựa chọn làm hồ sơ; dòng **Chốt** là câu trả lời của chủ sản phẩm.

- **CP-Q1 Nơi phát gói.** **Chốt (a).** (a) Máy ảo của dự án, Caddy phục vụ `/packs/` cùng tên miền; (b) Cloudflare R2 + tên miền
  con; (c) GitHub Releases. Đề xuất cũ: (a), chuyển tệp gói sang (b) khi băng thông lớn — chủ sản phẩm giữ ý này.
- **CP-Q2 Ai giữ khoá riêng.** **Chốt (a).** (a) Chỉ máy của chủ sản phẩm + bản sao mã hoá `age` cất ngoài máy; (b) bí mật GitHub
  Actions; (c) KMS trên cloud.
- **CP-Q3 Đổi khoá.** **Chốt (a).** (a) App mang 2 khoá công khai (đang dùng + dự phòng), chỉ đổi khi lộ / mất khoá; (b) một khoá;
  (c) khoá gốc ký khoá con theo năm.
- **CP-Q4 Âm thanh của giọng nào.** **Chốt (b), khác đề xuất (a).** (a) Chỉ giọng mặc định; (b) **mọi giọng đang có** (như nội
  dung đóng gói); (c) gói âm thanh từng giọng tách riêng. **Chốt thêm 2026-12-16:** mọi máy (web và app) tải đủ mọi giọng của
  gói, không chỉ giọng mặc định trên app (người viết từng ghi "app chỉ tải giọng `bundled`" — bỏ).
- **CP-Q5 Trần cỡ một gói.** **Chốt 100 MB, khác đề xuất 50 MB.** (a) 20 MB; (b) 50 MB; (c) 100 MB. Đợt lớn hơn tách nhiều gói
  theo nhóm vùng (8.5).
- **CP-Q6 Wi-Fi và ai bấm tải.** **Chốt (a).** (a) Thêm `@capacitor/network`; tự tải khi biết là Wi-Fi, không thì chờ bố mẹ bấm ở
  Góc phụ huynh; (b) không thêm thư viện, luôn chờ bố mẹ bấm; (c) tự tải trên mọi mạng.
- **CP-Q7 Chỗ lưu.** **Chốt (a).** (a) Cache Storage cho web và app; (b) tệp trong bộ nhớ app + plugin; (c) JSON trong cơ sở dữ
  liệu tiến độ.
- **CP-Q8 Bỏ / sửa id đã phát.** **Chốt (a).** (a) Chỉ thêm; thu hồi thì ẩn vùng, sao và lịch ôn giữ; (b) như (a) nhưng thẻ ôn
  ngừng và không tính báo cáo; (c) cho đổi id kèm bảng đổi.
- **CP-Q9 Đăng nhập khi tải.** **Chốt (a).** (a) Không đăng nhập, không gửi định danh; (b) gửi mã máy ngẫu nhiên; (c) chỉ tài khoản
  đã đăng nhập.
- **CP-Q10 "Bộ từ theo chủ đề".** **Chốt (c).** (a) Vùng thường gom theo chủ đề; (b) danh sách từ ngoài bản đồ; (c) đợt đầu chỉ
  (a), (b) làm spec sau.
- **CP-Q11 Chính sách cửa hàng.** **Chốt (a) + hỏi pháp lý chỗ không rõ.** Trước khi code 6.2: đọc và trích nguyên văn chính sách
  Google Play (Device and Network Abuse, Families) và App Store Review Guidelines (2.5.2, 4.7 cho iOS sau này) vào spec này; chỗ
  không rõ hỏi người có chuyên môn pháp lý. Là bước chặn (việc 6.2a).
- **CP-Q12 Báo nội dung mới.** **Chốt (b) + (c).** Tomo nói một câu ở trang chủ sau khi cài gói; Góc phụ huynh hiện nội dung mới
  đã cài.

Phát sinh khi ghi CP-Q4, chốt 2026-12-16:

- **CP-Q13 Giọng chỉ có trong gói, trên app.** **Chốt (a).** Tra: app chỉ đóng gói giọng `bundled` mỗi ngôn ngữ (`audio/bundle.ts:19-29`);
  hôm nay 3 giọng bật đều là giọng `bundled`, nên câu này chỉ có tác dụng khi bật thêm giọng (vd. `en-kokoro-heart`,
  `en-vieneu-1`); tải giọng thêm cho nội dung đóng gói (CC-9) chưa làm. `findClip` (`speaker.ts`) đoạn nào giọng đã chọn không có
  file thì lấy giọng khác cùng ngôn ngữ có file.
  (a) Không hiện ở danh sách chọn giọng tới khi có đủ giọng đó (CC-9); âm thanh gói của giọng đó nằm sẵn trên máy, dùng ngay khi
  có CC-9. (b) Hiện ngay; chữ của gói đọc giọng đó, chữ đóng gói đọc giọng mặc định (đổi giọng giữa các vùng). (c) Như (b), kèm
  dòng "giọng này mới có ở nội dung mới".
  Đề xuất cũ: (a) — chủ sản phẩm chọn đúng đề xuất.

### 8.11 Chính sách cửa hàng (CP-Q11, việc 6.2a)

> Đọc ngày 2026-12-16 từ trang chính thức; các trang không ghi ngày cập nhật trong phần chữ đọc được. Trích nguyên văn tiếng Anh;
> câu dài của Google Play được trích thành các đoạn liền nhau (mỗi đoạn vẫn nguyên văn). Phần "Cách hiểu" là của người viết, **không
> phải ý kiến pháp lý**. Chủ sản phẩm xác nhận ở 8.11.4.

#### 8.11.1 Google Play — Device and Network Abuse

Nguồn: <https://support.google.com/googleplay/android-developer/answer/9888379>

- "An app distributed via Google Play may not modify, replace, or update itself using any method other than Google Play's update
  mechanism."
- "Likewise, an app may not download executable code (such as dex, JAR, .so files) from a source other than Google Play."
- "This restriction does not apply to code that runs in a virtual machine or an interpreter" … "where either provides indirect
  access to Android APIs (such as JavaScript in a webview or browser)."
- "Apps or third-party code, like SDKs, with interpreted languages (JavaScript, Python, Lua, etc.) loaded at run time" … "(for
  example, not packaged with the app) must not allow potential violations of Google Play policies."
- Ví dụ vi phạm: "containing a webview with added JavaScript Interface that loads untrusted web content (for example, http:// URL)".

Cách hiểu: gói chỉ có JSON và `.m4a` (8.3), không có tệp thực thi hay mã thông dịch, nên không thuộc danh sách "executable code".
Điểm cần giữ: (1) không bao giờ đưa JS / HTML / SVG chạy được vào gói, và app không "chạy" chữ trong gói (không `eval`, không
`v-html`, không biểu thức); (2) gói chỉ thêm **nội dung** (vùng, câu, âm thanh) của trò đã có trong app, không thêm hay đổi chức
năng (8.3: không trò mới, tầng mới), để không bị coi là "update itself"; (3) tải qua HTTPS, kiểm chữ ký trước khi dùng (8.4).

#### 8.11.2 Google Play — Families

Nguồn: <https://support.google.com/googleplay/android-developer/answer/9893335>. Trang không nhắc riêng nội dung tải về; các luật
chung áp vào gói:

- "App content: Your app's content that is accessible to children must be appropriate for children."
- "You must disclose the collection of any personal and sensitive information from children in your app," … "including through
  APIs and SDKs called or used in your app."
- "Apps that solely target children must not transmit Android advertising identifier (AAID), SIM Serial, Build Serial," …
  "BSSID, MAC, SSID, IMEI, and/or IMSI."
- "Apps that solely target children must not contain any APIs or SDKs that are not approved for use" … "in primarily
  child-directed services."
- "You must accurately answer the questions in the Play Console regarding your app and update those answers" … "to accurately
  reflect any changes to your app."

Cách hiểu: nội dung gói qua duyệt `draft` → `reviewed` như nội dung đóng gói (8.1), nên giữ được luật "appropriate for children".
Tải gói không đăng nhập, không gửi định danh (CP-Q9): yêu cầu là `GET` trơn, không kèm mã máy, không thêm SDK. `@capacitor/network`
(CP-Q6) chỉ đọc loại mạng trên máy (Wi-Fi hay di động), không gửi đi đâu, không đọc SSID / BSSID / MAC. Câu trả lời ở Play Console
(Data safety, xếp hạng nội dung) cần xem lại khi phát bản có gói (8.11.4 SP-2).

#### 8.11.3 App Store Review Guidelines (cho bản iOS sau này)

Nguồn: <https://developer.apple.com/app-store/review/guidelines/>

- 2.5.2: "Apps should be self-contained in their bundles, and may not read or write data outside the designated container area,
  nor may they download, install, or execute code which introduces or changes features or functionality of the app, including
  other apps."
- 4.7: "Apps may offer certain software that is not embedded in the binary, specifically HTML5 and JavaScript mini apps and mini
  games, streaming games, chatbots, and plug-ins." (kèm 4.7.1–4.7.5: lọc nội dung, chỉ mục phần mềm, kiểm tuổi…)
- 1.3: "Kids Category apps may not send personally identifiable information or device information to third parties. Apps in the
  Kids Category should not include third-party analytics or third-party advertising."
- 1.3: "Keep in mind that once customers expect your app to follow the Kids Category requirements, it will need to continue to
  meet these guidelines in subsequent updates, even if you decide to deselect the category."
- 3.1.1: "If you want to unlock features or functionality within your app, (by way of example: subscriptions, in-game currencies,
  game levels, access to premium content, or unlocking a full version), you must use in-app purchase."
- 4.2.3 (ii): "If your app needs to download additional resources in order to function on initial launch, disclose the size of the
  download and prompt users before doing so."
- 5.1.4 (Kids): **chưa trích được nguyên văn** (công cụ đọc trả bản tóm tắt); phải đối chiếu trên trang trước khi nộp bản iOS.

Cách hiểu: 2.5.2 cấm tải **mã** thêm hay đổi chức năng; gói chỉ là dữ liệu cho trò đã có nên ngoài phạm vi, nhưng Apple không định
nghĩa "code" nên giữ đúng các điểm ở 8.11.1. 4.7 nói về phần mềm HTML5 / JS, gói không có. Gói **miễn phí**; nếu sau này bán gói thì
phải qua mua trong app (3.1.1), không dùng chữ ký gói làm "khoá mở". 4.2.3 (ii) chỉ áp khi app cần tải để chạy lần đầu; app chạy đủ
khi không có gói, nên không áp.

#### 8.11.4 Chỗ chưa rõ — chủ sản phẩm đã chốt 2026-12-16

- **SP-1 Cách hiểu "chỉ dữ liệu là được".** Hai câu không định nghĩa rõ ranh giới: Google "update itself using any method other than
  Google Play's update mechanism", Apple "code which introduces or changes features or functionality". Cách hiểu ở 8.11.1 / 8.11.3
  (gói chỉ thêm nội dung cho trò đã có) là phổ biến với game tải màn chơi, nhưng không phải ý kiến pháp lý. **Chốt: chủ sản phẩm
  chấp nhận cách hiểu này, không chờ ý kiến luật sư; làm 6.2.** Các điểm phải giữ ở 8.11.1 thành luật của 6.2 (review và test).
- **SP-2 Play Console.** Khi phát bản app đầu tiên biết tải gói, chủ sản phẩm xem lại câu trả lời Data safety và xếp hạng nội dung
  (Families "update those answers"). Việc của người giữ tài khoản cửa hàng, không phải code.
- **SP-3 Báo cỡ trước khi tải.** Không bắt buộc (4.2.3 (ii) không áp). **Chốt: có** — nút tải ở Góc phụ huynh ghi cỡ, vd.
  "Tải (35 MB)", cỡ lấy từ `catalog.json` (tổng các gói chưa có).

### 8.12 Ghi chú khi làm (việc 6.2, 2026-12-17) và điểm chủ sản phẩm chốt

Cách hiểu đã dùng khi spec chưa ghi rõ (chủ sản phẩm xem lại):

- `minContent` là số mã màn đã phát hành (chuỗi số thập phân) trước lô; app nhận gói khi số này ≤ số mã màn hiệu lực trên máy
  (dữ liệu đóng gói + gói đang bật).
- "Không nhận `seq` cũ": danh mục mang `issuedAt`, app bỏ danh mục cũ hơn danh mục đã nhận (chống phát lại để gỡ thu hồi); `id` /
  `seq` / `subject` / `size` của `pack.json` phải khớp dòng của danh mục.
- Âm thanh của gói phát bằng URL `blob:` đọc từ Cache Storage (web và app); service worker không bắt `/packs/`, bước dọn âm thanh
  của app không xoá âm thanh gói.
- Gói đã có trong bản app (app cập nhật đóng gói vùng đó) thì xoá tệp của gói, kể cả âm thanh giọng chỉ gói có.
- Thứ tự tải (sau review vòng 1): `pack.json` + chữ ký → gói có hợp với bản app không (`requires`, `minContent`, trò; chưa tải tệp
  nào) → `content.json` + kiểm nội dung (gộp thử như `installPacks`: dữ liệu đóng gói + gói đang bật + gói này) → âm thanh (4 tệp
  cùng lúc). Gói bị từ chối (không hợp, ký sai, tệp sai, nội dung sai) được nhớ trong `tomo.packs.v1` theo `id` + `seq` + `size`
  + dấu bản app (`appContentKey`): không tải lại, không tính vào nút "Tải (N MB)", tới khi danh mục đổi dòng đó hoặc bản app
  đổi. Sửa gói = xuất gói **mã mới** (đợt mới, lệnh `pack` không cho dùng lại mã đợt); gói chờ tải `requires` gói bị từ chối
  cũng bỏ khỏi danh sách chờ.
- Trần byte đọc từ mạng: `catalog.json` 256 KB, `pack.json` 1 MB, chữ ký 256 B, mỗi tệp đúng cỡ ghi trong chỉ mục; trần số vùng /
  màn / từ / câu / giọng / đoạn âm thanh trong `content.json` (`packages/content/src/packs/constants.ts`).
- Thu hồi một gói gỡ luôn gói `requires` nó, ngay trong lần chạy đó (như lúc khởi động).
- Sau review vòng 2:
  - Lượt tự động gặp mất mạng giữa lúc tải một gói thì không thử lại gói đó trong ngày (`tried`); bố mẹ bấm "Tải" thì thử ngay.
  - Hàm kiểm dữ liệu ném lỗi với dữ liệu lạ: từ chối gói (không coi là mất mạng). Chỉ đọc các trường đã biết của nội dung gói.
  - Gói `requires` một gói chưa bật lần này (Cache Storage lỗi tạm lúc khởi động) thì chưa tải, không từ chối.
  - Bật gói lỗi ngay lúc khởi động: tắt gói mới nhất (và gói `requires` nó) ngay trong lần đó. Cờ quay lui chỉ xoá khi màn đầu
    dựng mà không component nào báo lỗi (`app.config.errorHandler`).
  - Danh mục ghi `issuedAt` muộn hơn giờ máy quá 1 ngày thì bỏ; danh mục ký bằng khoá khác và cho khoá của danh mục đã nhận thôi
    dùng thì nhận dù cũ hơn (gỡ được danh mục mà khoá lộ đã ký). Yêu cầu tải không theo chuyển hướng (`redirect: 'error'`).
  - Lúc khởi động kiểm âm thanh của gói bằng `match` đúng các khoá của gói (theo đợt), không liệt kê cả bộ nhớ âm thanh; xoá tệp
    chạy sau màn đầu, lượt tải chờ việc xoá xong.
- Sau review vòng 3:
  - Lỗi đường truyền (chữ ký sai, chỉ mục / tệp quá cỡ, tệp sai SHA-256) không nhớ là từ chối: tính là một lần tải hỏng, lượt
    tự động thử lại tối đa một lần mỗi ngày; chỉ dữ liệu đã ký mà không dùng được (không hợp với bản app, chỉ mục / nội dung sai)
    mới vào `rejected`. Chữ ký `pack.json` kiểm trước khi đọc chỉ mục.
  - Bật gói lỗi lúc đang chạy (vừa cài, hoặc bật lại sau thu hồi): tắt gói đó (hoặc gói mới nhất còn lại) như lúc khởi động.
  - Không mở được kho tiến độ lúc khởi động cũng giữ cờ quay lui như lỗi dựng màn. Hệ quả của chốt (c) + §8.7: một lỗi ở màn
    đầu (hay kho tiến độ) không do gói mà lặp lại mỗi lần mở thì mỗi lần mở tắt thêm một gói.
  - Máy có giờ chậm hơn giờ thật quá 1 ngày không nhận danh mục mới, nên không nhận lệnh thu hồi tới khi giờ máy đúng lại (chấp
    nhận đánh đổi để chặn danh mục ghi ngày tương lai).
  - Danh mục chỉ cho thôi dùng khoá đứng trước khoá ký nó trong `PACK_KEYS` (§8.4). Kiểm phát lại làm lại ngay lúc ghi (hai thẻ
    cùng mở).
  - Gói chờ tải cần một gói đang bật mà lần này chưa đọc được: không tính vào nút "Tải (N MB)", lượt tải bỏ qua.

Chủ sản phẩm chốt 2026-12-17 (đã làm):

- **(a) Từ trùng mã.** Từ của gói **thay** từ cùng mã trong app khi chỉ vùng `draft` của app dùng từ đó (hoặc không vùng nào
  dùng); vùng đã duyệt của app dùng thì giữ từ của app (`mergePacks`).
- **(b) Khoá thôi dùng.** Gói đã cài ký bằng khoá sau này vào `retiredKeys` vẫn giữ; chỉ gỡ khi thu hồi (`revoked`). Khoá thôi
  dùng chỉ chặn gói / danh mục mới ký bằng khoá đó.
- **(c) Cờ quay lui.** `tomo.packs.booting` xoá khi màn đầu tiên hiện (kể cả màn chọn hồ sơ, `App.vue`), không chờ trang chủ.
- **(d) Hạt.** Tomo báo "Có vùng mới…" cả ở góc chữ cái của Hạt, mỗi gói một lần như trang chủ.

Lựa chọn của lệnh `pack` (gói sau của lô tách cần mọi gói trước; từ của vùng phát hành trước `minContent` coi như đã có; đoạn có
âm thanh; `pack-voice` mặc định môn theo ngôn ngữ giọng, bỏ gói đã thu hồi; âm thanh `.m4a` tên 16 hex): ghi ở
`docs/content-authoring.md` mục 10.

## 9. Câu đọc mới (`phrases.ts`)

`goalReached`, `goalRingLabel`, `wordOfDayTitle`, `themeWeekIntro`, `themeWeekDone`, `skipIntro`, `skipPassed`, `skipFailed`,
`skipTomorrow`, `energyEmpty`, `energyEmptyTap`, `energyRefilled`, `weekBoardName`, `weekBoardTitle`, `weekBoardMine`,
`weekBoardLast`, `weekBoardOther`, `weekBoardCheer`; phần 6: `newContent`, `newContentEnd` (§8.6, chữ chờ chủ sản phẩm duyệt). Chữ tiếng Việt, đọc bằng giọng Tomo, vào
`pnpm speech-list`.

## 10. Kiểm thử

- Hàm luật: test đơn vị 100% dòng; gộp: giao hoán, kết hợp, gộp lại chính nó cho `xp`, `skips`, `energy`; đọc gói 1…6, gói 7
  `'newer'`, số hỏng.
- Lớp Vue: test thành phần cho `GoalRing`, thẻ Từ của ngày, nút Thử vượt, đèn, Bảng tuần theo từng nhóm tuổi.
- E2E (điện thoại + máy tính, offline): đạt mục tiêu ngày; vượt vùng (đạt / trượt / thử lại ngày mai); Cây hết đèn rồi ôn để
  nạp; Bảng tuần hai hồ sơ.
