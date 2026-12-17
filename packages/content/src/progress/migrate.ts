import { AGE_GROUPS } from '../ages.js';
import { WEEK_DECOR_ID, type AgeGroup, type GameKind, type Subject } from '../types.js';
import { totalCounters } from './counters.js';
import { subjects } from '../decks.js';
import { allRegions } from '../regions.js';
import { addDays, dayKey, isDayKey } from './day.js';
import { isWeekClaimKey, weekStart } from './week.js';
import { EASE_MAX, EASE_MIN, IVL_MAX, LEGACY_INTERVALS, easeFromLapses, fromV4, isLearnItemId } from './srs.js';
import {
  CLAIM_DECOR_ID_MAX,
  CLAIM_HINTS_MAX,
  ENERGY_MAX,
  PROGRESS_SCHEMA,
  SKIP_QUESTIONS,
  SKIP_TRIES_DAY_IDS_MAX,
  SKIP_TRIES_ID_MAX_LEN,
  XP_DAY_MAX,
  XP_TOTAL_MAX,
  schemaOf,
  type DeviceCounters,
  type DeviceCountersV1,
  type DeviceCountersV6,
  type EditStamp,
  type Iso,
  type EnergyState,
  type ItemCounter,
  type LevelProgress,
  type Mission,
  type MissionTask,
  type DecorState,
  type ProgressDoc,
  type ProgressProfile,
  type ReviewCounters,
  type RewardClaim,
  type SrsCard,
  type SkipResult,
  type SrsCardV4,
  type TypingBest,
  validTypingBest,
} from './types.js';
import { SKIP_TRIES_KEEP_DAYS } from './skipTest.js';

/** Dấu thời điểm của trường thiếu khi đọc gói: sớm nhất, nên khi gộp bản có thật luôn thắng. */
export const MISSING_STAMP_AT = '1970-01-01T00:00:00.000Z';
/**
 * Dấu sửa muộn hơn "bây giờ + chừng này" là của máy chạy giờ trước: kẹp về bây giờ khi đọc gói, nếu không bản đó thắng mọi bản
 * sửa thật sau nó cho tới ngày đó (chủ sản phẩm chốt 2026-12-15). Lệch ít hơn là giờ máy sai vài phút, giữ nguyên.
 */
export const FUTURE_STAMP_SLACK_MS = 5 * 60_000;

type Obj = Record<string, unknown>;

const isObj = (value: unknown): value is Obj => value !== null && typeof value === 'object' && !Array.isArray(value);
const isIso = (value: unknown): value is string => typeof value === 'string' && !Number.isNaN(Date.parse(value));
const count = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
const strings = (value: unknown) =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
const days = (value: unknown) => [...new Set(strings(value).filter(isDayKey))].sort();
/** Số hữu hạn làm tròn xuống thành số nguyên; không phải số thì `undefined`. */
const int = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : undefined);
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/**
 * Giữ các phần tử đọc được của một bản ghi, bỏ phần tử hỏng (không bỏ cả gói vì một phần tử). Khoá `__proto__` (gói từ máy
 * chủ, JSON) bị bỏ: gán nó sẽ đổi prototype của bản ghi thay vì thêm một phần tử.
 */
function entries<T>(value: unknown, read: (inner: unknown, key: string) => T | undefined): Record<string, T> {
  const out: Record<string, T> = {};
  if (!isObj(value)) return out;
  for (const [key, inner] of Object.entries(value)) {
    if (key === '__proto__') continue;
    const parsed = read(inner, key);
    if (parsed !== undefined) out[key] = parsed;
  }
  return out;
}

/** Đọc dấu sửa của một trường "bản sửa sau cùng thắng" (`latest` trong `merge.ts`). */
type ReadStamp = (value: Obj) => EditStamp;

