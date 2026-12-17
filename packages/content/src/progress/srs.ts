import { contentOverlay } from '../contentOverlay.js';
import { deckOf, subjects } from '../decks.js';
import { addDays, diffDays } from './day.js';
import type { DayKey, Iso, LevelRecordInput, SrsCard, SrsCardV4 } from './types.js';

/**
 * Hệ số dễ, phần trăm nguyên (learning-loop LL-Q2, design §2.1): thẻ mới 250, sàn 130, trần 300; sai −20, đúng khi đến hạn
 * +5.
 *
 * Luật lịch ôn là biến thể rút gọn của SM-2 (chỉ đúng / sai / Đèn Pin, không chấm 0–5, chỉ số nguyên). Ghi chú bản quyền
 * theo điều kiện dùng SM-2 của SuperMemo World (review-srs SR-Q1, learning-loop LL-Q1), cũng hiện ở màn Nguồn dữ liệu
 * (`SRS_CREDIT`): Algorithm SM-2, (C) Copyright SuperMemo World, 1991. https://www.supermemo.com https://www.supermemo.eu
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
/** Thang cố định cũ (SR-Q1: 1, 3, 7, 14 + bậc 30 "đã thuộc"), chỉ còn dùng để chuyển thẻ gói 2…4 (`fromV4`, design §3.3). */
export const LEGACY_INTERVALS = [1, 3, 7, 14, 30] as const;
const LEGACY_LAST_STEP = LEGACY_INTERVALS.length - 1;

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

/** Mã mục học của nội dung hiệu lực, tính lại khi cài / gỡ gói nội dung (đổi `contentOverlay`). */
let learnItemIds: { of: unknown; ids: Set<string> } | null = null;

/**
 * Id là một mục học (`LearnItem`) của nội dung hiện có, kể cả từ của gói nội dung đã cài (SR-Q6): id câu, chữ kana, mê cung
 * không có thẻ ôn.
 */
export function isLearnItemId(id: string): boolean {
  const of = contentOverlay();
  if (learnItemIds?.of !== of)
    learnItemIds = { of, ids: new Set(subjects.flatMap((s) => deckOf(s).items.map((i) => i.id))) };
  return learnItemIds.ids.has(id);
}

/** Thẻ đến hạn: ngày đến hạn ≤ hôm nay (so chuỗi `YYYY-MM-DD`). */
export function isDue(card: Pick<SrsCard, 'due'>, today: DayKey): boolean {
  return card.due <= today;
}

/**
 * Trạng thái mới của một thẻ sau một lượt (learning-loop design §2.1, LL-Q1…LL-Q3). Thẻ chưa có là lần gặp đầu.
 * `undefined` = không đổi (đúng khi chưa đến hạn: chơi lại một màn nhiều lần không làm từ "thuộc" giả).
 *
 * - Sai: `ivl` 1, `ease` −20 (sàn 130), đến hạn ngày mai, thêm một lần quên.
 * - Đèn Pin: giữ `ivl`, `ease`; đến hạn ngày mai.
 * - Đúng khi đến hạn: `late = min(số ngày trễ, ivl)`, `base = ivl + floor(late / 2)`,
 *   `ivl' = min(60, max(ivl + 1, floor(base × ease / 100)))`, `ease' = min(300, ease + 5)`.
 *
 * Chỉ phép tính số nguyên nhỏ (`base × ease` ≤ 120 × 300) và `Math.floor` của phép chia hai số nguyên: kết quả giống hệt nhau
 * trên V8 (Android, Node máy chủ) và JavaScriptCore (iOS), nên hai máy ghi cùng một thẻ. Không rải ngày (LL-Q3).
 */
export function applyOutcome(card: SrsCard | undefined, outcome: Outcome, ctx: SrsContext): SrsCard | undefined {
  const stamp = { updatedAt: ctx.at, updatedBy: ctx.deviceId };
  const tomorrow = addDays(ctx.today, 1);
  if (!card) return { due: tomorrow, ivl: 1, ease: EASE_START, lapses: 0, ...stamp };
  // Giữ loại thẻ (kể cả loại của bản sau) để lần gộp không làm mất nó
  const keep = card.kind === undefined ? {} : { kind: card.kind };
  const { ivl, ease, lapses } = card;
  if (outcome === 'wrong') {
    return {
      due: tomorrow,
      ivl: 1,
      ease: Math.max(EASE_MIN, ease - EASE_WRONG),
      lapses: lapses + 1,
      ...keep,
      ...stamp,
    };
  }
  if (outcome === 'hinted') return { due: tomorrow, ivl, ease, lapses, ...keep, ...stamp };
  if (!isDue(card, ctx.today)) return undefined;
  // Trễ tính tối đa bằng `ivl`: đồng hồ máy bị chỉnh tới xa không đẩy thẻ ra trần ngay
  const late = Math.min(diffDays(ctx.today, card.due), ivl);
  const base = ivl + Math.floor(late / 2);
  const next = Math.min(IVL_MAX, Math.max(ivl + 1, Math.floor((base * ease) / 100)));
  const nextEase = Math.min(EASE_MAX, ease + EASE_RIGHT);
  return { due: addDays(ctx.today, next), ivl: next, ease: nextEase, lapses, ...keep, ...stamp };
}

/** Một kết quả cho mỗi id của lượt (Yêu cầu 2.3): sai bất kỳ lần nào thắng Đèn Pin, Đèn Pin thắng đúng. */
export function outcomesOf(input: LevelRecordInput): Map<string, Outcome> {
  const out = new Map<string, Outcome>();
  for (const id of input.firstTry) out.set(id, 'correct');
  for (const id of input.hinted ?? []) out.set(id, 'hinted');
  for (const id of input.wrong) out.set(id, 'wrong');
  return out;
}
