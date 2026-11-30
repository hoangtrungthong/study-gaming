import { describe, expect, it } from 'vitest';
import { compareIso, mergeProgress } from './merge';
import { emptyCounters } from './record';
import type { DeviceCounters, Mission, ProgressDocV1 } from './types';

const T0 = '2026-11-01T00:00:00.000Z';

const doc = (over: Partial<ProgressDocV1> = {}): ProgressDocV1 => ({
  schema: 1,
  profileId: 'p1',
  createdAt: T0,
  profile: { ageGroup: 'choi', avatar: 'fox', updatedAt: T0, updatedBy: 'dev-a' },
  settings: { rate: 1, updatedAt: T0, updatedBy: 'dev-a' },
  levels: {},
  activeDays: [],
  missions: {},
  introSeen: false,
  hintGiftDays: [],
  byDevice: {},
  ...over,
});
const counters = (over: Partial<DeviceCounters>): DeviceCounters => ({ ...emptyCounters(), ...over });
const mission = (createdAt: string, levelIds: string[], done: string[] = []): Mission => ({
  createdAt,
  tasks: levelIds.map((levelId) => ({ id: `level:${levelId}`, kind: 'level' as const, levelId })),
  done,
});

describe('compareIso', () => {
  it('so theo thời gian thật kể cả khác múi giờ, bằng nhau thì so chuỗi', () => {
    expect(compareIso('2026-11-01T08:00:00+07:00', '2026-11-01T02:00:00Z')).toBe(-1);
    expect(compareIso('2026-11-01T02:00:00Z', '2026-11-01T08:00:00+07:00')).toBe(1);
    expect(compareIso('2026-11-01T01:00:00Z', '2026-11-01T08:00:00+07:00')).toBe(-1);
    expect(compareIso(T0, T0)).toBe(0);
    expect(compareIso('x', 'y')).toBe(-1);
  });
});