/**
 * Dấu sửa ở tương lai khi đọc gói: `'clamp'` (mặc định) kẹp về `now`; `'missing'` coi như sớm nhất (`MISSING_STAMP_AT`), để mọi
 * bản khác thắng: máy chủ đọc dòng đang lưu từ trước bản sửa dấu tương lai (chủ sản phẩm chốt 2026-12-16).
 */
export type FutureStamps = 'clamp' | 'missing';

/**
 * Bộ đọc dấu sửa theo giờ `now`: dấu muộn hơn `now` + `FUTURE_STAMP_SLACK_MS` kẹp về `now` hoặc thành `MISSING_STAMP_AT`
 * (`future`), `updatedBy` giữ nguyên. Mọi trường gộp theo bản sửa sau cùng (hồ sơ, cài đặt, thẻ ôn, phòng của Tomo, Đèn Năng
 * Lượng) đọc dấu qua đây.
 */
function stamper(now: Date, future: FutureStamps): ReadStamp {
  const limit = now.getTime() + FUTURE_STAMP_SLACK_MS;
  const late = future === 'clamp' ? now.toISOString() : MISSING_STAMP_AT;
  return (value) => {
    const at = isIso(value.updatedAt) ? value.updatedAt : MISSING_STAMP_AT;
    return {
      updatedAt: Date.parse(at) > limit ? late : at,
      updatedBy: typeof value.updatedBy === 'string' ? value.updatedBy : '',
    };
  };
}

/** Khoảng dấu sửa cần dời: muộn hơn `after` (thiếu = mọi dấu) và không muộn hơn `upTo` (thiếu = không giới hạn). */
export interface StampRange {
  after?: Iso;
  upTo?: Iso;
}

/**
 * Dời các dấu sửa do chính máy `deviceId` ghi (trường "bản sửa sau cùng thắng": hồ sơ, cài đặt, thẻ ôn, phòng, đèn) nằm trong
 * `range` lùi đi `offsetMs` (giờ máy chạy trước giờ máy chủ bao nhiêu). Dấu của máy khác giữ nguyên. Dời theo độ lệch thay vì
 * kẹp về một mốc, nên thứ tự các bản sửa được giữ (chủ sản phẩm chốt 2026-12-15 cách (a), 2026-12-16 dời mọi dấu của máy mình
 * chưa dời). `range` theo giờ máy, do chỗ gọi giữ mốc "đã dời tới đâu" để không dời hai lần. Không sửa `doc`.
 */
export function shiftOwnStamps<S extends object>(
  doc: ProgressDoc<S>,
  deviceId: string,
  range: StampRange,
  offsetMs: number,
): ProgressDoc<S> {
  const after = range.after === undefined ? -Infinity : Date.parse(range.after);
  const upTo = range.upTo === undefined ? Infinity : Date.parse(range.upTo);
  const fix = <T extends EditStamp>(value: T): T => {
    const at = Date.parse(value.updatedAt);
    return value.updatedBy === deviceId && at > after && at <= upTo
      ? { ...value, updatedAt: new Date(at - offsetMs).toISOString() }
      : value;
  };
  const srs = Object.fromEntries(Object.entries(doc.srs).map(([id, card]) => [id, fix(card)]));
  const out: ProgressDoc<S> = { ...doc, profile: fix(doc.profile), settings: fix(doc.settings), srs };
  if (doc.decor) out.decor = { ...doc.decor, room: fix(doc.decor.room) };
  if (doc.energy) out.energy = fix(doc.energy);
  return out;
}

function readLevel(value: unknown): LevelProgress | undefined {
  if (!isObj(value) || !isIso(value.firstDoneAt)) return undefined;
  const stars = value.bestStars;
  if (stars !== 1 && stars !== 2 && stars !== 3) return undefined;
  return { bestStars: stars, firstDoneAt: value.firstDoneAt };
}

