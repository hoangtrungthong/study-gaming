import { describe, expect, it } from 'vitest';
import { emptyProgress } from './migrate';
import { mergeProgress } from './merge';
import { emptyCounters, recordLevel, type RecordContext } from './record';
import { XP_DAY_MAX, XP_TOTAL_MAX, type Mission, type ProgressDoc } from './types';
import { DEFAULT_DAILY_GOAL, XP, addXp, dayXp, goalOf, goalView, mondayOf, totalXp, weekXp, xpForRun } from './xp';
import { claimRewards, missionComplete } from './rewards';

const base = (): ProgressDoc =>
  emptyProgress({
    profileId: 'p1',
    deviceId: 'dev-a',
    now: new Date(2026, 11, 1, 9),
    ageGroup: 'choi',
    avatar: 'fox',
    settings: { rate: 1 },
  });
const at = (day: number, hour = 10): Date => new Date(2026, 11, day, hour);
const ctx = (now: Date, deviceId = 'dev-a'): RecordContext => ({ deviceId, now, ageGroup: 'choi' });
const play = (levelId: string | undefined, stars = 2) => ({
  ...(levelId === undefined ? {} : { levelId }),
  stars,
  firstTry: [],
  wrong: [],
});
const mission = (ids: string[], done: string[] = []): Mission => ({
  createdAt: '2026-12-01T00:00:00.000Z',
  tasks: ids.map((levelId) => ({ id: `level:${levelId}`, kind: 'level' as const, levelId })),
  done,
});

describe('xpForRun (EN-Q2)', () => {
  it('màn thật: 10 + 2 × sao lần đầu, chơi lại được nửa (làm tròn xuống); sao lạ kẹp 1…3', () => {
    expect(xpForRun(play('en-r1-l1', 3), true)).toBe(16);
    expect(xpForRun(play('en-r1-l1', 1), true)).toBe(12);
    expect(xpForRun(play('en-r1-l1', 3), false)).toBe(8);
    expect(xpForRun(play('en-r1-l1', 2), false)).toBe(7);
    expect(xpForRun(play('en-r1-l1', 9), true)).toBe(16);
    expect(xpForRun(play('en-r1-l1', Number.NaN), true)).toBe(12);
  });

  it('ôn chỉ phần 1 lần đầu; Luyện gõ, tốc độ 5; Chơi tự do 2; Thử thách tuần 15 lần đầu; không mã thì 0', () => {
    expect(xpForRun(play('review-2026-12-01-0-1'), true)).toBe(XP.review);
    expect(xpForRun(play('review-2026-12-01-0-1'), false)).toBe(0);
    expect(xpForRun(play('review-2026-12-01-0-2'), true)).toBe(0);
    expect(xpForRun(play('review-2026-12-01'), true)).toBe(XP.review);
    expect(xpForRun(play('typing-l3', 3), true)).toBe(XP.typing);
    expect(xpForRun(play('typing-speed'), false)).toBe(XP.typing);
    expect(xpForRun(play('en-match-free'), false)).toBe(XP.free);
    expect(xpForRun(play('theme-2026-11-30'), true)).toBe(XP.theme);
    expect(xpForRun(play('theme-2026-11-30'), false)).toBe(0);
    expect(xpForRun(play(undefined), true)).toBe(0);
  });
});

describe('nhiệm vụ', () => {
  it('missionComplete: mọi việc có trong done; nhiệm vụ rỗng / thiếu thì chưa xong', () => {
    expect(missionComplete(mission(['en-r1-l1', 'en-r1-l2'], ['level:en-r1-l1', 'level:en-r1-l2']))).toBe(true);
    expect(missionComplete(mission(['en-r1-l1', 'en-r1-l2'], ['level:en-r1-l1']))).toBe(false);
    // Việc có màn đã gỡ khỏi nội dung tính là xong (learning-loop §4.4): thưởng nhiệm vụ không bị khoá mãi
    expect(missionComplete(mission(['en-r1-l1', 'x-old'], ['level:en-r1-l1']))).toBe(true);
    expect(missionComplete(mission([], []))).toBe(false);
    expect(missionComplete(undefined)).toBe(false);
  });
});

