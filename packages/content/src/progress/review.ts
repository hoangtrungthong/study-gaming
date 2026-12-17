import { isLittle } from '../ages.js';
import { deckOf, subjects } from '../decks.js';
import { gameAllowed } from '../regions.js';
import type { AgeGroup, GameKind, Level, Subject } from '../types.js';
import { isDue } from './srs.js';
import { REVIEW_PREFIX, type DayKey, type ProgressDoc } from './types.js';

/** Số thẻ của một phần lượt ôn theo nhóm tuổi (SR-Q3; bằng số từ trận ôn của MVP). */
export const REVIEW_PART_SIZE: Record<AgeGroup, number> = { hat: 5, mam: 5, choi: 8, cay: 8 };
/** Trần số thẻ ôn mỗi ngày của một hồ sơ (SR-Q3). Hết trần thì thẻ còn lại để sang mai, không hạ bậc. */
export const REVIEW_DAILY_CAP: Record<AgeGroup, number> = { hat: 10, mam: 10, choi: 24, cay: 40 };

/** Trò "nhận ra", theo thứ tự xoay (SR-Q4, SR-Q5). */
export const RECOGNIZE_GAMES: readonly GameKind[] = ['listen', 'match', 'star', 'memory'];
/** Trò "nhớ lại" (gõ), theo thứ tự xoay; nhóm Mầm không có phần này (SR-Q9). */
export const RECALL_GAMES: readonly GameKind[] = ['rain', 'write'];
/** Số thẻ tối thiểu để trò chơi được (Ghép Đôi, Lật Thẻ Nhớ cần ít nhất 2 cặp). */
export const MIN_ITEMS: Partial<Record<GameKind, number>> = { match: 2, memory: 2 };

export interface ReviewPart {
  game: GameKind;
  itemIds: string[];
}

export interface ReviewPlan {
  subject: Subject;
  /** Ngày ghi vào mã màn (ngày của nhiệm vụ, hoặc hôm nay). */
  day: DayKey;
  /** Số lượt ôn hồ sơ đã chơi trước lượt này (ghi vào mã màn). */
  run: number;
  /** Rỗng = không có gì để ôn. */
  parts: ReviewPart[];
}

/** Mã màn của một phần lượt ôn: `review-<ngày>-<lượt>-<phần>`, phần đếm từ 1 (design §4.3). */
export function reviewLevelId(day: DayKey, run: number, part: number): string {
  return `${REVIEW_PREFIX}${day}-${run}-${part}`;
}

const REVIEW_ID = /^review-(\d{4}-\d{2}-\d{2})(?:-(\d+)-(\d+))?$/;

/**
 * Tách mã màn ôn; mã cũ `review-<ngày>` của MVP là phần 1, không có số lượt. Không phải mã ôn thì `undefined`.
 */
export function parseReviewId(levelId: string | undefined): { day: DayKey; run?: number; part: number } | undefined {
  const match = REVIEW_ID.exec(levelId ?? '');
  if (!match) return undefined;
  if (match[3] === undefined) return { day: match[1]!, part: 1 };
  return { day: match[1]!, run: Number(match[2]), part: Number(match[3]) };
}

/** Màn chơi của phần thứ `index` (đếm từ 0) của lượt ôn. */
export function partLevel(plan: ReviewPlan, index: number): Level {
  const part = plan.parts[index]!;
  return { id: reviewLevelId(plan.day, plan.run, index + 1), game: part.game, items: [...part.itemIds] };
}

/** Đảo của các thẻ ôn (lượt ôn chơi một bộ từ, một giọng đọc): đảo có thẻ đầu tiên. */
export function reviewSubject(itemIds: readonly string[]): Subject | undefined {
  return subjects.find((s) => deckOf(s).items.some((i) => i.id === itemIds[0]));
}

/** Tổng số lượt ôn của hồ sơ, cộng qua mọi máy. */
export function reviewRuns<S extends object>(doc: ProgressDoc<S>): number {
  return Object.values(doc.byDevice).reduce((sum, c) => sum + c.review.runs, 0);
}

