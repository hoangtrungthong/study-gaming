import { describe, expect, it } from 'vitest';
import type { DecorFile, DecorItem, Level, Region, RegionDecorItem } from '../types';
import {
  grantBonusDecor,
  nextWeekDecor,
  ownedDecor,
  placeDecor,
  placedDecor,
  regionBonusDue,
  regionDecor,
  weekDecorByClaim,
  weekDecorGiven,
  weekDecorItems,
} from './decor';
import { mergeProgress } from './merge';
import type { LevelProgress, ProgressDoc, RewardClaim } from './types';

const T0 = '2026-11-01T00:00:00.000Z';
const T1 = '2026-11-02T00:00:00.000Z';
const T2 = '2026-11-03T00:00:00.000Z';

const doc = (over: Partial<ProgressDoc> = {}): ProgressDoc => ({
  schema: 6,
  profileId: 'p1',
  createdAt: T0,
  profile: { ageGroup: 'mam', avatar: 'fox', updatedAt: T0, updatedBy: 'dev-a' },
  settings: { updatedAt: T0, updatedBy: 'dev-a' },
  levels: {},
  activeDays: [],
  missions: {},
  introSeen: false,
  hintGiftDays: [],
  byDevice: {},
  srs: {},
  ...over,
});
const done: LevelProgress = { bestStars: 2, firstDoneAt: T0 };
const levelsDone = (...ids: string[]) => Object.fromEntries(ids.map((id) => [id, done]));
const range = (regionId: string, from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => `${regionId}-l${from + i}`);

// Vùng mẫu: r1 có 6 màn thường (chưa có dữ liệu màn trùm); r2 có màn trùm l7 trong dữ liệu; r3 không có màn nào
const level = (id: string, kind?: 'boss'): Level => ({ id, game: 'match', ...(kind && { kind }) });
const region = (id: string, levels: Level[]): Region => ({
  id,
  subject: 'en',
  order: 1,
  titleVi: id,
  titleTarget: id,
  levels,
});
const regionList: Region[] = [
  region(
    'en-r1',
    range('en-r1', 1, 6).map((id) => level(id)),
  ),
  region('en-r2', [...range('en-r2', 1, 2).map((id) => level(id)), level('en-r2-l7', 'boss')]),
  region('en-r3', []),
];
const item = (regionId: string, source: RegionDecorItem['source'], slot: string): RegionDecorItem => ({
  id: `${regionId}-${source}`,
  regionId,
  source,
  emoji: `${regionId}${source}`,
  nameVi: 'đồ',
  slot,
});
const file: DecorFile = {
  slots: ['wall', 'floor', 'shelf'].map((id) => ({ id, nameVi: id })),
  items: [
    item('en-r1', 'region', 'wall'),
    item('en-r1', 'boss', 'floor'),
    item('en-r1', 'bonus', 'shelf'),
    item('en-r2', 'region', 'wall'),
    item('en-r2', 'boss', 'floor'),
    item('en-r2', 'bonus', 'shelf'),
    item('en-r3', 'region', 'wall'),
    item('en-r9', 'region', 'wall'),
  ],
};
const owned = (d: ProgressDoc) => ownedDecor(d, file, regionList);
const edit = (updatedAt: string, updatedBy = 'dev-a') => ({ updatedAt, updatedBy });

