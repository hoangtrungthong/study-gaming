import { deckOf } from '../decks.js';
import { isDraftRegion } from '../regions.js';
import { addDays, dayKey, diffDays } from './day.js';
import { EASE_START, applyOutcome, isLearnItemId } from './srs.js';
import { pickStable } from './wordOfDay.js';
import { SKIP_QUESTIONS, type DeviceCounters, type ProgressDoc, type SrsCard } from './types.js';
import { emptyCounters, type RecordContext } from './record.js';
import type { AgeGroup, GameKind, Level, Region, Subject } from '../types.js';
import type { IslandStates } from './unlock.js';

/** Số câu đúng để vượt vùng (EN-Q19 (a)). */
export const SKIP_PASS = 10;
/** Số từ mỗi phần; bài gồm `SKIP_GAMES.length` phần (chủ sản phẩm chốt 2026-12-15: 3 phần × 4 từ). */
export const SKIP_PART_WORDS = 4;
/** Trò của từng phần, theo thứ tự: trò từ vựng chơi được với bất kỳ 4 từ nào ở mọi đảo. */
export const SKIP_GAMES: readonly GameKind[] = ['match', 'listen', 'truefalse'];
/** Tiền tố mã màn của một phần bài Thử vượt: `skip-<vùng>-<phần>`. Không ghi sao, không có Hạt Sáng. */
export const SKIP_PREFIX = 'skip-';
/** Khoảng ngày của thẻ ôn cho từ trả lời đúng (EN-Q21 (a): "đã biết"). */
export const SKIP_KNOWN_IVL = 7;
/** Số ngày giữ `skipTries` (tính cả hôm nay). */
export const SKIP_TRIES_KEEP_DAYS = 14;

/** Nhóm tuổi thấy nút Thử vượt (EN-Q18 (a)). */
export const skipAllowed = (age: AgeGroup): boolean => age === 'choi' || age === 'cay';

/** Từ của vùng (mục học của các màn thường, không trùng), chỉ những từ còn trong bộ từ của đảo. */
export function regionWords(region: Region, subject: Subject): string[] {
  const known = new Set(deckOf(subject).items.map((i) => i.id));
  const ids = region.levels
    .filter((l) => l.kind !== 'boss')
    .flatMap((l) => [...(l.items ?? []), ...(l.newWords ?? [])]);
  return [...new Set(ids)].filter((id) => known.has(id) && isLearnItemId(id));
}

/**
 * Vùng có nút Thử vượt (engagement Yêu cầu 3.1, design §5): vùng đầu tiên còn khoá theo thứ tự bản đồ trong các tầng đã mở, bỏ
 * vùng `draft`; vùng
 * đó cần đủ `SKIP_QUESTIONS` từ. Không có thì `null`.
 */
export function skipTarget(states: IslandStates, list: readonly Region[]): Region | null {
  const byId = new Map(list.map((r) => [r.id, r]));
  // Chỉ vùng của tầng đã mở (chốt 2026-12-15): bản đồ không vẽ vùng của tầng khoá nên không có chỗ đặt nút
  const first = states.tiers
    .filter((t) => t.state !== 'locked')
    .flatMap((t) => t.regions)
    .find((r) => r.state === 'locked' && !isDraftRegion(byId.get(r.regionId)!));
  if (!first) return null;
  const region = byId.get(first.regionId)!;
  return regionWords(region, states.subject).length >= SKIP_QUESTIONS ? region : null;
}

/** Còn được thử vượt `regionId` hôm nay: chưa vượt, và chưa máy nào của hồ sơ thử vùng này hôm nay (EN-Q22 (a)). */
export function canTrySkip(
  doc: Pick<ProgressDoc<object>, 'skips' | 'byDevice'>,
  regionId: string,
  today: string,
): boolean {
  if (doc.skips && Object.hasOwn(doc.skips, regionId)) return false;
  return !Object.values(doc.byDevice).some((c) => c.skipTries?.[today]?.includes(regionId));
}

/**
 * Ba phần của bài Thử vượt (chủ sản phẩm chốt 2026-12-15): `SKIP_QUESTIONS` từ của vùng chọn theo băm xếp hạng với hồ sơ +
 * vùng + ngày, chia đều cho các trò `SKIP_GAMES`. Mã phần `skip-<vùng>-<1…3>`.
 */
