# Tài liệu thiết kế — Ôn tập lặp lại ngắt quãng (review-srs)

> Viết ngày 2026-12-01. Chủ sản phẩm đã chốt SR-Q1…SR-Q13 ngày 2026-12-01 (`requirements.md`, "Điểm chốt 2026-12-01").
> Chỗ ghi "theo SR-Qn" là theo câu đã chốt đó.

## 1. Tổng quan các lớp

```
packages/content/src/progress/        (hàm TS thuần, chạy ở game + máy chủ, Vitest node — mvp-progress CC-21)
  types.ts     + ProgressDocV2, SrsCard, ReviewCounters; ProgressDoc = ProgressDocV2; giữ ProgressDocV1 cho đầu vào migrate
  srs.ts       SRS_INTERVALS, isDue, applyOutcome(card, outcome, ctx), outcomesOf(input)        — luật lịch (SR-Q1, SR-Q7)
  review.ts    dueCards(doc, subject, today, opts), dailyLeft(doc, today, ageGroup), planReview(...) — chọn thẻ + xoay trò
               (SR-Q3, SR-Q4, SR-Q5, SR-Q9); reviewLevelId / parseReviewId
  summary.ts   srsSummary(doc, today)                                                           — số liệu phụ huynh (SR-Q11)
  record.ts    recordLevel: thêm bước cập nhật thẻ + bộ đếm lượt ôn
  merge.ts     mergeProgress: thêm gộp `srs` và bộ đếm lượt ôn
  migrate.ts   migrateProgress: đọc schema 1 và 2; nâng 1 → 2, tạo thẻ từ bộ đếm cũ (SR-Q12)
  mission.ts   makeMission: task ôn lấy thẻ đến hạn trước (SR-Q2)
packages/content/src/phrases.ts         câu mới của Tomo (§7)

apps/game/src/                          (lớp Vue mỏng, không chứa luật)
  progress/store.ts       reviewPlan(subject) đọc activeDoc + clock; không thêm bảng SQLite
  App.vue                 PlayMode 'review' chạy nhiều phần; nextStep "Tiếp: <trò>"; ghi từng phần
  components/MissionCard.vue   nhãn task ôn theo trò phần 1 + số thẻ; số thẻ đến hạn
  components/ReviewButton.vue  nút "Ôn" trên bản đồ đảo (SR-Q2)
  components/ResultPanel.vue   prop `countsForAds` (SR-Q10)
  views/IslandView.vue    gắn ReviewButton
```

Nguyên tắc như mvp-progress: Vue chỉ hiển thị và gọi hành động; luật ở `packages/content/src/progress/` có unit test, giống
`MatchGame` / `RainGame` tách khỏi phần vẽ (`AGENTS.md` mục 6). **Không đổi luật của trò nào**: lượt ôn truyền một `Level`
có `items` như trận ôn hiện nay (`App.vue:208-212`). Không thêm thư viện (theo SR-Q1).

## 2. Luật lịch ôn (`srs.ts`) — theo SR-Q1, SR-Q7

> **Thay bởi learning-loop LL-Q1 (2026-12-14):** `applyOutcome` nay theo lịch thích ứng ở
> `.kiro/specs/learning-loop/design.md` §2.1; thang `SRS_INTERVALS` dưới đây chỉ còn để chuyển thẻ gói 2…4 (`LEGACY_INTERVALS`).

```ts
/** Khoảng ngày của từng bậc; bậc cuối lặp lại (theo SR-Q1: kịch bản 1, 3, 7, 14 + bậc 30). */
export const SRS_INTERVALS = [1, 3, 7, 14, 30] as const;

export type Outcome = 'correct' | 'wrong' | 'hinted';

export function isDue(card: SrsCard, today: DayKey): boolean; // card.due <= today (so chuỗi YYYY-MM-DD)

/** Trạng thái mới của một thẻ sau một lượt. Thẻ chưa có = lần gặp đầu. */
export function applyOutcome(
  card: SrsCard | undefined,
  outcome: Outcome,
  ctx: { today: DayKey; at: Iso; deviceId: string },
): SrsCard | undefined; // undefined = không đổi
```

