import { afterEach, describe, expect, it } from 'vitest';
import { addDays, dayKey, diffDays, isDayKey } from './day';

const originalTz = process.env.TZ;
afterEach(() => {
  if (originalTz === undefined) delete process.env.TZ;
  else process.env.TZ = originalTz;
});

describe('dayKey', () => {
  it('lấy ngày theo giờ máy, đổi ngày lúc 00:00', () => {
    expect(dayKey(new Date(2026, 10, 18, 23, 59, 59))).toBe('2026-11-18');
    expect(dayKey(new Date(2026, 10, 19, 0, 0, 0))).toBe('2026-11-19');
  });

  it('theo múi giờ của máy, không theo UTC', () => {
    process.env.TZ = 'Asia/Ho_Chi_Minh';
    // 18:30 UTC là 01:30 sáng hôm sau ở Việt Nam.
    expect(dayKey(new Date('2026-11-18T18:30:00Z'))).toBe('2026-11-19');
    process.env.TZ = 'America/New_York';
    expect(dayKey(new Date('2026-11-18T18:30:00Z'))).toBe('2026-11-18');
  });

  it('ngày đổi giờ mùa hè vẫn ra đúng ngày', () => {
    process.env.TZ = 'America/New_York';
    // 2026-03-08 02:00 nhảy lên 03:00 (ngày 23 giờ); 2026-11-01 lùi giờ (ngày 25 giờ).
    expect(dayKey(new Date('2026-03-08T05:30:00Z'))).toBe('2026-03-08');
    expect(dayKey(new Date('2026-03-09T03:59:00Z'))).toBe('2026-03-08');
    expect(dayKey(new Date('2026-11-02T04:59:00Z'))).toBe('2026-11-01');
    expect(addDays('2026-03-07', 1)).toBe('2026-03-08');
    expect(addDays('2026-03-08', 1)).toBe('2026-03-09');
    expect(diffDays('2026-11-02', '2026-10-31')).toBe(2);
  });

  it('thêm số 0 cho tháng và ngày một chữ số', () => {
    expect(dayKey(new Date(2026, 0, 5, 12))).toBe('2026-01-05');
  });
});

describe('addDays', () => {
  it('qua cuối tháng, cuối năm và lùi lại', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDays('2026-11-18', 0)).toBe('2026-11-18');
  });

  it('năm nhuận có 29/2', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDays('2028-02-29', 365)).toBe('2029-02-28');
  });
});

describe('diffDays', () => {
  it('đếm số ngày trên lịch, âm khi ngày đích đứng trước', () => {
    expect(diffDays('2026-11-19', '2026-11-18')).toBe(1);
    expect(diffDays('2026-11-18', '2026-11-19')).toBe(-1);
    expect(diffDays('2026-03-01', '2026-02-28')).toBe(1);
    expect(diffDays('2028-03-01', '2028-02-28')).toBe(2);
    expect(diffDays('2027-01-01', '2026-01-01')).toBe(365);
  });
});

describe('isDayKey', () => {
  it('nhận ngày có thật dạng YYYY-MM-DD', () => {
    expect(isDayKey('2026-11-18')).toBe(true);
    expect(isDayKey('2028-02-29')).toBe(true);
  });

  it('từ chối sai dạng, ngày không có thật và không phải chuỗi', () => {
    expect(isDayKey('2026-2-1')).toBe(false);
    expect(isDayKey('2026-02-30')).toBe(false);
    expect(isDayKey('2026-13-01')).toBe(false);
    expect(isDayKey('2026-11-18T00:00')).toBe(false);
    expect(isDayKey(20261118)).toBe(false);
    expect(isDayKey(undefined)).toBe(false);
  });
});