/** Việc của nhiệm vụ; loại lạ (của bản sau) hoặc thiếu trường thì bỏ việc đó. `stars` / `free` / `typing` từ gói 5. */
function readTask(value: unknown): MissionTask | undefined {
  if (!isObj(value) || typeof value.id !== 'string') return undefined;
  const { id, kind, levelId } = value;
  if ((kind === 'level' || kind === 'stars' || kind === 'typing') && typeof levelId === 'string') {
    return { id, kind, levelId };
  }
  if (kind === 'review') return { id, kind: 'review', itemIds: strings(value.itemIds) };
  if (kind === 'free' && subjects.includes(value.subject as Subject) && typeof value.game === 'string') {
    // Trò lạ vẫn giữ (bản sau có thể thêm trò); chỗ mở việc kiểm trò trước khi chơi (design §4.5)
    return { id, kind: 'free', subject: value.subject as Subject, game: value.game as GameKind };
  }
  return undefined;
}

function readMission(value: unknown, day: string): Mission | undefined {
  if (!isDayKey(day) || !isObj(value) || !isIso(value.createdAt) || !Array.isArray(value.tasks)) return undefined;
  const tasks = value.tasks.map(readTask).filter((task) => task !== undefined);
  return { createdAt: value.createdAt, tasks, done: [...new Set(strings(value.done))].sort() };
}

function readItem(value: unknown): ItemCounter | undefined {
  if (!isObj(value) || !isDayKey(value.lastDay)) return undefined;
  return { seen: count(value.seen), wrong: count(value.wrong), lastDay: value.lastDay };
}

const byDay = (value: unknown) => entries(value, (inner, day) => (isDayKey(day) ? count(inner) : undefined));

function readCountersV1(value: Obj): DeviceCountersV1 {
  return {
    plays: entries(value.plays, count),
    items: entries(value.items, readItem),
    minutes: byDay(value.minutes),
    hintsUsed: count(value.hintsUsed),
    adHints: count(value.adHints),
  };
}

function readReview(value: unknown): ReviewCounters {
  return isObj(value) ? { runs: count(value.runs), cards: byDay(value.cards) } : { runs: 0, cards: {} };
}

/** Số nguyên 0…`max`; khác (âm, lẻ, quá trần) thì `undefined`. */
const bounded = (value: unknown, max: number) =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max ? value : undefined;
/** Mã vùng: chuỗi ngắn không rỗng. */
const isRegionId = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= 64;
const isTriedRegionId = (value: unknown): value is string => isRegionId(value) && value.length <= SKIP_TRIES_ID_MAX_LEN;
/** Mã vùng có thật (kể cả vùng `draft` và vùng của gói nội dung đã cài) xếp trước mã lạ; cùng loại thì tăng dần. */
function knownFirst(known: ReadonlySet<string>) {
  return (a: string, b: string) => Number(known.has(b)) - Number(known.has(a)) || (a < b ? -1 : a > b ? 1 : 0);
}

/**
 * Lần thử vượt theo ngày (chủ sản phẩm chốt 2026-12-15): bỏ khoá ngày muộn hơn `latestDay` (ngày của máy đang đọc + 1, chừa
 * lệch múi giờ: khoá ở tương lai do máy chạy giờ trước không được đẩy lần thử thật của hôm nay ra khỏi trần), rồi chỉ giữ
 * `SKIP_TRIES_KEEP_DAYS` ngày gần nhất, mỗi ngày tối đa `SKIP_TRIES_DAY_IDS_MAX` mã vùng (mã vùng có trong nội dung giữ trước,
 * mã lạ bị bỏ trước; kết quả tăng dần), mã dài hơn `SKIP_TRIES_ID_MAX_LEN` bị bỏ: gói giả không làm bộ đếm phình. Cắt khi đọc,
 * không cắt khi gộp (gộp vẫn là hợp).
 */