| Thẻ trước | Kết quả | Thẻ sau |
|---|---|---|
| chưa có | bất kỳ | bậc 0, đến hạn `today + 1`, `lapses` = 0 |
| có | `wrong` | bậc 0, đến hạn `today + 1`, `lapses + 1` |
| có | `hinted` | giữ bậc, đến hạn `today + 1` |
| có, đến hạn | `correct` | bậc `min(bậc + 1, 4)`, đến hạn `today + SRS_INTERVALS[bậc mới]` |
| có, chưa đến hạn | `correct` | không đổi (trả `undefined`) |

- `outcomesOf(input: LevelRecordInput)`: mỗi id lấy **một** kết quả cho cả lượt: có trong `wrong` → `wrong`; không thì có trong
  `hinted` → `hinted`; không thì có trong `firstTry` → `correct` (Yêu cầu 2.3).
- Chỉ id là mục học mới có thẻ (theo SR-Q6: id có trong `decks[*].items`). Id câu, chữ kana, mê cung bỏ qua; bộ đếm
  `ItemCounter` vẫn ghi như cũ.
- Thẻ mang dấu sửa `updatedAt = ctx.at`, `updatedBy = ctx.deviceId` để gộp "sửa sau cùng" (§3.3).

## 3. Mô hình dữ liệu

### 3.1. Gói tiến độ `ProgressDocV2`

```ts
export const PROGRESS_SCHEMA = 2;

/** Thẻ ôn của một mục học. Không có `kind`: mọi thẻ ở spec này là `LearnItem` (theo SR-Q6). */
export interface SrsCard extends EditStamp {
  /** Chỉ số trong SRS_INTERVALS. */
  step: number;
  due: DayKey;
  /** Số lần quên (về bậc 0). Dùng cho số liệu phụ huynh. */
  lapses: number;
  /** Thêm sau (câu, kana — SR-Q6): thiếu = 'item'. Thêm trường tuỳ chọn này không cần tăng schema. */
  kind?: 'item';
}

export interface ReviewCounters {
  /** Tổng số lượt ôn máy này đã bắt đầu (xong phần 1). Chỉ tăng. Dùng để xoay trò (SR-Q5). */
  runs: number;
  /** Số thẻ đã ôn theo ngày (tính ở phần 1 của mỗi lượt), giữ 30 ngày. Dùng cho trần ngày (SR-Q3). */
  cards: Record<DayKey, number>;
}

export interface DeviceCounters {
  // … các trường hiện có (types.ts:40-51)
  review: ReviewCounters;
}

export interface ProgressDocV2<S extends object = Record<string, unknown>>
  extends Omit<ProgressDocV1<S>, 'schema' | 'byDevice'> {
  schema: 2;
  byDevice: Record<string, DeviceCounters>;
  /** itemId → thẻ ôn. */
  srs: Record<string, SrsCard>;
}

/** Tên dùng trong code; đổi `PROGRESS_SCHEMA` sau này thì chỉ đổi alias này. */
export type ProgressDoc<S extends object = Record<string, unknown>> = ProgressDocV2<S>;
```

- Code đang dùng `ProgressDocV1` (store, repo, máy chủ trong `mvp-accounts`) chuyển sang `ProgressDoc`. `SyncRequestV1.docs` và
  `SyncResponseV1.docs` thành `ProgressDoc[]`; vỏ gói đồng bộ giữ `schema: 1` (không đổi hình dạng vỏ).
- Không lưu "số thẻ đến hạn", "đã thuộc": đều tính lại từ `srs` và `today`.
- Mục học bị xoá khỏi nội dung: thẻ giữ trong gói, `dueCards` bỏ qua id không có trong bộ từ (Yêu cầu 1.5).

### 3.2. SQLite

Không thêm bảng. Gói vẫn lưu nguyên JSON trong `progress.doc` (`apps/game/src/db/schema.ts:12`); `migrateProgress` nâng phiên
bản khi đọc (`apps/game/src/progress/repo.ts`, `readProgressRows`), lần ghi sau lưu bản 2. `device_state` không đổi.

Kích thước: một thẻ khoảng 110 byte JSON (khoá itemId ~15 byte, `step`, `due`, `lapses`, `updatedAt` 24 byte, `updatedBy` UUID
36 byte). 2.000 thẻ ≈ 220 KB, dưới trần 512 KB đề xuất cho `mvp-accounts` (Yêu cầu 6.5). Đủ nội dung (~10.000 từ cả 3 đảo,
`content-sources`) mà bé học hết thì vượt: khi đó rút gọn `updatedBy` thành chỉ số máy là việc của spec sau; spec này thêm test
kích thước cho 2.000 thẻ.