describe('ownedDecor (phase-2 design §7.1)', () => {
  it('hồ sơ mới chưa có đồ', () => {
    expect(owned(doc())).toEqual([]);
  });

  it('đồ vùng khi xong mọi màn thường của vùng; thiếu một màn thì chưa có', () => {
    expect(owned(doc({ levels: levelsDone(...range('en-r1', 1, 5)) }))).toEqual([]);
    expect(owned(doc({ levels: levelsDone(...range('en-r1', 1, 6)) }))).toEqual(['en-r1-region']);
  });

  it('đồ trùm khi có levels[<vùng>-l7], kể cả khi vùng chưa xong; màn trùm không tính vào "vùng xong"', () => {
    expect(owned(doc({ levels: levelsDone('en-r1-l7') }))).toEqual(['en-r1-boss']);
    // en-r2 có màn trùm trong dữ liệu: xong 2 màn thường là xong vùng, chưa có đồ trùm khi chưa thắng l7
    expect(owned(doc({ levels: levelsDone('en-r2-l1', 'en-r2-l2') }))).toEqual(['en-r2-region']);
    expect(owned(doc({ levels: levelsDone('en-r2-l7') }))).toEqual(['en-r2-boss']);
  });

  it('đồ thưởng khi có trong decor.bonus; vùng không có màn hoặc không có thật thì không cho đồ vùng', () => {
    const d = doc({ decor: { bonus: { 'en-r2-bonus': T1, 'en-r1-region': T1 }, room: edit(T0) } });
    expect(owned(d)).toEqual(['en-r2-bonus']);
  });

  it('nội dung sau nối thêm màn vào cuối vùng: đồ vùng đã có không mất (chỉ tính 6 màn thường đầu)', () => {
    const longer = [
      region(
        'en-r1',
        range('en-r1', 1, 8).map((id) => level(id)),
      ),
    ];
    const d = doc({ levels: levelsDone(...range('en-r1', 1, 6)) });
    expect(ownedDecor(d, file, longer)).toEqual(['en-r1-region']);
    expect(ownedDecor(doc({ levels: levelsDone(...range('en-r1', 2, 6), 'en-r1-l8') }), file, longer)).toEqual([]);
  });

  it('mặc định đọc data/decor.json và vùng thật', () => {
    const d = doc({ levels: levelsDone(...range('en-r1', 1, 6), 'ja-r1-l7') });
    expect(ownedDecor(d)).toEqual(['en-r1-region', 'ja-r1-boss']);
  });

  it('gộp gói (đồng bộ) không bao giờ mất đồ: đồ của mỗi máy đều có trong gói đã gộp', () => {
    const mayA = doc({ levels: levelsDone(...range('en-r1', 1, 6)) });
    const mayB = doc({
      levels: levelsDone('en-r1-l7', 'en-r2-l1'),
      decor: { bonus: { 'en-r1-bonus': T1 }, room: { floor: 'en-r1-boss', ...edit(T1, 'dev-b') } },
    });
    const mayC = doc({ levels: levelsDone('en-r2-l2'), decor: { bonus: { 'en-r2-bonus': T2 }, room: edit(T0) } });
    const all = [mayA, mayB, mayC];
    for (const a of all) {
      for (const b of all) {
        const merged = owned(mergeProgress(a, b));
        expect(merged).toEqual(expect.arrayContaining([...owned(a), ...owned(b)]));
      }
    }
    // Hai máy mỗi máy xong một nửa vùng en-r2: gộp lại thì có đồ vùng mà từng máy chưa có
    expect(owned(mergeProgress(mergeProgress(mayA, mayB), mayC))).toEqual([
      'en-r1-region',
      'en-r1-boss',
      'en-r1-bonus',
      'en-r2-region',
      'en-r2-bonus',
    ]);
  });
});

describe('regionDecor', () => {
  it('đồ của một vùng theo thứ tự region, boss, bonus', () => {
    expect(regionDecor('en-r1', file).map((i) => i.id)).toEqual(['en-r1-region', 'en-r1-boss', 'en-r1-bonus']);
    expect(regionDecor('it-r5').map((i) => i.source)).toEqual(['region', 'boss', 'bonus']);
    expect(regionDecor('en-r99')).toEqual([]);
  });
});

