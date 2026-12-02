import { FREE_PLAY_SUFFIX } from '../regions.js';
import type { AgeGroup } from '../types.js';
import { dayKey, diffDays } from './day.js';
import {
  REVIEW_PREFIX,
  type DayKey,
  type DeviceCounters,
  type LevelProgress,
  type LevelRecordInput,
  type Mission,
  type ProgressDocV1,
} from './types.js';

/** Số ngày nhiệm vụ được giữ (tính cả hôm nay). */
export const MISSION_KEEP_DAYS = 14;
/** Số ngày phút chơi được giữ (tính cả hôm nay). */
export const MINUTES_KEEP_DAYS = 30;

export interface RecordContext {
  deviceId: string;
  now: Date;
  ageGroup: AgeGroup;
}

export function emptyCounters(): DeviceCounters {
  return { plays: {}, items: {}, minutes: {}, hintsUsed: 0, adHints: 0 };
}

/** Kết quả này có ghi sao màn không: Chơi tự do (`-free`), trận ôn tập (`review-…`) và lượt không có mã thì không. */
export function isStarLevel(levelId: string | undefined): levelId is string {
  return levelId !== undefined && !levelId.endsWith(FREE_PLAY_SUFFIX) && !levelId.startsWith(REVIEW_PREFIX);
}

/** Thêm vào danh sách tăng dần, không trùng. */
export function addSorted(list: readonly string[], value: string): string[] {
  return list.includes(value) ? [...list] : [...list, value].sort();
}

const toStars = (stars: number): LevelProgress['bestStars'] =>
  (Number.isFinite(stars) ? Math.min(3, Math.max(1, Math.round(stars))) : 1) as LevelProgress['bestStars'];

/** Giữ các khoá ngày trong `keep` ngày gần nhất tính tới `today`. */
function keepRecent<T>(byDay: Record<DayKey, T>, today: DayKey, keep: number): Record<DayKey, T> {
  return Object.fromEntries(Object.entries(byDay).filter(([day]) => diffDays(today, day) < keep));
}

function markMission(mission: Mission | undefined, matches: (task: Mission['tasks'][number]) => boolean) {
  if (!mission) return mission;
  const ids = mission.tasks.filter(matches).map((task) => task.id);
  if (ids.every((id) => mission.done.includes(id))) return mission;
  return { ...mission, done: [...new Set([...mission.done, ...ids])].sort() };
}

function markMissions(missions: Record<DayKey, Mission>, levelId: string | undefined, today: DayKey) {
  const out = { ...missions };
  if (levelId === undefined) return out;
  if (levelId.startsWith(REVIEW_PREFIX)) {
    // Trận ôn tập mang ngày của nhiệm vụ trong mã, nên chơi qua nửa đêm vẫn đánh dấu đúng nhiệm vụ đã tạo ra nó.
    const day = levelId.slice(REVIEW_PREFIX.length);
    const marked = markMission(out[day], (task) => task.kind === 'review');
    if (marked) out[day] = marked;
    return out;
  }
  const marked = markMission(out[today], (task) => task.kind === 'level' && task.levelId === levelId);
  if (marked) out[today] = marked;
  return out;
}

function countItems(counters: DeviceCounters, input: LevelRecordInput, today: DayKey): DeviceCounters['items'] {
  const items = { ...counters.items };
  const wrong = new Set(input.wrong);
  for (const id of new Set([...input.firstTry, ...input.wrong, ...(input.hinted ?? [])])) {
    const old = items[id] ?? { seen: 0, wrong: 0, lastDay: today };
    items[id] = { seen: old.seen + 1, wrong: old.wrong + (wrong.has(id) ? 1 : 0), lastDay: today };
  }
  return items;
}

/**
 * Ghi một lượt chơi xong (design §4.1): sao tốt nhất, ngày học, số lần chơi, kết quả từng từ, quà Đèn Pin của nhóm Mầm,
 * task nhiệm vụ đã xong; cắt nhiệm vụ cũ hơn 14 ngày và phút chơi cũ hơn 30 ngày. Không sửa `doc`, trả gói mới.
 */
export function recordLevel<S extends object>(
  doc: ProgressDocV1<S>,
  input: LevelRecordInput,
  ctx: RecordContext,
): ProgressDocV1<S> {
  const today = dayKey(ctx.now);
  const levels = { ...doc.levels };
  const counters = doc.byDevice[ctx.deviceId] ?? emptyCounters();
  const plays = { ...counters.plays };

  if (isStarLevel(input.levelId)) {
    const id = input.levelId;
    const old = levels[id];
    const stars = toStars(input.stars);
    levels[id] = old
      ? { bestStars: Math.max(old.bestStars, stars) as LevelProgress['bestStars'], firstDoneAt: old.firstDoneAt }
      : { bestStars: stars, firstDoneAt: ctx.now.toISOString() };
    plays[id] = (plays[id] ?? 0) + 1;
  }

  const byDevice: ProgressDocV1<S>['byDevice'] = {};
  for (const [device, value] of Object.entries(doc.byDevice)) {
    byDevice[device] = { ...value, minutes: keepRecent(value.minutes, today, MINUTES_KEEP_DAYS) };
  }
  byDevice[ctx.deviceId] = {
    ...counters,
    plays,
    items: countItems(counters, input, today),
    minutes: keepRecent(counters.minutes, today, MINUTES_KEEP_DAYS),
  };

  return {
    ...doc,
    levels,
    activeDays: addSorted(doc.activeDays, today),
    missions: keepRecent(markMissions(doc.missions, input.levelId, today), today, MISSION_KEEP_DAYS),
    hintGiftDays: ctx.ageGroup === 'mam' ? addSorted(doc.hintGiftDays, today) : [...doc.hintGiftDays],
    byDevice,
  };
}