function readSkipTries(value: unknown, latestDay: string): Record<string, string[]> {
  const known = new Set(Object.values(allRegions()).flatMap((list) => list.map((region) => region.id)));
  const tries = entries(value, (inner, day) => {
    if (!isDayKey(day) || day > latestDay) return undefined;
    const ids = [...new Set(strings(inner).filter(isTriedRegionId))].sort(knownFirst(known));
    ids.splice(SKIP_TRIES_DAY_IDS_MAX);
    ids.sort();
    return ids.length > 0 ? ids : undefined;
  });
  // Khoá ngày dạng YYYY-MM-DD, không trùng: so chuỗi là so ngày
  const recent = Object.entries(tries).sort(([a], [b]) => (a < b ? -1 : 1));
  return Object.fromEntries(recent.slice(-SKIP_TRIES_KEEP_DAYS));
}

/**
 * Bộ đếm gói 6 (engagement design §2.2): ngày Hạt Sáng ngoài 0…`XP_DAY_MAX` bị bỏ, tổng ngoài 0…`XP_TOTAL_MAX` bị bỏ, mã vùng
 * thử vượt hỏng bị bỏ. Trường không còn gì đọc được thì coi như thiếu (gói giữ hình dạng).
 */
function readCountersV6(value: Obj, latestDay: string): DeviceCountersV6 {
  const out: DeviceCountersV6 = {};
  const xp = entries(value.xp, (inner, day) => (isDayKey(day) ? bounded(inner, XP_DAY_MAX) : undefined));
  if (Object.keys(xp).length > 0) out.xp = xp;
  const total = bounded(value.xpTotal, XP_TOTAL_MAX);
  if (total !== undefined) out.xpTotal = total;
  const tries = readSkipTries(value.skipTries, latestDay);
  if (Object.keys(tries).length > 0) out.skipTries = tries;
  return out;
}

/** Gói bản 1 không có `review`: lấy bộ đếm trống. */
function readCounters(value: unknown, latestDay: string): DeviceCounters | undefined {
  if (!isObj(value)) return undefined;
  return { ...readCountersV1(value), review: readReview(value.review), ...readCountersV6(value, latestDay) };
}

/** Bậc hợp lệ của thang cũ (số nguyên 0…4); khác thì `undefined`. */
function legacyStep(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < LEGACY_INTERVALS.length
    ? value
    : undefined;
}

/** Thẻ ôn của gói 2…4; thiếu `due` hợp lệ hoặc `step` ngoài 0..4 thì bỏ thẻ đó (luật đọc của gói 4). */
function readCardV4(value: unknown, stamp: ReadStamp): SrsCardV4 | undefined {
  if (!isObj(value) || !isDayKey(value.due)) return undefined;
  const step = legacyStep(value.step);
  if (step === undefined) return undefined;
  const card: SrsCardV4 = { step, due: value.due, lapses: count(value.lapses), ...stamp(value) };
  if (typeof value.kind === 'string') card.kind = value.kind;
  return card;
}

/**
 * Thẻ ôn của gói 5 (learning-loop design §3.3, Yêu cầu 2.3). Thiếu `due` hợp lệ thì bỏ thẻ (như gói 4); số hỏng không bỏ
 * thẻ: `ivl` không phải số thì suy từ `step` (gói 5 do bản lỗi ghi), không có thì 1; `ease` không phải số thì suy từ số
 * lần quên như `fromV4`; số ngoài khoảng thì kẹp, số lẻ thì làm tròn xuống, để thẻ luôn là số nguyên trong khoảng.
 */
function readCard(value: unknown, stamp: ReadStamp): SrsCard | undefined {
  if (!isObj(value) || !isDayKey(value.due)) return undefined;
  const lapses = count(value.lapses);
  const step = legacyStep(value.step);
  const ivl = int(value.ivl) ?? (step === undefined ? 1 : LEGACY_INTERVALS[step]!);
  const ease = int(value.ease);
  const card: SrsCard = {
    due: value.due,
    ivl: clamp(ivl, 1, IVL_MAX),
    ease: ease === undefined ? easeFromLapses(lapses) : clamp(ease, EASE_MIN, EASE_MAX),
    lapses,
    ...stamp(value),
  };
  if (typeof value.kind === 'string') card.kind = value.kind;
  return card;
}

