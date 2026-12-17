# Tài liệu thiết kế — Vòng lặp học (learning-loop)

> Viết ngày 2026-12-14 theo LL-Q1…LL-Q18, chủ sản phẩm đã chốt cả 18 câu theo đề xuất ngày 2026-12-14 (`requirements.md`,
> mục "Điểm chốt 2026-12-14"); LL-Q19, LL-Q20 chốt ngày 2026-12-15 (§4.4, §5.2). Mục 12 ghi câu nào quyết định phần nào. Mọi
> `file:dòng` theo main `aa1d169`.

## 1. Tổng quan các lớp

| Lớp | File | Đổi gì |
|---|---|---|
| Kiểu gói | `packages/content/src/progress/types.ts` | `PROGRESS_SCHEMA = 5`, `SrsCard` mới (`ivl`, `ease`, bỏ `step`), `MissionTask` thêm 3 loại, `RewardClaim`, `ProgressDocV5.claims` (§3.1) |
| Lịch ôn | `progress/srs.ts` | Luật thích ứng số nguyên thay `SRS_INTERVALS` (§2) |
| Chọn thẻ | `progress/review.ts`, `progress/summary.ts` | Sắp theo `ivl` thay `step`; "đã thuộc" = `ivl ≥ 30` (§2.4) |
| Nâng gói | `progress/migrate.ts` | Đọc 1…5; thẻ 2…4 → thẻ mới (§3.3); đọc task mới, `claims` |
| Gộp | `progress/merge.ts` | `claims`: hợp, giữ lần nhận sớm hơn (§3.2) |
| Nhiệm vụ | `progress/mission.ts`, `progress/record.ts` | Việc đổi món, đánh dấu loại mới (§4) |
| Rương, tuần | `progress/rewards.ts` (mới), `progress/week.ts` (mới), `progress/hints.ts` | `claimRewards`, `weekStart`, `weekProgress`; kho Đèn Pin cộng rương (§5, §6) |
| Store | `apps/game/src/progress/store.ts` | Gọi `claimRewards` trong cùng lần ghi với `recordLevel` (`store.ts:879-886`) và sau khi nhận gói đồng bộ (`store.ts:1024`) |
| Giao diện | `components/MissionCard.vue`, `components/ChestReveal.vue` (mới), `components/WeekStrip.vue` (mới), `views/HomeView.vue`, `App.vue` | Nhãn / mở việc mới, màn mở rương, dải tuần (§4.5, §5.4, §6.4) |
| Câu đọc | `packages/content/src/phrases.ts` | Lời việc mới, rương, tuần (§9) |
| Máy chủ | `apps/server` | Không đổi code; thêm test API gói 5 (§3.4) |

Luật nằm hết ở `packages/content/src/progress/` (hàm thuần, nhận ngày / giờ làm tham số), dùng chung với máy chủ (CC-21).

## 2. Lịch ôn thích ứng (`srs.ts`) — theo LL-Q1 (b), LL-Q2 (a), LL-Q3 (a)

### 2.1. Hằng số và hàm

```ts
/** Hệ số dễ, phần trăm nguyên (LL-Q2). Biến thể SM-2 rút gọn; ghi chú bản quyền SuperMemo theo SR-Q1. */
export const EASE_START = 250;
export const EASE_MIN = 130;
export const EASE_MAX = 300;
export const EASE_WRONG = 20; // sai: ease − 20
export const EASE_RIGHT = 5; // đúng khi đến hạn: ease + 5
/** Khoảng tối đa (ngày) và ngưỡng "đã thuộc" cho phụ huynh (LL-Q2). */
export const IVL_MAX = 60;
export const MASTERED_IVL = 30;
/** Thang cũ (SR-Q1), chỉ còn dùng để chuyển thẻ gói 2…4 (§3.3). */
export const LEGACY_INTERVALS = [1, 3, 7, 14, 30] as const;

export function applyOutcome(card: SrsCard | undefined, outcome: Outcome, ctx: SrsContext): SrsCard | undefined;
```

`Outcome`, `outcomesOf`, `isDue`, `isLearnItemId` giữ nguyên (`srs.ts:11`, `:22-29`, `:49-55`).

| Thẻ trước | Kết quả | Thẻ sau |
|---|---|---|
| chưa có | bất kỳ | `ivl` 1, `ease` 250, hạn `today + 1`, `lapses` 0 |
| có | `wrong` | `ivl` 1, `ease = max(130, ease − 20)`, hạn `today + 1`, `lapses + 1` |
| có | `hinted` | giữ `ivl`, `ease`; hạn `today + 1` |
| có, chưa đến hạn | `correct` | không đổi (trả `undefined`, như `srs.ts:43`) |
| có, đến hạn | `correct` | `late = min(diffDays(today, due), ivl)`; `base = ivl + floor(late / 2)`; `ivl' = min(60, max(ivl + 1, floor(base × ease / 100)))`; `ease' = min(300, ease + 5)`; hạn `today + ivl'` |

- **Chỉ số nguyên:** `base × ease` ≤ 120 × 300, `Math.floor` của phép chia hai số nguyên nhỏ là chính xác trên mọi máy
  (IEEE 754 đúng tuyệt đối với số nguyên < 2⁵³). Không `Math.pow`, `Math.exp`, `Math.random`. Đây là điều kiện để thẻ ghi
  ở Android, iOS (JavaScriptCore) và máy chủ (Node) giống hệt nhau, và để test bằng bảng.
- Giữ `kind` của thẻ như hiện nay (`srs.ts:39-40`); dấu sửa `updatedAt = ctx.at`, `updatedBy = ctx.deviceId`.
- Không rải ngày (LL-Q3 (a)): không có hàm `fuzz`, `applyOutcome` không cần `itemId`.

### 2.2. Ví dụ (test bảng)

| Lần ôn đúng hạn | ease 250 (luôn đúng) | ease 190 (thẻ chuyển từ `lapses` ≥ 3) |
|---|---|---|
| tạo / sai | `ivl` 1 | `ivl` 1 |
| 1 | `floor(1×250/100)=2` → 2 (ease 255) | `floor(1×190/100)=1`, tối thiểu `ivl+1` → 2 (ease 195) |
| 2 | `floor(2×255/100)=5` (ease 260) | `floor(2×195/100)=3` (ease 200) |
| 3 | `floor(5×260/100)=13` (ease 265) | `floor(3×200/100)=6` (ease 205) |
| 4 | `floor(13×265/100)=34` (ease 270) | `floor(6×205/100)=12` (ease 210) |
| 5 | `floor(34×270/100)=91` → trần 60 | `floor(12×210/100)=25` |

