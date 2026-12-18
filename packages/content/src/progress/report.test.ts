import { describe, expect, it } from 'vitest';
import { alphabet } from '../alphabet';
import type { AgeGroup, AlphabetFile } from '../types';
import { emptyProgress } from './migrate';
import { emptyCounters } from './record';
import { REPORT_WEEK_DAYS, parentReport } from './report';
import { computeStreak } from './streak';
import { srsSummary } from './summary';
import type { LevelProgress, ProgressDoc } from './types';

const today = '2026-12-01';
const reviewed: AlphabetFile = { ...alphabet, status: 'reviewed' };
const base = (ageGroup: AgeGroup = 'choi'): ProgressDoc =>
  emptyProgress({
    profileId: 'p1',
    deviceId: 'a',
    now: new Date(2026, 10, 1),
    ageGroup,
    avatar: 'fox',
    settings: {},
  });
const stars = (bestStars: LevelProgress['bestStars']): LevelProgress => ({ bestStars, firstDoneAt: 'x' });
const done = (doc: ProgressDoc, ids: readonly string[]): ProgressDoc => ({
  ...doc,
  levels: { ...doc.levels, ...Object.fromEntries(ids.map((id) => [id, stars(2)])) },
});

describe('parentReport (design §8.2)', () => {
  it('phút 7 ngày (cũ tới mới) và 30 ngày cộng mọi máy; ngày học trong 30 ngày; chuỗi và lịch ôn như hàm gốc', () => {
    const doc: ProgressDoc = {
      ...base(),
      activeDays: ['2026-11-01', '2026-11-02', '2026-11-30', today, '2026-12-05'],
      srs: { 'en-cat': { due: today, ivl: 1, ease: 230, lapses: 1, updatedAt: 'x', updatedBy: 'a' } },
      byDevice: {
        a: {
          ...emptyCounters(),
          minutes: {
            '2026-11-01': 9, // ngày thứ 31: ngoài báo cáo
            '2026-11-02': 1,
            '2026-11-24': 7, // ngoài 7 ngày, trong 30 ngày
            '2026-11-25': 4,
            '2026-11-30': 3,
            [today]: 5,
          },
        },
        b: { ...emptyCounters(), minutes: { [today]: 2 } },
      },
    };
    const report = parentReport(doc, today);
    expect(REPORT_WEEK_DAYS).toBe(7);
    expect(report.minutes7).toEqual([4, 0, 0, 0, 0, 3, 7]);
    expect(report.minutes30).toBe(1 + 7 + 4 + 3 + 5 + 2);
    expect(report.activeDays).toBe(3);
    expect(report.streak).toEqual(computeStreak(doc.activeDays, today));
    expect(report.streak.current).toBe(2);
    expect(report.srs).toEqual(srsSummary(doc, today));
    expect(report.srs.hardest).toEqual(['en-cat']);
  });

  it('hồ sơ mới: mọi số là 0, không có kỷ lục gõ, không có phần chữ cái', () => {
    const report = parentReport(base(), today);
    expect(report).toEqual({
      minutes7: [0, 0, 0, 0, 0, 0, 0],
      minutes30: 0,
      activeDays: 0,
      streak: computeStreak([], today),
      srs: { learning: 0, mastered: 0, dueToday: 0, overdue: 0, hardest: [] },
      starsByIsland: { en: 0, ja: 0, it: 0, chess: 0, xiangqi: 0 },
      typingDone: 0,
    });
  });

  it('sao mỗi đảo theo tiền tố mã màn (kể cả màn chữ cái, màn cờ); bài Luyện gõ đã xong; kỷ lục gõ', () => {
    const doc: ProgressDoc = {
      ...base('cay'),
      levels: {
        'en-r1-l1': stars(3),
        'en-r1-abc1': stars(2),
        'ja-r1-l1': stars(1),
        'it-r2-l3': stars(3),
        'chess-r1-l1': stars(2),
        'chess-r1-l2': stars(1),
        'xiangqi-hat-l1': stars(3),
        'typing-l1': stars(2),
        'typing-l17': stars(1),
        'typing-l99': stars(3), // mã lạ: không phải bài
      },
      typingBest: { wpm: 24, accuracy: 0.9, at: 'x' },
    };
    const report = parentReport(doc, today);
    // Báo cáo phụ huynh có 5 đảo (spec `chess` CH-Q26), theo thứ tự `ISLANDS`
    expect(report.starsByIsland).toEqual({ en: 5, ja: 1, it: 3, chess: 3, xiangqi: 3 });
    expect(Object.keys(report.starsByIsland)).toEqual(['en', 'ja', 'it', 'chess', 'xiangqi']);
    expect(report.typingDone).toBe(2);
    expect(report.typingBest).toEqual({ wpm: 24, accuracy: 0.9, at: 'x' });
    expect(report.letters).toBeUndefined();
  });

  it('Hạt: số chữ đã học (không trùng); xong hết màn chữ cái thì gợi ý chuyển sang Mầm', () => {
    const some = done(base('hat'), ['en-r1-abc1', 'en-r1-abc4', 'en-r1-abc40']);
    expect(parentReport(some, today, reviewed).letters).toEqual({ learned: 4, suggestMam: false });
    const all = done(
      base('hat'),
      reviewed.levels.map((l) => l.id),
    );
    expect(parentReport(all, today, reviewed).letters).toEqual({ learned: 26, suggestMam: true });
    // File chữ cái chưa duyệt (bé không thấy): vẫn đếm chữ, không gợi ý
    expect(parentReport(all, today, { ...reviewed, status: 'draft' }).letters).toEqual({
      learned: 26,
      suggestMam: false,
    });
    expect(parentReport(base('hat'), today).letters).toEqual({ learned: 0, suggestMam: false });
  });
});
