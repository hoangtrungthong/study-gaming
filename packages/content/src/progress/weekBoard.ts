import type { AgeGroup } from '../types.js';
import { addDays } from './day.js';
import type { DayKey } from './types.js';
import { mondayOf, weekXp } from './xp.js';

/** Phần gói tiến độ Bảng tuần cần: mã hồ sơ và những gì `weekXp` đọc. */
export type WeekBoardDoc = Parameters<typeof weekXp>[0] & { profileId: string };

/** Một dòng của Bảng tuần (engagement design §7). */
export interface WeekBoardRow {
  profileId: string;
  /** Hạt Sáng tuần này (từ thứ Hai của `today`). */
  week: number;
  /** Hạt Sáng tuần trước: chỉ dòng của hồ sơ đang chơi, dòng khác `null`. */
  lastWeek: number | null;
  /** Độ dài thanh 0…1 so với dòng nhiều Hạt Sáng nhất tuần này; cả bảng 0 điểm thì mọi thanh 0. */
  share: number;
}

/**
 * Bảng tuần gia đình + chính mình (engagement Yêu cầu 5, design §7): mỗi gói trên máy một dòng, giữ thứ tự `docs` (thứ tự
 * màn chọn hồ sơ). Không xếp hạng, không lên / xuống hạng: không sắp theo điểm.
 */
export function weekBoard(docs: readonly WeekBoardDoc[], today: DayKey, activeId: string | null): WeekBoardRow[] {
  const monday = mondayOf(today);
  const weeks = docs.map((doc) => weekXp(doc, monday));
  const max = Math.max(0, ...weeks);
  return docs.map((doc, i) => ({
    profileId: doc.profileId,
    week: weeks[i]!,
    lastWeek: doc.profileId === activeId ? weekXp(doc, addDays(monday, -7)) : null,
    share: max > 0 ? weeks[i]! / max : 0,
  }));
}

/** Bảng tuần hiện số theo nhóm tuổi (chốt 2026-12-15): Hạt chỉ thấy thanh, Mầm / Chồi / Cây thấy số. */
export function weekBoardNumbers(age: AgeGroup): boolean {
  return age !== 'hat';
}