Ôn trễ: thẻ `ivl` 5 hạn ngày D, ôn đúng ngày D + 4 → `late = 4`, `base = 7`, `ivl' = floor(7 × 260 / 100) = 18`. Trễ được tính
tối đa bằng `ivl` để đồng hồ máy bị chỉnh tới xa không đẩy thẻ ra trần ngay.

### 2.3. Vì sao không chấm nhiều mức

Trò chỉ ghi `firstTry` / `wrong` / `hinted` (`types.ts:202-208`). Có thể suy "dễ / khó" từ thời gian trả lời, nhưng Mầm không
đếm giờ (`AGENTS.md` mục 2) và thời gian phụ thuộc trò (Mưa Chữ khác Ghép Đôi), nên không dùng. Phần 2 "nhớ lại" của Chồi / Cây
vẫn đi qua cùng luật: phần 1 đúng làm thẻ hết đến hạn, phần 2 đúng thì không đổi, phần 2 sai thì về 1 ngày (như hiện nay).

### 2.4. Chỗ dùng `step` phải đổi

- `dueCards` (`review.ts:78-86`): sắp `due` tăng dần, rồi `ivl` tăng dần (thay `x.step - y.step`, `review.ts:83`), rồi id.
- `srsSummary` (`summary.ts:38-39`): `learning = ivl < MASTERED_IVL`, `mastered = ivl ≥ MASTERED_IVL`.
- `readCard` (`migrate.ts:110-117`) và `cardsFromCounters` (`migrate.ts:124-132`): §3.3.
- Không chỗ nào khác ở `apps/game` đọc `step` của thẻ (đã rà: chỉ `summary.ts`, `review.ts`, `migrate.ts`).

## 3. Mô hình dữ liệu

### 3.1. Gói `ProgressDocV5` — theo LL-Q4 (a)

```ts
export const PROGRESS_SCHEMA = 5;

/** Thẻ ôn (learning-loop design §2). */
export interface SrsCard extends EditStamp {
  due: DayKey;
  /** Khoảng ngày hiện tại, số nguyên 1…IVL_MAX. */
  ivl: number;
  /** Hệ số dễ, phần trăm nguyên EASE_MIN…EASE_MAX. */
  ease: number;
  lapses: number;
  kind?: string;
}

/** Thẻ của gói 2…4 (chỉ dùng làm đầu vào `migrateProgress`). */
export interface SrsCardV4 extends EditStamp { step: number; due: DayKey; lapses: number; kind?: string }

export type MissionTask =
  | { id: string; kind: 'level'; levelId: string }
  | { id: string; kind: 'review'; itemIds: string[] }
  | { id: string; kind: 'stars'; levelId: string } // §4.1
  | { id: string; kind: 'free'; subject: Subject; game: GameKind }
  | { id: string; kind: 'typing'; levelId: string };

/** Một rương đã nhận (§5.1). Số thưởng ghi lúc nhận: đổi bảng thưởng sau này không đổi kho cũ. */
export interface RewardClaim {
  at: Iso;
  hints: number;
  /** Đồ trang trí của rương tuần (LL-Q12), thêm khi có dữ liệu đồ (phase-2 việc 19.1). */
  decor?: string[];
}

export interface ProgressDocV5<S> extends Omit<ProgressDocV4<S>, 'schema' | 'srs'> {
  schema: 5;
  srs: Record<string, SrsCard>;
  /** `day:<DayKey>` | `week:<DayKey thứ Hai>` → rương đã nhận. Thiếu = chưa nhận rương nào. */
  claims?: Record<string, RewardClaim>;
}
export type ProgressDoc<S> = ProgressDocV5<S>;
```

- `schemaOf` trả 5 (`types.ts:191-193`). `Mission` giữ nguyên hình dạng (`types.ts:93-98`).
- `claims` tuỳ chọn, chỉ có mặt khi có rương (như `typingBest`, `decor`, `migrate.ts:199-201`), để gói chưa nhận rương giữ
  hình dạng (máy chủ so JSON, `sync.service.ts:145`).
- Không cắt `claims` theo ngày: một năm ≤ 365 + 52 khoá, mỗi khoá ~60 byte ≈ 25 KB / năm (§3.5).

### 3.2. Luật gộp (`mergeProgress`, `merge.ts:152-174`)

| Trường | Luật | Lý do |
|---|---|---|
| `srs` | giữ `latest` cả thẻ (`merge.ts:167`) | thẻ là một khối (`ivl`, `ease`, `due` đi cùng nhau); trộn từng trường cho thẻ không có thật |
| `missions` | giữ `mergeMission` (`merge.ts:90-94`) | loại task mới chỉ là phần tử mới của `tasks`; `done` vẫn hợp, không lọc |
| `claims` | `mergeOptional` + `mergeRecord` theo khoá; cùng khoá thì lần nhận **sớm hơn** (`compareIso`), bằng thì so `canonical` | khoá trùng = cùng một rương, nên hai máy cùng nhận chỉ còn một (Yêu cầu 3.2); chọn nhỏ nhất theo thứ tự toàn phần nên giao hoán, kết hợp, chạy lại không đổi |

Hai máy ôn cùng một thẻ khi chưa đồng bộ: bản sửa sau cùng thắng cả thẻ, kết quả của máy kia mất (như hiện nay với `step`).
Chấp nhận: thẻ vẫn hợp lệ, lần ôn sau tự chỉnh lại.

### 3.3. Nâng gói (`migrateProgress`, `migrate.ts:175-203`) — theo LL-Q5 (a)

- `raw.schema > 5` → `'newer'`; 1…5 đọc được.
- Gói 1: `cardsFromCounters` tạo thẻ cũ (bậc 0 / 1) như hiện nay rồi chuyển như gói 2…4.
- Gói 2…4: `readCardV4` (luật cũ, `migrate.ts:110-117`) rồi `fromV4(card)`:
  - `ivl = LEGACY_INTERVALS[step]`;
  - `ease = max(EASE_MIN, EASE_START − EASE_WRONG × min(lapses, 3))` (250 / 230 / 210 / 190);
  - giữ `due`, `lapses`, `kind`, `updatedAt`, `updatedBy`.
  Không dùng giờ hiện tại; giữ dấu sửa nên hai máy và máy chủ nâng cùng một thẻ ra cùng thẻ, gộp không sinh xung đột.