### 3.3. Luật gộp (`mergeProgress`)

| Trường | Cách gộp | Vì sao giữ được ba tính chất |
|---|---|---|
| `srs[id]` | `latest(a, b)` như `profile` / `settings` (`merge.ts:26-32`): `updatedAt` sau hơn, rồi `updatedBy`, rồi nội dung | `latest` là chọn theo một thứ tự toàn phần: giao hoán, kết hợp, `latest(a, a) = a` |
| `byDevice[dev].review.runs` | `max` | mỗi máy chỉ tăng phần của mình (như `hintsUsed`) |
| `byDevice[dev].review.cards[day]` | `max` | như `minutes` |
| các trường khác | như mvp-progress §5.2 | không đổi |

Rủi ro chấp nhận: hai máy cùng ôn **một** thẻ khi offline thì bản sửa sau cùng thắng, kết quả của máy kia cho thẻ đó mất (bộ đếm
`ItemCounter` vẫn đủ). Thẻ chỉ lệch một bậc, ôn lại là đúng. Phương án nhật ký từng lần ôn (hợp các sự kiện rồi tính lại) không
mất gì, nhưng gói lớn gấp nhiều lần; không chọn.

Test: `merge(a,b) = merge(b,a)`, `merge(a, merge(b,c)) = merge(merge(a,b), c)`, `merge(a,a) = a` trên các gói mẫu có `srs`
(dựng tay, không thêm thư viện kiểm tính chất).

### 3.4. Nâng phiên bản (`migrateProgress`) — theo SR-Q12

- `schema: 2` → đọc như hiện nay + `srs` (bỏ thẻ hỏng: thiếu `due` hợp lệ, `step` ngoài 0..4) + `review` của từng máy (thiếu =
  `{ runs: 0, cards: {} }`).
- `schema: 1` → đọc như hiện nay, rồi tạo `srs` từ bộ đếm cộng qua mọi máy (`totalCounters`, `mission.ts:33`), chỉ id là mục học:
  - `wrong > 0` → bậc 0, đến hạn `lastDay + 1`, `lapses = 0`;
  - `wrong = 0` → bậc 1, đến hạn `lastDay + 3`.
  - Dấu sửa `updatedAt = MISSING_STAMP_AT`, `updatedBy = ''` (`migrate.ts`), nên mọi lần ôn thật luôn thắng khi gộp.
- Không dùng `now`: hai máy (hoặc máy chủ) nâng cùng một gói 1 ra cùng một gói 2, nên gộp vẫn chạy lại không đổi. Thẻ có hạn
  trong quá khứ là "quá hạn", trần ngày (SR-Q3) chặn dồn thẻ.
- `schema > 2` → `'newer'` như hiện nay. Máy cũ nhận gói 2 → `'newer'`, không ghi đè (Yêu cầu 6.3).
- Máy chủ (`mvp-accounts`) phải chạy `@study/content` có bước này **trước** khi app phát hành bản có lịch ôn; ghi vào
  `mvp-accounts` khi làm (việc 15).

## 4. Chọn thẻ và xoay trò (`review.ts`)

### 4.1. Thẻ đến hạn — theo SR-Q3

```ts
export const REVIEW_PART_SIZE: Record<AgeGroup, number> = { mam: 5, choi: 8, cay: 8 }; // = REVIEW_ITEM_COUNT hiện có
export const REVIEW_DAILY_CAP: Record<AgeGroup, number> = { mam: 10, choi: 24, cay: 40 };

export function dailyLeft(doc, today, ageGroup): number;   // cap − Σ_máy review.cards[today], không âm
export function dueCards(doc, subject, today, opts?): string[];
```

- `dueCards`: thẻ của bộ từ `decks[subject]`, `isDue`, xếp `due` tăng dần (quá hạn lâu nhất trước), rồi `step` tăng, rồi id.
- Số thẻ của lượt = `min(REVIEW_PART_SIZE, dailyLeft, số thẻ đến hạn)`.

### 4.2. Kế hoạch lượt ôn — theo SR-Q4, SR-Q5, SR-Q9

