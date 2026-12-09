import { decks, subjects } from '../decks.js';
import { addDays } from './day.js';
import type { DayKey, Iso, LevelRecordInput, SrsCard } from './types.js';

/** Khoảng ngày của từng bậc; bậc cuối lặp lại (SR-Q1: kịch bản 1, 3, 7, 14 + bậc 30 "đã thuộc"). */
export const SRS_INTERVALS = [1, 3, 7, 14, 30] as const;
/** Bậc cuối ("đã thuộc"). */
export const SRS_LAST_STEP = SRS_INTERVALS.length - 1;

/** Kết quả của một mục học trong một lượt. */
export type Outcome = 'correct' | 'wrong' | 'hinted';

export interface SrsContext {
  today: DayKey;
  at: Iso;
  deviceId: string;
}

const learnItemIds = new Set(subjects.flatMap((s) => decks[s].items.map((i) => i.id)));

/** Id là một mục học (`LearnItem`) của nội dung hiện có (SR-Q6): id câu, chữ kana, mê cung không có thẻ ôn. */
export function isLearnItemId(id: string): boolean {
  return learnItemIds.has(id);
}

/** Thẻ đến hạn: ngày đến hạn ≤ hôm nay (so chuỗi `YYYY-MM-DD`). */
export function isDue(card: Pick<SrsCard, 'due'>, today: DayKey): boolean {
  return card.due <= today;
}

/**
 * Trạng thái mới của một thẻ sau một lượt (design §2, SR-Q7). Thẻ chưa có là lần gặp đầu. `undefined` = không đổi (đúng
 * khi chưa đến hạn: chơi lại một màn nhiều lần không làm từ "thuộc" giả).
 */
export function applyOutcome(card: SrsCard | undefined, outcome: Outcome, ctx: SrsContext): SrsCard | undefined {
  const stamp = { updatedAt: ctx.at, updatedBy: ctx.deviceId };
  const tomorrow = addDays(ctx.today, 1);
  if (!card) return { step: 0, due: tomorrow, lapses: 0, ...stamp };
  // Giữ loại thẻ (kể cả loại của bản sau) để lần gộp không làm mất nó
  const keep = card.kind === undefined ? {} : { kind: card.kind };
  if (outcome === 'wrong') return { step: 0, due: tomorrow, lapses: card.lapses + 1, ...keep, ...stamp };
  if (outcome === 'hinted') return { step: card.step, due: tomorrow, lapses: card.lapses, ...keep, ...stamp };
  if (!isDue(card, ctx.today)) return undefined;
  const step = Math.min(card.step + 1, SRS_LAST_STEP);
  return { step, due: addDays(ctx.today, SRS_INTERVALS[step]!), lapses: card.lapses, ...keep, ...stamp };
}

/** Một kết quả cho mỗi id của lượt (Yêu cầu 2.3): sai bất kỳ lần nào thắng Đèn Pin, Đèn Pin thắng đúng. */
export function outcomesOf(input: LevelRecordInput): Map<string, Outcome> {
  const out = new Map<string, Outcome>();
  for (const id of input.firstTry) out.set(id, 'correct');
  for (const id of input.hinted ?? []) out.set(id, 'hinted');
  for (const id of input.wrong) out.set(id, 'wrong');
  return out;
}