- Gói 5: `readCard` mới: thiếu `due` hợp lệ → bỏ thẻ (như cũ); `ivl` không phải số → suy từ `step` nếu có (gói 5 do bản lỗi
  ghi), không thì 1; `ivl`, `ease` ngoài khoảng → kẹp vào khoảng (không bỏ thẻ vì một số hỏng, Yêu cầu 2.3).
- `readTask` (`migrate.ts:67-74`) đọc thêm `stars` / `typing` (`levelId` chuỗi), `free` (`subject` ∈ `subjects`, `game` chuỗi);
  loại lạ vẫn bỏ.
- `readClaims`: khoá phải khớp `^(day|week):YYYY-MM-DD$` và là ngày thật (`isDayKey`); khoá `week:` phải là thứ Hai
  (`weekStart(d) === d`); `at` ISO; `hints` số nguyên 0…`CLAIM_HINTS_MAX` (10), ngoài khoảng → bỏ khoá (gói giả không làm kho
  phình); `decor` lọc chuỗi. Bỏ khoá `__proto__` như `entries` (`migrate.ts:42-51`).
- `emptyProgress` (`migrate.ts:215-231`) không đổi ngoài `schema`.

### 3.4. Máy chủ và phát hành

- Máy chủ không đổi code: `SyncService` đã đưa mọi gói qua `migrateProgress` + `mergeProgress` (`sync.service.ts:71`,
  `:134-143`). Cờ `legacy` (`sync.service.ts:77`) vẫn chỉ cho gói < 4 (`keepNewSettings`); gói 4 của app cũ không có trường
  cài đặt mới nào cần giữ.
- App cũ (gói 4) gửi lên sau khi máy chủ lên 5: máy chủ nâng gói đó (thẻ theo §3.3), gộp; `claims` thiếu ở gói cũ nên giữ
  của dòng đang lưu (`mergeOptional`). Thẻ app cũ vừa ôn thắng theo dấu sửa và mang ease suy từ `lapses` (mất phần ease đã học
  của thẻ đó) — chấp nhận, ghi ở `docs/deploy.md`.
- App cũ nhận gói 5 → `'newer'` → "Cập nhật game để đồng bộ" (`App.vue:108`), ngừng gộp hồ sơ đó tới khi cập nhật.
- Thứ tự: `deploy-prod.sh` lên bản `@study/content` gói 5 **trước**, rồi mới gửi duyệt app cửa hàng (`docs/deploy.md:158-168`).
  Bản web build cùng máy chủ nên không lệch.
- Phát hành theo LL-Q18 (a): các PR merge dần vào `main` nhưng gói 5 chỉ ra cửa hàng một lần khi đủ ba phần. Việc 1 khai báo đủ
  kiểu ngay từ đầu nên các PR sau không đổi `schema`.

### 3.5. Kích thước

Thẻ mới thêm `"ivl":13,"ease":265` và bỏ `"step":2` (+~15 byte / thẻ). Test: gói 2.000 thẻ + 3 năm `claims` (~1.250 khoá)
< 512 KB (`SYNC_MAX_DOC_BYTES`, `env.ts:51`), như test 2.000 thẻ của `review-srs`. `SYNC_MAX_SRS_CARDS` không đổi.

## 4. Nhiệm vụ đa dạng — theo LL-Q6 (b), LL-Q7 (a)

### 4.1. Loại task và mã

| Loại | Mã | Xong khi | Nhóm |
|---|---|---|---|
| `level` | `level:<levelId>` (như cũ) | ghi lượt màn `levelId` hôm nay | Mầm, Chồi, Cây |
| `review` | `review:<ngày>` (như cũ) | phần 1 lượt ôn mang ngày đó | Mầm, Chồi, Cây |
| `stars` | `stars:<levelId>` | ghi lượt màn `levelId` hôm nay với 3 sao (sau `toStars`, `record.ts:53-54`) | Chồi, Cây |
| `free` | `free:<subject>-<game>` | ghi lượt `<subject>-<game>-free` hôm nay (`FREE_PLAY_SUFFIX`, `regions.ts:306`) | Mầm, Chồi, Cây |
| `typing` | `typing:<levelId>` | ghi bài Luyện gõ `levelId` hôm nay | Mầm, Chồi, Cây (không Hạt) |

Mã chỉ phụ thuộc nội dung task, nên hai máy tạo cùng việc ra cùng mã; `done` vẫn hợp không lọc (`merge.ts:86-94`).

### 4.2. `makeMission` (`mission.ts:63-94`)

- `MISSION_LEVEL_TASKS = 2` (`mission.ts:10`); chọn màn như cũ (`mission.ts:72-79`).
- **Việc đổi món** `pickVariety(doc, today, ageGroup, lastSubject, picked)`:
  1. Danh sách loại theo nhóm (LL-Q7 (a)): Mầm `['free', 'typing']`; Chồi / Cây `['stars', 'free', 'typing']`.
  2. Bắt đầu ở vị trí `dayIndex(today) % n`, với `dayIndex = diffDays(today, '2026-01-05')` (một thứ Hai cố định;
     `day.ts:34-36`); thử lần lượt từng loại, lấy loại đầu tiên có ứng viên:
     - `stars`: màn đã xong chưa đủ 3 sao, không trùng màn đã chọn, theo thứ tự đảo / bản đồ (như `notFull`, `mission.ts:76`).
     - `free`: các trò của màn đã mở ở đảo `lastSubject`, bỏ `boss` và trò góc (`isCornerGame`, `regions.ts:162-163`), chỉ trò
       `gameAllowed` và `freePlayContent(...) !== null`; chọn trò thứ `⌊dayIndex / n⌋ % số trò` (n = số loại của nhóm;
       sửa 2026-12-14 khi làm việc 4: `dayIndex % số trò` thẳng thì ngày đến lượt Chơi tự do luôn cùng số dư, có trò không
       bao giờ được chọn).
     - `typing`: `nextTypingLesson(doc)` (`typing.ts:208-210`); `null` (xong hết) thì không có.
  3. Không loại nào có ứng viên → thêm một màn nữa theo luật cũ (nhiệm vụ vẫn 4 việc như hiện nay).