/**
 * Thẻ ôn tạo từ bộ đếm của gói bản 1 (SR-Q12, review-srs design §3.4): từ đã sai → bậc 0, đến hạn ngày sau lần gặp cuối;
 * chưa sai → bậc 1, đến hạn 3 ngày sau; rồi chuyển như thẻ gói 2…4 (`fromV4`). Không dùng giờ hiện tại, nên hai máy (hoặc
 * máy chủ) nâng cùng một gói ra cùng một kết quả; dấu sửa sớm nhất để mọi lần ôn thật thắng khi gộp. Chỉ mục học có thẻ
 * (SR-Q6).
 */
function cardsFromCounters(byDevice: Record<string, DeviceCountersV1>): Record<string, SrsCard> {
  const out: Record<string, SrsCard> = {};
  for (const [id, c] of totalCounters(byDevice)) {
    if (!isLearnItemId(id)) continue;
    const [step, days] = c.wrong > 0 ? [0, 1] : [1, 3];
    const v4 = { step, due: addDays(c.lastDay, days), lapses: 0, updatedAt: MISSING_STAMP_AT, updatedBy: '' };
    out[id] = fromV4(v4);
  }
  return out;
}

/** Thẻ ôn của gói `schema` bất kỳ đã đọc được, theo gói 5. */
function readCards(
  raw: Obj,
  schema: number,
  byDevice: Record<string, DeviceCounters>,
  stamp: ReadStamp,
): Record<string, SrsCard> {
  if (schema === 1) return cardsFromCounters(byDevice);
  if (schema >= 5) return entries(raw.srs, (inner) => readCard(inner, stamp));
  return entries(raw.srs, (inner) => {
    const card = readCardV4(inner, stamp);
    return card && fromV4(card);
  });
}

const CLAIM_KEY = /^(day|week):(.+)$/;

/**
 * Khoá rương hợp lệ (learning-loop design §3.3): `day:<ngày thật>` hoặc `week:<thứ Hai>` (`weekStart` tính thứ theo UTC của
 * ngày, nên không lệch múi giờ).
 */
function isClaimKey(key: string): boolean {
  const match = CLAIM_KEY.exec(key);
  if (!match || !isDayKey(match[2])) return false;
  return match[1] === 'day' || weekStart(match[2]) === match[2];
}

/**
 * Một rương đã nhận; `hints` phải là số nguyên 0…`CLAIM_HINTS_MAX` (gói giả không làm kho phình), không thì bỏ rương. `decor`
 * chỉ giữ ở rương tuần và chỉ khi có đúng 1 mã dạng `week-<n>` dài tối đa `CLAIM_DECOR_ID_MAX` (rương ngày không có đồ;
 * gói giả không chèn đồ vùng, nhiều món hay mã rất dài vào được). Khoá ngày "tương lai" vẫn giữ (LL-Q14 (a), design §6.3).
 */
function readClaim(value: unknown, key: string): RewardClaim | undefined {
  if (!isClaimKey(key) || !isObj(value) || !isIso(value.at)) return undefined;
  const { hints } = value;
  if (typeof hints !== 'number' || !Number.isInteger(hints) || hints < 0 || hints > CLAIM_HINTS_MAX) return undefined;
  const claim: RewardClaim = { at: value.at, hints };
  // Kiểm độ dài mảng gốc trước (không duyệt mảng dài của gói giả); phần tử phải là chuỗi `week-<n>`
  const { decor } = value;
  if (isWeekClaimKey(key) && Array.isArray(decor) && decor.length === 1) {
    const [id] = decor as unknown[];
    if (typeof id === 'string' && id.length <= CLAIM_DECOR_ID_MAX && WEEK_DECOR_ID.test(id)) claim.decor = [id];
  }
  return claim;
}

