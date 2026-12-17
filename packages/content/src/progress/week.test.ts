import { afterEach, describe, expect, it } from 'vitest';
import { addDays } from './day';
import { isWeekClaimKey, weekDays, weekStart } from './week';

const originalTz = process.env.TZ;
afterEach(() => {
  if (originalTz === undefined) delete process.env.TZ;
  else process.env.TZ = originalTz;
});

describe('weekStart (LL-Q13)', () => {
  it('mọi thứ trong tuần ra thứ Hai của tuần đó', () => {
    // 2026-12-14 là thứ Hai
    for (let i = 0; i < 7; i++) expect(weekStart(addDays('2026-12-14', i))).toBe('2026-12-14');
    expect(weekStart('2026-12-21')).toBe('2026-12-21');
    expect(weekStart('2026-12-13')).toBe('2026-12-07');
  });

  it('tuần qua năm 2026 → 2027 là một tuần bình thường', () => {
    expect(weekStart('2026-12-28')).toBe('2026-12-28');
    expect(weekStart('2027-01-01')).toBe('2026-12-28');
    expect(weekStart('2027-01-03')).toBe('2026-12-28');
    expect(weekStart('2027-01-04')).toBe('2027-01-04');
  });

  it('năm nhuận: 29/2 và tuần qua tháng 3', () => {
    // 2028-02-28 là thứ Hai
    expect(weekStart('2028-02-29')).toBe('2028-02-28');
    expect(weekStart('2028-03-05')).toBe('2028-02-28');
    expect(weekStart('2028-03-06')).toBe('2028-03-06');
  });

  it('giờ mùa hè không làm lệch ngày (TZ America/New_York)', () => {
    process.env.TZ = 'America/New_York';
    // TZ thật sự có hiệu lực: 07:30Z ngày nhảy giờ là 03:30 EDT (không thì test này không kiểm gì)
    expect(new Date('2026-03-08T07:30:00Z').getHours()).toBe(3);
    // 2026-03-08 (Chủ nhật, ngày 23 giờ) và 2026-11-01 (Chủ nhật, ngày 25 giờ)
    expect(weekStart('2026-03-08')).toBe('2026-03-02');
    expect(weekStart('2026-03-09')).toBe('2026-03-09');
    expect(weekStart('2026-11-01')).toBe('2026-10-26');
    expect(weekDays('2026-10-26')[6]).toBe('2026-11-01');
    process.env.TZ = 'Pacific/Kiritimati';
    expect(weekStart('2026-12-16')).toBe('2026-12-14');
  });
});

describe('weekDays', () => {
  it('7 ngày thứ Hai → Chủ nhật, qua tháng và qua năm', () => {
    expect(weekDays('2026-12-28')).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ]);
    expect(weekDays('2028-02-28')[1]).toBe('2028-02-29');
  });

  it('isWeekClaimKey: chỉ khoá `week:` (khoá ngày, khoá lạ không phải)', () => {
    expect(isWeekClaimKey('week:2026-12-14')).toBe(true);
    expect(isWeekClaimKey('day:2026-12-14')).toBe(false);
    expect(isWeekClaimKey('weekly:2026-12-14')).toBe(false);
  });
});