describe('placeDecor (P2-Q26)', () => {
  const start = doc({ levels: levelsDone(...range('en-r1', 1, 6), 'en-r1-l7') });
  const place = (d: ProgressDoc, slot: string, id: string | null, at = T1, by = 'dev-a') =>
    placeDecor(d, slot, id, edit(at, by), file, regionList);

  it('bày đồ đã có vào đúng ô: đổi ô, ghi dấu sửa cho cả phòng, giữ đồ thưởng; không sửa gói cũ', () => {
    const placed = place(start, 'wall', 'en-r1-region');
    expect(placed.decor).toEqual({ bonus: {}, room: { wall: 'en-r1-region', ...edit(T1) } });
    expect(start.decor).toBeUndefined();
    const both = place(placed, 'floor', 'en-r1-boss', T2, 'dev-b');
    expect(both.decor!.room).toEqual({ wall: 'en-r1-region', floor: 'en-r1-boss', ...edit(T2, 'dev-b') });
    const withBonus = doc({ ...start, decor: { bonus: { 'en-r1-bonus': T0 }, room: edit(T0) } });
    expect(place(withBonus, 'shelf', 'en-r1-bonus').decor).toEqual({
      bonus: { 'en-r1-bonus': T0 },
      room: { shelf: 'en-r1-bonus', ...edit(T1) },
    });
  });

  it('thay đồ trong ô, cất đồ (null) thì ô trống', () => {
    const d = doc({ ...start, levels: { ...start.levels, ...levelsDone('en-r2-l1', 'en-r2-l2') } });
    const first = place(d, 'wall', 'en-r1-region');
    expect(place(first, 'wall', 'en-r2-region', T2).decor!.room).toEqual({ wall: 'en-r2-region', ...edit(T2) });
    expect(place(first, 'wall', null, T2).decor!.room).toEqual(edit(T2));
  });

  it('khoá lạ trong phòng (ô không có thật, khoá của Object.prototype) không được chép theo khi bày đồ', () => {
    const junk = doc({
      ...start,
      decor: { bonus: {}, room: { roof: 'x', floor: 'en-r1-boss', ...edit(T0) } },
    });
    expect(place(junk, 'wall', 'en-r1-region').decor!.room).toEqual({
      floor: 'en-r1-boss',
      wall: 'en-r1-region',
      ...edit(T1),
    });
    const proto: DecorFile = { ...file, slots: [...file.slots, { id: 'constructor', nameVi: 'x' }] };
    expect(placeDecor(start, 'constructor', null, edit(T1), proto, regionList)).toBe(start);
    expect(placedDecor(start, proto, regionList)).toEqual({});
  });

  it('ô lạ, đồ lạ, đồ sai ô, đồ chưa có, không đổi gì: trả lại đúng gói cũ', () => {
    const placed = place(start, 'wall', 'en-r1-region');
    expect(place(start, 'roof', 'en-r1-region')).toBe(start);
    expect(place(start, 'wall', 'en-r1-nope')).toBe(start);
    expect(place(start, 'floor', 'en-r1-region')).toBe(start);
    expect(place(start, 'shelf', 'en-r1-bonus')).toBe(start);
    expect(place(placed, 'wall', 'en-r1-region', T2)).toBe(placed);
    expect(place(start, 'floor', null)).toBe(start);
  });

  it('mặc định dùng data/decor.json', () => {
    const d = doc({ levels: levelsDone(...range('ja-r2', 1, 6)) });
    expect(placeDecor(d, 'ceiling', 'ja-r2-region', edit(T1)).decor!.room).toEqual({
      ceiling: 'ja-r2-region',
      ...edit(T1),
    });
  });

  it('hai máy bày khác nhau: gộp lấy phòng sửa sau cùng cả khối (design §7.1)', () => {
    const a = place(start, 'wall', 'en-r1-region', T1, 'dev-a');
    const b = place(start, 'floor', 'en-r1-boss', T2, 'dev-b');
    expect(mergeProgress(a, b).decor!.room).toEqual(b.decor!.room);
    expect(mergeProgress(b, a).decor!.room).toEqual(b.decor!.room);
  });
});

describe('placedDecor', () => {
  it('chỉ giữ chỗ hợp lệ: đồ có thật, đúng ô, đã có', () => {
    const d = doc({
      levels: levelsDone(...range('en-r1', 1, 6)),
      decor: {
        bonus: {},
        room: { wall: 'en-r1-region', floor: 'en-r1-boss', shelf: 'en-r1-region', roof: 'en-r1-region', ...edit(T1) },
      },
    });
    expect(placedDecor(d, file, regionList)).toEqual({ wall: file.items[0] });
    expect(placedDecor(doc())).toEqual({});
  });
});