describe('mergeProgress — từng trường', () => {
  it('createdAt lấy sớm hơn', () => {
    expect(mergeProgress(doc({ createdAt: '2026-11-02T00:00:00Z' }), doc()).createdAt).toBe(T0);
  });

  it('profile và settings lấy bản sửa sau cùng, độc lập với nhau', () => {
    const a = doc({
      profile: { ageGroup: 'mam', avatar: 'cat', updatedAt: '2026-11-05T00:00:00Z', updatedBy: 'dev-a' },
    });
    const b = doc({ settings: { rate: 1.25, updatedAt: '2026-11-06T00:00:00Z', updatedBy: 'dev-b' } });
    const merged = mergeProgress(a, b);
    expect(merged.profile.ageGroup).toBe('mam');
    expect(merged.settings.rate).toBe(1.25);
  });

  it('cùng thời điểm sửa thì lấy updatedBy lớn hơn; trùng cả hai thì chọn theo nội dung, thứ tự gộp không đổi kết quả', () => {
    const a = doc({ settings: { rate: 0.8, updatedAt: T0, updatedBy: 'dev-b' } });
    const b = doc({ settings: { rate: 1.5, updatedAt: T0, updatedBy: 'dev-a' } });
    expect(mergeProgress(a, b).settings.rate).toBe(0.8);
    expect(mergeProgress(b, a).settings.rate).toBe(0.8);
    const c = doc({ settings: { rate: 1.5, updatedAt: T0, updatedBy: 'dev-a' } });
    const d = doc({ settings: { updatedBy: 'dev-a', updatedAt: T0, rate: 0.9 } });
    expect(mergeProgress(c, d).settings).toEqual(mergeProgress(d, c).settings);
  });

  it('levels: sao lớn hơn, xong đầu sớm hơn, giữ màn chỉ có ở một bên', () => {
    const a = doc({
      levels: { x: { bestStars: 3, firstDoneAt: '2026-11-03T00:00:00Z' }, y: { bestStars: 1, firstDoneAt: T0 } },
    });
    const b = doc({
      levels: { x: { bestStars: 2, firstDoneAt: '2026-11-02T00:00:00Z' }, z: { bestStars: 2, firstDoneAt: T0 } },
    });
    expect(mergeProgress(a, b).levels).toEqual({
      x: { bestStars: 3, firstDoneAt: '2026-11-02T00:00:00Z' },
      y: { bestStars: 1, firstDoneAt: T0 },
      z: { bestStars: 2, firstDoneAt: T0 },
    });
  });

  it('activeDays và hintGiftDays lấy hợp, sắp xếp, không trùng', () => {
    const a = doc({ activeDays: ['2026-11-01', '2026-11-03'], hintGiftDays: ['2026-11-03'] });
    const b = doc({ activeDays: ['2026-11-02', '2026-11-03'], hintGiftDays: ['2026-11-02', '2026-11-03'] });
    const merged = mergeProgress(a, b);
    expect(merged.activeDays).toEqual(['2026-11-01', '2026-11-02', '2026-11-03']);
    expect(merged.hintGiftDays).toEqual(['2026-11-02', '2026-11-03']);
  });

  it('missions: tasks của nhiệm vụ tạo sớm hơn, done lấy hợp', () => {
    const early = mission('2026-11-19T07:00:00Z', ['a', 'b'], ['level:a']);
    const late = mission('2026-11-19T08:00:00Z', ['c'], ['level:c']);
    const merged = mergeProgress(doc({ missions: { '2026-11-19': late } }), doc({ missions: { '2026-11-19': early } }));
    expect(merged.missions['2026-11-19']).toEqual({
      createdAt: '2026-11-19T07:00:00Z',
      tasks: early.tasks,
      done: ['level:a', 'level:c'],
    });
  });

  it('missions tạo cùng lúc với tasks khác nhau: chọn theo nội dung, thứ tự gộp không đổi kết quả', () => {
    const x = mission(T0, ['a']);
    const y = mission(T0, ['b']);
    const ab = mergeProgress(doc({ missions: { d: x } }), doc({ missions: { d: y } }));
    const ba = mergeProgress(doc({ missions: { d: y } }), doc({ missions: { d: x } }));
    expect(ab).toEqual(ba);
    expect(ab.missions.d!.tasks).toEqual(x.tasks);
  });

  it('introSeen lấy hoặc', () => {
    expect(mergeProgress(doc({ introSeen: true }), doc()).introSeen).toBe(true);
    expect(mergeProgress(doc(), doc()).introSeen).toBe(false);
  });

  it('byDevice: mỗi số đếm lấy max theo máy, lastDay lấy muộn hơn, giữ máy chỉ có ở một bên', () => {
    const a = doc({
      byDevice: {
        'dev-a': counters({
          plays: { x: 3, y: 1 },
          items: { w: { seen: 5, wrong: 1, lastDay: '2026-11-03' } },
          minutes: { '2026-11-03': 12 },
          hintsUsed: 4,
          adHints: 3,
        }),
      },
    });
    const b = doc({
      byDevice: {
        'dev-a': counters({
          plays: { x: 2, z: 1 },
          items: { w: { seen: 4, wrong: 2, lastDay: '2026-11-04' }, v: { seen: 1, wrong: 0, lastDay: '2026-11-04' } },
          minutes: { '2026-11-03': 10, '2026-11-04': 3 },
          hintsUsed: 2,
          adHints: 6,
        }),
        'dev-b': counters({ hintsUsed: 1 }),
      },
    });
    expect(mergeProgress(a, b).byDevice).toEqual({
      'dev-a': {
        plays: { x: 3, y: 1, z: 1 },
        items: { w: { seen: 5, wrong: 2, lastDay: '2026-11-04' }, v: { seen: 1, wrong: 0, lastDay: '2026-11-04' } },
        minutes: { '2026-11-03': 12, '2026-11-04': 3 },
        hintsUsed: 4,
        adHints: 6,
      },
      'dev-b': counters({ hintsUsed: 1 }),
    });
  });

  it('báo lỗi khi hai gói khác profileId (không tự gộp hai hồ sơ)', () => {
    expect(() => mergeProgress(doc(), doc({ profileId: 'p2' }))).toThrow('profileId');
  });

  it('không sửa gói đầu vào', () => {
    const a = doc({ activeDays: ['2026-11-02'], levels: { x: { bestStars: 1, firstDoneAt: T0 } } });
    const b = doc({ activeDays: ['2026-11-01'], levels: { x: { bestStars: 3, firstDoneAt: T0 } } });
    const snapshot = JSON.parse(JSON.stringify([a, b])) as unknown;
    mergeProgress(a, b);
    expect([a, b]).toEqual(snapshot);
  });
});

