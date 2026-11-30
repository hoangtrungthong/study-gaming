import { describe, expect, it } from 'vitest';
import { emptyProgress } from './migrate';
import { addSorted, emptyCounters, isStarLevel, recordLevel, type RecordContext } from './record';
import type { ProgressDocV1 } from './types';

const created = new Date(2026, 10, 1, 9);
const base = (): ProgressDocV1 =>
  emptyProgress({
    profileId: 'p1',
    deviceId: 'dev-a',
    now: created,
    ageGroup: 'choi',
    avatar: 'fox',
    settings: { rate: 1 },
  });
const at = (day: number, hour = 10): Date => new Date(2026, 10, day, hour);
const ctx = (now: Date, over: Partial<RecordContext> = {}): RecordContext => ({
  deviceId: 'dev-a',
  now,
  ageGroup: 'choi',
  ...over,
});
const play = (
  levelId: string | undefined,
  stars = 2,
  extra: { firstTry?: string[]; wrong?: string[]; hinted?: string[] } = {},
) => ({
  ...(levelId === undefined ? {} : { levelId }),
  stars,
  firstTry: extra.firstTry ?? [],
  wrong: extra.wrong ?? [],
  ...(extra.hinted ? { hinted: extra.hinted } : {}),
});

describe('isStarLevel', () => {
  it('chỉ màn thật mới ghi sao', () => {
    expect(isStarLevel('en-r1-1')).toBe(true);
    expect(isStarLevel('en-match-free')).toBe(false);
    expect(isStarLevel('review-2026-11-19')).toBe(false);
    expect(isStarLevel(undefined)).toBe(false);
  });
});

describe('addSorted', () => {
  it('thêm và sắp xếp, không trùng, không sửa danh sách cũ', () => {
    const list = ['2026-11-02'];
    expect(addSorted(list, '2026-11-01')).toEqual(['2026-11-01', '2026-11-02']);
    expect(addSorted(list, '2026-11-02')).toEqual(['2026-11-02']);
    expect(list).toEqual(['2026-11-02']);
  });
});

