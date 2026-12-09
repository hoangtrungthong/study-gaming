import { addDays, diffDays } from './day.js';
import type { DayKey } from './types.js';

/** Vé nghỉ của hồ sơ mới (CC-17). */
export const START_TICKETS = 1;
/** Số vé giữ tối đa. */
export const MAX_TICKETS = 2;
/** Cứ đủ bấy nhiêu ngày chuỗi thì được thêm 1 vé. */
export const TICKET_EVERY_DAYS = 7;

export interface StreakState {
  /** Số ngày học liên tiếp hiện tại (ngày được vé bù không cộng). */
  current: number;
  /** Kỷ lục chuỗi dài nhất. */
  best: number;
  /** Vé nghỉ đang có. */
  tickets: number;
  /** Các ngày bỏ lỡ đã được vé bù, tăng dần. */
  coveredDays: DayKey[];
  playedToday: boolean;
}

/**
 * Chuỗi ngày, kỷ lục và vé nghỉ tính lại từ danh sách ngày học (design §4.2, CC-14, CC-17): vé tự bù các ngày bỏ lỡ khi
 * đủ vé cho cả khoảng trống, không đủ thì chuỗi về 0 và vé còn lại giữ nguyên. Hôm nay chưa chơi không làm đứt chuỗi.
 * Ngày sau `today` (đồng hồ máy từng bị chỉnh tới) bị bỏ qua.
 */
export function computeStreak(activeDays: readonly DayKey[], today: DayKey): StreakState {
  const days = [...new Set(activeDays)].filter((day) => diffDays(today, day) >= 0).sort();
  let tickets = START_TICKETS;
  let current = 0;
  let best = 0;
  const coveredDays: DayKey[] = [];

  const bridge = (from: DayKey, to: DayKey) => {
    const gap = diffDays(to, from) - 1;
    if (gap <= 0) return;
    if (gap > tickets) {
      current = 0;
      return;
    }
    tickets -= gap;
    for (let i = 1; i <= gap; i++) coveredDays.push(addDays(from, i));
  };

  let previous: DayKey | undefined;
  for (const day of days) {
    if (previous) bridge(previous, day);
    current += 1;
    best = Math.max(best, current);
    if (current % TICKET_EVERY_DAYS === 0) tickets = Math.min(MAX_TICKETS, tickets + 1);
    previous = day;
  }
  if (previous) bridge(previous, today);

  return { current, best, tickets, coveredDays, playedToday: previous === today };
}
