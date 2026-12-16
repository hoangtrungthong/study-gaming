import { FREE_PLAY_SUFFIX } from '../regions.js';
import { isLittle } from '../ages.js';
import type { AgeGroup } from '../types.js';
import { dayKey, diffDays } from './day.js';
import { parseReviewId, reviewRuns } from './review.js';
import { applyOutcome, isLearnItemId, outcomesOf } from './srs.js';
import { addXp, xpForRun } from './xp.js';
import { energyActive, energyLevel, refillLamps, spendLamps } from './energy.js';
import {
  REVIEW_PREFIX,
  TYPING_SPEED_ID,
  type DayKey,
  type DeviceCounters,
  type LevelProgress,
  type LevelRecordInput,
  type Mission,
  type MissionTask,
  type ProgressDoc,
  type ReviewCounters,
  type SrsCard,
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
  return { plays: {}, items: {}, minutes: {}, hintsUsed: 0, adHints: 0, review: { runs: 0, cards: {} } };
}

/**
 * Kết quả này có ghi sao màn không: Chơi tự do (`-free`), trận ôn tập (`review-…`), Thử thách tốc độ (`typing-speed`) và
 * lượt không có mã thì không.
 */
export function isStarLevel(levelId: string | undefined): levelId is string {
  return (
    levelId !== undefined &&
    levelId !== TYPING_SPEED_ID &&
    !levelId.endsWith(FREE_PLAY_SUFFIX) &&
    !levelId.startsWith(REVIEW_PREFIX)
  );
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

/**
 * Task nhiệm vụ hôm nay xong nhờ lượt `levelId` (learning-loop design §4.3): `level` / `typing` khi đúng màn / bài, `stars`
 * khi màn đó được 3 sao ở lượt này, `free` khi đúng lượt Chơi tự do `<đảo>-<trò>-free`. Một lượt có thể xong hai task (vd.
 * `level:x` và `stars:x`).
 */
function taskDoneBy(task: MissionTask, levelId: string, stars: number): boolean {
  switch (task.kind) {
    case 'level':
    case 'typing':
      return task.levelId === levelId;
    case 'stars':
      return task.levelId === levelId && toStars(stars) === 3;
    case 'free':
      return levelId === `${task.subject}-${task.game}${FREE_PLAY_SUFFIX}`;
    default:
      return false;
  }
}

function markMissions(missions: Record<DayKey, Mission>, input: LevelRecordInput, today: DayKey) {
  const out = { ...missions };
  const levelId = input.levelId;
  if (levelId === undefined) return out;
  if (levelId.startsWith(REVIEW_PREFIX)) {
    // Lượt ôn mang ngày của nhiệm vụ trong mã, nên chơi qua nửa đêm vẫn đánh dấu đúng nhiệm vụ đã tạo ra nó. Task ôn xong
    // khi xong phần 1 (SR-Q4); ôn từ bản đồ cũng tính (SR-Q2).
    const review = parseReviewId(levelId);
    if (review?.part !== 1) return out;
    const marked = markMission(out[review.day], (task) => task.kind === 'review');
    if (marked) out[review.day] = marked;
    return out;
  }
  const marked = markMission(out[today], (task) => taskDoneBy(task, levelId, input.stars));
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

/** Thẻ ôn sau lượt (SR-Q7): mọi lượt đều cập nhật, chỉ mục học có thẻ (SR-Q6). Trả cả số mục học đã gặp trong lượt. */
function updateCards(srs: Record<string, SrsCard>, input: LevelRecordInput, ctx: RecordContext, today: DayKey) {
  const out = { ...srs };
  let seen = 0;
  for (const [id, outcome] of outcomesOf(input)) {
    if (!isLearnItemId(id)) continue;
    seen++;
    const card = applyOutcome(out[id], outcome, { today, at: ctx.now.toISOString(), deviceId: ctx.deviceId });
    if (card) out[id] = card;
  }
  return { srs: out, seen };
}

/**
 * Bộ đếm lượt ôn của máy: chỉ phần 1 của lượt ôn tăng số lượt và số thẻ hôm nay (trần ngày, SR-Q3). "Chơi lại" phần 1 ghi
 * lại cùng mã: mã mang số lượt lúc lập kế hoạch, lượt đó đã được đếm (tổng số lượt đã vượt nó) thì không đếm lần nữa, để
 * xoay trò không nhảy cóc và trần ngày không bị tính hai lần. Mã cũ `review-<ngày>` không có số lượt: luôn đếm.
 */
function countReview(
  review: ReviewCounters,
  parsed: ReturnType<typeof parseReviewId>,
  totalRuns: number,
  cards: number,
  today: DayKey,
): ReviewCounters {
  const recent = keepRecent(review.cards, today, MINUTES_KEEP_DAYS);
  const counted = parsed?.run !== undefined && parsed.run < totalRuns;
  if (parsed?.part !== 1 || counted) return { runs: review.runs, cards: recent };
  return { runs: review.runs + 1, cards: { ...recent, [today]: (recent[today] ?? 0) + cards } };
}

/**
 * Ghi một lượt chơi xong (mvp-progress design §4.1): sao tốt nhất, ngày học, số lần chơi, kết quả từng từ, quà Đèn Pin của nhóm Mầm,
 * task nhiệm vụ đã xong, thẻ ôn và bộ đếm lượt ôn (review-srs design §4.4), Hạt Sáng của lượt và của nhiệm vụ vừa xong hết
 * (engagement design §3), Đèn Năng Lượng của Cây (§6: màn vùng trừ mỗi từ sai một đèn, phần 1 lượt ôn nạp đầy); cắt nhiệm vụ cũ hơn 14 ngày, phút chơi, số thẻ ôn và Hạt Sáng theo ngày cũ hơn 30 ngày. Không sửa `doc`, trả gói mới.
 */
export function recordLevel<S extends object>(
  doc: ProgressDoc<S>,
  input: LevelRecordInput,
  ctx: RecordContext,
): ProgressDoc<S> {
  const today = dayKey(ctx.now);
  const levels = { ...doc.levels };
  const counters = doc.byDevice[ctx.deviceId] ?? emptyCounters();
  const plays = { ...counters.plays };

  const firstTime = isStarLevel(input.levelId) && levels[input.levelId] === undefined;
  if (isStarLevel(input.levelId)) {
    const id = input.levelId;
    const old = levels[id];
    const stars = toStars(input.stars);
    levels[id] = old
      ? { bestStars: Math.max(old.bestStars, stars) as LevelProgress['bestStars'], firstDoneAt: old.firstDoneAt }
      : { bestStars: stars, firstDoneAt: ctx.now.toISOString() };
    plays[id] = (plays[id] ?? 0) + 1;
  }

  const byDevice: ProgressDoc<S>['byDevice'] = {};
  for (const [device, value] of Object.entries(doc.byDevice)) {
    byDevice[device] = {
      ...value,
      minutes: keepRecent(value.minutes, today, MINUTES_KEEP_DAYS),
      review: { runs: value.review.runs, cards: keepRecent(value.review.cards, today, MINUTES_KEEP_DAYS) },
    };
  }
  const { srs, seen } = updateCards(doc.srs, input, ctx, today);
  const missions = markMissions(doc.missions, input, today);
  const mine: DeviceCounters = {
    ...counters,
    plays,
    items: countItems(counters, input, today),
    minutes: keepRecent(counters.minutes, today, MINUTES_KEEP_DAYS),
    review: countReview(counters.review, parseReviewId(input.levelId), reviewRuns(doc), seen, today),
  };
  if (mine.xp) mine.xp = keepRecent(mine.xp, today, MINUTES_KEEP_DAYS);
  // Hạt Sáng (engagement design §3): lượt ôn chỉ có điểm khi phần 1 được đếm lần đầu ("Chơi lại" ghi lại cùng mã). Thưởng
  // nhiệm vụ tính trong `dayXp` từ nhiệm vụ đã gộp.
  const fresh = input.levelId?.startsWith(REVIEW_PREFIX) ? mine.review.runs > counters.review.runs : firstTime;
  byDevice[ctx.deviceId] = addXp(mine, today, xpForRun(input, fresh));

  const out: ProgressDoc<S> = {
    ...doc,
    levels,
    activeDays: addSorted(doc.activeDays, today),
    missions: keepRecent(missions, today, MISSION_KEEP_DAYS),
    // Hạt tạm nhận quà như Mầm khi còn chơi trò thường (chủ sản phẩm chốt 2026-12-10; bỏ khi có góc chữ cái, AB-Q5)
    hintGiftDays: isLittle(ctx.ageGroup) ? addSorted(doc.hintGiftDays, today) : [...doc.hintGiftDays],
    byDevice,
    srs,
  };
  // Đèn Năng Lượng (engagement design §6) của Cây: màn thật / màn trùm trừ mỗi từ sai một đèn; xong phần 1 lượt ôn nạp đầy
  if (!energyActive(ctx.ageGroup, doc.settings)) return out;
  if (energyLevel(input.levelId)) return spendLamps(out, new Set(input.wrong).size, ctx);
  return parseReviewId(input.levelId)?.part === 1 ? refillLamps(out, ctx) : out;
}
