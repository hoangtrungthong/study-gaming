import { describe, expect, it } from 'vitest';
import { addDays } from './day';
import { MAX_TICKETS, computeStreak } from './streak';

/** `n` ngày liên tiếp bắt đầu từ `start`. */
const run = (start: string, n: number) => Array.from({ length: n }, (_, i) => addDays(start, i));

describe('computeStreak', () => {
  it('chưa học ngày nào: chuỗi 0, có 1 vé', () => {
    expect(computeStreak([], '2026-11-19')).toEqual({
      current: 0,
      best: 0,
      tickets: 1,
      coveredDays: [],
      playedToday: false,
    });
  });

  it('học liên tiếp tới hôm nay', () => {
    const s = computeStreak(run('2026-11-17', 3), '2026-11-19');
    expect(s).toMatchObject({ current: 3, best: 3, tickets: 1, coveredDays: [], playedToday: true });
  });

  it('hôm nay chưa chơi không làm đứt chuỗi', () => {
    const s = computeStreak(run('2026-11-16', 3), '2026-11-19');
    expect(s).toMatchObject({ current: 3, tickets: 1, coveredDays: [], playedToday: false });
  });

  it.each([
    // before: số ngày học liên tiếp trước khoảng trống (7 ngày thì đã có 2 vé).
    { gap: 1, before: 1, current: 2, tickets: 0, covered: 1 },
    { gap: 2, before: 1, current: 1, tickets: 1, covered: 0 },
    { gap: 1, before: 7, current: 8, tickets: 1, covered: 1 },
    { gap: 2, before: 7, current: 8, tickets: 0, covered: 2 },
    { gap: 3, before: 7, current: 1, tickets: 2, covered: 0 },
  ])(
    'trống $gap ngày sau $before ngày học: chuỗi $current, còn $tickets vé',
    ({ gap, before, current, tickets, covered }) => {
      const first = run('2026-10-01', before);
      const after = addDays(first.at(-1)!, gap + 1);
      const s = computeStreak([...first, after], after);
      expect(s.current).toBe(current);
      expect(s.tickets).toBe(tickets);
      expect(s.coveredDays).toHaveLength(covered);
    },
  );

  it('trống với 0 vé thì chuỗi về 0, học lại bắt đầu từ 1', () => {
    // Ngày 1, trống 1 (dùng vé), ngày 3, trống 1 (hết vé) → chuỗi về 0, ngày 5 là 1.
    const s = computeStreak(['2026-11-01', '2026-11-03', '2026-11-05'], '2026-11-05');
    expect(s).toMatchObject({ current: 1, best: 2, tickets: 0, coveredDays: ['2026-11-02'] });
  });

  it('vé bù liệt kê đúng những ngày bỏ lỡ', () => {
    const s = computeStreak([...run('2026-11-01', 7), '2026-11-10'], '2026-11-10');
    expect(s.coveredDays).toEqual(['2026-11-08', '2026-11-09']);
    expect(s.current).toBe(8);
  });

  it('nhận thêm vé ở ngày chuỗi thứ 7 và 14, giữ tối đa 2', () => {
    expect(computeStreak(run('2026-11-01', 6), '2026-11-06').tickets).toBe(1);
    expect(computeStreak(run('2026-11-01', 7), '2026-11-07').tickets).toBe(2);
    expect(computeStreak(run('2026-11-01', 14), '2026-11-14').tickets).toBe(MAX_TICKETS);
    expect(computeStreak(run('2026-11-01', 30), '2026-11-30').tickets).toBe(2);
  });

  it('dùng vé rồi đủ 7 ngày chuỗi thì nhận lại', () => {
    // 1 vé dùng cho ngày 2; ngày 1 + ngày 3..8 = 7 ngày chuỗi → +1 vé.
    const s = computeStreak(['2026-11-01', ...run('2026-11-03', 6)], '2026-11-08');
    expect(s).toMatchObject({ current: 7, tickets: 1 });
  });

  it('khoảng trống tới hôm qua cũng được vé bù hoặc làm đứt chuỗi', () => {
    expect(computeStreak(['2026-11-17'], '2026-11-19')).toMatchObject({
      current: 1,
      tickets: 0,
      coveredDays: ['2026-11-18'],
      playedToday: false,
    });
    expect(computeStreak(['2026-11-16'], '2026-11-19')).toMatchObject({ current: 0, best: 1, tickets: 1 });
  });

  it('giữ kỷ lục chuỗi dài nhất', () => {
    const s = computeStreak([...run('2026-10-01', 10), ...run('2026-10-20', 3)], '2026-10-22');
    expect(s).toMatchObject({ current: 3, best: 10 });
  });

  it('bỏ ngày trùng, ngày sai dạng, ngày sau hôm nay; không cần sắp xếp sẵn', () => {
    const s = computeStreak(['2026-11-19', '2026-11-18', '2026-11-18', 'hỏng', '2026-12-01'], '2026-11-19');
    expect(s).toMatchObject({ current: 2, best: 2, playedToday: true });
  });
});