- Task ôn giữ nguyên (`mission.ts:85-92`). Thứ tự hiển thị: 2 màn → việc đổi món → ôn.
- Vẫn tất định, không sửa `doc`, giữ nhiệm vụ đã có (`mission.ts:69-70`). `makeMission` chỉ chạy ở app (máy chủ không gọi).

### 4.3. Đánh dấu xong (`markMissions`, `record.ts:68-83`)

`markMissions(missions, input, today)` nhận cả `input` (cần `stars`). Nhánh ôn giữ nguyên. Nhánh còn lại đánh dấu ở
`missions[today]` mọi task khớp bảng §4.1. Một lượt có thể xong hai task (vd. `level:x` và `stars:x` khi màn x vừa được 3 sao
lần đầu) — đúng ý, không cần chặn.

### 4.4. Việc không mở được

`missionComplete(mission, exists)` (`rewards.ts`): mọi task có `id` trong `done`, **hoặc** đích không còn trong nội dung
(`exists(task)` sai: `findLevel` không thấy màn; `typingLesson` không thấy bài; `free` không cần kiểm vì màn mở không mất).
App truyền `exists` chặt hơn (`missionTaskOpens`, `apps/game/src/progress/map.ts`, thêm 2026-12-14 sau review việc 4–5):
"Chơi tự do" cần trò có ở bản app này, hợp đảo, không phải trò góc, có nội dung với màn đã mở; "Luyện gõ" không dành cho Hạt
— để nhiệm vụ đồng bộ từ bản app khác hoặc hồ sơ đổi nhóm tuổi giữa ngày không giữ nút Chơi ở việc bấm không ra gì.
**LL-Q19 (chốt 2026-12-15):** thẻ nhiệm vụ, rương ngày (§5.2) và thưởng nhiệm vụ Hạt Sáng (`dayXp` / `weekXp` nhận `exists`,
engagement design §3) dùng cùng hàm này. Hàm thuần nằm ở `apps/game/src/progress/missionTask.ts` (`taskOpensFor(doc,
ageGroup)`, để `store.ts` kiểm đúng gói đang ghi mà không vòng import); `missionTaskOpens` của `map.ts` là bản cho hồ sơ đang
chơi. **LL-Q20 (chốt 2026-12-15):** việc màn bị Đèn Năng Lượng chặn (Cây hết đèn) không phải "không mở được": vẫn chưa xong,
"Chơi" mở việc khác trước (`MissionCard.vue` `blockedNow`), rương chờ tới khi làm thật.
`exists` mặc định dùng nội dung đóng gói; test truyền hàm giả. Nhờ vậy màn bị gỡ khỏi bản đồ (`App.vue:400-402` không mở được)
không khoá rương mãi. Thẻ nhiệm vụ hiện việc đó mờ, nhãn "Đã đổi bài" và không tính vào "còn lại".

### 4.5. App

- `MissionCard.vue`: `taskView` (`:81-91`) thêm nhãn: `stars` "⭐⭐⭐ <vùng> · Màn n", `free` "<icon trò> Chơi tự do · <tên trò>",
  `typing` "⌨️ Luyện gõ · Bài n". `start()` (`:98-103`) phát thêm `playFree: [subject, game]`, `playTyping: [levelId]`.
- `HomeView.vue` chuyển hai sự kiện mới lên (`:140-146`, `:216-221`).
- `App.vue`: `stars` dùng `playLevel` (`:399-406`); `typing` dùng `playTyping` (`:417-421`); `free` thêm
  `playFreeIn(subject, kind)` (tách từ `playFree`, `:433-436`, hiện chỉ dùng đảo đang xem `subject.value`).
- Lời Tomo: `missionIntro` (`phrases.ts:97`) đổi thành câu chung "chơi các việc trong danh sách", thêm câu đọc cho từng loại
  (§9).

## 5. Rương ngày — theo LL-Q8 (a), LL-Q9 (a), LL-Q17 (a)

### 5.1. Bảng thưởng

```ts
/** Đèn Pin của rương ngày / tuần theo nhóm (LL-Q8, LL-Q12). Hạt không có rương (LL-Q15). */
export const DAY_CHEST_HINTS: Record<AgeGroup, number> = { hat: 0, mam: 1, choi: 1, cay: 1 };
export const WEEK_CHEST_HINTS: Record<AgeGroup, number> = { hat: 0, mam: 3, choi: 3, cay: 3 };
export const dayClaimKey = (day: DayKey) => `day:${day}`;
export const weekClaimKey = (monday: DayKey) => `week:${monday}`;
```

`CLAIM_HINTS_MAX = 10` (trần khi đọc gói, §3.3) nằm ở `types.ts` cạnh `RewardClaim` (việc 1); test kiểm mọi số của bảng ≤ trần.

Thưởng **tất định**: không quay số, không xác suất (Yêu cầu 5.3).

### 5.2. `claimRewards` (`progress/rewards.ts`)

```ts
export interface ClaimContext {
  today: DayKey;
  now: Date;
  ageGroup: AgeGroup;
  /** Việc mở được không (LL-Q19): app truyền `taskOpensFor(doc, ageGroup)`; thiếu thì `taskExists` của nội dung. */
  exists?: TaskCheck;
}
/** Nhận mọi rương đủ điều kiện mà chưa nhận. Không sửa `doc`; không có gì mới thì trả đúng `doc`. */
export function claimRewards<S extends object>(doc: ProgressDoc<S>, ctx: ClaimContext): ProgressDoc<S>;
```

1. Hạt → trả `doc` (LL-Q15 (a)).
2. Rương ngày: với mỗi `d` trong `doc.missions` (giữ 14 ngày, `record.ts:21`), `d ≤ today` (bỏ ngày tương lai, LL-Q14 (a)),
   `missionComplete` đúng và chưa có `claims['day:d']` → thêm `{ at: now, hints: DAY_CHEST_HINTS[ageGroup] }`.
3. Rương tuần: với tuần này và tuần trước (`weekStart(today)` và 7 ngày trước đó, §6.1), sau bước 2 (ngày vừa nhận được
   tính), nếu `weekProgress(...).done ≥ goal` và chưa có `claims['week:w']` → thêm `{ at: now, hints: WEEK_CHEST_HINTS[ageGroup] }`.
   **Bản đã làm (2026-12-16):** đúng hai tuần đó (không xét tuần trước nữa dù 14 ngày gần nhất có thể chạm tới khi hôm nay là
   thứ Hai): tuần trước nhận bù khi gộp gói của máy khác sau thứ Hai làm tuần đó đủ.
