import { decks, subjects } from '../decks.js';
import { addDays } from './day.js';
import type { DayKey, Iso, LevelRecordInput, SrsCard, SrsCardV4 } from './types.js';

/**
 * Hệ số dễ, phần trăm nguyên (learning-loop LL-Q2, design §2.1): thẻ mới 250, sàn 130, trần 300; sai −20, đúng khi đến hạn
 * +5.
 */
export const EASE_START = 250;
export const EASE_MIN = 130;
export const EASE_MAX = 300;
export const EASE_WRONG = 20;
export const EASE_RIGHT = 5;
/** Khoảng tối đa (ngày) của một thẻ (LL-Q2). */
export const IVL_MAX = 60;
/** Ngưỡng "đã thuộc" cho Góc phụ huynh: `ivl` ≥ 30 ngày (LL-Q2). */
export const MASTERED_IVL = 30;
/**
 * Thang cố định cũ (SR-Q1: 1, 3, 7, 14 + bậc 30 "đã thuộc"), bậc cuối lặp lại. Dùng để chuyển thẻ gói 2…4 (`fromV4`) và,
 * tới khi có luật thích ứng (learning-loop việc 2), để tính lần ôn tiếp theo.
 */
export const LEGACY_INTERVALS = [1, 3, 7, 14, 30] as const;
const LEGACY_LAST_STEP = LEGACY_INTERVALS.length - 1;

/** Bậc của thang cũ ứng với một khoảng: bậc lớn nhất có khoảng ≤ `ivl` (thẻ chuyển từ gói 4 khớp đúng một bậc). */
function legacyStep(ivl: number): number {
  let step = 0;
  while (step < LEGACY_LAST_STEP && LEGACY_INTERVALS[step + 1]! <= ivl) step++;
  return step;
}

/** Ease của thẻ chuyển từ gói 2…4 (LL-Q5 (a)): mỗi lần quên −20, tối đa 3 lần (250 / 230 / 210 / 190). */
export function easeFromLapses(lapses: number): number {
  return Math.max(EASE_MIN, EASE_START - EASE_WRONG * Math.min(lapses, 3));
}

/**
 * Thẻ gói 2…4 → thẻ gói 5 (learning-loop design §3.3): `ivl` theo bậc của thang cũ, `ease` suy từ số lần quên. Không dùng
 * giờ hiện tại và giữ dấu sửa, nên hai máy và máy chủ nâng cùng một thẻ ra cùng một thẻ (gộp không sinh xung đột).
 */
export function fromV4(card: SrsCardV4): SrsCard {
  const out: SrsCard = {
    due: card.due,
    ivl: LEGACY_INTERVALS[Math.min(card.step, LEGACY_LAST_STEP)]!,
    ease: easeFromLapses(card.lapses),
    lapses: card.lapses,
    updatedAt: card.updatedAt,
    updatedBy: card.updatedBy,
  };
  if (card.kind !== undefined) out.kind = card.kind;
  return out;
}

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
 * Trạng thái mới của một thẻ sau một lượt (review-srs design §2, SR-Q7). Thẻ chưa có là lần gặp đầu. `undefined` = không
 * đổi (đúng khi chưa đến hạn: chơi lại một màn nhiều lần không làm từ "thuộc" giả).
 *
 * Tạm thời vẫn theo thang cũ (learning-loop việc 1.2): đúng khi đến hạn thì `ivl` lên bậc kế của `LEGACY_INTERVALS`, sai về
 * 1 ngày; `ease` chưa dùng nên giữ nguyên (thẻ mới `EASE_START`). Luật thích ứng thay hàm này ở việc 2 (design §2.1).
 */
export function applyOutcome(card: SrsCard | undefined, outcome: Outcome, ctx: SrsContext): SrsCard | undefined {
  const stamp = { updatedAt: ctx.at, updatedBy: ctx.deviceId };
  const tomorrow = addDays(ctx.today, 1);
  if (!card) return { due: tomorrow, ivl: 1, ease: EASE_START, lapses: 0, ...stamp };
  // Giữ loại thẻ (kể cả loại của bản sau) để lần gộp không làm mất nó
  const keep = card.kind === undefined ? {} : { kind: card.kind };
  const { ease, lapses } = card;
  if (outcome === 'wrong') return { due: tomorrow, ivl: 1, ease, lapses: lapses + 1, ...keep, ...stamp };
  if (outcome === 'hinted') return { due: tomorrow, ivl: card.ivl, ease, lapses, ...keep, ...stamp };
  if (!isDue(card, ctx.today)) return undefined;
  // Thẻ của luật sau có thể dài hơn bậc cuối (tới IVL_MAX): đúng thì không rút ngắn khoảng
  const ivl = Math.max(card.ivl, LEGACY_INTERVALS[Math.min(legacyStep(card.ivl) + 1, LEGACY_LAST_STEP)]!);
  return { due: addDays(ctx.today, ivl), ivl, ease, lapses, ...keep, ...stamp };
}

/** Một kết quả cho mỗi id của lượt (Yêu cầu 2.3): sai bất kỳ lần nào thắng Đèn Pin, Đèn Pin thắng đúng. */
export function outcomesOf(input: LevelRecordInput): Map<string, Outcome> {
  const out = new Map<string, Outcome>();
  for (const id of input.firstTry) out.set(id, 'correct');
  for (const id of input.hinted ?? []) out.set(id, 'hinted');
  for (const id of input.wrong) out.set(id, 'wrong');
  return out;
}