```ts
export const RECOGNIZE_GAMES: GameKind[] = ['listen', 'match', 'star', 'memory'];
export const RECALL_GAMES: GameKind[] = ['rain', 'write'];
/** Số thẻ tối thiểu để trò chơi được (Ghép Đôi, Lật Thẻ Nhớ cần ít nhất 2 cặp). */
export const MIN_ITEMS: Partial<Record<GameKind, number>> = { match: 2, memory: 2 };

export interface ReviewPart { game: GameKind; itemIds: string[] }
export interface ReviewPlan { subject: Subject; parts: ReviewPart[] }   // parts rỗng = không có gì để ôn

export function planReview(doc, subject, today, ageGroup, opts?): ReviewPlan;
```

- `runs` = Σ qua mọi máy `byDevice[dev].review.runs` (tổng lượt của hồ sơ).
- Phần 1: `RECOGNIZE_GAMES[(runs + k) mod 4]` với `k` nhỏ nhất ≥ 0 sao cho trò chơi được (`MIN_ITEMS`, `gameAllowed`).
- Phần 2 (Chồi, Cây): `RECALL_GAMES[(runs + k) mod 2]` tương tự; cùng `itemIds` với phần 1. Mầm không có phần 2.
- Ví dụ Chồi, `runs` = 0, 1, 2: (Nghe Chọn, Mưa Chữ), (Ghép Đôi, Viết Lại Từ), (Hứng Sao, Mưa Chữ).
- Tất định, không `Math.random`; hàm nhận `doc`, `today` làm tham số. Trò trong một phần vẫn có thể trộn thứ tự thẻ bằng `Rng`
  của trò như hiện nay.

### 4.3. Mã lượt ôn

- Mã màn của một phần: `review-<DayKey>-<run>-<part>` (vd. `review-2026-12-01-7-1`). `parseReviewId` tách ngày, lượt, phần; mã cũ
  `review-<DayKey>` (MVP) vẫn đọc được (phần 1).
- `isStarLevel` không đổi (`record.ts:30`): mọi mã `review-…` không ghi sao màn.
- `markMissions` (`record.ts`) lấy ngày bằng `parseReviewId` thay cho cắt cả phần đuôi; phần 1 xong thì đánh dấu task ôn của ngày
  đó (theo SR-Q2, SR-Q4).

### 4.4. Ghi một phần — `recordLevel`

Thêm vào sau bước đếm từng từ (`record.ts:83-122`):

1. `outcomesOf(input)` → `applyOutcome` cho từng mục học → ghi `srs` (mọi lượt, theo SR-Q7).
2. Mã là `review-…` phần 1: `review.runs + 1`, `review.cards[today] += số thẻ của phần` (trần ngày); cắt `cards` cũ hơn 30 ngày
   cùng chỗ cắt `minutes`.
3. Ngày học, quà Đèn Pin Mầm như hiện nay (theo SR-Q8: không đổi).

### 4.5. Nhiệm vụ hôm nay — theo SR-Q2

`makeMission` (`mission.ts:88-113`): task `review` lấy `dueCards(doc, lastSubject, today)` cắt theo `REVIEW_PART_SIZE`; không có
thẻ đến hạn thì giữ `reviewItems` hiện nay. Kiểu `MissionTask` không đổi: trò của lượt tính lúc bấm "Chơi" bằng `planReview`, nên
nhiệm vụ tạo ở máy này vẫn chơi được ở máy kia.

### 4.6. Số liệu phụ huynh — theo SR-Q11

`srsSummary(doc, today)` → `{ learning, mastered, dueToday, overdue, hardest: string[] }`. `mastered` = bậc 4. `hardest` = tối đa
10 id, xếp `lapses` giảm, rồi tỉ lệ sai (`totalCounters`), rồi id. Không có màn ở spec này.

## 5. Màn hình và luồng

| Chỗ | Thành phần | Thay đổi |
|---|---|---|
| Trang chủ | `MissionCard.vue` | Nhãn task ôn: icon + "Ôn tập · <tên trò phần 1> · n từ" thay cho chữ cứng (`MissionCard.vue:58`); trò tính bằng `planReview` |
| Bản đồ đảo | `ReviewButton.vue` trong `IslandView.vue` | Nút "Ôn" + số thẻ đến hạn của đảo (theo SR-Q2). 0 thẻ hoặc hết trần ngày: hiện khoá (🔒 + nhãn), chạm thì Tomo nói lý do |
| Trò | các `*View.vue` có sẵn | Không đổi; nhận `level = { id: 'review-…', game, items }` |
| Kết quả | `ResultPanel.vue` | Phần 1 có phần 2: `nextStep` "Tiếp: <tên trò>"; prop `countsForAds = false` để không gọi `onResultShown` (theo SR-Q10) |