describe('recordLevel', () => {
  it('lần xong đầu ghi sao, thời điểm xong đầu, ngày học và số lần chơi', () => {
    const now = at(19);
    const doc = recordLevel(base(), play('en-r1-1', 2), ctx(now));
    expect(doc.levels['en-r1-1']).toEqual({ bestStars: 2, firstDoneAt: now.toISOString() });
    expect(doc.activeDays).toEqual(['2026-11-19']);
    expect(doc.byDevice['dev-a']!.plays).toEqual({ 'en-r1-1': 1 });
  });

  it('sao chỉ tăng, không giảm; giữ thời điểm xong đầu', () => {
    let doc = recordLevel(base(), play('en-r1-1', 2), ctx(at(19)));
    doc = recordLevel(doc, play('en-r1-1', 1), ctx(at(20)));
    expect(doc.levels['en-r1-1']).toEqual({ bestStars: 2, firstDoneAt: at(19).toISOString() });
    doc = recordLevel(doc, play('en-r1-1', 3), ctx(at(21)));
    expect(doc.levels['en-r1-1']!.bestStars).toBe(3);
    expect(doc.byDevice['dev-a']!.plays['en-r1-1']).toBe(3);
    expect(doc.activeDays).toEqual(['2026-11-19', '2026-11-20', '2026-11-21']);
  });

  it('số sao lạ được đưa về 1–3', () => {
    expect(recordLevel(base(), play('a', 0), ctx(at(19))).levels.a!.bestStars).toBe(1);
    expect(recordLevel(base(), play('a', 7), ctx(at(19))).levels.a!.bestStars).toBe(3);
    expect(recordLevel(base(), play('a', 2.4), ctx(at(19))).levels.a!.bestStars).toBe(2);
    expect(recordLevel(base(), play('a', Number.NaN), ctx(at(19))).levels.a!.bestStars).toBe(1);
  });

  it('chơi hai lần trong ngày thì ngày học không trùng', () => {
    let doc = recordLevel(base(), play('a'), ctx(at(19, 8)));
    doc = recordLevel(doc, play('b'), ctx(at(19, 20)));
    expect(doc.activeDays).toEqual(['2026-11-19']);
  });

  it('kết quả từng từ: gặp cho đúng ngay ∪ sai ∪ được chỉ, sai cho từ sai, ngày gặp gần nhất', () => {
    let doc = recordLevel(
      base(),
      play('a', 2, { firstTry: ['x', 'y'], wrong: ['y', 'z'], hinted: ['h'] }),
      ctx(at(19)),
    );
    expect(doc.byDevice['dev-a']!.items).toEqual({
      x: { seen: 1, wrong: 0, lastDay: '2026-11-19' },
      y: { seen: 1, wrong: 1, lastDay: '2026-11-19' },
      z: { seen: 1, wrong: 1, lastDay: '2026-11-19' },
      h: { seen: 1, wrong: 0, lastDay: '2026-11-19' },
    });
    doc = recordLevel(doc, play('a', 3, { firstTry: ['z'] }), ctx(at(21)));
    expect(doc.byDevice['dev-a']!.items.z).toEqual({ seen: 2, wrong: 1, lastDay: '2026-11-21' });
    expect(doc.byDevice['dev-a']!.items.x).toEqual({ seen: 1, wrong: 0, lastDay: '2026-11-19' });
  });

  it('đếm theo từng máy, không đụng bộ đếm của máy khác', () => {
    let doc = recordLevel(base(), play('a'), ctx(at(19)));
    doc = recordLevel(doc, play('a'), ctx(at(19), { deviceId: 'dev-b' }));
    expect(doc.byDevice['dev-a']!.plays.a).toBe(1);
    expect(doc.byDevice['dev-b']!.plays.a).toBe(1);
  });

  it('Chơi tự do và trận ôn tập: ghi ngày học và từng từ, không ghi sao màn, không đếm lượt chơi', () => {
    for (const levelId of ['en-match-free', 'review-2026-11-19', undefined]) {
      const doc = recordLevel(base(), play(levelId, 3, { firstTry: ['x'] }), ctx(at(19)));
      expect(doc.levels).toEqual({});
      expect(doc.activeDays).toEqual(['2026-11-19']);
      expect(doc.byDevice['dev-a']!.plays).toEqual({});
      expect(doc.byDevice['dev-a']!.items.x!.seen).toBe(1);
    }
  });

  it('nhóm Mầm được quà Đèn Pin một lần mỗi ngày học; nhóm khác không', () => {
    let doc = recordLevel(base(), play('a'), ctx(at(19, 8), { ageGroup: 'mam' }));
    doc = recordLevel(doc, play('b'), ctx(at(19, 9), { ageGroup: 'mam' }));
    expect(doc.hintGiftDays).toEqual(['2026-11-19']);
    doc = recordLevel(doc, play('c'), ctx(at(20), { ageGroup: 'choi' }));
    expect(doc.hintGiftDays).toEqual(['2026-11-19']);
    doc = recordLevel(doc, play('en-match-free'), ctx(at(21), { ageGroup: 'mam' }));
    expect(doc.hintGiftDays).toEqual(['2026-11-19', '2026-11-21']);
  });

  it('đánh dấu task màn của nhiệm vụ hôm nay khi xong đúng màn đó', () => {
    const doc: ProgressDocV1 = {
      ...base(),
      missions: {
        '2026-11-19': {
          createdAt: at(19, 7).toISOString(),
          tasks: [
            { id: 'level:a', kind: 'level', levelId: 'a' },
            { id: 'level:b', kind: 'level', levelId: 'b' },
            { id: 'review', kind: 'review', itemIds: ['x'] },
          ],
          done: [],
        },
      },
    };
    let next = recordLevel(doc, play('b'), ctx(at(19)));
    expect(next.missions['2026-11-19']!.done).toEqual(['level:b']);
    next = recordLevel(next, play('b'), ctx(at(19)));
    expect(next.missions['2026-11-19']!.done).toEqual(['level:b']);
    next = recordLevel(next, play('a'), ctx(at(19)));
    expect(next.missions['2026-11-19']!.done).toEqual(['level:a', 'level:b']);
    next = recordLevel(next, play('zzz'), ctx(at(19)));
    expect(next.missions['2026-11-19']!.done).toEqual(['level:a', 'level:b']);
  });

  it('trận ôn tập đánh dấu task ôn tập của nhiệm vụ ngày ghi trong mã, kể cả khi xong sau nửa đêm', () => {
    const mission = {
      createdAt: at(19, 7).toISOString(),
      tasks: [
        { id: 'level:a', kind: 'level' as const, levelId: 'a' },
        { id: 'review', kind: 'review' as const, itemIds: ['x'] },
      ],
      done: [],
    };
    const doc: ProgressDocV1 = { ...base(), missions: { '2026-11-19': mission } };
    const next = recordLevel(doc, play('review-2026-11-19', 3), ctx(at(20, 0)));
    expect(next.missions['2026-11-19']!.done).toEqual(['review']);
    expect(next.activeDays).toEqual(['2026-11-20']);
    const noMission = recordLevel(base(), play('review-2026-11-19', 3), ctx(at(19)));
    expect(noMission.missions).toEqual({});
  });

  it('không có nhiệm vụ hôm nay thì không tạo nhiệm vụ', () => {
    expect(recordLevel(base(), play('a'), ctx(at(19))).missions).toEqual({});
  });

  it('cắt nhiệm vụ cũ hơn 14 ngày và phút chơi cũ hơn 30 ngày, ở mọi máy', () => {
    const mission = { createdAt: at(1).toISOString(), tasks: [], done: [] };
    const doc: ProgressDocV1 = {
      ...base(),
      missions: { '2026-11-06': mission, '2026-11-05': mission },
      byDevice: {
        'dev-a': { ...emptyCounters(), minutes: { '2026-10-21': 5, '2026-10-20': 7 } },
        'dev-b': { ...emptyCounters(), minutes: { '2026-10-21': 3, '2026-10-01': 9 }, hintsUsed: 2 },
      },
    };
    const next = recordLevel(doc, play('a'), ctx(at(19)));
    expect(Object.keys(next.missions)).toEqual(['2026-11-06']);
    expect(next.byDevice['dev-a']!.minutes).toEqual({ '2026-10-21': 5 });
    expect(next.byDevice['dev-b']).toEqual({ ...emptyCounters(), minutes: { '2026-10-21': 3 }, hintsUsed: 2 });
  });

  it('không sửa gói đầu vào', () => {
    const doc = recordLevel(base(), play('a', 1, { firstTry: ['x'] }), ctx(at(18), { ageGroup: 'mam' }));
    const snapshot = JSON.parse(JSON.stringify(doc)) as unknown;
    recordLevel(doc, play('a', 3, { firstTry: ['x'], wrong: ['y'] }), ctx(at(19), { ageGroup: 'mam' }));
    expect(doc).toEqual(snapshot);
  });
});