describe('addXp, dayXp, weekXp, totalXp', () => {
  it('cộng vào ngày và tổng của máy; số ≤ 0 không đổi gì', () => {
    const c = addXp(emptyCounters(), '2026-12-01', 12);
    expect(c.xp).toEqual({ '2026-12-01': 12 });
    expect(c.xpTotal).toBe(12);
    const c2 = addXp(c, '2026-12-01', 5);
    expect(c2.xp).toEqual({ '2026-12-01': 17 });
    expect(c2.xpTotal).toBe(17);
    expect(addXp(c2, '2026-12-01', 0)).toBe(c2);
    expect(addXp(c2, '2026-12-01', -3)).toBe(c2);
  });

  it('chặn ở trần ngày / trần tổng để lúc đọc lại ngày đó không bị bỏ', () => {
    const c = addXp(
      { ...emptyCounters(), xp: { '2026-12-01': XP_DAY_MAX - 5 }, xpTotal: XP_TOTAL_MAX - 5 },
      '2026-12-01',
      16,
    );
    expect(c.xp).toEqual({ '2026-12-01': XP_DAY_MAX });
    expect(c.xpTotal).toBe(XP_TOTAL_MAX);
  });

  it('cộng mọi máy theo ngày, theo tuần từ thứ Hai, tổng', () => {
    const doc = {
      byDevice: {
        a: { ...emptyCounters(), xp: { '2026-11-30': 10, '2026-12-06': 5, '2026-12-07': 99 }, xpTotal: 200 },
        b: { ...emptyCounters(), xp: { '2026-11-30': 4 } },
        c: emptyCounters(),
      },
    };
    expect(dayXp(doc, '2026-11-30')).toBe(14);
    expect(dayXp(doc, '2026-12-01')).toBe(0);
    expect(weekXp(doc, '2026-11-30')).toBe(19);
    expect(totalXp(doc)).toBe(200);
    // Nhiệm vụ của ngày xong hết: thêm thưởng một lần vào ngày đó (và tuần), không vào tổng các lượt chơi
    const withMission = {
      ...doc,
      missions: { '2026-11-30': mission(['en-r1-l1'], ['level:en-r1-l1']), '2026-12-01': mission(['en-r1-l2']) },
    };
    expect(dayXp(withMission, '2026-11-30')).toBe(14 + XP.mission);
    expect(dayXp(withMission, '2026-12-01')).toBe(0);
    expect(weekXp(withMission, '2026-11-30')).toBe(19 + XP.mission);
    expect(totalXp(withMission)).toBe(200);
  });

  it('mondayOf: thứ Hai của tuần, kể cả ngày trước mốc', () => {
    expect(mondayOf('2026-11-30')).toBe('2026-11-30');
    expect(mondayOf('2026-12-06')).toBe('2026-11-30');
    expect(mondayOf('2026-12-03')).toBe('2026-11-30');
    expect(mondayOf('2025-12-31')).toBe('2025-12-29');
  });
});

describe('mục tiêu ngày (EN-Q4, EN-Q5)', () => {
  it('goalOf: chỉ nhận 20 / 40 / 60 / 100, khác thì 40', () => {
    expect(goalOf({ dailyGoal: 60 })).toBe(60);
    expect(goalOf({ dailyGoal: 100 })).toBe(100);
    expect(goalOf({ dailyGoal: 50 })).toBe(DEFAULT_DAILY_GOAL);
    expect(goalOf({ dailyGoal: '20' })).toBe(DEFAULT_DAILY_GOAL);
    expect(goalOf({})).toBe(40);
  });

  it('goalView: Hạt chỉ vòng, Mầm có số, Chồi / Cây có cả tổng tuần', () => {
    expect(goalView('hat')).toEqual({ number: false, week: false });
    expect(goalView('mam')).toEqual({ number: true, week: false });
    expect(goalView('choi')).toEqual({ number: true, week: true });
    expect(goalView('cay')).toEqual({ number: true, week: true });
  });
});