4. Gọi ở hai chỗ, đều trong một lần lưu:
   - `recordLevelResult` (`apps/game/src/progress/store.ts:879-886`): `claimRewards(recordLevel(d, input, ctx), …)` — việc cuối
     vừa xong thì rương vào kho cùng lần ghi kết quả (LL-Q9 (a)).
   - Sau `receiveSyncedDocs` (`store.ts:1024`) và khi `MissionCard` gắn (`MissionCard.vue:162-168`, cùng chỗ tạo nhiệm vụ): bắt
     trường hợp hai máy mỗi máy làm một nửa nhiệm vụ, gộp lại mới đủ.
   - **Bản đã làm (2026-12-15):** `withRewards(d, at)` trong `store.ts` gọi `claimRewards` với nhóm tuổi của chính gói đó và
     `exists = taskOpensFor(d, ageGroup)`; `receiveSyncedDocs` nhận cho mọi hồ sơ vừa gộp / vừa thêm (trong cùng lần lưu);
     `claimActiveRewards()` (thẻ gắn) chỉ lưu khi có rương mới. Ngày nhận bù giới hạn `CLAIM_DAYS = 14` ngày gần nhất (tính
     cả hôm nay, khớp số ngày `recordLevel` giữ nhiệm vụ), vì gộp gói của máy khác có thể mang lại nhiệm vụ cũ hơn (review
     việc 6, 2026-12-15).

Thưởng nhiệm vụ Hạt Sáng (`dayXp`, engagement design §3) tính cùng điều kiện: `claims['day:<ngày>']` có, hoặc
`missionComplete(mission, exists)`. Vì thưởng suy từ gói (không cộng vào bộ đếm máy) nên gộp không trả hai lần; vì rương đã nhận
cũng tính, thưởng đã hiện không mất khi một bản app khác (`exists` khác, LL-Q19) thấy nhiệm vụ đó chưa xong. Hạt không có rương
nên chỉ theo nhiệm vụ (có thể lệch giữa hai bản app — chấp nhận).

Hai máy cùng nhận một rương khi chưa đồng bộ → cùng khoá → gộp còn một (§3.2), kho chỉ cộng một lần.

### 5.3. Kho Đèn Pin (`hints.ts:17-21`)

`hintCount = 3 + |hintGiftDays| + Σ claims[*].hints + Σ adHints − Σ hintsUsed`, chặn ở 0. Không trần (LL-Q17 (a)). Comment ở
`types.ts:60` cập nhật công thức. Lời mời quảng cáo +3 vẫn chỉ hiện khi kho ≤ 1 (`docs/ads.md:109-111`), nên rương làm lời mời
ít xuất hiện hơn; không đổi `ads/`.

### 5.4. Màn mở rương (`ChestReveal.vue`)

- Trang chủ (Mầm, Chồi, Cây) kiểm rương **chưa xem** trên máy này: khoá trong `claims` có ngày / tuần là hôm nay / tuần này mà
  chưa có trong danh sách đã xem. Danh sách đã xem lưu cục bộ theo hồ sơ (`localStorage` `tomo.chest.seen.v1`, như bộ đếm
  quảng cáo `tomo.ads.counters.v1`), không đồng bộ: đổi máy thì rương cũ không hiện lại (chỉ xét hôm nay / tuần này).
- Hiện lớp phủ: hộp quà 🎁 mở ra, số Đèn Pin (và đồ nếu có), Tomo đọc lời (§9), một nút "Cảm ơn Tomo" (vùng chạm ≥ 80 px với
  Mầm). Không nút quảng cáo, không liên kết mua (LL-Q10 (a)). `prefers-reduced-motion`: bỏ hiệu ứng mở nắp.
- Đóng → ghi đã xem. Lời khen "xong nhiệm vụ" hiện có (`MissionCard.vue:148-159`) gộp vào lời rương (không đọc hai lần).
- Mầm `big`: dấu 🎉 (`MissionCard.vue:175-177`) đổi thành 🎁 đã mở; chạm thì Tomo đọc lại phần quà hôm nay.
- **Rương tuần (2026-12-16):** `ChestReveal` xét hai khoá theo thứ tự `day:<hôm nay>` rồi `week:<thứ Hai tuần này>`, hiện
  mỗi lần một rương chưa mở (ngày thứ đủ mục tiêu có cả hai: đóng rương ngày thì rương tuần hiện và Tomo đọc ngay, lời
  `weekChestOpen` + số + `chestHints`, tiêu đề `weekChestTitle`, nền hộp quà `--leaf-soft`). Danh sách đã xem giữ khoá của
  hôm nay và tuần này (`markChestSeen(hồ sơ, khoá, current)`), nên rương tuần đã mở không hiện lại trong tuần. Mầm: trong lúc
  Tomo đọc quà của rương tuần vừa hiện (tối đa 6 giây) chạm "Cảm ơn Tomo" không đóng, để chạm đúp không bỏ qua quà chưa nghe.
  Thẻ nhiệm vụ bỏ lời khen "xong nhiệm vụ" khi rương ngày **hoặc** rương tuần này chưa mở (không đọc hai lần). Rương tuần
  trước nhận bù (§5.2 bước 3) chỉ vào kho, không hiện màn mở rương (đúng câu chữ "hôm nay / tuần này"; xem DoD tuần, câu hỏi).
- **Bản đã làm (2026-12-15):** `components/ChestReveal.vue` là hộp thoại (`role="dialog"`, `aria-modal`, Esc đóng, tiêu điểm vào
  nút) ở cuối `HomeView` (sau `MissionCard` để rương nhận lúc thẻ gắn đã có). Danh sách đã xem `{ <hồ sơ>: [khoá] }` ở
  `components/chest.ts`, chỉ giữ khoá của hôm nay. Lời tặng quà đi trong lượt đọc chung của trang chủ (`opening()`); rương tới khi
  trang chủ đang mở (sau đồng bộ) thì đọc ngay. Mầm: nút ≥ 80 px, đọc "Cảm ơn Tomo" rồi mới đóng (Yêu cầu 11.2). Hạt có thẻ
  nhiệm vụ thường vẫn nghe lời khen cũ (không rương).

## 6. Nhiệm vụ tuần — theo LL-Q11 (a), LL-Q12 (a), LL-Q13 (a), LL-Q14 (a), LL-Q16 (a)