/** Gói mẫu dựng tay, đã chuẩn hoá, chồng chéo nhau ở mọi trường để kiểm ba tính chất. */
const samples: Record<string, ProgressDocV1> = {
  trống: doc(),
  mayA: doc({
    createdAt: '2026-11-01T00:00:00Z',
    profile: { ageGroup: 'mam', avatar: 'cat', updatedAt: '2026-11-03T00:00:00Z', updatedBy: 'dev-a' },
    levels: { x: { bestStars: 2, firstDoneAt: '2026-11-02T00:00:00Z' } },
    activeDays: ['2026-11-02', '2026-11-03'],
    missions: { '2026-11-03': mission('2026-11-03T01:00:00Z', ['x', 'y'], ['level:x']) },
    hintGiftDays: ['2026-11-02'],
    byDevice: {
      'dev-a': counters({ plays: { x: 2 }, items: { w: { seen: 3, wrong: 1, lastDay: '2026-11-03' } }, hintsUsed: 1 }),
    },
  }),
  mayB: doc({
    createdAt: '2026-10-30T10:00:00+07:00',
    settings: { rate: 1.25, updatedAt: '2026-11-03T00:00:00Z', updatedBy: 'dev-b' },
    levels: {
      x: { bestStars: 3, firstDoneAt: '2026-11-04T00:00:00Z' },
      y: { bestStars: 1, firstDoneAt: '2026-11-03T00:00:00Z' },
    },
    activeDays: ['2026-11-03', '2026-11-04'],
    missions: { '2026-11-03': mission('2026-11-03T02:00:00Z', ['z'], ['level:z']) },
    introSeen: true,
    hintGiftDays: ['2026-11-03'],
    byDevice: {
      'dev-a': counters({ plays: { x: 1 }, items: { w: { seen: 2, wrong: 2, lastDay: '2026-11-02' } }, adHints: 3 }),
      'dev-b': counters({ minutes: { '2026-11-04': 9 }, hintsUsed: 2 }),
    },
  }),
  mayC: doc({
    profile: { ageGroup: 'cay', avatar: 'owl', updatedAt: '2026-11-03T00:00:00Z', updatedBy: 'dev-c' },
    settings: { rate: 0.9, updatedAt: '2026-11-03T00:00:00Z', updatedBy: 'dev-b' },
    levels: { y: { bestStars: 3, firstDoneAt: '2026-11-05T00:00:00Z' } },
    activeDays: ['2026-11-05'],
    missions: {
      '2026-11-03': mission('2026-11-03T01:00:00Z', ['q'], ['level:y']),
      '2026-11-05': mission('2026-11-05T01:00:00Z', ['y']),
    },
    byDevice: { 'dev-c': counters({ plays: { y: 1 }, adHints: 3 }), 'dev-b': counters({ hintsUsed: 3 }) },
  }),
};
const names = Object.keys(samples);
const pairs = names.flatMap((a) => names.map((b) => [a, b] as const));
const triples = pairs.flatMap(([a, b]) => names.map((c) => [a, b, c] as const));
const s = (name: string) => samples[name]!;

describe('mergeProgress — tính chất', () => {
  it.each(names)('gộp chính nó không đổi: %s', (name) => {
    expect(mergeProgress(s(name), s(name))).toEqual(s(name));
  });

  it.each(pairs)('giao hoán: %s + %s', (a, b) => {
    expect(mergeProgress(s(a), s(b))).toEqual(mergeProgress(s(b), s(a)));
  });

  it.each(triples)('kết hợp: %s + %s + %s', (a, b, c) => {
    expect(mergeProgress(s(a), mergeProgress(s(b), s(c)))).toEqual(mergeProgress(mergeProgress(s(a), s(b)), s(c)));
  });

  it.each(pairs)('không giảm sao, không mất ngày học, không mất quà: %s + %s', (a, b) => {
    const merged = mergeProgress(s(a), s(b));
    for (const source of [s(a), s(b)]) {
      for (const [id, level] of Object.entries(source.levels)) {
        expect(merged.levels[id]!.bestStars).toBeGreaterThanOrEqual(level.bestStars);
      }
      expect(merged.activeDays).toEqual(expect.arrayContaining(source.activeDays));
      expect(merged.hintGiftDays).toEqual(expect.arrayContaining(source.hintGiftDays));
    }
  });

  it('gửi lại cùng gói nhiều lần không đếm trùng', () => {
    const once = mergeProgress(s('mayA'), s('mayB'));
    expect(mergeProgress(mergeProgress(once, s('mayB')), s('mayB'))).toEqual(once);
  });
});
