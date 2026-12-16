import { describe, expect, it } from 'vitest';
import { weekBoard, weekBoardNumbers, type WeekBoardDoc } from './weekBoard';

/** Gói chỉ có điểm ngày của một máy. */
const doc = (profileId: string, xp: Record<string, number>): WeekBoardDoc => ({
  profileId,
  byDevice: { 'dev-a': { xp } as WeekBoardDoc['byDevice'][string] },
});

// 2026-12-15 là thứ Ba: tuần này từ 2026-12-14, tuần trước từ 2026-12-07
const TODAY = '2026-12-15';

describe('Bảng tuần (engagement Yêu cầu 5)', () => {
  it('mỗi gói một dòng theo đúng thứ tự (không xếp hạng); thanh so với dòng cao nhất; chỉ hồ sơ đang chơi có tuần trước', () => {
    const rows = weekBoard(
      [
        doc('a', { '2026-12-14': 10, '2026-12-20': 10, '2026-12-13': 99 }),
        doc('b', { '2026-12-15': 40, '2026-12-21': 50 }),
        doc('c', {}),
      ],
      TODAY,
      'a',
    );
    expect(rows).toEqual([
      { profileId: 'a', week: 20, lastWeek: 99, share: 0.5 },
      { profileId: 'b', week: 40, lastWeek: null, share: 1 },
      { profileId: 'c', week: 0, lastWeek: null, share: 0 },
    ]);
  });

  it('cả bảng 0 điểm thì mọi thanh 0; không có hồ sơ đang chơi thì không dòng nào có tuần trước; bảng rỗng', () => {
    expect(weekBoard([doc('a', {}), doc('b', {})], TODAY, null)).toEqual([
      { profileId: 'a', week: 0, lastWeek: null, share: 0 },
      { profileId: 'b', week: 0, lastWeek: null, share: 0 },
    ]);
    expect(weekBoard([], TODAY, 'a')).toEqual([]);
  });

  it('Hạt chỉ thấy thanh, nhóm khác thấy số', () => {
    expect((['hat', 'mam', 'choi', 'cay'] as const).map(weekBoardNumbers)).toEqual([false, true, true, true]);
  });
});