### 6.1. Tuần (`progress/week.ts`)

```ts
/** Thứ Hai của tuần chứa `day` (LL-Q13): lùi `(thứ + 6) % 7` ngày; thứ tính bằng UTC của DayKey nên không lệch múi giờ. */
export function weekStart(day: DayKey): DayKey;
/** 7 ngày của tuần, thứ Hai → Chủ nhật. */
export function weekDays(monday: DayKey): DayKey[];
```

`weekStart` dùng `new Date(Date.UTC(y, m − 1, d)).getUTCDay()` và `addDays` (`day.ts:22-31`), nên như `addDays` không lệch vì
giờ mùa hè; tuần qua năm (vd. 2026-12-28 → 2027-01-03) là một tuần bình thường, không có "tuần 53".

### 6.2. Tiến độ tuần

```ts
export const WEEK_GOAL: Record<AgeGroup, number> = { hat: 0, mam: 3, choi: 4, cay: 4 }; // LL-Q11
export interface WeekProgress { monday: DayKey; days: boolean[]; done: number; goal: number; claimed: boolean }
/** `monday` thiếu = tuần chứa `today`; `claimRewards` truyền thứ Hai của tuần trước để nhận bù. */
export function weekProgress<S extends object>(
  doc: Pick<ProgressDoc<S>, 'claims'>, today: DayKey, ageGroup: AgeGroup, monday?: DayKey,
): WeekProgress;
```

**Bản đã làm (2026-12-16):** `WEEK_GOAL`, `WeekProgress`, `weekProgress` nằm ở `progress/rewards.ts` cạnh `WEEK_CHEST_HINTS`,
`weekClaimKey`, `claimRewards`; `progress/week.ts` chỉ có lịch (`weekStart`, `weekDays`) để không có vòng import. `mondayOf`
(`xp.ts`) là `weekStart`; `migrate.ts` kiểm khoá `week:` bằng `weekStart(d) === d`.

- `days[i]` = có `claims['day:<ngày i>']` và ngày đó ≤ `today` (LL-Q14 (a): rương của ngày "tương lai" do đồng hồ từng bị chỉnh
  tới không tính, như `streak.ts:29`).
- Tính lại từ `claims`, không lưu số đếm (Yêu cầu 6.2): gộp `claims` đúng thì tiến độ tuần đúng.
- `goal` theo nhóm tuổi lúc tính (Yêu cầu 7.2).

### 6.3. Múi giờ và đồng hồ

- Ngày và tuần theo lịch giờ máy (CC-15). Hai máy ở hai múi giờ có thể cùng "hôm nay" khác nhau; mỗi máy nhận rương của ngày
  máy đó thấy, khoá gộp theo ngày nên không trùng.
- Đồng hồ chỉnh tới rồi chỉnh lùi: rương của ngày tương lai vẫn nằm trong `claims` (gói không xoá), Đèn Pin đã cộng; tuần
  không tính các ngày đó cho tới khi tới thật. Rương tuần của tuần tương lai đã nhận khi đồng hồ chỉnh tới cũng ở lại: khi
  tuần đó tới thật, dải hiện "🎁 Đã mở" ngay và không nhận thêm (cùng cách chấp nhận). Chấp nhận theo LL-Q14 (a); phần thưởng nhỏ, không có giờ tin cậy khi offline.

### 6.4. Giao diện (`WeekStrip.vue`)

- Chồi / Cây: dưới tiêu đề thẻ nhiệm vụ (`MissionCard.vue:189-216`), 7 ô T2…CN, ô có rương ngày tô màu `--leaf-soft`, ô hôm
  nay viền; cuối dải "🎁 2/4". Đã nhận rương tuần: "🎁 Đã mở". `aria-label` "Tuần này đã xong 2 trên 4 ngày".
- Mầm: hộp quà nhỏ cạnh nút "Chơi" lớn kèm 3 chấm; chạm thì Tomo đọc tiến độ tuần. Không chữ bắt buộc phải đọc.
- Không đồng hồ đếm ngược, không câu "sắp hết tuần" (Yêu cầu 8.3).
- **Bản đã làm (2026-12-16):** `components/WeekStrip.vue` là một nút (`aria-label` "Tuần này đã xong 2 trên 4 ngày"; đã nhận
  rương tuần: "Tuần này đã xong n ngày, đã mở rương tuần"), chạm thì Tomo đọc `weekSegments` (`components/chest.ts`):
  "Tuần này bạn đã xong n ngày. Còn m ngày nữa là mở rương tuần." hoặc `weekDone`. Số hiện không vượt mục tiêu (đủ mà rương
  chưa lưu). Chồi / Cây: dải ngay dưới tiêu đề thẻ, hiện cả khi danh sách việc gập. Mầm: hộp quà cạnh nút "Chơi" lớn (cột
  `auto` của `.mission-big`, cao ≥ 80 px), chấm theo `goal`, đã mở thì mọi chấm tô và nền `--leaf-soft`; Tomo đọc tiến độ
  tuần sau lời nhiệm vụ khi tự đọc / bấm nghe (Yêu cầu 9.2). Hạt (`WEEK_GOAL` 0) không hiện gì.