Luồng (`App.vue`):

```
bấm Ôn (nhiệm vụ hoặc bản đồ)
  → playLocked()? → lớp nghỉ / cổng phụ huynh (CC-27, như start() hiện nay)
  → plan = planReview(activeDoc, subject, today, ageGroup); parts rỗng → Tomo nói "chưa có từ cần ôn", dừng
  → start(subject, partLevel(plan, 0), 'review')
finish phần i → complete() ghi recordLevel (lưu trước khi hiện bảng, Yêu cầu 5.3 mvp-progress)
  → còn phần i+1: provide nextStep { label: 'Tiếp: <trò>', go: () => start(..., partLevel(plan, i+1), 'review') }
  → hết phần: bảng kết quả thường (countsForAds = true); hết thẻ đến hạn hôm nay → Tomo khen (một lần / ngày / hồ sơ)
```

- Kế hoạch giữ trong `App.vue` suốt lượt (không tính lại giữa hai phần, vì phần 1 vừa đổi `srs`).
- Không nối Viết Lại Từ sau phần ôn (như Chơi tự do, CC-28): lượt ôn không có `newWords`.
- Rời trò giữa phần 1: chưa ghi gì, `runs` không tăng, lượt sau cùng trò (bé chưa chơi xong trò đó).
- Mầm: bấm nút "Ôn" thì đọc tên nút trước rồi mới mở (`readLabel`, như nút "Chơi" của nhiệm vụ).
- Trợ năng: `ReviewButton` là `<button>` có `aria-label` "Ôn tập, 6 từ đến hạn" / "Ôn tập, hôm nay đã đủ"; khoá không chỉ báo
  bằng màu.

## 6. Quảng cáo và giờ chơi

- Màn trò vẫn là `'playing'` (`App.vue:258-266`): `decide` từ chối mọi quảng cáo khi đang chơi (`rules.ts:125`). Không đổi
  `rules.ts`.
- Theo SR-Q10: bảng kết quả giữa hai phần chồng lớp `'result'` nhưng **không** gọi `adService.onResultShown()` và không hiện
  `RewardOffer` / `AdBanner`; chỉ bảng cuối lượt gọi. Cả lượt = một lần đếm cho "1 lần mỗi 3 màn".
- Giờ chơi: không đổi; `screen === 'game'` đã đếm (`App.vue:273`). Mầm hết giờ: nút "Ôn" đi qua `start()` nên gặp cổng phụ huynh.

## 7. Nghe và song ngữ

Câu mới trong `packages/content/src/phrases.ts` (tạo sẵn âm thanh qua `pnpm speech-list`):

| Khoá | Câu (chữ mẫu, sửa được khi duyệt nội dung) |
|---|---|
| `reviewIntro` | "Mình cùng ôn lại những từ sắp quên nhé!" |
| `reviewCount` | "Có" + số + "từ cần ôn." (ghép với `numberSegments`) |
| `reviewNextPart` | "Giỏi lắm! Giờ mình gõ lại các từ đó nhé." |
| `reviewNone` | "Hôm nay chưa có từ cần ôn ở đảo này." |
| `reviewDailyDone` | "Hôm nay bạn ôn đủ rồi. Mai mình ôn tiếp nhé!" |
| `reviewAllDone` | "Bạn đã ôn hết từ của hôm nay. Tuyệt vời!" |
| `reviewButton` | "Ôn tập" (Mầm: đọc khi chạm nút) |

- `missionIntro` (`phrases.ts:43`) đang nói "một trận Mưa Chữ ôn tập": sửa thành "một lượt ôn tập" vì trò thay đổi.
- Lời giới thiệu từng trò (`matchIntro`, `rainIntro`…) đọc như khi chơi màn. Từ trong thẻ đọc bằng `termSegment`; nghĩa bằng
  `translationSegment` (bị bỏ khi tắt tiếng Việt).
- Không có chữ nào chỉ để đọc bằng mắt: số thẻ trên nút cũng được đọc trong lời mời.

## 8. Offline và đồng bộ

- Mọi tính toán chạy trên máy từ gói trong SQLite; không gọi mạng; không có loại file mới (`vite.config.ts` không đổi).
- Đồng bộ: chỉ đổi kiểu (`ProgressDoc`) và hàm (`mergeProgress`, `migrateProgress`) mà `mvp-accounts` import; quy tắc ở §3.3, §3.4.
- Hai tab: như hiện nay, mỗi lần lưu gộp với file mới nhất (`mergeProgress`), nên `srs` của hai tab gộp theo §3.3.

