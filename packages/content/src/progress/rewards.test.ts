import { describe, expect, it } from 'vitest';
import { regions } from '../regions';
import { hintCount } from './hints';
import { mergeProgress } from './merge';
import { emptyProgress } from './migrate';
import { recordLevel } from './record';
import {
  CLAIM_DAYS,
  DAY_CHEST_HINTS,
  WEEK_CHEST_HINTS,
  WEEK_GOAL,
  claimRewards,
  dayClaimKey,
  missionComplete,
  taskExists,
  taskGone,
  weekClaimKey,
  weekProgress,
} from './rewards';
import { CLAIM_HINTS_MAX, type Mission, type MissionTask, type ProgressDoc, type RewardClaim } from './types';
import type { DecorFile } from '../types';
import { weekDecorGiven } from './decor';
import { addDays } from './day';
import { AGE_GROUPS } from '../ages';

const l1 = regions.en[0]!.levels[0]!.id;
const level: MissionTask = { id: `level:${l1}`, kind: 'level', levelId: l1 };
const gone: MissionTask = { id: 'level:x-old', kind: 'level', levelId: 'x-old' };
const review: MissionTask = { id: 'review:2026-11-19', kind: 'review', itemIds: [] };
const mission = (tasks: MissionTask[], done: string[] = []): Mission => ({ createdAt: '', tasks, done });

describe('taskExists', () => {
  it('màn / bài còn trong nội dung thì có; màn đã gỡ, bài lạ thì không; Chơi tự do và ôn luôn có', () => {
    expect(taskExists(level)).toBe(true);
    expect(taskExists({ id: `stars:${l1}`, kind: 'stars', levelId: l1 })).toBe(true);
    expect(taskExists(gone)).toBe(false);
    expect(taskExists({ id: 'stars:x-old', kind: 'stars', levelId: 'x-old' })).toBe(false);
    expect(taskExists({ id: 'typing:typing-l1', kind: 'typing', levelId: 'typing-l1' })).toBe(true);
    expect(taskExists({ id: 'typing:typing-l99', kind: 'typing', levelId: 'typing-l99' })).toBe(false);
    expect(taskExists({ id: 'free:en-match', kind: 'free', subject: 'en', game: 'match' })).toBe(true);
    expect(taskExists(review)).toBe(true);
    expect(taskGone(gone)).toBe(true);
    expect(taskGone(level)).toBe(false);
    expect(taskGone(level, () => false)).toBe(true);
  });
});

describe('missionComplete', () => {
  it('xong khi mọi task trong `done`; thiếu một task thì chưa', () => {
    expect(missionComplete(mission([level, review], [level.id, review.id]))).toBe(true);
    expect(missionComplete(mission([level, review], [review.id]))).toBe(false);
  });

  it('task có màn đã bị gỡ khỏi bản đồ tính là xong (design §4.4)', () => {
    expect(missionComplete(mission([gone, review], [review.id]))).toBe(true);
    // Hàm `exists` giả: mọi đích còn thì task chưa làm vẫn chặn
    expect(missionComplete(mission([gone, review], [review.id]), () => true)).toBe(false);
    expect(missionComplete(mission([level, review], [review.id]), (t) => t.id !== level.id)).toBe(true);
  });

  it('nhiệm vụ không có task nào thì chưa xong', () => {
    expect(missionComplete(mission([]))).toBe(false);
  });
});

const DAY = '2026-12-15';
const l2 = regions.en[0]!.levels[1]!.id;
const base = (missions: Record<string, Mission> = {}): ProgressDoc => ({
  ...emptyProgress({
    profileId: 'p1',
    deviceId: 'dev-a',
    now: new Date(2026, 11, 1, 9),
    ageGroup: 'mam',
    avatar: 'fox',
    settings: {},
  }),
  missions,
});
const at = (hour: number) => new Date(2026, 11, 15, hour);
const claim = (doc: ProgressDoc, hour = 10, ageGroup: 'hat' | 'mam' | 'choi' | 'cay' = 'mam') =>
  claimRewards(doc, { today: DAY, now: at(hour), ageGroup });
const twoLevels = (done: string[] = []) => mission([level, { id: `level:${l2}`, kind: 'level', levelId: l2 }], done);

