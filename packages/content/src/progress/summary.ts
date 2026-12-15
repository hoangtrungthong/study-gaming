import { totalCounters, wrongRate } from './counters.js';
import { MASTERED_IVL, isLearnItemId } from './srs.js';
import type { DayKey, ProgressDoc } from './types.js';

/** Số từ hay sai nhất tối đa trong số liệu cho phụ huynh. */
export const HARDEST_MAX = 10;

export interface SrsSummary {
  /** Thẻ có khoảng ngày dưới `MASTERED_IVL`. */
  learning: number;
  /** Thẻ có khoảng ngày từ `MASTERED_IVL` (30 ngày) trở lên ("đã thuộc", LL-Q2). */
  mastered: number;
  /** Đến hạn đúng hôm nay. */
  dueToday: number;
  /** Đến hạn trước hôm nay. */
  overdue: number;
  /** Tối đa 10 id: số lần quên giảm dần, rồi tỉ lệ sai giảm dần, rồi id. Chỉ từ đã từng quên hoặc sai. */
  hardest: string[];
}

/**
 * Số liệu lịch ôn cho Góc phụ huynh (SR-Q11, design §4.6). Hàm thuần, không gửi đi đâu. Chỉ tính mục học còn trong nội dung
 * (thẻ của mục đã xoá vẫn giữ trong gói nhưng không hiện).
 */
export function srsSummary<S extends object>(doc: ProgressDoc<S>, today: DayKey): SrsSummary {
  const counters = totalCounters(doc.byDevice);
  const cards = Object.entries(doc.srs).filter(([id]) => isLearnItemId(id));
  const rate = (id: string) => {
    const c = counters.get(id);
    return c ? wrongRate(c) : 0;
  };
  const hardest = cards
    .filter(([id, card]) => card.lapses > 0 || rate(id) > 0)
    .sort(([a, x], [b, y]) => y.lapses - x.lapses || rate(b) - rate(a) || (a < b ? -1 : a > b ? 1 : 0))
    .slice(0, HARDEST_MAX)
    .map(([id]) => id);
  return {
    learning: cards.filter(([, c]) => c.ivl < MASTERED_IVL).length,
    mastered: cards.filter(([, c]) => c.ivl >= MASTERED_IVL).length,
    dueToday: cards.filter(([, c]) => c.due === today).length,
    overdue: cards.filter(([, c]) => c.due < today).length,
    hardest,
  };
}
