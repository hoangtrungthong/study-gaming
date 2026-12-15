import { FREE_PLAY_SUFFIX } from '../regions.js';
import type { AgeGroup } from '../types.js';
import { addDays, diffDays } from './day.js';
import { parseReviewId } from './review.js';
import {
  REVIEW_PREFIX,
  TYPING_SPEED_ID,
  type DayKey,
  type DeviceCounters,
  type LevelRecordInput,
  type Mission,
  type ProgressDoc,
} from './types.js';

/** Hạt Sáng của từng loại lượt (engagement EN-Q2, design §3). */
export const XP = { level: 10, perStar: 2, review: 10, typing: 5, mission: 10, free: 2, theme: 15 } as const;

/** Mức mục tiêu ngày (EN-Q4). */
export const DAILY_GOALS = [20, 40, 60, 100] as const;
export type DailyGoal = (typeof DAILY_GOALS)[number];
export const DEFAULT_DAILY_GOAL: DailyGoal = 40;

/** Mã lượt Thử thách tuần (engagement design §4): `theme-<thứ Hai>`. */
export const THEME_PREFIX = 'theme-';
/** Mã bài Luyện gõ (`typing-l<n>`) và Thử thách tốc độ. */
const TYPING_PREFIX = 'typing-';

const stars = (n: number) => (Number.isFinite(n) ? Math.min(3, Math.max(1, Math.round(n))) : 1);

/**
 * Hạt Sáng của một lượt (EN-Q2). `firstTime`: màn có sao chưa từng xong trước lượt này. Màn thật / màn trùm `10 + 2 × sao`,
 * chơi lại được nửa (làm tròn xuống); lượt ôn chỉ phần 1; bài Luyện gõ và Thử thách tốc độ 5; Chơi tự do 2; Thử thách tuần 15.
 * Lượt không có mã không có điểm.
 */
export function xpForRun(input: Pick<LevelRecordInput, 'levelId' | 'stars'>, firstTime: boolean): number {
  const id = input.levelId;
  if (id === undefined) return 0;
  if (id.startsWith(REVIEW_PREFIX)) return parseReviewId(id)?.part === 1 ? XP.review : 0;
  if (id === TYPING_SPEED_ID || id.startsWith(TYPING_PREFIX)) return XP.typing;
  if (id.startsWith(THEME_PREFIX)) return XP.theme;
  if (id.endsWith(FREE_PLAY_SUFFIX)) return XP.free;
  const full = XP.level + XP.perStar * stars(input.stars);
  return firstTime ? full : Math.floor(full / 2);
}

/** Nhiệm vụ đã xong hết việc (mỗi việc có trong `done`). */
export const missionComplete = (mission: Mission | undefined): boolean =>
  mission !== undefined && mission.tasks.length > 0 && mission.tasks.every((task) => mission.done.includes(task.id));

/**
 * Hạt Sáng thưởng vì nhiệm vụ vừa xong hết trong lượt này: mỗi nhiệm vụ chuyển từ chưa xong sang xong cho `XP.mission` một lần.
 */
export function missionBonus(before: Record<DayKey, Mission>, after: Record<DayKey, Mission>): number {
  return (
    Object.entries(after).filter(([day, m]) => missionComplete(m) && !missionComplete(before[day])).length * XP.mission
  );
}

/** Cộng `amount` Hạt Sáng vào ngày `today` của bộ đếm máy (gói 6). `amount` ≤ 0 thì trả nguyên bộ đếm. */
export function addXp(counters: DeviceCounters, today: DayKey, amount: number): DeviceCounters {
  if (amount <= 0) return counters;
  const xp = { ...counters.xp, [today]: (counters.xp?.[today] ?? 0) + amount };
  return { ...counters, xp, xpTotal: (counters.xpTotal ?? 0) + amount };
}

/** Hạt Sáng của hồ sơ trong ngày `day`: cộng mọi máy (mỗi máy chỉ ghi phần của mình). */
export function dayXp(doc: Pick<ProgressDoc<object>, 'byDevice'>, day: DayKey): number {
  return Object.values(doc.byDevice).reduce((sum, c) => sum + (c.xp?.[day] ?? 0), 0);
}

/** Một thứ Hai cố định để tìm thứ Hai của tuần (như khoá `week:` của learning-loop LL-Q13). */
const MONDAY = '2026-01-05';

/** Thứ Hai của tuần chứa `day` (tuần bắt đầu thứ Hai). */
export function mondayOf(day: DayKey): DayKey {
  const offset = ((diffDays(day, MONDAY) % 7) + 7) % 7;
  return addDays(day, -offset);
}

/** Hạt Sáng 7 ngày bắt đầu từ `monday`. */
export function weekXp(doc: Pick<ProgressDoc<object>, 'byDevice'>, monday: DayKey): number {
  let sum = 0;
  for (let i = 0; i < 7; i++) sum += dayXp(doc, addDays(monday, i));
  return sum;
}

/** Tổng Hạt Sáng từng có của hồ sơ (mọi máy). */
export function totalXp(doc: Pick<ProgressDoc<object>, 'byDevice'>): number {
  return Object.values(doc.byDevice).reduce((sum, c) => sum + (c.xpTotal ?? 0), 0);
}

/** Mục tiêu ngày của cài đặt; thiếu hoặc lạ thì `DEFAULT_DAILY_GOAL`. */
export function goalOf(settings: object): DailyGoal {
  const goal = (settings as { dailyGoal?: unknown }).dailyGoal;
  return DAILY_GOALS.includes(goal as DailyGoal) ? (goal as DailyGoal) : DEFAULT_DAILY_GOAL;
}

/** Cách hiện vòng mục tiêu theo nhóm tuổi (EN-Q5): Hạt chỉ vòng, Mầm thêm số, Chồi / Cây thêm tổng tuần. */
export function goalView(age: AgeGroup): { number: boolean; week: boolean } {
  if (age === 'hat') return { number: false, week: false };
  if (age === 'mam') return { number: true, week: false };
  return { number: true, week: true };
}
