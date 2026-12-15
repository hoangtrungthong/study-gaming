import { FREE_PLAY_SUFFIX } from '../regions.js';
import type { AgeGroup } from '../types.js';
import { addDays, diffDays } from './day.js';
import { parseReviewId } from './review.js';
import { dayClaimKey, missionComplete, type TaskCheck } from './rewards.js';
import {
  REVIEW_PREFIX,
  TYPING_SPEED_ID,
  XP_DAY_MAX,
  XP_TOTAL_MAX,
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
 * Hạt Sáng của một lượt (EN-Q2). `firstTime`: lượt mới, không phải chơi lại — màn có sao chưa từng xong trước lượt này, hoặc
 * phần 1 của lượt ôn được đếm lần đầu (`countReview`). Màn thật / màn trùm `10 + 2 × sao`, chơi lại được nửa (làm tròn
 * xuống); lượt ôn chỉ phần 1 và chỉ lần đầu; bài Luyện gõ và Thử thách tốc độ 5; Chơi tự do 2; Thử thách tuần 15 chỉ lần đầu
 * của tuần (mã theo tuần). Lượt không có mã không có điểm. Thưởng nhiệm vụ không ở đây mà tính trong `dayXp`.
 */
export function xpForRun(input: Pick<LevelRecordInput, 'levelId' | 'stars'>, firstTime: boolean): number {
  const id = input.levelId;
  if (id === undefined) return 0;
  if (id.startsWith(REVIEW_PREFIX)) return firstTime && parseReviewId(id)?.part === 1 ? XP.review : 0;
  if (id === TYPING_SPEED_ID || id.startsWith(TYPING_PREFIX)) return XP.typing;
  if (id.startsWith(THEME_PREFIX)) return firstTime ? XP.theme : 0;
  if (id.endsWith(FREE_PLAY_SUFFIX)) return XP.free;
  const full = XP.level + XP.perStar * stars(input.stars);
  return firstTime ? full : Math.floor(full / 2);
}

/**
 * Cộng `amount` Hạt Sáng vào ngày `today` của bộ đếm máy (gói 6), chặn ở trần `XP_DAY_MAX` / `XP_TOTAL_MAX` để lúc đọc lại
 * (`migrateProgress`) ngày đó không bị bỏ vì vượt trần. `amount` ≤ 0 thì trả nguyên bộ đếm.
 */
export function addXp(counters: DeviceCounters, today: DayKey, amount: number): DeviceCounters {
  if (amount <= 0) return counters;
  const xp = { ...counters.xp, [today]: Math.min(XP_DAY_MAX, (counters.xp?.[today] ?? 0) + amount) };
  return { ...counters, xp, xpTotal: Math.min(XP_TOTAL_MAX, (counters.xpTotal ?? 0) + amount) };
}

/** Phần Hạt Sáng tính từ gói: các máy ghi điểm lượt chơi, nhiệm vụ ngày và rương đã nhận cho biết thưởng nhiệm vụ. */
type XpDoc = Pick<ProgressDoc<object>, 'byDevice' | 'claims'> & { missions?: Record<DayKey, Mission> };

/**
 * Hạt Sáng của hồ sơ trong ngày `day`: cộng mọi máy (mỗi máy chỉ ghi phần của mình), thêm `XP.mission` khi nhiệm vụ của ngày
 * đã xong hết — rương của ngày đã nhận, hoặc `missionComplete` với cùng `exists` như thẻ nhiệm vụ (app truyền
 * `missionTaskOpens`, LL-Q19; mặc định nội dung đóng gói cho nơi không có app như máy chủ, test).
 *
 * Thưởng nhiệm vụ suy ra từ gói đã gộp chứ không ghi vào bộ đếm máy, nên hai máy cùng làm xong một nhiệm vụ khi mất mạng
 * cũng chỉ được một lần (Yêu cầu 1.1). `exists` của mỗi bản app có thể khác nhau (bản cũ chưa có trò của việc Chơi tự do),
 * nên tính riêng mỗi máy có thể lệch; khoá rương `day:<ngày>` đã gộp giữ thưởng đã hiện không mất khi bản app khác thấy việc
 * đó chưa xong (Hạt không có rương nên chỉ tính theo nhiệm vụ).
 */
export function dayXp(doc: XpDoc, day: DayKey, exists?: TaskCheck): number {
  const played = Object.values(doc.byDevice).reduce((sum, c) => sum + (c.xp?.[day] ?? 0), 0);
  const paid = doc.claims?.[dayClaimKey(day)] !== undefined || missionComplete(doc.missions?.[day], exists);
  return played + (paid ? XP.mission : 0);
}

/** Một thứ Hai cố định để tìm thứ Hai của tuần (như khoá `week:` của learning-loop LL-Q13). */
const MONDAY = '2026-01-05';

/** Thứ Hai của tuần chứa `day` (tuần bắt đầu thứ Hai). */
export function mondayOf(day: DayKey): DayKey {
  const offset = ((diffDays(day, MONDAY) % 7) + 7) % 7;
  return addDays(day, -offset);
}

/** Hạt Sáng 7 ngày bắt đầu từ `monday` (`exists` như `dayXp`). */
export function weekXp(doc: XpDoc, monday: DayKey, exists?: TaskCheck): number {
  let sum = 0;
  for (let i = 0; i < 7; i++) sum += dayXp(doc, addDays(monday, i), exists);
  return sum;
}

/** Tổng Hạt Sáng của các lượt chơi từng có của hồ sơ (mọi máy; không gồm thưởng nhiệm vụ, vì nhiệm vụ cũ bị cắt sau 14 ngày). */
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
