import { describe, expect, it } from 'vitest';
import { regions } from '../regions';
import { hintCount } from './hints';
import { mergeProgress } from './merge';
import { emptyProgress } from './migrate';
import { recordLevel } from './record';
import {
  CLAIM_DAYS,
  DAY_CHEST_HINTS,
  claimRewards,
  dayClaimKey,
  missionComplete,
  taskExists,
  taskGone,
} from './rewards';
import { CLAIM_HINTS_MAX, type Mission, type MissionTask, type ProgressDoc } from './types';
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
