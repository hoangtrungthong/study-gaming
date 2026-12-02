import type { DayKey } from './types.js';

const DAY_MS = 86_400_000;
const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/** Khoá ngày theo lịch giờ địa phương của máy, đổi ngày lúc 00:00 (CC-15). */
export function dayKey(date: Date): DayKey {
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Chuỗi có dạng `YYYY-MM-DD` và là một ngày có thật trên lịch. */
export function isDayKey(value: unknown): value is DayKey {
  if (typeof value !== 'string') return false;
  const match = DAY_KEY.exec(value);
  if (!match) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.toISOString().slice(0, 10) === value;
}

// Cộng trừ ngày trên lịch bằng UTC để giờ mùa hè (ngày 23 hoặc 25 giờ) không làm lệch một ngày.
const toUtc = (day: DayKey) => {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
};

/** Ngày cách `day` một số ngày `n` (âm là lùi lại). */
export function addDays(day: DayKey, n: number): DayKey {
  return new Date(toUtc(day) + n * DAY_MS).toISOString().slice(0, 10);
}

/** Số ngày từ `from` tới `to` (`to` − `from`); âm khi `to` đứng trước. */
export function diffDays(to: DayKey, from: DayKey): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}