describe('grantBonusDecor (P2-Q25, D-1)', () => {
  it('ghi đồ thưởng lúc nhận, giữ phòng; đã có thì giữ lúc nhận cũ (trả đúng gói cũ)', () => {
    const first = grantBonusDecor(doc(), 'en-r1-bonus', T1, file);
    expect(first.decor).toEqual({
      bonus: { 'en-r1-bonus': T1 },
      room: { updatedAt: '1970-01-01T00:00:00.000Z', updatedBy: '' },
    });
    expect(grantBonusDecor(first, 'en-r1-bonus', T2, file)).toBe(first);
    const room = { wall: 'en-r1-region', ...edit(T1) };
    const withRoom = doc({ decor: { bonus: { 'en-r1-bonus': T1 }, room } });
    expect(grantBonusDecor(withRoom, 'en-r2-bonus', T2, file).decor).toEqual({
      bonus: { 'en-r1-bonus': T1, 'en-r2-bonus': T2 },
      room,
    });
  });

  it('đồ lạ hoặc không phải đồ bonus thì không ghi', () => {
    const d = doc();
    expect(grantBonusDecor(d, 'en-r1-region', T1, file)).toBe(d);
    expect(grantBonusDecor(d, 'nope', T1)).toBe(d);
    expect(grantBonusDecor(d, 'it-r1-bonus', T1).decor!.bonus).toEqual({ 'it-r1-bonus': T1 });
  });

  it('phòng trống của đồ thưởng mới thua mọi phòng đã bày khi gộp', () => {
    const placed = placeDecor(
      doc({ levels: levelsDone(...range('en-r1', 1, 6)) }),
      'wall',
      'en-r1-region',
      edit(T1),
      file,
      regionList,
    );
    const granted = grantBonusDecor(doc(), 'en-r1-bonus', T2, file);
    expect(mergeProgress(granted, placed).decor).toEqual({ bonus: { 'en-r1-bonus': T2 }, room: placed.decor!.room });
  });
});

describe('regionBonusDue (D-1)', () => {
  const r1r2 = levelsDone(...range('en-r1', 1, 6), 'en-r2-l1', 'en-r2-l2');

  it('đồ thưởng còn thiếu của vùng đã có đồ vùng; đã nhận thì thôi; lọc theo vùng vừa xong', () => {
    expect(regionBonusDue(doc(), undefined, file, regionList)).toEqual([]);
    expect(regionBonusDue(doc({ levels: r1r2 }), undefined, file, regionList)).toEqual(['en-r1-bonus', 'en-r2-bonus']);
    expect(regionBonusDue(doc({ levels: r1r2 }), ['en-r2'], file, regionList)).toEqual(['en-r2-bonus']);
    const granted = doc({ levels: r1r2, decor: { bonus: { 'en-r1-bonus': T1 }, room: edit(T0) } });
    expect(regionBonusDue(granted, undefined, file, regionList)).toEqual(['en-r2-bonus']);
  });

  it('chỉ thắng màn trùm (chưa xong vùng) thì chưa có đồ thưởng; mặc định đọc file thật', () => {
    expect(regionBonusDue(doc({ levels: levelsDone('en-r2-l7') }), undefined, file, regionList)).toEqual([]);
    expect(regionBonusDue(doc())).toEqual([]);
  });
});

