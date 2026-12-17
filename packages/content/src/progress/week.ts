import { addDays } from './day.js';
import type { DayKey } from './types.js';

/**
 * Thứ Hai của tuần chứa `day` (learning-loop LL-Q13, design §6.1): lùi `(thứ + 6) % 7` ngày. Thứ tính bằng UTC của `DayKey`
 * (như `addDays`) nên không lệch vì múi giờ hay giờ mùa hè; tuần qua năm là một tuần bình thường, không có "tuần 53".
 */
export function weekStart(day: DayKey): DayKey {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
}

/** Tiền tố khoá rương tuần trong `claims` (design §3.1): `week:<thứ Hai>`, xem `weekClaimKey` (`rewards.ts`). */
export const WEEK_CLAIM_PREFIX = 'week:';

/** Khoá `claims` là khoá rương tuần (đồ của tuần chỉ nằm ở rương tuần, learning-loop việc 9.2). */
export const isWeekClaimKey = (key: string): boolean => key.startsWith(WEEK_CLAIM_PREFIX);

/** 7 ngày của tuần bắt đầu từ `monday`, thứ Hai → Chủ nhật. */
export function weekDays(monday: DayKey): DayKey[] {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}