## 9. Test

| Lớp | Công cụ | Nội dung chính |
|---|---|---|
| `srs.ts` | Vitest (node) | bảng `applyOutcome` (5 dòng §2), bậc cuối lặp 30 ngày, `outcomesOf` (sai thắng Đèn Pin thắng đúng; trùng id), id không phải mục học bị bỏ, qua cuối tháng / năm nhuận |
| `review.ts` | Vitest (node) | `dueCards` (thứ tự, bỏ id lạ, chỉ đảo đó), `dailyLeft` cộng qua máy, `planReview`: Mầm 1 phần, Chồi / Cây 2 phần khác nhóm, `runs` 0..5 cho chuỗi trò đúng §4.2, bỏ trò thiếu thẻ, lượt liền nhau khác trò, 0 thẻ → `parts` rỗng; `parseReviewId` mã mới + mã cũ |
| `record.ts` | Vitest (node) | thẻ tạo / lên bậc / về bậc / giữ bậc; `runs` và `cards` chỉ tăng ở phần 1; task ôn xong ở phần 1; Chơi tự do và màn thật cũng cập nhật thẻ |
| `merge.ts` | Vitest (node) | `srs` theo `latest`; `review` theo `max`; ba tính chất trên gói có `srs` |
| `migrate.ts` | Vitest (node) | gói 1 → 2 (tạo thẻ từ bộ đếm, bỏ câu / kana), hai lần nâng cùng gói ra cùng kết quả, gói 2 hỏng từng phần, gói 3 → `'newer'`; kích thước 2.000 thẻ < 512 KB |
| `mission.ts`, `summary.ts` | Vitest (node) | task ôn lấy thẻ đến hạn, không có thì như cũ; `srsSummary` |
| `App.vue`, `MissionCard`, `ReviewButton`, `ResultPanel` | Vitest (jsdom), `vi.mock('../audio')` | lượt 2 phần qua `nextStep`; nhãn task ôn; nút khoá + lời Tomo; Mầm đọc tên nút; `countsForAds` không gọi `onResultShown`; thứ tự đọc (`mock.invocationCallOrder`) |
| E2E | Playwright (`desktop` + `phone`) | `review.spec.ts`: chơi màn 1 → `page.clock` sang ngày sau → nhiệm vụ có task ôn, chơi phần 1 (trò nhận ra) → "Tiếp: <trò>" → phần 2 khác trò → task xong; lượt sau bắt đầu trò khác; nút "Ôn" trên bản đồ; hồ sơ Mầm chỉ 1 phần; `offline.spec.ts` thêm: tắt mạng → ôn được, tải lại vẫn giữ lịch; ảnh chụp `shot()` |

Đồng hồ: luật nhận `today` / `now`; Vue lấy từ `progress/clock.ts`; E2E dùng `page.clock.setFixedTime`. File bị đổi đạt 100% dòng.

## 10. Ghi chú khi làm — đã chốt (2026-12-02)

Khác với các mục trên ở chi tiết hiện thực. **Đã chốt 2026-12-02:** chủ sản phẩm đồng ý các điểm 1, 2, 4, 5, 11 dưới đây và
thêm "máy chủ kiểm kích thước số thẻ `srs`" vào việc 15 (`requirements.md`, "Điểm chốt 2026-12-02"). Các điểm còn lại là chi
tiết hiện thực, không đổi hành vi đã chốt.

1. **Xoay trò (§4.2):** trò của phần = `danh_sách_chơi_được[runs mod độ_dài]`, chỉ xoay trong các trò chơi được với số thẻ đó
   (thay cho "k nhỏ nhất"). Khi đủ thẻ cho mọi trò, kết quả y như §4.2; khi thiếu thẻ (1 thẻ: bỏ Ghép Đôi, Lật Thẻ Nhớ), cách
   "k nhỏ nhất" cho hai lượt liền nhau cùng trò (vd. `runs` 1 và 2 đều ra Hứng Sao), trái Yêu cầu 3.2; cách này luôn đổi trò.
