import { describe, expect, it } from 'vitest';
import { compareIso, keepNewSettings, mergeProgress, recordTypingBest } from './merge';
import { migrateProgress, shiftOwnStamps } from './migrate';
import { emptyCounters } from './record';
import { LEGACY_INTERVALS, easeFromLapses } from './srs';
import type { DeviceCounters, Mission, ProgressDoc } from './types';

const T0 = '2026-11-01T00:00:00.000Z';

const doc = (over: Partial<ProgressDoc> = {}): ProgressDoc => ({
  schema: 6,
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
  srs: {},
  ...over,
});
/** Thẻ gói 5 ở bậc `step` của thang cũ (như thẻ vừa chuyển từ gói 4). */
const card = (step: number, due: string, updatedAt: string, updatedBy: string, lapses = 0) => ({
  due,
  ivl: LEGACY_INTERVALS[step]!,
  ease: easeFromLapses(lapses),
  lapses,
  updatedAt,
  updatedBy,
});
const claim = (at: string, hints = 1, decor?: string[]) => ({ at, hints, ...(decor && { decor }) });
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
        review: { runs: 0, cards: {} },
      },
      'dev-b': counters({ hintsUsed: 1 }),
    });
  });

  it('gộp luôn ra gói 6, kể cả hồ sơ Hạt (phase-2 P2-Q28 (a), engagement EN-Q27)', () => {
    const hat = doc({
      profile: { ageGroup: 'hat', avatar: 'fox', updatedAt: '2026-11-02T00:00:00Z', updatedBy: 'dev-a' },
    });
    const mamLater = doc({
      profile: { ageGroup: 'mam', avatar: 'fox', updatedAt: '2026-11-03T00:00:00Z', updatedBy: 'dev-b' },
    });
    expect(mergeProgress(hat, doc())).toMatchObject({ schema: 6, profile: { ageGroup: 'hat' } });
    expect(mergeProgress(hat, mamLater)).toMatchObject({ schema: 6, profile: { ageGroup: 'mam' } });
  });

  it('claims: khác khoá thì hợp; cùng khoá (hai máy cùng nhận một rương) giữ lần nhận sớm, chỉ còn một (learning-loop §3.2)', () => {
    const a = doc({
      claims: {
        'day:2026-11-03': claim('2026-11-03T09:00:00+07:00', 1),
        'week:2026-11-02': claim('2026-11-05T00:00:00Z', 3),
      },
    });
    const b = doc({
      claims: {
        // 08:00+07:00 = 01:00Z: sớm hơn 02:00Z dù chuỗi lớn hơn
        'day:2026-11-03': claim('2026-11-03T08:00:00+07:00', 2),
        'day:2026-11-04': claim('2026-11-04T00:00:00Z', 1),
      },
    });
    const merged = mergeProgress(a, b).claims;
    expect(merged).toEqual({
      'day:2026-11-03': claim('2026-11-03T08:00:00+07:00', 2),
      'day:2026-11-04': claim('2026-11-04T00:00:00Z', 1),
      'week:2026-11-02': claim('2026-11-05T00:00:00Z', 3),
    });
    expect(mergeProgress(b, a).claims).toEqual(merged);
    // Cùng lúc nhận: chọn theo nội dung, thứ tự gộp không đổi kết quả
    const x = doc({ claims: { 'week:2026-11-02': claim('2026-11-05T00:00:00Z', 3, ['a']) } });
    const y = doc({ claims: { 'week:2026-11-02': claim('2026-11-05T00:00:00Z', 3, ['b']) } });
    expect(mergeProgress(x, y).claims).toEqual(mergeProgress(y, x).claims);
  });

  it('claims cùng khoá tuần: bản sớm không có đồ thì vẫn giữ đồ của bản kia; giao hoán, kết hợp, chạy lại không đổi (việc 9.2)', () => {
    const W = 'week:2026-11-02';
    const sides = [
      // Bản #119 (chưa có đồ của tuần) nhận sớm nhất
      doc({ claims: { [W]: claim('2026-11-05T00:00:00Z', 3) } }),
      doc({ claims: { [W]: claim('2026-11-05T02:00:00Z', 3, ['week-2']) } }),
      doc({ claims: { [W]: claim('2026-11-05T01:00:00Z', 3, ['week-1']) } }),
      doc({ claims: { [W]: claim('2026-11-05T03:00:00Z', 3) } }),
      // Cùng `at` với bản sớm nhất: khác `hints`, có / không có đồ (gộp ba bản cùng `at` vẫn kết hợp)
      doc({ claims: { [W]: claim('2026-11-05T00:00:00Z', 2, ['week-3']) } }),
      doc({ claims: { [W]: claim('2026-11-05T00:00:00Z', 4) } }),
      doc({ claims: { [W]: claim('2026-11-05T00:00:00Z', 3, ['week-4']) } }),
    ];
    const [early, b, c] = sides as [ProgressDoc, ProgressDoc, ProgressDoc];
    expect(mergeProgress(early, b).claims![W]).toEqual(claim('2026-11-05T00:00:00Z', 3, ['week-2']));
    expect(mergeProgress(b, early).claims![W]).toEqual(claim('2026-11-05T00:00:00Z', 3, ['week-2']));
    // Mọi cặp, mọi bộ ba theo mọi cách nhóm: cùng kết quả; gộp với chính nó không đổi
    const all = sides.reduce((x, y) => mergeProgress(x, y));
    // Giữ bản cùng lúc sớm nhất, ít Đèn Pin nhất (2); đồ là mã nhỏ nhất trong mọi bản có đồ
    expect(all.claims![W]).toEqual(claim('2026-11-05T00:00:00Z', 2, ['week-1']));
    expect(sides.slice(0, 4).reduce((x, y) => mergeProgress(x, y)).claims![W]).toEqual(
      claim('2026-11-05T00:00:00Z', 3, ['week-1']),
    );
    for (const x of sides) {
      expect(mergeProgress(x, x).claims).toEqual(x.claims);
      for (const y of sides) {
        expect(mergeProgress(x, y).claims).toEqual(mergeProgress(y, x).claims);
        for (const z of sides) {
          expect(mergeProgress(mergeProgress(x, y), z).claims).toEqual(mergeProgress(x, mergeProgress(y, z)).claims);
        }
      }
    }
    expect(mergeProgress(all, all).claims).toEqual(all.claims);
    // Không bản nào có đồ: không có trường `decor`
    expect(mergeProgress(early, sides[3]!).claims![W]).toEqual(claim('2026-11-05T00:00:00Z', 3));
    expect(mergeProgress(early, sides[3]!).claims![W]).not.toHaveProperty('decor');
    // Bản sớm có `decor` rỗng (gói cũ), bản kia không có đồ: bỏ `decor` rỗng
    const empty = doc({ claims: { [W]: { ...claim('2026-11-04T00:00:00Z', 3), decor: [] } } });
    expect(mergeProgress(empty, sides[3]!).claims![W]).toEqual(claim('2026-11-04T00:00:00Z', 3));
    expect(c.claims![W]!.decor).toEqual(['week-1']);
  });

  it('claims thiếu ở cả hai bên thì gói gộp không có trường claims; thiếu một bên thì lấy bên kia', () => {
    expect(mergeProgress(doc(), doc())).not.toHaveProperty('claims');
    const one = doc({ claims: { 'day:2026-11-03': claim(T0) } });
    expect(mergeProgress(doc(), one).claims).toBe(one.claims);
    expect(mergeProgress(one, doc()).claims).toBe(one.claims);
  });

  it('typingBest: wpm cao hơn; bằng thì độ chính xác cao hơn; vẫn bằng thì lần lập sớm hơn; thiếu một bên lấy bên kia', () => {
    const best = (wpm: number, accuracy: number, at: string) => ({ wpm, accuracy, at });
    const pick = (x: ProgressDoc['typingBest'], y: ProgressDoc['typingBest']) =>
      mergeProgress(doc({ typingBest: x }), doc({ typingBest: y })).typingBest;
    expect(pick(best(30, 0.8, T0), best(31, 0.5, T0))).toEqual(best(31, 0.5, T0));
    expect(pick(best(30, 0.9, T0), best(30, 0.8, T0))).toEqual(best(30, 0.9, T0));
    expect(pick(best(30, 0.9, '2026-11-05T00:00:00Z'), best(30, 0.9, '2026-11-02T00:00:00Z'))).toEqual(
      best(30, 0.9, '2026-11-02T00:00:00Z'),
    );
    expect(pick(undefined, best(10, 1, T0))).toEqual(best(10, 1, T0));
    expect(pick(best(10, 1, T0), undefined)).toEqual(best(10, 1, T0));
    expect('typingBest' in mergeProgress(doc(), doc())).toBe(false);
  });

  it('typingBest ngoài khoảng (wpm > 200, độ chính xác ngoài 0…1) bị bỏ khi gộp, không thắng kỷ lục thật (phase-2 P2-4)', () => {
    const best = (wpm: number, accuracy: number) => ({ wpm, accuracy, at: T0 });
    const pick = (x: ProgressDoc['typingBest'], y: ProgressDoc['typingBest']) =>
      mergeProgress(doc({ typingBest: x }), doc({ typingBest: y })).typingBest;
    expect(pick(best(500, 0.9), best(30, 0.9))).toEqual(best(30, 0.9));
    expect(pick(best(30, 0.9), best(40, 2))).toEqual(best(30, 0.9));
    expect(pick(best(Number.POSITIVE_INFINITY, 0.9), best(40, Number.NaN))).toBeUndefined();
    expect(pick(best(200, 1), best(199, 1))).toEqual(best(200, 1));
  });

  it('keepNewSettings: gói của app cũ lấy playLimit / playExtra / littleQwerty theo gói đang lưu, giữ dấu sửa của mình', () => {
    const stored = doc({
      settings: { rate: 1, playLimit: 10, littleQwerty: false, updatedAt: T0, updatedBy: 'dev-a' },
    });
    const old = doc({
      settings: { rate: 0.8, playExtra: 20, updatedAt: '2026-11-05T00:00:00Z', updatedBy: 'dev-old' },
    });
    const kept = keepNewSettings(old, stored, 3);
    expect(kept.settings).toEqual({
      rate: 0.8,
      playLimit: 10,
      littleQwerty: false,
      updatedAt: '2026-11-05T00:00:00Z',
      updatedBy: 'dev-old',
    });
    expect(kept).toEqual({ ...old, settings: kept.settings });
    // App cũ sửa sau vẫn thắng phần nó biết (tốc độ đọc), giới hạn giờ ở lại
    expect(mergeProgress(stored, kept).settings).toEqual(kept.settings);
    // Gói đang lưu chưa có trường mới: không thêm gì
    expect(keepNewSettings(old, doc(), 3).settings).toEqual({
      rate: 0.8,
      updatedAt: '2026-11-05T00:00:00Z',
      updatedBy: 'dev-old',
    });
  });

  it('decor: đồ thưởng hợp, giữ lúc nhận sớm hơn; phòng lấy bản sửa sau cùng cả khối; không mất đồ thưởng', () => {
    const a = doc({
      decor: {
        bonus: { b1: '2026-11-03T00:00:00Z', b2: '2026-11-02T00:00:00Z' },
        room: { floor: 'rug', wall: 'clock', updatedAt: '2026-11-04T00:00:00Z', updatedBy: 'dev-a' },
      },
    });
    const b = doc({
      decor: {
        bonus: { b1: '2026-11-01T00:00:00Z', b3: '2026-11-05T00:00:00Z' },
        room: { shelf: 'plant', updatedAt: '2026-11-05T00:00:00Z', updatedBy: 'dev-b' },
      },
    });
    expect(mergeProgress(a, b).decor).toEqual({
      bonus: { b1: '2026-11-01T00:00:00Z', b2: '2026-11-02T00:00:00Z', b3: '2026-11-05T00:00:00Z' },
      room: { shelf: 'plant', updatedAt: '2026-11-05T00:00:00Z', updatedBy: 'dev-b' },
    });
    expect(mergeProgress(a, doc()).decor).toEqual(a.decor);
    expect(mergeProgress(doc(), b).decor).toEqual(b.decor);
    expect('decor' in mergeProgress(doc(), doc())).toBe(false);
  });

  it('cài đặt mới của gói 4 (playLimit…) đi theo cả khối settings sửa sau cùng (phase-2 E-1)', () => {
    const limit = doc({ settings: { rate: 1, playLimit: 15, updatedAt: '2026-11-05T00:00:00Z', updatedBy: 'dev-b' } });
    expect(mergeProgress(doc(), limit).settings).toEqual(limit.settings);
  });

  it('báo lỗi khi hai gói khác profileId (không tự gộp hai hồ sơ)', () => {
    expect(() => mergeProgress(doc(), doc({ profileId: 'p2' }))).toThrow('profileId');
  });

  it('thẻ ôn lấy bản sửa sau cùng theo từng thẻ; cùng lúc thì updatedBy lớn hơn', () => {
    const a = doc({
      srs: {
        x: card(2, '2026-11-10', '2026-11-03T00:00:00Z', 'dev-a'),
        y: card(0, '2026-11-04', '2026-11-03T00:00:00Z', 'dev-a', 1),
        z: card(1, '2026-11-06', '2026-11-03T00:00:00Z', 'dev-a'),
      },
    });
    const b = doc({
      srs: {
        x: card(0, '2026-11-05', '2026-11-04T00:00:00Z', 'dev-b', 1),
        y: card(1, '2026-11-07', '2026-11-02T00:00:00Z', 'dev-b'),
        z: card(2, '2026-11-10', '2026-11-03T00:00:00Z', 'dev-b'),
        w: card(0, '2026-11-02', '2026-11-01T00:00:00Z', 'dev-b'),
      },
    });
    const merged = mergeProgress(a, b);
    expect(merged.srs).toEqual({ x: b.srs.x, y: a.srs.y, z: b.srs.z, w: b.srs.w });
    expect(mergeProgress(b, a)).toEqual(merged);
  });

  it('bộ đếm lượt ôn gộp bằng max theo máy, số thẻ theo từng ngày', () => {
    const a = doc({
      byDevice: { 'dev-a': counters({ review: { runs: 3, cards: { '2026-11-03': 8, '2026-11-04': 2 } } }) },
    });
    const b = doc({
      byDevice: {
        'dev-a': counters({ review: { runs: 2, cards: { '2026-11-03': 5, '2026-11-05': 4 } } }),
        'dev-b': counters({ review: { runs: 1, cards: { '2026-11-03': 8 } } }),
      },
    });
    const merged = mergeProgress(a, b);
    expect(merged.byDevice['dev-a']!.review).toEqual({
      runs: 3,
      cards: { '2026-11-03': 8, '2026-11-04': 2, '2026-11-05': 4 },
    });
    expect(merged.byDevice['dev-b']!.review).toEqual({ runs: 1, cards: { '2026-11-03': 8 } });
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
const samples: Record<string, ProgressDoc> = {
  trống: doc(),
  mayA: doc({
    createdAt: '2026-11-01T00:00:00Z',
    profile: { ageGroup: 'mam', avatar: 'cat', updatedAt: '2026-11-03T00:00:00Z', updatedBy: 'dev-a' },
    levels: { x: { bestStars: 2, firstDoneAt: '2026-11-02T00:00:00Z' } },
    activeDays: ['2026-11-02', '2026-11-03'],
    missions: { '2026-11-03': mission('2026-11-03T01:00:00Z', ['x', 'y'], ['level:x']) },
    hintGiftDays: ['2026-11-02'],
    byDevice: {
      'dev-a': counters({
        plays: { x: 2 },
        items: { w: { seen: 3, wrong: 1, lastDay: '2026-11-03' } },
        hintsUsed: 1,
        review: { runs: 2, cards: { '2026-11-03': 8 } },
        xp: { '2026-11-03': 20 },
        xpTotal: 40,
        skipTries: { '2026-11-03': ['en-r2'] },
      }),
    },
    skips: { 'en-r2': { at: '2026-11-03T05:00:00Z', score: 10 } },
    energy: { lamps: 2, at: '2026-11-03T05:00:00Z', updatedAt: '2026-11-03T05:00:00Z', updatedBy: 'dev-a' },
    srs: { w: card(0, '2026-11-04', '2026-11-03T00:00:00Z', 'dev-a', 1), v: card(1, '2026-11-06', T0, 'dev-a') },
    claims: { 'day:2026-11-03': claim('2026-11-03T05:00:00Z'), 'week:2026-11-02': claim('2026-11-04T00:00:00Z', 3) },
    typingBest: { wpm: 30, accuracy: 0.9, at: '2026-11-03T00:00:00Z' },
    decor: {
      bonus: { b1: '2026-11-03T00:00:00Z' },
      room: { floor: 'rug', updatedAt: '2026-11-03T00:00:00Z', updatedBy: 'dev-a' },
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
      'dev-a': counters({
        plays: { x: 1 },
        items: { w: { seen: 2, wrong: 2, lastDay: '2026-11-02' } },
        adHints: 3,
        xp: { '2026-11-03': 12, '2026-11-02': 5 },
        xpTotal: 17,
        skipTries: { '2026-11-03': ['en-r3'] },
      }),
      'dev-b': counters({
        minutes: { '2026-11-04': 9 },
        hintsUsed: 2,
        review: { runs: 1, cards: { '2026-11-04': 5 } },
        xp: { '2026-11-04': 7 },
        xpTotal: 7,
      }),
    },
    // Cùng vùng với mayA nhưng vượt sớm hơn; thêm vùng khác. Đèn sửa sau mayA nên thắng
    skips: {
      'en-r2': { at: '2026-11-03T10:00:00+07:00', score: 12 },
      'en-r3': { at: '2026-11-04T00:00:00Z', score: 11 },
    },
    energy: { lamps: 5, at: '2026-11-04T00:00:00Z', updatedAt: '2026-11-04T00:00:00Z', updatedBy: 'dev-b' },
    srs: { w: card(1, '2026-11-07', '2026-11-04T00:00:00Z', 'dev-b'), u: card(0, '2026-11-05', T0, 'dev-b') },
    // Cùng rương ngày với mayA nhưng nhận sớm hơn (khác múi giờ); thêm rương ngày khác
    claims: {
      'day:2026-11-03': claim('2026-11-03T10:00:00+07:00'),
      'day:2026-11-04': claim('2026-11-04T01:00:00Z'),
    },
    typingBest: { wpm: 30, accuracy: 0.95, at: '2026-11-04T00:00:00Z' },
    decor: {
      bonus: { b1: '2026-11-02T00:00:00Z', b2: '2026-11-04T00:00:00Z' },
      room: { shelf: 'plant', updatedAt: '2026-11-04T00:00:00Z', updatedBy: 'dev-b' },
    },
  }),
  mayC: doc({
    profile: { ageGroup: 'cay', avatar: 'owl', updatedAt: '2026-11-03T00:00:00Z', updatedBy: 'dev-c' },
    settings: { rate: 0.9, updatedAt: '2026-11-03T00:00:00Z', updatedBy: 'dev-b' },
    levels: { y: { bestStars: 3, firstDoneAt: '2026-11-05T00:00:00Z' } },
    activeDays: ['2026-11-05'],
    missions: {
      '2026-11-03': mission('2026-11-03T01:00:00Z', ['q'], ['level:y']),
      '2026-11-05': {
        createdAt: '2026-11-05T01:00:00Z',
        tasks: [
          { id: 'level:y', kind: 'level', levelId: 'y' },
          { id: 'stars:y', kind: 'stars', levelId: 'y' },
          { id: 'free:en-match', kind: 'free', subject: 'en', game: 'match' },
          { id: 'typing:t1', kind: 'typing', levelId: 't1' },
        ],
        done: ['free:en-match'],
      },
    },
    byDevice: {
      'dev-c': counters({ plays: { y: 1 }, adHints: 3 }),
      'dev-b': counters({ hintsUsed: 3, review: { runs: 3, cards: { '2026-11-03': 2, '2026-11-04': 1 } } }),
    },
    srs: {
      w: card(2, '2026-11-08', '2026-11-04T00:00:00Z', 'dev-c'),
      v: card(1, '2026-11-09', T0, 'dev-a', 2),
      u: card(0, '2026-11-05', T0, 'dev-b'),
    },
    // Cùng kỷ lục với mayB nhưng lập sớm hơn: kiểm luật hoà
    typingBest: { wpm: 30, accuracy: 0.95, at: '2026-11-02T00:00:00Z' },
    decor: { bonus: { b3: '2026-11-05T00:00:00Z' }, room: { updatedAt: T0, updatedBy: '' } },
    // Cùng rương tuần với mayA, cùng lúc nhận nhưng khác nội dung: kiểm luật hoà
    claims: { 'week:2026-11-02': claim('2026-11-04T00:00:00Z', 3, ['d1']) },
  }),
  // Phòng cùng lúc sửa với mayB nhưng khác máy, khác đồ: kiểm luật hoà của "sửa sau cùng"
  mayD: doc({
    decor: { bonus: {}, room: { shelf: 'lamp', updatedAt: '2026-11-04T00:00:00Z', updatedBy: 'dev-a' } },
  }),
  // Hồ sơ Hạt: sửa hồ sơ trước mayC, nên gộp với mayC ra Cây; mọi gói đều là gói 4
  mayHat: doc({
    profile: { ageGroup: 'hat', avatar: 'fox', updatedAt: '2026-11-02T00:00:00Z', updatedBy: 'dev-d' },
    levels: { 'en-r1-abc1': { bestStars: 2, firstDoneAt: '2026-11-02T00:00:00Z' } },
    activeDays: ['2026-11-02'],
    byDevice: { 'dev-d': counters({ plays: { 'en-r1-abc1': 1 } }) },
  }),
};
const names = Object.keys(samples);
const pairs = names.flatMap((a) => names.map((b) => [a, b] as const));
const triples = pairs.flatMap(([a, b]) => names.map((c) => [a, b, c] as const));
const s = (name: string) => samples[name]!;

describe('mergeProgress — gói 6 (engagement design §2.1)', () => {
  it('Hạt Sáng max theo ngày của từng máy; vùng thử hợp theo ngày; vượt vùng giữ lần sớm; đèn bản sửa sau cùng', () => {
    const merged = mergeProgress(s('mayA'), s('mayB'));
    expect(merged.byDevice['dev-a']).toMatchObject({
      xp: { '2026-11-03': 20, '2026-11-02': 5 },
      xpTotal: 40,
      skipTries: { '2026-11-03': ['en-r2', 'en-r3'] },
    });
    expect(merged.byDevice['dev-b']).toMatchObject({ xp: { '2026-11-04': 7 }, xpTotal: 7 });
    expect(merged.byDevice['dev-b']).not.toHaveProperty('skipTries');
    expect(merged.skips).toEqual({
      'en-r2': { at: '2026-11-03T10:00:00+07:00', score: 12 },
      'en-r3': { at: '2026-11-04T00:00:00Z', score: 11 },
    });
    expect(merged.energy).toMatchObject({ lamps: 5, updatedBy: 'dev-b' });
  });

  it('cùng lúc vượt cùng vùng: so nội dung để thứ tự gộp không đổi kết quả', () => {
    const a = doc({ skips: { r: { at: T0, score: 10 } } });
    const b = doc({ skips: { r: { at: T0, score: 12 } } });
    expect(mergeProgress(a, b).skips).toEqual(mergeProgress(b, a).skips);
  });

  it('khoá trùng tên thuộc tính kế thừa (constructor, toString) vẫn gộp đúng, thứ tự không đổi kết quả', () => {
    const a = doc({ skips: { r1: { at: T0, score: 10 } } });
    const b = doc({ skips: { constructor: { at: T0, score: 11 }, toString: { at: T0, score: 12 } } });
    const ab = mergeProgress(a, b).skips;
    expect(Object.keys(ab!).sort()).toEqual(['constructor', 'r1', 'toString']);
    expect(ab!.constructor).toEqual({ at: T0, score: 11 });
    expect(mergeProgress(b, a).skips).toEqual(ab);
  });

  it('gói không có trường gói 6 thì kết quả cũng không có', () => {
    const merged = mergeProgress(doc(), doc({ byDevice: { d: counters({}) } }));
    expect(merged).not.toHaveProperty('skips');
    expect(merged).not.toHaveProperty('energy');
    expect(merged.byDevice.d).toEqual(counters({}));
  });

  it('keepNewSettings: gói 5 giữ mục tiêu ngày / công tắc đèn theo gói đang lưu; gói 6 không giữ gì; gói 3 giữ cả hai đời', () => {
    const stored = doc({
      settings: { rate: 1, playLimit: 10, dailyGoal: 60, energyOn: false, updatedAt: T0, updatedBy: 'dev-a' },
    });
    const old = doc({
      settings: { rate: 0.8, playLimit: 20, updatedAt: '2026-11-05T00:00:00Z', updatedBy: 'dev-old' },
    });
    expect(keepNewSettings(old, stored, 5).settings).toEqual({
      rate: 0.8,
      playLimit: 20,
      dailyGoal: 60,
      energyOn: false,
      updatedAt: '2026-11-05T00:00:00Z',
      updatedBy: 'dev-old',
    });
    expect(keepNewSettings(old, stored, 6).settings).toEqual(old.settings);
    expect(keepNewSettings(old, stored, 3).settings).toEqual({
      rate: 0.8,
      playLimit: 10,
      dailyGoal: 60,
      energyOn: false,
      updatedAt: '2026-11-05T00:00:00Z',
      updatedBy: 'dev-old',
    });
  });
});

describe('mergeProgress — dấu sửa ở tương lai (chốt 2026-12-15)', () => {
  const ahead = '2027-06-01T00:00:00.000Z';
  const readAt = new Date('2026-11-02T00:00:00.000Z');
  const later = '2026-11-02T01:00:00.000Z';
  const edits = (updatedAt: string, updatedBy: string, lamps: number, rate: number) =>
    doc({
      profile: { ageGroup: 'choi', avatar: updatedBy, updatedAt, updatedBy },
      settings: { rate, updatedAt, updatedBy },
      srs: { 'en-dog': card(lamps % 5, '2026-11-03', updatedAt, updatedBy) },
      decor: { bonus: {}, room: { shelf: updatedBy, updatedAt, updatedBy } },
      energy: { lamps, at: updatedAt, updatedAt, updatedBy },
    });
  const read = (d: ProgressDoc) => migrateProgress(JSON.parse(JSON.stringify(d)), readAt) as ProgressDoc;

  it('chưa kẹp thì bản của máy chạy giờ trước thắng cả bản sửa thật sau nó', () => {
    const merged = mergeProgress(edits(ahead, 'dev-ahead', 1, 0.5), edits(later, 'dev-b', 4, 1.2));
    expect(merged.energy!.updatedBy).toBe('dev-ahead');
  });

  it('đọc qua migrateProgress (kẹp về giờ đọc) rồi gộp: bản sửa thật sau đó thắng ở mọi trường', () => {
    const fast = read(edits(ahead, 'dev-ahead', 1, 0.5));
    const real = read(edits(later, 'dev-b', 4, 1.2));
    for (const merged of [mergeProgress(fast, real), mergeProgress(real, fast)]) {
      expect(merged.profile.updatedBy).toBe('dev-b');
      expect(merged.settings).toMatchObject({ rate: 1.2, updatedBy: 'dev-b' });
      expect(merged.srs['en-dog']!.updatedBy).toBe('dev-b');
      expect(merged.decor!.room).toMatchObject({ shelf: 'dev-b' });
      expect(merged.energy).toMatchObject({ lamps: 4, updatedBy: 'dev-b' });
    }
  });

  it('máy chạy giờ trước dời gói của mình theo độ lệch: bản sửa lúc chờ phản hồi giữ; gửi lại gói không đổi thì bản của máy khác giữ', () => {
    // Giờ máy = giờ thật + `offset`; lần 1 gửi lúc giờ máy = `ahead`, máy chủ đọc lúc `readAt`
    const offset = Date.parse(ahead) - readAt.getTime();
    const local = edits(ahead, 'dev-ahead', 1, 0.5);
    const stored1 = read(local);
    // Trong lúc chờ phản hồi, máy sửa tiếp (giờ máy muộn hơn lúc gửi)
    const pending = new Date(Date.parse(ahead) + 60_000).toISOString();
    const edited = { ...local, settings: { rate: 0.7, updatedAt: pending, updatedBy: 'dev-ahead' } };
    const mine = mergeProgress(shiftOwnStamps(edited, 'dev-ahead', {}, offset), stored1);
    expect(mine.settings).toMatchObject({ rate: 0.7 });
    expect(mergeProgress(stored1, shiftOwnStamps(edited, 'dev-ahead', {}, offset)).settings).toEqual(mine.settings);
    // Máy khác sửa sau đó; lần 2 tới máy chủ một giờ sau bản sửa của máy khác
    const sync2 = new Date(Date.parse(later) + 60 * 60_000);
    const upload = (d: ProgressDoc) => migrateProgress(JSON.parse(JSON.stringify(d)), sync2) as ProgressDoc;
    const stored2 = mergeProgress(upload(mine), upload(edits(later, 'dev-b', 4, 1.2)));
    const merged = mergeProgress(stored2, upload(mine));
    expect(merged.settings).toMatchObject({ rate: 1.2, updatedBy: 'dev-b' });
    expect(merged.energy).toMatchObject({ lamps: 4, updatedBy: 'dev-b' });
    expect(merged.profile.updatedBy).toBe('dev-b');
    // Không dời ở máy: mốc tương lai bị máy chủ kẹp về giờ lần 2 và lại thắng
    expect(mergeProgress(stored2, upload(local)).settings).toMatchObject({ rate: 0.5, updatedBy: 'dev-ahead' });
  });

  it('bản đã kẹp vẫn thắng bản sửa cũ hơn giờ đọc', () => {
    const fast = read(edits(ahead, 'dev-ahead', 1, 0.5));
    const old = read(edits(T0, 'dev-b', 4, 1.2));
    expect(mergeProgress(old, fast).energy).toMatchObject({ lamps: 1, updatedAt: readAt.toISOString() });
  });
});

describe('recordTypingBest (phase-2 design §2.5)', () => {
  const best = (wpm: number, accuracy: number, at = T0) => ({ wpm, accuracy, at });

  it('chưa có kỷ lục thì ghi; cao hơn thì thay; thấp hơn hoặc bằng thì giữ gói cũ (cùng đối tượng)', () => {
    const first = recordTypingBest(doc(), best(20, 0.9));
    expect(first.typingBest).toEqual(best(20, 0.9));
    const higher = recordTypingBest(first, best(25, 0.5, '2026-11-02T00:00:00Z'));
    expect(higher.typingBest).toEqual(best(25, 0.5, '2026-11-02T00:00:00Z'));
    expect(recordTypingBest(higher, best(24, 1))).toBe(higher);
    // Bằng wpm thì độ chính xác cao hơn thắng; bằng hết thì lần lập sớm hơn (luật gộp)
    expect(recordTypingBest(higher, best(25, 0.6, '2026-11-03T00:00:00Z')).typingBest!.accuracy).toBe(0.6);
    expect(recordTypingBest(higher, best(25, 0.5, '2026-11-03T00:00:00Z'))).toBe(higher);
  });

  it('kết quả ngoài khoảng bị bỏ; kỷ lục cũ hỏng thì kết quả hợp lệ thay chỗ', () => {
    const start = doc({ typingBest: best(20, 0.9) });
    expect(recordTypingBest(start, best(201, 0.9))).toBe(start);
    expect(recordTypingBest(start, best(30, 1.5))).toBe(start);
    const broken = doc({ typingBest: best(999, 0.9) });
    expect(recordTypingBest(broken, best(10, 0.5)).typingBest).toEqual(best(10, 0.5));
    expect(recordTypingBest(broken, best(-1, 0.5))).toBe(broken);
  });

  it('ghi trên máy rồi gộp với máy khác: cùng kết quả như gộp hai kỷ lục', () => {
    const mine = recordTypingBest(doc(), best(30, 0.8));
    const theirs = doc({ typingBest: best(28, 1) });
    expect(mergeProgress(mine, theirs).typingBest).toEqual(best(30, 0.8));
    expect(recordTypingBest(theirs, best(30, 0.8)).typingBest).toEqual(mergeProgress(theirs, mine).typingBest);
  });
});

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
      // Gói 4: kỷ lục không giảm, không mất đồ thưởng
      if (source.typingBest) expect(merged.typingBest!.wpm).toBeGreaterThanOrEqual(source.typingBest.wpm);
      expect(Object.keys(merged.decor?.bonus ?? {})).toEqual(
        expect.arrayContaining(Object.keys(source.decor?.bonus ?? {})),
      );
      // Gói 5: không mất rương nào, mỗi khoá một rương
      expect(Object.keys(merged.claims ?? {})).toEqual(expect.arrayContaining(Object.keys(source.claims ?? {})));
      // Gói 6: Hạt Sáng theo máy không giảm, không mất vùng đã vượt
      for (const [device, c] of Object.entries(source.byDevice)) {
        for (const [day, xp] of Object.entries(c.xp ?? {}))
          expect(merged.byDevice[device]!.xp![day]).toBeGreaterThanOrEqual(xp);
        expect(merged.byDevice[device]!.xpTotal ?? 0).toBeGreaterThanOrEqual(c.xpTotal ?? 0);
      }
      expect(Object.keys(merged.skips ?? {})).toEqual(expect.arrayContaining(Object.keys(source.skips ?? {})));
    }
  });

  it('gửi lại cùng gói nhiều lần không đếm trùng', () => {
    const once = mergeProgress(s('mayA'), s('mayB'));
    expect(mergeProgress(mergeProgress(once, s('mayB')), s('mayB'))).toEqual(once);
  });
});