export function skipPlan(region: Region, subject: Subject, profileId: string, today: string): Level[] {
  const words = pickStable(regionWords(region, subject), `${profileId}|${region.id}|${today}`, SKIP_QUESTIONS);
  return SKIP_GAMES.map((game, i) => ({
    id: `${SKIP_PREFIX}${region.id}-${i + 1}`,
    game,
    items: words.slice(i * SKIP_PART_WORDS, (i + 1) * SKIP_PART_WORDS),
  }));
}

/** Kết quả gộp của các phần: từ đã hỏi, từ đúng ngay lần đầu, từ từng sai. */
export interface SkipAnswers {
  asked: readonly string[];
  firstTry: readonly string[];
  wrong: readonly string[];
}

/** Điểm của bài: số từ đã hỏi được trả lời đúng ngay lần đầu và không sai lần nào, tối đa `SKIP_QUESTIONS`. */
export function skipScore(answers: SkipAnswers): number {
  const right = new Set(answers.firstTry);
  const wrong = new Set(answers.wrong);
  const score = new Set(answers.asked.filter((id) => right.has(id) && !wrong.has(id))).size;
  return Math.min(score, SKIP_QUESTIONS);
}

/** Thẻ của từ trả lời đúng: "đã biết" `SKIP_KNOWN_IVL` ngày; thẻ đã dài hơn thì giữ nguyên. */
function knownCard(card: SrsCard | undefined, today: string, at: string, deviceId: string): SrsCard | undefined {
  if (card && card.ivl >= SKIP_KNOWN_IVL) return undefined;
  const keep = card?.kind === undefined ? {} : { kind: card.kind };
  return {
    due: addDays(today, SKIP_KNOWN_IVL),
    ivl: SKIP_KNOWN_IVL,
    ease: card?.ease ?? EASE_START,
    lapses: card?.lapses ?? 0,
    ...keep,
    updatedAt: at,
    updatedBy: deviceId,
  };
}

/**
 * Ghi lần thử vượt `regionId` hôm nay của máy (`skipTries`, giữ 14 ngày; bỏ ngày ở tương lai do đồng hồ từng chỉnh sai). Gọi
 * lúc bắt đầu bài (chốt 2026-12-15: thoát giữa bài vẫn mất lượt của hôm nay); ghi lại cùng vùng không đổi gì. Không sửa `doc`.
 */
export function startSkip<S extends object>(
  doc: ProgressDoc<S>,
  regionId: string,
  ctx: Pick<RecordContext, 'deviceId' | 'now'>,
): ProgressDoc<S> {
  const today = dayKey(ctx.now);
  const counters = doc.byDevice[ctx.deviceId] ?? emptyCounters();
  const tries = Object.fromEntries(
    Object.entries(counters.skipTries ?? {}).filter(([day]) => {
      const age = diffDays(today, day);
      return age >= 0 && age < SKIP_TRIES_KEEP_DAYS;
    }),
  );
  tries[today] = [...new Set([...(tries[today] ?? []), regionId])].sort();
  const mine: DeviceCounters = { ...counters, skipTries: tries };
  return { ...doc, byDevice: { ...doc.byDevice, [ctx.deviceId]: mine } };
}

/**
 * Ghi một bài Thử vượt xong (design §5): lần thử hôm nay (`startSkip`, đã ghi lúc bắt đầu thì không đổi), lần đạt (`skips`,
 * giữ lần sớm nhất), thẻ ôn của mọi từ đã hỏi: đúng → "đã biết", sai → như từ mới (`applyOutcome` 'wrong'). Không cộng Hạt
 * Sáng, không đổi `levels`. Không sửa `doc`, trả gói mới.
 */
export function recordSkip<S extends object>(
  doc: ProgressDoc<S>,
  regionId: string,
  answers: SkipAnswers,
  ctx: Pick<RecordContext, 'deviceId' | 'now'>,
): ProgressDoc<S> {
  const today = dayKey(ctx.now);
  const at = ctx.now.toISOString();
  const score = skipScore(answers);
  const right = new Set(answers.firstTry);
  const wrong = new Set(answers.wrong);
  const srs = { ...doc.srs };
  for (const id of new Set(answers.asked)) {
    if (!isLearnItemId(id)) continue;
    const card =
      right.has(id) && !wrong.has(id)
        ? knownCard(srs[id], today, at, ctx.deviceId)
        : applyOutcome(srs[id], 'wrong', { today, at, deviceId: ctx.deviceId });
    if (card) srs[id] = card;
  }
  const passed = score >= SKIP_PASS && !(doc.skips && Object.hasOwn(doc.skips, regionId));
  return {
    ...startSkip(doc, regionId, ctx),
    srs,
    ...(passed && { skips: { ...doc.skips, [regionId]: { at, score } } }),
  };
}