2. **`countsForAds` (§5, §6):** không làm prop của `ResultPanel` (màn trò tự gắn bảng kết quả nên App không truyền prop được;
   Vue còn ép prop boolean thiếu thành `false`). App cung cấp giá trị qua `provide(resultCountsForAdsKey)`
   (`components/nextStep.ts`); bảng giữa hai phần còn bỏ quảng cáo toàn màn hình khi bấm "Chơi lại" / "Về đảo". Bé dừng sau
   phần 1 thì lượt đó không đếm cho quảng cáo.
3. **`reviewPlan` (§1):** đặt ở `progress/map.ts` (cạnh `islandStates`, có gói trống khi chưa có hồ sơ) thay cho `store.ts`;
   thêm `reviewStatus` (số thẻ đến hạn + còn lại của trần ngày) cho nút "Ôn" và `dueToday` cho lời khen.
4. **Số thẻ của trần ngày (§4.4):** `review.cards[today]` cộng số **mục học đã gặp** trong phần 1 (id trong kết quả), không phải
   số thẻ của kế hoạch: Ghép Đôi / Lật Thẻ Nhớ chỉ lấy một số cặp nên thẻ chưa hiện vẫn đến hạn và không bị tính vào trần.
5. **Task ôn của nhiệm vụ (§4.5):** bấm Chơi dùng đúng các thẻ của task (`planReview(..., { itemIds, day })`), không tính trần
   ngày, để task luôn làm được; nút "Ôn" trên bản đồ dùng thẻ đến hạn + trần ngày.
6. **Câu đọc (§7):** `reviewCount` là "Số từ cần ôn là" + số (cùng kiểu `missionLeft`). Tomo đọc số từ của task ôn trong lời
   nhiệm vụ (SR-Q13). Lời `reviewNextPart` đọc khi bấm "Tiếp: <trò>" rồi mới mở phần 2 (trò mới đọc lời giới thiệu ngay khi mở
   nên không đọc trước được); lời khen `reviewAllDone` chờ trò đọc xong lời kết quả.
7. **Gói bản 1 (§3.4):** `migrateProgress` đọc mọi `schema` từ 1 tới `PROGRESS_SCHEMA`; trường `review` thiếu thì trống (cả gói 1).
8. **"Chơi lại" phần 1 (sau review độc lập):** mã màn mang số lượt lúc lập kế hoạch; `recordLevel` chỉ tăng `runs` và
   `cards[today]` khi số lượt đó chưa được đếm (`run ≥` tổng số lượt của hồ sơ). Chơi lại cùng mã vẫn cập nhật thẻ, không làm xoay
   trò nhảy cóc, không tính trần ngày hai lần. Mã cũ `review-<ngày>` luôn đếm.
9. **Loại thẻ `kind`:** `migrateProgress` giữ mọi giá trị chuỗi, `applyOutcome` giữ `kind` của thẻ cũ, để bản sau thêm loại
   thẻ mới mà không tăng `schema` (bản này không làm mất loại lạ khi gộp).
10. **Hai gói 1 nâng riêng rồi gộp:** thẻ tạo khi nâng cùng dấu sửa sớm nhất, nên `merge(migrate(a), migrate(b))` có thể khác
    `migrate` của gói đã cộng bộ đếm (chọn theo nội dung). Vẫn tất định; lần ôn thật đầu tiên thay thẻ đó. Chấp nhận.
11. **Ngày đến hạn khi nâng gói 1:** theo §3.4 (`lastDay + 1` / `lastDay + 3`), không theo chữ "đến hạn hôm nay" của SR-Q12
    trong requirements: không dùng giờ hiện tại để mọi máy và máy chủ nâng ra cùng một gói. Thẻ có `lastDay` trước hôm nay đã
    đến hạn ngay.
12. **Khoá `__proto__`** trong bản ghi của gói nhận về bị bỏ khi đọc (`entries`, `migrate.ts`).
13. **Trần số thẻ ở máy chủ (đã chốt 2026-12-02, điểm 6):** `SYNC_MAX_SRS_CARDS` mặc định 4.000 thẻ mỗi gói. Một thẻ ~110 byte
    (§3.2) nên 4.000 thẻ ≈ 440 KB, vừa dưới trần `SYNC_MAX_DOC_BYTES` 512 KB và gấp đôi mức 2.000 thẻ của §3.2. `SyncService` đếm
    số khoá `srs` của gói gửi lên trước khi đọc; quá trần thì cả yêu cầu bị 413 `doc_too_large` (cùng mã với quá byte, app đã
    xử lý mã này), không lưu gì. Biến có trong `.env.example`, `.env.prod.example`, `docker-compose.prod.yml`.