describe('đồ của tuần (learning-loop LL-Q12, việc 9.2)', () => {
  const weekItem = (n: number, slot: string): DecorItem => ({
    id: `week-${n}`,
    source: 'week',
    emoji: `w${n}`,
    nameVi: `tuần ${n}`,
    slot,
  });
  const withWeek: DecorFile = {
    ...file,
    items: [...file.items, weekItem(1, 'wall'), weekItem(2, 'floor'), weekItem(3, 'shelf')],
  };
  const weekClaim = (at: string, decor?: string[]): RewardClaim => ({ at, hints: 3, ...(decor && { decor }) });
  const claims = (entries: Record<string, RewardClaim>) => doc({ claims: entries });
  const ownedWeek = (d: ProgressDoc) => ownedDecor(d, withWeek, regionList);

  it('danh sách đồ của tuần theo thứ tự trong file', () => {
    expect(weekDecorItems(withWeek).map((i) => i.id)).toEqual(['week-1', 'week-2', 'week-3']);
    expect(weekDecorItems(file)).toEqual([]);
  });

  it('đồ ghi trong rương tuần là đã có; rương ngày, rương tuần không có đồ thì không cho đồ', () => {
    expect(ownedWeek(doc())).toEqual([]);
    const d = claims({
      'week:2026-11-02': weekClaim(T1, ['week-2']),
      'week:2026-11-09': weekClaim(T1),
      'day:2026-11-02': { at: T1, hints: 1, decor: ['week-3'] },
    });
    // Một rương tuần có đồ = món đầu danh sách (mã ghi chỉ cho biết rương có đồ)
    expect(ownedWeek(d)).toEqual(['week-1']);
    expect(nextWeekDecor(d, withWeek)).toBe('week-2');
  });

  it('hai máy ghi cùng một món cho hai tuần khác nhau: gộp xong vẫn đủ hai món (bù theo thứ tự)', () => {
    const a = claims({ 'week:2026-11-02': weekClaim(T1, ['week-1']) });
    const b = claims({ 'week:2026-11-09': weekClaim(T2, ['week-1']) });
    const ab = mergeProgress(a, b);
    expect(ownedWeek(ab)).toEqual(['week-1', 'week-2']);
    expect(ownedWeek(mergeProgress(b, a))).toEqual(ownedWeek(ab));
    expect(nextWeekDecor(ab, withWeek)).toBe('week-3');
  });

  it('mã không còn trong file vẫn được bù món khác; hết danh sách thì không còn món kế', () => {
    expect(ownedWeek(claims({ 'week:2026-11-02': weekClaim(T1, ['week-99']) }))).toEqual(['week-1']);
    const all = claims({
      'week:2026-11-02': weekClaim(T1, ['week-1']),
      'week:2026-11-09': weekClaim(T1, ['week-2']),
      'week:2026-11-16': weekClaim(T1, ['week-3']),
    });
    expect(nextWeekDecor(all, withWeek)).toBeUndefined();
  });

  it('weekDecorByClaim: rương tuần có đồ thứ k (theo khoá tăng dần) cho món thứ k trong file, mã ghi không đổi kết quả', () => {
    expect(weekDecorByClaim(doc(), withWeek)).toEqual(new Map());
    const d = claims({
      'week:2026-11-16': weekClaim(T1, ['week-1']),
      'week:2026-11-02': weekClaim(T2, ['week-1']),
      'week:2026-11-09': weekClaim(T1, ['week-99']),
      'week:2026-11-23': weekClaim(T1),
      'day:2026-11-02': { at: T1, hints: 1, decor: ['week-3'] },
    });
    expect([...weekDecorByClaim(d, withWeek)].sort()).toEqual([
      ['week:2026-11-02', 'week-1'],
      ['week:2026-11-09', 'week-2'],
      ['week:2026-11-16', 'week-3'],
    ]);
    // Hết danh sách: rương thứ tư (tuần muộn nhất) không cho món nào
    const over = claims({ ...d.claims, 'week:2026-11-30': weekClaim(T1, ['week-2']) });
    expect([...weekDecorByClaim(over, withWeek)].sort()).toEqual([
      ['week:2026-11-02', 'week-1'],
      ['week:2026-11-09', 'week-2'],
      ['week:2026-11-16', 'week-3'],
    ]);
    expect(ownedWeek(over)).toEqual(['week-1', 'week-2', 'week-3']);
    // Mặc định dùng `data/decor.json`: rương đầu cho món đầu (`week-1`) dù mã ghi là `week-2`
    expect(weekDecorByClaim(claims({ 'week:2026-11-02': weekClaim(T1, ['week-2']) })).get('week:2026-11-02')).toBe(
      'week-1',
    );
  });

  it('gộp không làm mất đồ của tuần: ownedDecor(gộp a, b) chứa mọi đồ của a và của b, và như nhau ở hai thứ tự (ca sinh ra)', () => {
    // Bộ sinh số giả cố định (tất định); lấy bit cao (bit thấp của LCG lặp chu kỳ ngắn)
    let seed = 7;
    const rand = (n: number) => {
      seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
      return (seed >>> 16) % n;
    };
    const weeks = ['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2027-01-04'];
    const ats = ['2026-11-05T00:00:00Z', '2026-11-05T00:00:00+07:00', '2026-11-20T10:00:00Z', '2027-01-05T00:00:00Z'];
    const picks: (string[] | undefined)[] = [undefined, [], ['week-1'], ['week-2'], ['week-3'], ['week-99']];
    const gen = (): ProgressDoc => {
      const entries: Record<string, RewardClaim> = {};
      for (const w of weeks) {
        if (rand(3) === 0) continue;
        const decor = picks[rand(picks.length)];
        entries[`week:${w}`] = { at: ats[rand(ats.length)]!, hints: rand(4), ...(decor && { decor }) };
        // Rương ngày (có cả `decor` lạ) không cho đồ của tuần
        if (rand(2))
          entries[`day:${w}`] = { at: ats[rand(ats.length)]!, hints: 1, ...(rand(2) && { decor: ['week-1'] }) };
      }
      return claims(entries);
    };
    for (let i = 0; i < 500; i++) {
      const a = gen();
      const b = gen();
      const ab = ownedWeek(mergeProgress(a, b));
      expect(ownedWeek(mergeProgress(b, a))).toEqual(ab);
      const owned = new Set(ab);
      for (const id of [...ownedWeek(a), ...ownedWeek(b)]) expect(owned.has(id)).toBe(true);
    }
  });

  it('weekDecorGiven: món rương vừa thêm (món thứ n), cả khi đã có khoá tuần muộn hơn; rương ngày / không có đồ / hết danh sách thì không', () => {
    const later = claims({
      'week:2027-01-04': weekClaim(T1, ['week-1']),
      'week:2026-11-02': weekClaim(T2, ['week-2']),
    });
    // Món thứ k theo khoá của 2026-11-02 là week-1 (đã có từ rương "tương lai"); món rương này vừa thêm là week-2
    expect(weekDecorByClaim(later, withWeek).get('week:2026-11-02')).toBe('week-1');
    expect(weekDecorGiven(later, 'week:2026-11-02', withWeek)).toBe('week-2');
    const d = claims({
      ...later.claims,
      'week:2026-11-09': weekClaim(T1),
      'day:2026-11-02': { at: T1, hints: 1, decor: ['week-3'] },
    });
    expect(weekDecorGiven(d, 'week:2026-11-09', withWeek)).toBeUndefined();
    expect(weekDecorGiven(d, 'day:2026-11-02', withWeek)).toBeUndefined();
    expect(weekDecorGiven(d, 'week:2026-11-16', withWeek)).toBeUndefined();
    const full = claims({
      ...later.claims,
      'week:2026-11-16': weekClaim(T1, ['week-3']),
      'week:2026-11-23': weekClaim(T1, ['week-3']),
    });
    expect(weekDecorGiven(full, 'week:2026-11-23', withWeek)).toBeUndefined();
    // Mặc định dùng `data/decor.json`
    expect(weekDecorGiven(claims({ 'week:2026-11-02': weekClaim(T1, ['week-1']) }), 'week:2026-11-02')).toBe('week-1');
  });

  it('đồ của tuần đã có thì bày được vào đúng ô; chưa có thì không', () => {
    const d = claims({ 'week:2026-11-02': weekClaim(T1, ['week-1']) });
    const placed = placeDecor(d, 'wall', 'week-1', edit(T2), withWeek, regionList);
    expect(placedDecor(placed, withWeek, regionList).wall?.id).toBe('week-1');
    expect(placeDecor(d, 'floor', 'week-2', edit(T2), withWeek, regionList)).toBe(d);
  });

  it('mặc định đọc data/decor.json', () => {
    expect(nextWeekDecor(doc())).toBe('week-1');
  });
});
