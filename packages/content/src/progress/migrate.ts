import { AGE_GROUPS } from '../ages.js';
import type { AgeGroup } from '../types.js';
import { totalCounters } from './counters.js';
import { addDays, isDayKey } from './day.js';
import { SRS_LAST_STEP, isLearnItemId } from './srs.js';
import {
  PROGRESS_SCHEMA,
  schemaOf,
  type DeviceCounters,
  type DeviceCountersV1,
  type EditStamp,
  type ItemCounter,
  type LevelProgress,
  type Mission,
  type MissionTask,
  type DecorState,
  type ProgressDoc,
  type ProgressProfile,
  type ReviewCounters,
  type SrsCard,
  type TypingBest,
  validTypingBest,
} from './types.js';

/** Dấu thời điểm của trường thiếu khi đọc gói: sớm nhất, nên khi gộp bản có thật luôn thắng. */
export const MISSING_STAMP_AT = '1970-01-01T00:00:00.000Z';

type Obj = Record<string, unknown>;

const isObj = (value: unknown): value is Obj => value !== null && typeof value === 'object' && !Array.isArray(value);
const isIso = (value: unknown): value is string => typeof value === 'string' && !Number.isNaN(Date.parse(value));
const count = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
const strings = (value: unknown) =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
const days = (value: unknown) => [...new Set(strings(value).filter(isDayKey))].sort();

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

function stamp(value: Obj): EditStamp {
  return {
    updatedAt: isIso(value.updatedAt) ? value.updatedAt : MISSING_STAMP_AT,
    updatedBy: typeof value.updatedBy === 'string' ? value.updatedBy : '',
  };
}

function readLevel(value: unknown): LevelProgress | undefined {
  if (!isObj(value) || !isIso(value.firstDoneAt)) return undefined;
  const stars = value.bestStars;
  if (stars !== 1 && stars !== 2 && stars !== 3) return undefined;
  return { bestStars: stars, firstDoneAt: value.firstDoneAt };
}

function readTask(value: unknown): MissionTask | undefined {
  if (!isObj(value) || typeof value.id !== 'string') return undefined;
  if (value.kind === 'level' && typeof value.levelId === 'string') {
    return { id: value.id, kind: 'level', levelId: value.levelId };
  }
  if (value.kind === 'review') return { id: value.id, kind: 'review', itemIds: strings(value.itemIds) };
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

/** Gói bản 1 không có `review`: lấy bộ đếm trống. */
function readCounters(value: unknown): DeviceCounters | undefined {
  if (!isObj(value)) return undefined;
  return { ...readCountersV1(value), review: readReview(value.review) };
}

/** Thẻ ôn đọc được; thiếu `due` hợp lệ hoặc `step` ngoài 0..4 thì bỏ thẻ đó. */
function readCard(value: unknown): SrsCard | undefined {
  if (!isObj(value) || !isDayKey(value.due)) return undefined;
  const step = value.step;
  if (typeof step !== 'number' || !Number.isInteger(step) || step < 0 || step > SRS_LAST_STEP) return undefined;
  const card: SrsCard = { step, due: value.due, lapses: count(value.lapses), ...stamp(value) };
  if (typeof value.kind === 'string') card.kind = value.kind;
  return card;
}

/**
 * Thẻ ôn tạo từ bộ đếm của gói bản 1 (SR-Q12, design §3.4): từ đã sai → bậc 0, đến hạn ngày sau lần gặp cuối; chưa sai →
 * bậc 1, đến hạn 3 ngày sau. Không dùng giờ hiện tại, nên hai máy (hoặc máy chủ) nâng cùng một gói ra cùng một kết quả; dấu
 * sửa sớm nhất để mọi lần ôn thật thắng khi gộp. Chỉ mục học có thẻ (SR-Q6).
 */
function cardsFromCounters(byDevice: Record<string, DeviceCountersV1>): Record<string, SrsCard> {
  const out: Record<string, SrsCard> = {};
  for (const [id, c] of totalCounters(byDevice)) {
    if (!isLearnItemId(id)) continue;
    const [step, days] = c.wrong > 0 ? [0, 1] : [1, 3];
    out[id] = { step, due: addDays(c.lastDay, days), lapses: 0, updatedAt: MISSING_STAMP_AT, updatedBy: '' };
  }
  return out;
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
function readDecor(value: unknown): DecorState | undefined {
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

function readProfile(value: unknown): ProgressProfile | undefined {
  if (!isObj(value) || !AGE_GROUPS.includes(value.ageGroup as AgeGroup)) return undefined;
  return {
    ageGroup: value.ageGroup as AgeGroup,
    avatar: typeof value.avatar === 'string' ? value.avatar : '',
    ...stamp(value),
  };
}

/**
 * Đọc gói tiến độ đã lưu hoặc nhận từ máy chủ, nâng lên phiên bản hiện tại (mvp-progress design §5.3). Đọc gói bản 1…4;
 * gói 1 có thêm lịch ôn tạo từ bộ đếm từng từ (review-srs design §3.4); gói 2 / 3 lên 4 không thêm gì (phase-2 design §3.2).
 * - `'newer'`: gói của bản app mới hơn: không được ghi đè, ngừng đồng bộ hồ sơ đó (Yêu cầu 9.5).
 * - `'invalid'`: không đọc được (thiếu `profileId`, `createdAt`, nhóm tuổi hợp lệ, hoặc `schema` lạ): giữ bản gốc ở chỗ
 *   dự phòng, không ghi đè (Yêu cầu 8.2).
 * Trường khác thiếu hoặc hỏng thì lấy giá trị trống, phần tử hỏng bị bỏ, danh sách được chuẩn hoá (tăng dần, không trùng).
 */
export function migrateProgress(raw: unknown): ProgressDoc | 'newer' | 'invalid' {
  if (!isObj(raw) || typeof raw.schema !== 'number' || !Number.isInteger(raw.schema)) return 'invalid';
  if (raw.schema > PROGRESS_SCHEMA) return 'newer';
  if (raw.schema < 1) return 'invalid';
  const profile = readProfile(raw.profile);
  if (typeof raw.profileId !== 'string' || raw.profileId === '' || !isIso(raw.createdAt) || !profile) return 'invalid';

  const settings = isObj(raw.settings) ? raw.settings : {};
  const byDevice = entries(raw.byDevice, readCounters);
  const typingBest = readTypingBest(raw.typingBest);
  const decor = readDecor(raw.decor);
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
    srs: raw.schema === 1 ? cardsFromCounters(byDevice) : entries(raw.srs, readCard),
    // Trường gói 4 chỉ có mặt khi có giá trị: gói chưa dùng tới giữ nguyên hình dạng (so JSON ở máy chủ)
    ...(typingBest && { typingBest }),
    ...(decor && { decor }),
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