describe('recordLevel cộng Hạt Sáng (engagement design §3)', () => {
  it('màn lần đầu đủ điểm, chơi lại nửa điểm; cộng theo ngày của máy', () => {
    const one = recordLevel(base(), play('en-r1-l1', 3), ctx(at(1)));
    expect(one.byDevice['dev-a']!.xp).toEqual({ '2026-12-01': 16 });
    const two = recordLevel(one, play('en-r1-l1', 3), ctx(at(1, 11)));
    expect(two.byDevice['dev-a']!.xp).toEqual({ '2026-12-01': 24 });
    expect(two.byDevice['dev-a']!.xpTotal).toBe(24);
  });

  it('máy khác ghi phần của mình; cắt ngày Hạt Sáng cũ hơn 30 ngày', () => {
    const one = recordLevel(base(), play('en-r1-l1', 1), ctx(new Date(2026, 9, 25, 10)));
    const two = recordLevel(one, play('en-r1-l2', 1), ctx(at(1), 'dev-b'));
    expect(two.byDevice['dev-a']!.xp).toEqual({ '2026-10-25': 12 });
    expect(two.byDevice['dev-b']!.xp).toEqual({ '2026-12-01': 12 });
    const three = recordLevel(two, play('en-match-free'), ctx(at(1)));
    expect(three.byDevice['dev-a']!.xp).toEqual({ '2026-12-01': XP.free });
    expect(three.byDevice['dev-a']!.xpTotal).toBe(12 + XP.free);
  });

  it('lượt không điểm (ôn phần 2) không thêm trường Hạt Sáng', () => {
    const doc = recordLevel(base(), play('review-2026-12-01-0-2'), ctx(at(1)));
    expect(doc.byDevice['dev-a']!.xp).toBeUndefined();
    expect(doc.byDevice['dev-a']!.xpTotal).toBeUndefined();
  });

  it('xong việc cuối của nhiệm vụ hôm nay thì thưởng một lần, kể cả hai máy cùng làm xong khi mất mạng (Yêu cầu 1.1)', () => {
    const start = { ...base(), missions: { '2026-12-01': mission(['en-r1-l1', 'en-r1-l2'], ['level:en-r1-l1']) } };
    const done = recordLevel(start, play('en-r1-l2', 1), ctx(at(1)));
    expect(done.byDevice['dev-a']!.xp).toEqual({ '2026-12-01': 12 });
    expect(dayXp(done, '2026-12-01')).toBe(12 + XP.mission);
    const again = recordLevel(done, play('en-r1-l2', 1), ctx(at(1, 11)));
    expect(dayXp(again, '2026-12-01')).toBe(12 + 6 + XP.mission);
    const other = recordLevel(start, play('en-r1-l2', 1), ctx(at(1), 'dev-b'));
    expect(dayXp(mergeProgress(done, other), '2026-12-01')).toBe(12 + 12 + XP.mission);
  });

  it('nhiệm vụ có việc đổi món (Ba sao / Chơi tự do / Luyện gõ): thưởng một lần khi việc cuối xong, hai máy gộp vẫn một', () => {
    const variety: Mission = {
      createdAt: '2026-12-01T00:00:00.000Z',
      tasks: [
        { id: 'stars:en-r1-l1', kind: 'stars', levelId: 'en-r1-l1' },
        { id: 'free:en-match', kind: 'free', subject: 'en', game: 'match' },
        { id: 'typing:typing-l1', kind: 'typing', levelId: 'typing-l1' },
      ],
      done: [],
    };
    const start = { ...base(), missions: { '2026-12-01': variety } };
    const bonus = (d: ProgressDoc) =>
      dayXp(d, '2026-12-01') - Object.values(d.byDevice).reduce((s, c) => s + (c.xp?.['2026-12-01'] ?? 0), 0);
    let doc = recordLevel(start, play('en-r1-l1', 2), ctx(at(1)));
    doc = recordLevel(doc, play('en-match-free'), ctx(at(1)));
    doc = recordLevel(doc, play('typing-l1', 3), ctx(at(1)));
    // Ba sao chưa xong (2 sao): chưa thưởng
    expect(bonus(doc)).toBe(0);
    doc = recordLevel(doc, play('en-r1-l1', 3), ctx(at(1, 11)));
    expect(bonus(doc)).toBe(XP.mission);
    doc = recordLevel(doc, play('en-match-free'), ctx(at(1, 12)));
    expect(bonus(doc)).toBe(XP.mission);
    const other = recordLevel(doc, play('typing-l1', 3), ctx(at(1, 13), 'dev-b'));
    expect(bonus(mergeProgress(doc, other))).toBe(XP.mission);
  });

  it('thưởng nhiệm vụ theo `exists` của app (LL-Q19): cùng hàm với thẻ nhiệm vụ / rương; rương đã nhận giữ thưởng', () => {
    const free = { id: 'free:en-match', kind: 'free' as const, subject: 'en' as const, game: 'match' as const };
    const m: Mission = { createdAt: '', tasks: [mission(['en-r1-l1']).tasks[0]!, free], done: ['level:en-r1-l1'] };
    const doc = { ...base(), missions: { '2026-12-01': m } };
    const notHere = (t: { kind: string }) => t.kind !== 'free';
    // Nội dung: Chơi tự do luôn mở → chưa xong; bản app chưa có trò đó → "Đã đổi bài" → xong
    expect(dayXp(doc, '2026-12-01')).toBe(0);
    expect(dayXp(doc, '2026-12-01', notHere)).toBe(XP.mission);
    expect(weekXp(doc, '2026-11-30', notHere)).toBe(XP.mission);
    // Máy cũ nhận rương; máy mới (thấy việc chưa xong) gộp lại vẫn có thưởng đã hiện, và chỉ một lần
    const claimed = claimRewards(doc, { today: '2026-12-01', now: at(1), ageGroup: 'choi', exists: notHere });
    expect(dayXp(claimed, '2026-12-01')).toBe(XP.mission);
    const other = claimRewards(doc, { today: '2026-12-01', now: at(1, 11), ageGroup: 'choi', exists: notHere });
    const merged = mergeProgress(mergeProgress(claimed, doc), other);
    expect(dayXp(merged, '2026-12-01')).toBe(XP.mission);
    expect(weekXp(merged, '2026-11-30')).toBe(XP.mission);
  });

  it('"Chơi lại" phần 1 của lượt ôn (cùng mã) và Thử thách tuần chơi lại không cộng thêm', () => {
    const review = recordLevel(base(), play('review-2026-12-01-0-1'), ctx(at(1)));
    expect(review.byDevice['dev-a']!.xp).toEqual({ '2026-12-01': XP.review });
    const replay = recordLevel(review, play('review-2026-12-01-0-1'), ctx(at(1, 11)));
    expect(replay.byDevice['dev-a']!.xp).toEqual({ '2026-12-01': XP.review });
    const legacy = recordLevel(replay, play('review-2026-12-01'), ctx(at(1, 12)));
    expect(legacy.byDevice['dev-a']!.xp).toEqual({ '2026-12-01': 2 * XP.review });
    const theme = recordLevel(base(), play('theme-2026-11-30', 3), ctx(at(1)));
    const themeAgain = recordLevel(theme, play('theme-2026-11-30', 3), ctx(at(1, 11)));
    expect(themeAgain.byDevice['dev-a']!.xp).toEqual({ '2026-12-01': XP.theme });
  });
});
