import { describe, expect, it } from 'vitest';
import { emptyProgress } from './migrate';
import { emptyCounters } from './record';
import { HARDEST_MAX, srsSummary } from './summary';
import type { ProgressDoc, SrsCard } from './types';

const today = '2026-12-01';
const card = (ivl: number, due: string, lapses = 0): SrsCard => ({
  due,
  ivl,
  ease: 250,
  lapses,
  updatedAt: 'x',
  updatedBy: 'a',
});
const base = (): ProgressDoc =>
  emptyProgress({
    profileId: 'p1',
    deviceId: 'a',
    now: new Date(2026, 10, 1),
    ageGroup: 'choi',
    avatar: 'fox',
    settings: {},
  });

describe('srsSummary', () => {
  it('đếm đang học, đã thuộc, đến hạn hôm nay, quá hạn; bỏ thẻ của mục đã xoá', () => {
    const doc: ProgressDoc = {
      ...base(),
      srs: {
        'en-apple': card(30, '2026-12-20'),
        'en-cat': card(1, today),
        'en-dog': card(7, '2026-11-28'),
        'en-fish': card(60, today),
        'en-da-xoa': card(1, '2026-11-01', 9),
      },
    };
    expect(srsSummary(doc, today)).toEqual({ learning: 2, mastered: 2, dueToday: 2, overdue: 1, hardest: [] });
  });

  it('"đã thuộc" khi khoảng ≥ 30 ngày (LL-Q2): 29 đang học, 30 và 60 đã thuộc', () => {
    const doc: ProgressDoc = {
      ...base(),
      srs: { 'en-apple': card(29, today), 'en-cat': card(30, today), 'en-dog': card(60, today) },
    };
    expect(srsSummary(doc, today)).toMatchObject({ learning: 1, mastered: 2 });
  });

  it('từ hay sai: số lần quên giảm, rồi tỉ lệ sai cộng qua máy, rồi id; chỉ từ đã quên hoặc sai', () => {
    const counter = (seen: number, wrong: number) => ({ seen, wrong, lastDay: today });
    const doc: ProgressDoc = {
      ...base(),
      srs: {
        'en-apple': card(0, today, 1),
        'en-cat': card(0, today, 3),
        'en-dog': card(1, today, 1),
        'en-fish': card(1, today, 0),
        'en-bird': card(1, today, 0),
        'en-red': card(1, today, 1),
      },
      byDevice: {
        a: { ...emptyCounters(), items: { 'en-dog': counter(2, 1), 'en-fish': counter(4, 1) } },
        b: { ...emptyCounters(), items: { 'en-dog': counter(2, 1), 'en-bird': counter(3, 0) } },
      },
    };
    expect(srsSummary(doc, today).hardest).toEqual(['en-cat', 'en-dog', 'en-apple', 'en-red', 'en-fish']);
  });

  it('tối đa 10 từ', () => {
    const ids = ['en-apple', 'en-cat', 'en-dog', 'en-fish', 'en-bird', 'en-red', 'en-blue', 'en-green', 'en-sun'];
    const all = [...ids, 'en-book', 'en-water'];
    const doc: ProgressDoc = { ...base(), srs: Object.fromEntries(all.map((id, i) => [id, card(0, today, i + 1)])) };
    expect(HARDEST_MAX).toBe(10);
    expect(srsSummary(doc, today).hardest).toEqual([...all].reverse().slice(0, 10));
  });
});