/** Rương đã nhận (gói 5); không còn rương nào đọc được thì coi như thiếu trường (gói giữ hình dạng). */
function readClaims(value: unknown): Record<string, RewardClaim> | undefined {
  const claims = entries(value, readClaim);
  return Object.keys(claims).length > 0 ? claims : undefined;
}

/** Kỷ lục Thử thách tốc độ (gói 4); hỏng hoặc ngoài khoảng (`validTypingBest`) thì coi như chưa có kỷ lục. */
function readTypingBest(value: unknown): TypingBest | undefined {
  if (!isObj(value) || typeof value.wpm !== 'number' || typeof value.accuracy !== 'number' || !isIso(value.at))
    return undefined;
  const best = { wpm: value.wpm, accuracy: value.accuracy, at: value.at };
  return validTypingBest(best) ? best : undefined;
}

/**
 * Nhà của Tomo (gói 4). Đồ thưởng lúc nhận hỏng thì bỏ đồ đó; ô bày đồ chỉ giữ giá trị chuỗi. Thiếu `room` thì phòng trống
 * mang dấu sửa sớm nhất, để khi gộp phòng có thật luôn thắng.
 */
function readDecor(value: unknown, stamp: ReadStamp): DecorState | undefined {
  if (!isObj(value)) return undefined;
  const room = isObj(value.room) ? value.room : {};
  const slots = entries(room, (inner, key) =>
    key !== 'updatedAt' && key !== 'updatedBy' && typeof inner === 'string' ? inner : undefined,
  );
  return {
    bonus: entries(value.bonus, (inner) => (isIso(inner) ? inner : undefined)),
    room: { ...slots, ...stamp(room) },
  };
}

/** Lần vượt vùng đạt (gói 6): `score` số nguyên 0…`SKIP_QUESTIONS`, `at` ISO; hỏng thì bỏ vùng đó. */
function readSkip(value: unknown, key: string): SkipResult | undefined {
  if (!isRegionId(key) || !isObj(value) || !isIso(value.at)) return undefined;
  const score = bounded(value.score, SKIP_QUESTIONS);
  return score === undefined ? undefined : { at: value.at, score };
}

function readSkips(value: unknown): Record<string, SkipResult> | undefined {
  const skips = entries(value, readSkip);
  return Object.keys(skips).length > 0 ? skips : undefined;
}

/**
 * Đèn Năng Lượng (gói 6): số đèn kẹp 0…`ENERGY_MAX` (làm tròn xuống), `at` phải là ISO; hỏng thì coi như đầy (thiếu). Chỉ dấu
 * sửa bị kẹp (`stamper`); `at` giữ nguyên: `settle` (`energy.ts`) coi `at` xa hơn một ngày trong tương lai là đầy, gần hơn thì
 * đèn chưa hồi tới mốc đó (như giờ máy lùi, design §6).
 */
function readEnergy(value: unknown, stamp: ReadStamp): EnergyState | undefined {
  if (!isObj(value) || !isIso(value.at)) return undefined;
  const lamps = int(value.lamps);
  if (lamps === undefined) return undefined;
  return { lamps: clamp(lamps, 0, ENERGY_MAX), at: value.at, ...stamp(value) };
}

function readProfile(value: unknown, stamp: ReadStamp): ProgressProfile | undefined {
  if (!isObj(value) || !AGE_GROUPS.includes(value.ageGroup as AgeGroup)) return undefined;
  return {
    ageGroup: value.ageGroup as AgeGroup,
    avatar: typeof value.avatar === 'string' ? value.avatar : '',
    ...stamp(value),
  };
}

