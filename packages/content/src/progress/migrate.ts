import type { AgeGroup } from '../types.js';
import { isDayKey } from './day.js';
import {
  PROGRESS_SCHEMA,
  type DeviceCounters,
  type EditStamp,
  type ItemCounter,
  type LevelProgress,
  type Mission,
  type MissionTask,
  type ProgressDocV1,
  type ProgressProfile,
} from './types.js';

/** Dấu thời điểm của trường thiếu khi đọc gói: sớm nhất, nên khi gộp bản có thật luôn thắng. */
export const MISSING_STAMP_AT = '1970-01-01T00:00:00.000Z';

const AGE_GROUPS: readonly AgeGroup[] = ['mam', 'choi', 'cay'];

type Obj = Record<string, unknown>;

const isObj = (value: unknown): value is Obj => value !== null && typeof value === 'object' && !Array.isArray(value);
const isIso = (value: unknown): value is string => typeof value === 'string' && !Number.isNaN(Date.parse(value));
const count = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
const strings = (value: unknown) =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
const days = (value: unknown) => [...new Set(strings(value).filter(isDayKey))].sort();

/** Giữ các phần tử đọc được của một bản ghi, bỏ phần tử hỏng (không bỏ cả gói vì một phần tử). */
function entries<T>(value: unknown, read: (inner: unknown, key: string) => T | undefined): Record<string, T> {
  const out: Record<string, T> = {};
  if (!isObj(value)) return out;
  for (const [key, inner] of Object.entries(value)) {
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

function readCounters(value: unknown): DeviceCounters | undefined {
  if (!isObj(value)) return undefined;
  return {
    plays: entries(value.plays, count),
    items: entries(value.items, readItem),
    minutes: entries(value.minutes, (inner, day) => (isDayKey(day) ? count(inner) : undefined)),
    hintsUsed: count(value.hintsUsed),
    adHints: count(value.adHints),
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
 * Đọc gói tiến độ đã lưu hoặc nhận từ máy chủ, nâng lên phiên bản hiện tại (design §5.3).
 * - `'newer'`: gói của bản app mới hơn: không được ghi đè, ngừng đồng bộ hồ sơ đó (Yêu cầu 9.5).
 * - `'invalid'`: không đọc được (thiếu `profileId`, `createdAt`, nhóm tuổi hợp lệ, hoặc `schema` lạ): giữ bản gốc ở chỗ
 *   dự phòng, không ghi đè (Yêu cầu 8.2).
 * Trường khác thiếu hoặc hỏng thì lấy giá trị trống, phần tử hỏng bị bỏ, danh sách được chuẩn hoá (tăng dần, không trùng).
 */
export function migrateProgress(raw: unknown): ProgressDocV1 | 'newer' | 'invalid' {
  if (!isObj(raw) || typeof raw.schema !== 'number' || !Number.isInteger(raw.schema)) return 'invalid';
  if (raw.schema > PROGRESS_SCHEMA) return 'newer';
  if (raw.schema !== PROGRESS_SCHEMA) return 'invalid';
  const profile = readProfile(raw.profile);
  if (typeof raw.profileId !== 'string' || raw.profileId === '' || !isIso(raw.createdAt) || !profile) return 'invalid';

  const settings = isObj(raw.settings) ? raw.settings : {};
  return {
    schema: 1,
    profileId: raw.profileId,
    createdAt: raw.createdAt,
    profile,
    settings: { ...settings, ...stamp(settings) },
    levels: entries(raw.levels, readLevel),
    activeDays: days(raw.activeDays),
    missions: entries(raw.missions, readMission),
    introSeen: raw.introSeen === true,
    hintGiftDays: days(raw.hintGiftDays),
    byDevice: entries(raw.byDevice, readCounters),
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
export function emptyProgress<S extends object>(init: NewProgressInit<S>): ProgressDocV1<S> {
  const edit: EditStamp = { updatedAt: init.now.toISOString(), updatedBy: init.deviceId };
  return {
    schema: 1,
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
  };
}