- **Đồ "của tuần" (LL-Q12, LL-Q21, việc 9.2; bản đã làm 2026-12-17, nhánh `feat/loop-week-decor`):** nguồn `week`
  (`WEEK_DECOR_SOURCE`, `WeekDecorItem`, mã `week-<n>` = `WEEK_DECOR_ID`, không `regionId`; `DecorItem` thành hợp
  `RegionDecorItem | WeekDecorItem`), 8 món trong `data/decor.json` (LL-W1; đã phát hành thì không đổi mã / thứ tự).
  `claimRewards` ghi `decor: [nextWeekDecor(...)]` vào rương tuần (món đầu tiên chưa có theo thứ tự file), hết danh sách thì
  chỉ Đèn Pin (LL-W2). `weekDecorByClaim`: rương tuần có đồ thứ k (khoá tăng dần) cho món thứ k trong file; `ownedDecor` là
  các món đó, tức n món đầu danh sách với n = số rương tuần có đồ. Mã ghi trong rương chỉ cho biết rương có đồ (trên một máy
  trùng với món thứ k), nên hai máy chưa đồng bộ ghi trùng hay khác món vẫn không mất đồ khi gộp (n chỉ tăng; test tính chất ở
  `decor.test.ts`). Gộp hai bản cùng khoá tuần: chọn bản giữ theo `at` rồi `hints` (giữ `at` / `hints` của lần nhận sớm),
  `decor` là mã nhỏ nhất trong các bản có đồ (bản sớm không có đồ, vd. app #119, không làm mất đồ đã bày; giao hoán, kết hợp).
  Mã nhỏ nhất chỉ để kết quả tất định: chỉ việc có đồ hay không là quan trọng, đừng "sửa" để ưu tiên một mã có nghĩa hơn. Đọc gói (`migrate.ts` `readClaim`): `decor` chỉ giữ ở khoá `week:`
  và chỉ khi có đúng 1 mã `week-<n>`; khác thì bỏ `decor`, giữ rương. Khoá ngày "tương lai" vẫn giữ như §6.3.
- **Hộp mở rương tuần (LL-W5):** `ChestReveal` hiện hình + tên đồ (Mầm chỉ hình, tên cho trình đọc màn hình), Tomo đọc thêm
  `weekChestDecor` + tên đồ; nút "Bày ngay" (`decorRewardPlace`, Mầm nghe tên nút trước) ghi đã xem rồi báo `place(slot)`,
  `HomeView` phát `house(slot)`, `App.vue` `openHouse(slot)` mở Nhà ở ô của đồ như "Bày ngay" của màn nhận đồ; có "Bày ngay"
  thì "Cảm ơn Tomo" là nút chữ (`UiButton` `ghost`, vẫn cao `--touch`), "Bày ngay" đứng trước và có tiêu điểm. Món hiện là món
  rương đó vừa thêm vào Nhà (`weekDecorGiven`: món có với rương này mà không có nếu bỏ rương này, tức món thứ n), không phải
  mã ghi trong rương và không phải món thứ k theo khoá: khi đã có khoá tuần muộn hơn (rương "tương lai" do đồng hồ từng chỉnh
  tới, LL-Q14 (a), hay của máy khác) thì món thứ k theo khoá là món đã có, hộp vẫn hiện món mới (vd. đã có `week:2027-01-04`
  với `week-1`, hôm nay 2026-12-17 nhận rương tuần → hộp hiện `week-2`). Rương không có đồ (hết danh sách) giữ như cũ.
  Rương tuần trước nhận bù muộn (§5.4: chỉ vào kho, không có hộp mở rương) thì đồ của tuần đó cũng chỉ hiện trong Nhà, không
  được báo, như Đèn Pin của rương đó.
- **Nhà của Tomo (LL-W3):** `TomoHouseView` hiện mọi đồ của tuần trong dải đồ của ô; chưa có thì khoá, chạm thì Tomo đọc
  `houseLockedWeek` (theo cách `lockedSegments` của đồ vùng). Đồ của tuần không qua màn nhận đồ sau lượt chơi (`App.vue`
  `freshDecor` bỏ nguồn `week`, LL-W4).

## 7. Nhóm tuổi

| | Hạt | Mầm | Chồi | Cây |
|---|---|---|---|---|
| Lịch ôn thích ứng | có (nếu dùng trang chủ thường) | có | có | có |
| Việc đổi món | — (góc chữ cái không có nhiệm vụ) | Chơi tự do, Luyện gõ | Ba sao, Chơi tự do, Luyện gõ | như Chồi |
| Rương ngày | không (LL-Q15) | 1 Đèn Pin | 1 | 1 |
| Mục tiêu tuần | không | 3 ngày, 3 Đèn Pin | 4 ngày, 3 | 4 ngày, 3 |
| Hiển thị tuần | — | hộp quà + chấm, Tomo đọc | dải 7 ô | dải 7 ô |

Hạt dùng trang chủ thường khi file chữ cái còn `draft` (`AGENTS.md` mục 2.4): nhiệm vụ vẫn hiện như hiện nay nhưng
`claimRewards` bỏ qua Hạt, thẻ nhiệm vụ không có dải tuần.

## 8. Quảng cáo và dữ liệu trẻ em

- Không thêm vị trí, phần thưởng quảng cáo (`ads/rules.ts:21-28` không đổi). `ChestReveal`, `WeekStrip`, `MissionCard` không gọi
  `adService` (test kiểm, như `ads-off.spec.ts`).
- Không dữ liệu mới rời máy ngoài gói đồng bộ đã có; `claims` chỉ có ngày và số Đèn Pin. Không sự kiện phân tích.
- Không cơ chế ép: rương tự nhận, không mất khi không mở, không đếm ngược, bỏ ngày không trừ gì.

## 9. Nghe và song ngữ

Câu mới trong `phrases.ts` (đọc bằng `viSegment`, tạo âm thanh theo `docs/audio.md`; chủ sản phẩm nghe duyệt):

| Khoá | Câu (đề xuất) |
|---|---|
| `missionIntro` (sửa) | "Đây là nhiệm vụ hôm nay. Làm xong hết thì Tomo tặng quà nhé." |
| `missionStars` | "Lấy đủ ba sao ở màn này." |
| `missionFree` | "Chơi tự do một trò bạn thích." |
| `missionTyping` | "Học một bài gõ phím." |
| `chestOpen` | "Bạn đã xong nhiệm vụ hôm nay! Tomo tặng bạn" + số + "Đèn Pin." |
| `weekChestOpen` | "Cả tuần bạn chăm quá! Rương tuần có" + số + "Đèn Pin." |
| `weekProgress` | "Tuần này bạn đã xong" + số + "ngày. Còn" + số + "ngày nữa là mở rương tuần." |
| `weekDone` | "Bạn đã mở rương tuần rồi. Giỏi lắm!" |
| `weekChestTitle` (2026-12-16) | "Quà cả tuần" (tiêu đề màn mở rương tuần) |
| `taskGone` | "Màn này đã đổi, Tomo tính là xong cho bạn." |

Số đọc bằng `numberSegments` như hiện nay (`MissionCard.vue:214`).

Câu trong code khác đề xuất (việc 10.1, 2026-12-17; vẫn là bản nháp chờ duyệt): `missionIntro` giữ "có cả một lượt ôn
tập" của review-srs; câu hứa quà tách thành `missionGift` "Làm xong hết thì Tomo tặng quà nhé.", đọc sau `missionIntro`
chỉ khi `DAY_CHEST_HINTS` của nhóm > 0 (Hạt ở trang chủ thường cũng nghe thẻ nhiệm vụ nhưng không có rương); `missionFree` là "Chơi tự do một lượt trò này nhé." (việc
đã chọn sẵn trò). Câu thêm sau bảng: `chestHints`, `chestTitle`, `chestThanks`, `weekProgressDays`, `weekProgressLeft`,
`weekChestDecor`, `houseLockedWeek` (`packages/content/src/phrases.ts:101-128`, `:241-242`).

## 10. Offline và đồng bộ

- Mọi phần tính trên máy từ gói; không hình / âm thanh mới ngoài emoji đã đóng gói và file âm thanh câu mới (precache như
  câu hiện có).
- Chơi offline nhiều ngày ở hai máy rồi đồng bộ: `missions` gộp (`done` hợp), `claimRewards` chạy lại sau khi nhận gói và khi
  thẻ nhiệm vụ gắn; hai máy cùng nhận một rương thì cùng khoá `day:<ngày>`, gộp giữ bản ghi nhận sớm hơn, kho Đèn Pin và thưởng
  Hạt Sáng chỉ cộng một lần (§3.2, §5.2). Ngày còn trong `missions` (14 ngày) mà chưa nhận thì nhận bù (ngày đó, không phải
  hôm nay, nên màn mở rương không hiện).

## 11. Test

| Phần | Test |
|---|---|
| `srs.ts` | Bảng §2.1 từng dòng; chuỗi §2.2 (ease 250 / 190); trễ (§2.2) và trễ > `ivl`; sàn / trần ease; trần `ivl`; chưa đến hạn không đổi; giữ `kind`; qua cuối tháng / năm nhuận; không dùng số thực (so `Number.isInteger` mọi trường sau 1.000 bước ngẫu nhiên tất định) |
| `migrate.ts` | Gói 1 / 2 / 3 / 4 → 5 (thẻ theo §3.3, 4 mức `lapses`); nâng hai lần cùng kết quả; thẻ gói 5 hỏng (thiếu `due` bỏ, số ngoài khoảng kẹp); gói 6 `'newer'`; task mới đọc được, loại lạ bỏ; `claims` khoá sai / `week:` không phải thứ Hai / `hints` > 10 bị bỏ; `__proto__`; 2.000 thẻ + 1.250 khoá < 512 KB |
| `merge.ts` | `claims` hợp, cùng khoá giữ lần sớm; giao hoán / kết hợp / chạy lại trên gói có `claims` và thẻ mới |
| `review.ts`, `summary.ts` | Thứ tự theo `ivl`; "đã thuộc" ở 29 / 30 / 60 |
| `mission.ts` | Mỗi nhóm tuổi: 2 màn + đổi món + ôn; xoay loại theo `dayIndex` 0…6; không ứng viên → màn thứ ba; `free` bỏ boss / trò góc / trò không hợp đảo; `typing` xong hết → loại khác; tất định |
| `record.ts` | `stars` chỉ xong với 3 sao; `free` khớp mã `-free`; `typing`; một lượt xong hai task |
| `rewards.ts`, `week.ts`, `hints.ts` | Rương ngày khi đủ; không khi thiếu; Hạt không; ngày tương lai không; việc không còn trong nội dung tính xong; hai máy nhận cùng ngày → gộp một, kho +1; rương tuần đủ / thiếu / tuần trước; `weekStart` mọi thứ trong tuần, qua năm, giờ mùa hè (TZ `America/New_York` trong Vitest); kho cộng `claims` |
| Máy chủ | `sync.e2e.test.ts`: gói 5 lưu được; gói 4 của app cũ gộp vào dòng gói 5 không mất `claims`; gói 6 giữ nguyên (**[CI]**) |
| Thành phần | `MissionCard.test.ts` nhãn / sự kiện loại mới, việc đã đổi; `ChestReveal.test.ts` đọc lời, đóng ghi đã xem, không quảng cáo; `WeekStrip.test.ts` ô, `aria-label`, Mầm đọc |
| E2E | `mission.spec.ts` (mới): đồng hồ giả, làm đủ 4 việc → rương, kho +1, tải lại không hiện lại; 3 ngày (Mầm) → rương tuần; Hạt không có; khổ điện thoại + máy tính; `offline.spec.ts` thêm ca rương khi mất mạng; `review.spec.ts` chạy lại với thẻ mới |

## 12. Câu đã chốt và phần thiết kế theo câu

Chủ sản phẩm chốt LL-Q1…LL-Q18 theo đề xuất ngày 2026-12-14 (`requirements.md`, mục "Điểm chốt 2026-12-14"). Các nhánh cho
phương án không chọn (thang cũ, FSRS, rải ngày, giữ gói 4, nút mở rương, nhân đôi rương bằng quảng cáo, rương cho Hạt, tiến độ
tuần chỉ ở Góc phụ huynh, phát hành từng phần) đã bỏ khỏi thiết kế.

| Câu | Chốt | Phần thiết kế |
|---|---|---|
| LL-Q1, LL-Q2, LL-Q3 | (b), (a), (a) | §2 (số nguyên, không `fuzz`) |
| LL-Q4 | (a) | §3.1, §3.4: gói 5 một lần |
| LL-Q5 | (a) | §3.3 `fromV4` |
| LL-Q6, LL-Q7 | (b), (a) | §4.1, §4.2 |
| LL-Q8, LL-Q12, LL-Q17 | (a) | §5.1, §5.3: không trần kho; đồ tuần chờ phase-2 việc 19.1 |
| LL-Q9 | (a) | §5.2 tự nhận |
| LL-Q10 | (a) | §5.4, §8: không quảng cáo |
| LL-Q11, LL-Q13, LL-Q14 | (a) | §6.1, §6.2, §6.3 |
| LL-Q15 | (a) | §5.2 bước 1, §7 |
| LL-Q16 | (a) | §6.4 `WeekStrip` |
| LL-Q18 | (a) | §3.4: merge dần, cửa hàng phát hành một bản |
| LL-Q19 (2026-12-15) | (a) | §4.4, §5.2: `taskOpensFor` / `missionTaskOpens` cho thẻ, rương, `dayXp` |
| LL-Q20 (2026-12-15) | (a) | §4.4: việc bị Đèn Năng Lượng chặn vẫn chưa xong, rương chờ |
| LL-Q21 (2026-12-17) | (a) + LL-W1…LL-W5 | §6.4: đồ "của tuần" (việc 9.2), "Bày ngay" trong hộp mở rương tuần |