/**
 * Đọc gói tiến độ đã lưu hoặc nhận từ máy chủ, nâng lên phiên bản hiện tại (mvp-progress design §5.3). Đọc gói bản 1…6;
 * gói 1 có thêm lịch ôn tạo từ bộ đếm từng từ (review-srs design §3.4); gói 2 / 3 lên 4 không thêm trường (phase-2 design
 * §3.2); thẻ ôn gói 1…4 đổi sang thẻ gói 5 (`fromV4`, learning-loop design §3.3).
 * - `'newer'`: gói của bản app mới hơn: không được ghi đè, ngừng đồng bộ hồ sơ đó (Yêu cầu 9.5).
 * - `'invalid'`: không đọc được (thiếu `profileId`, `createdAt`, nhóm tuổi hợp lệ, hoặc `schema` lạ): giữ bản gốc ở chỗ
 *   dự phòng, không ghi đè (Yêu cầu 8.2).
 * Trường khác thiếu hoặc hỏng thì lấy giá trị trống, phần tử hỏng bị bỏ, danh sách được chuẩn hoá (tăng dần, không trùng).
 * Dấu sửa ở tương lai xa hơn `FUTURE_STAMP_SLACK_MS` so với `now` (giờ của máy / máy chủ đang đọc) kẹp về `now` (`future`
 * `'missing'`: thành sớm nhất); khoá ngày
 * `skipTries` muộn hơn ngày của `now` + 1 bị bỏ.
 */
export function migrateProgress(
  raw: unknown,
  now: Date,
  future: FutureStamps = 'clamp',
): ProgressDoc | 'newer' | 'invalid' {
  if (!isObj(raw) || typeof raw.schema !== 'number' || !Number.isInteger(raw.schema)) return 'invalid';
  if (raw.schema > PROGRESS_SCHEMA) return 'newer';
  if (raw.schema < 1) return 'invalid';
  const stamp = stamper(now, future);
  const profile = readProfile(raw.profile, stamp);
  if (typeof raw.profileId !== 'string' || raw.profileId === '' || !isIso(raw.createdAt) || !profile) return 'invalid';

  const settings = isObj(raw.settings) ? raw.settings : {};
  const latestDay = addDays(dayKey(now), 1);
  const byDevice = entries(raw.byDevice, (inner) => readCounters(inner, latestDay));
  const typingBest = readTypingBest(raw.typingBest);
  const decor = readDecor(raw.decor, stamp);
  const claims = readClaims(raw.claims);
  const skips = readSkips(raw.skips);
  const energy = readEnergy(raw.energy, stamp);
  return {
    schema: schemaOf({ profile }),
    profileId: raw.profileId,
    createdAt: raw.createdAt,
    profile,
    settings: { ...settings, ...stamp(settings) },
    levels: entries(raw.levels, readLevel),
    activeDays: days(raw.activeDays),
    missions: entries(raw.missions, readMission),
    introSeen: raw.introSeen === true,
    hintGiftDays: days(raw.hintGiftDays),
    byDevice,
    srs: readCards(raw, raw.schema, byDevice, stamp),
    // Trường gói 4…6 chỉ có mặt khi có giá trị: gói chưa dùng tới giữ nguyên hình dạng (so JSON ở máy chủ)
    ...(typingBest && { typingBest }),
    ...(decor && { decor }),
    ...(claims && { claims }),
    ...(skips && { skips }),
    ...(energy && { energy }),
  };
}

export interface NewProgressInit<S extends object> {
  profileId: string;
  deviceId: string;
  now: Date;
  ageGroup: AgeGroup;
  avatar: string;
  settings: S;
}

/** Gói trống của một hồ sơ mới; dấu sửa của hồ sơ và cài đặt là máy tạo, lúc tạo. */
export function emptyProgress<S extends object>(init: NewProgressInit<S>): ProgressDoc<S> {
  const edit: EditStamp = { updatedAt: init.now.toISOString(), updatedBy: init.deviceId };
  return {
    schema: schemaOf({ profile: init }),
    profileId: init.profileId,
    createdAt: edit.updatedAt,
    profile: { ageGroup: init.ageGroup, avatar: init.avatar, ...edit },
    settings: { ...init.settings, ...edit },
    levels: {},
    activeDays: [],
    missions: {},
    introSeen: false,
    hintGiftDays: [],
    byDevice: {},
    srs: {},
  };
}