/** Số thẻ còn được ôn hôm nay: trần ngày trừ số thẻ mọi máy đã ôn hôm nay, không âm. */
export function dailyLeft<S extends object>(doc: ProgressDoc<S>, today: DayKey, ageGroup: AgeGroup): number {
  const done = Object.values(doc.byDevice).reduce((sum, c) => sum + (c.review.cards[today] ?? 0), 0);
  return Math.max(0, REVIEW_DAILY_CAP[ageGroup] - done);
}

/**
 * Thẻ đến hạn của đảo `subject`: quá hạn lâu nhất trước, rồi khoảng ngày ngắn hơn (learning-loop Yêu cầu 1.6), rồi id. Id không còn trong bộ từ (mục học bị xoá) bị
 * bỏ qua nhưng thẻ vẫn giữ trong gói (Yêu cầu 1.5).
 */
export function dueCards<S extends object>(doc: ProgressDoc<S>, subject: Subject, today: DayKey): string[] {
  const inDeck = new Set(deckOf(subject).items.map((i) => i.id));
  return Object.entries(doc.srs)
    .filter(([id, card]) => inDeck.has(id) && isDue(card, today))
    .sort(([a, x], [b, y]) => (x.due < y.due ? -1 : x.due > y.due ? 1 : x.ivl - y.ivl || (a < b ? -1 : a > b ? 1 : 0)))
    .map(([id]) => id);
}

/**
 * Trò của một phần: xoay trong các trò chơi được với số thẻ này ở đảo này, theo tổng số lượt ôn (SR-Q5). Chỉ xoay trong các
 * trò chơi được, để hai lượt liền nhau không bắt đầu bằng cùng trò khi có từ 2 trò chơi được (Yêu cầu 3.2, 3.3).
 */
function pickGame(list: readonly GameKind[], runs: number, count: number, subject: Subject): GameKind | undefined {
  const playable = list.filter((g) => count >= (MIN_ITEMS[g] ?? 1) && gameAllowed(g, subject));
  return playable[runs % playable.length];
}

export interface ReviewOptions {
  /** Thẻ đã chọn sẵn (task ôn của nhiệm vụ): dùng thay cho thẻ đến hạn, không tính trần ngày. */
  itemIds?: readonly string[];
  /** Ngày ghi vào mã màn; thiếu thì `today`. */
  day?: DayKey;
}

/**
 * Kế hoạch một lượt ôn (design §4.2): thẻ đến hạn của đảo, tối đa một phần (SR-Q3) và số còn lại của trần ngày; phần 1 trò
 * nhận ra; Chồi / Cây thêm phần 2 trò nhớ lại với cùng các thẻ (SR-Q4, SR-Q9). Tất định: hàm nhận `doc`, `today`.
 */
export function planReview<S extends object>(
  doc: ProgressDoc<S>,
  subject: Subject,
  today: DayKey,
  ageGroup: AgeGroup,
  opts: ReviewOptions = {},
): ReviewPlan {
  const run = reviewRuns(doc);
  const plan: ReviewPlan = { subject, day: opts.day ?? today, run, parts: [] };
  const inDeck = new Set(deckOf(subject).items.map((i) => i.id));
  const itemIds = opts.itemIds
    ? [...new Set(opts.itemIds)].filter((id) => inDeck.has(id))
    : dueCards(doc, subject, today).slice(0, Math.min(REVIEW_PART_SIZE[ageGroup], dailyLeft(doc, today, ageGroup)));
  if (itemIds.length === 0) return plan;
  // Nhận ra có Nghe Chọn, Hứng Sao chơi được với 1 thẻ; nhớ lại chơi được mọi số thẻ, nên luôn có trò.
  plan.parts.push({ game: pickGame(RECOGNIZE_GAMES, run, itemIds.length, subject)!, itemIds });
  if (!isLittle(ageGroup)) plan.parts.push({ game: pickGame(RECALL_GAMES, run, itemIds.length, subject)!, itemIds });
  return plan;
}