describe('rương ngày (design §5.1, §5.2)', () => {
  it('bảng thưởng: Hạt 0, nhóm khác 1; không vượt trần đọc gói', () => {
    expect(DAY_CHEST_HINTS).toEqual({ hat: 0, mam: 1, choi: 1, cay: 1 });
    for (const age of AGE_GROUPS) expect(DAY_CHEST_HINTS[age]).toBeLessThanOrEqual(CLAIM_HINTS_MAX);
    expect(dayClaimKey(DAY)).toBe('day:2026-12-15');
  });

  it('nhiệm vụ xong hết thì nhận một rương; còn việc thì không, trả đúng gói cũ', () => {
    const open = base({ [DAY]: twoLevels([level.id]) });
    expect(claim(open)).toBe(open);
    const done = base({ [DAY]: twoLevels([level.id, `level:${l2}`]) });
    expect(claim(done).claims).toEqual({ [`day:${DAY}`]: { at: at(10).toISOString(), hints: 1 } });
    expect(done.claims).toBeUndefined();
  });

  it('việc cuối xong bằng recordLevel rồi nhận ngay (cùng lần ghi)', () => {
    const start = base({ [DAY]: twoLevels([level.id]) });
    const doc = recordLevel(
      start,
      { levelId: l2, stars: 2, firstTry: [], wrong: [] },
      {
        deviceId: 'dev-a',
        now: at(10),
        ageGroup: 'mam',
      },
    );
    expect(Object.keys(claim(doc).claims ?? {})).toEqual([`day:${DAY}`]);
  });

  it('Hạt không có rương (LL-Q15)', () => {
    const done = base({ [DAY]: twoLevels([level.id, `level:${l2}`]) });
    expect(claim(done, 10, 'hat')).toBe(done);
  });

  it('ngày tương lai (đồng hồ từng chỉnh tới) không nhận; 14 ngày gần nhất nhận bù, cũ hơn (gộp từ máy khác) thì không', () => {
    const done = () => twoLevels([level.id, `level:${l2}`]);
    const doc = claim(base({ '2026-12-16': done(), '2026-12-14': done(), '2026-12-02': done(), '2026-12-01': done() }));
    expect(CLAIM_DAYS).toBe(14);
    expect(Object.keys(doc.claims ?? {}).sort()).toEqual(['day:2026-12-02', 'day:2026-12-14']);
  });

  it('nhận một lần: gọi lại không đổi gói, giữ lần nhận đầu', () => {
    const first = claim(base({ [DAY]: twoLevels([level.id, `level:${l2}`]) }), 10);
    expect(claim(first, 12)).toBe(first);
  });

  it('dùng `exists` của app: việc không mở được ở bản này tính là xong (LL-Q19)', () => {
    const doc = base({ [DAY]: twoLevels([level.id]) });
    const opens = (t: MissionTask) => t.id !== `level:${l2}`;
    expect(claimRewards(doc, { today: DAY, now: at(10), ageGroup: 'cay', exists: opens }).claims).toHaveProperty(
      `day:${DAY}`,
    );
  });

  it('hai máy cùng nhận khi chưa đồng bộ → gộp còn một rương (lần sớm hơn), kho chỉ +1', () => {
    const done = base({ [DAY]: twoLevels([level.id, `level:${l2}`]) });
    const a = claim(done, 10);
    const b = claim(done, 11);
    const ab = mergeProgress(a, b);
    expect(ab).toEqual(mergeProgress(b, a));
    expect(ab.claims).toEqual({ [`day:${DAY}`]: { at: at(10).toISOString(), hints: 1 } });
    expect(hintCount(ab)).toBe(hintCount(done) + 1);
    // Mỗi máy làm một nửa: gộp xong mới đủ, nhận sau khi gộp
    const half = (id: string) => base({ [DAY]: twoLevels([id]) });
    const synced = mergeProgress(half(level.id), half(`level:${l2}`));
    expect(hintCount(claim(synced))).toBe(hintCount(synced) + 1);
  });
});

describe('nhiệm vụ tuần (design §6.2, LL-Q11…LL-Q14)', () => {
  // 2026-12-14 là thứ Hai; DAY = thứ Ba 2026-12-15
  const MON = '2026-12-14';
  const got = (days: string[], extra: Record<string, RewardClaim> = {}) =>
    Object.fromEntries([
      ...days.map((d) => [dayClaimKey(d), { at: '2026-12-01T00:00:00.000Z', hints: 1 }] as const),
      ...Object.entries(extra),
    ]);
  const doneMission = () => twoLevels([level.id, `level:${l2}`]);
  const withDays = (days: string[], missions: Record<string, Mission> = {}): ProgressDoc => ({
    ...base(missions),
    claims: got(days),
  });

  it('bảng mục tiêu và thưởng: Hạt 0; Mầm 3, Chồi / Cây 4 ngày; 3 Đèn Pin, không vượt trần đọc gói', () => {
    expect(WEEK_GOAL).toEqual({ hat: 0, mam: 3, choi: 4, cay: 4 });
    expect(WEEK_CHEST_HINTS).toEqual({ hat: 0, mam: 3, choi: 3, cay: 3 });
    for (const age of AGE_GROUPS) expect(WEEK_CHEST_HINTS[age]).toBeLessThanOrEqual(CLAIM_HINTS_MAX);
    expect(weekClaimKey(MON)).toBe('week:2026-12-14');
  });

  it('weekProgress: ô theo rương ngày đã nhận, ngày sau `today` không tính, mục tiêu theo nhóm lúc tính', () => {
    const doc = withDays(['2026-12-13', MON, '2026-12-16', '2026-12-20']);
    expect(weekProgress(doc, DAY, 'choi')).toEqual({
      monday: MON,
      days: [true, false, false, false, false, false, false],
      done: 1,
      goal: 4,
      claimed: false,
    });
    // Tới Chủ nhật thì các ngày đó tính
    expect(weekProgress(doc, '2026-12-20', 'mam')).toMatchObject({ done: 3, goal: 3 });
    expect(weekProgress(base(), DAY, 'mam')).toMatchObject({ done: 0, claimed: false });
    expect(weekProgress({ claims: got([], { [weekClaimKey(MON)]: { at: '', hints: 3 } }) }, DAY, 'cay').claimed).toBe(
      true,
    );
    // Tuần chỉ định
    expect(weekProgress(doc, DAY, 'mam', '2026-12-07').days[6]).toBe(true);
  });

  it('việc cuối của ngày thứ ba xong → rương ngày và rương tuần cùng lần (Mầm); ngày tuần trước, ngày sau hôm nay không tính', () => {
    const wed = addDays(MON, 2);
    const run = (doc: ProgressDoc) => claimRewards(doc, { today: wed, now: at(10), ageGroup: 'mam' });
    const doc = withDays([MON, addDays(MON, 1)], { [wed]: doneMission() });
    const out = run(doc);
    expect(out.claims?.[dayClaimKey(wed)]).toBeDefined();
    expect(out.claims?.[weekClaimKey(MON)]).toEqual({ at: at(10).toISOString(), hints: 3, decor: ['week-1'] });
    expect(hintCount(out)).toBe(hintCount(doc) + 1 + 3);
    // Chủ nhật tuần trước và thứ Năm (sau hôm nay, đồng hồ từng chỉnh tới) không tính: 2 ngày, chưa đủ
    const short = withDays([MON, '2026-12-13', addDays(MON, 3)], { [wed]: doneMission() });
    expect(run(short).claims?.[weekClaimKey(MON)]).toBeUndefined();
  });

  it('đủ / thiếu theo nhóm; nhận một lần; Hạt không có tuần', () => {
    const days = [MON, addDays(MON, 1), addDays(MON, 2)];
    const today = addDays(MON, 3);
    const run = (doc: ProgressDoc, ageGroup: 'hat' | 'mam' | 'choi' | 'cay', hour = 10) =>
      claimRewards(doc, { today, now: new Date(2026, 11, 17, hour), ageGroup });
    const doc = withDays(days);
    const mam = run(doc, 'mam');
    expect(mam.claims?.[weekClaimKey(MON)]).toEqual({
      at: new Date(2026, 11, 17, 10).toISOString(),
      hints: 3,
      decor: ['week-1'],
    });
    expect(hintCount(mam)).toBe(hintCount(doc) + 3);
    // Gọi lại không đổi gói
    expect(run(mam, 'mam', 12)).toBe(mam);
    // Chồi cần 4 ngày
    expect(run(doc, 'choi')).toBe(doc);
    expect(run(doc, 'hat')).toBe(doc);
    // Ngày thứ tư (hôm nay) xong → Chồi nhận
    const four = run({ ...doc, missions: { [today]: doneMission() } }, 'choi');
    expect(Object.keys(four.claims ?? {}).sort()).toEqual(
      [...days, today].map(dayClaimKey).concat(weekClaimKey(MON)).sort(),
    );
  });

  it('nhóm tuổi đổi giữa tuần: mục tiêu theo nhóm lúc tính', () => {
    const doc = withDays([MON, addDays(MON, 1), addDays(MON, 2)]);
    const today = addDays(MON, 3);
    // Chồi 3/4: chưa; đổi sang Mầm 3/3: nhận
    expect(claimRewards(doc, { today, now: at(10), ageGroup: 'choi' })).toBe(doc);
    expect(claimRewards(doc, { today, now: at(10), ageGroup: 'mam' }).claims).toHaveProperty(weekClaimKey(MON));
  });

  it('tuần trước đủ nhờ gộp sau thứ Hai thì nhận bù; tuần trước nữa thì không', () => {
    const last = '2026-12-07';
    const doc = withDays([last, addDays(last, 2), addDays(last, 4), '2026-11-30', '2026-12-01', '2026-12-02']);
    const out = claimRewards(doc, { today: DAY, now: at(10), ageGroup: 'mam' });
    expect(Object.keys(out.claims ?? {}).filter((k) => k.startsWith('week:'))).toEqual([weekClaimKey(last)]);
  });

  it('máy Cây (4 ngày) chưa nhận, máy Mầm (3 ngày) nhận; gộp giữ một rương tuần, kho +3 một lần', () => {
    const wed = addDays(MON, 2);
    const doc = withDays([MON, addDays(MON, 1)], { [wed]: doneMission() });
    const a = claimRewards(doc, { today: wed, now: at(10), ageGroup: 'cay' });
    const b = claimRewards(doc, { today: wed, now: at(11), ageGroup: 'mam' });
    expect(a.claims?.[weekClaimKey(MON)]).toBeUndefined();
    const ab = mergeProgress(a, b);
    expect(ab).toEqual(mergeProgress(b, a));
    expect(ab.claims?.[weekClaimKey(MON)]).toEqual({ at: at(11).toISOString(), hints: 3, decor: ['week-1'] });
    expect(hintCount(ab)).toBe(hintCount(doc) + 1 + 3);
    // Hai máy cùng nhận rương tuần: gộp giữ lần sớm hơn
    const c = claimRewards(doc, { today: wed, now: at(9), ageGroup: 'mam' });
    expect(mergeProgress(ab, c).claims?.[weekClaimKey(MON)]).toEqual({
      at: at(9).toISOString(),
      hints: 3,
      decor: ['week-1'],
    });
    expect(hintCount(mergeProgress(ab, c))).toBe(hintCount(ab));
  });

  it('đồ của tuần (việc 9.2): tuần trước món 1, tuần này món 2; hết danh sách thì chỉ 3 Đèn Pin (LL-W2)', () => {
    const last = addDays(MON, -7);
    const doc = withDays([last, addDays(last, 1), addDays(last, 2), MON, addDays(MON, 1), addDays(MON, 2)]);
    const real = claimRewards(doc, { today: addDays(MON, 2), now: at(10), ageGroup: 'mam' });
    expect(real.claims?.[weekClaimKey(last)]?.decor).toEqual(['week-1']);
    expect(real.claims?.[weekClaimKey(MON)]?.decor).toEqual(['week-2']);
    const one: DecorFile = {
      slots: [{ id: 'wall', nameVi: 'Tường' }],
      items: [{ id: 'week-1', source: 'week', emoji: '🌙', nameVi: 'Trăng', slot: 'wall' }],
    };
    const short = claimRewards(doc, { today: addDays(MON, 2), now: at(10), ageGroup: 'mam', decor: one });
    expect(short.claims?.[weekClaimKey(last)]?.decor).toEqual(['week-1']);
    expect(short.claims?.[weekClaimKey(MON)]).toEqual({ at: at(10).toISOString(), hints: 3 });
  });

  it('đã có rương tuần "tương lai" (đồng hồ từng chỉnh tới, LL-Q14 (a)) có week-1: rương tuần hôm nay ghi week-2, hộp hiện week-2', () => {
    const doc = withDays([MON, addDays(MON, 1), addDays(MON, 2)]);
    const future: ProgressDoc = {
      ...doc,
      claims: { ...doc.claims, 'week:2027-01-04': { at: '2027-01-05T00:00:00.000Z', hints: 3, decor: ['week-1'] } },
    };
    const out = claimRewards(future, { today: '2026-12-17', now: at(10), ageGroup: 'mam' });
    expect(out.claims?.[weekClaimKey(MON)]?.decor).toEqual(['week-2']);
    expect(weekDecorGiven(out, weekClaimKey(MON))).toBe('week-2');
  });
});
