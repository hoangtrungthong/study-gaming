import { afterEach, describe, expect, it } from 'vitest';
import { TIERS, regions as realRegions, showDraftRegions } from '../regions';
import type { BoardRegion, Level, Region } from '../types';
import { emptyProgress } from './migrate';
import type { ProgressDoc } from './types';
import { isBossLevel, levelAfter, levelStates, nextLevelId, openLevelIds, tierStates } from './unlock';

const base = (ageGroup: 'mam' | 'choi' | 'cay' = 'choi'): ProgressDoc =>
  emptyProgress({
    profileId: 'p1',
    deviceId: 'dev-a',
    now: new Date(2026, 10, 1, 9),
    ageGroup,
    avatar: 'fox',
    settings: {},
  });
const withDone = (doc: ProgressDoc, ids: Record<string, 1 | 2 | 3>): ProgressDoc => ({
  ...doc,
  levels: Object.fromEntries(Object.entries(ids).map(([id, bestStars]) => [id, { bestStars, firstDoneAt: 'x' }])),
});
const lv = (id: string): Level => ({ id, game: 'match', items: ['en-apple'] });
const region = (id: string, order: number, levels: string[], extra: Partial<Region> = {}): Region => ({
  id,
  subject: 'en',
  order,
  titleVi: id,
  titleTarget: id,
  levels: levels.map(lv),
  ...extra,
});
const regionOf = (id: string): Region => realRegions.en.find((r) => r.id === id)!;
const map = [region('r1', 1, ['a1', 'a2', 'a3']), region('r2', 2, ['b1', 'b2'])];
const states = (doc: ProgressDoc, list: Region[] = map) => levelStates(doc, 'en', list);
const stateOf = (doc: ProgressDoc, list: Region[] = map) =>
  Object.fromEntries(Object.values(states(doc, list).levels).map((l) => [l.levelId, l.state]));

const tiersBackup = [...TIERS.en];
afterEach(() => {
  TIERS.en = [...tiersBackup];
  showDraftRegions(false);
});

describe('levelStates', () => {
  it('hồ sơ mới: chỉ màn đầu của vùng đầu mở', () => {
    expect(stateOf(base())).toEqual({ a1: 'open', a2: 'locked', a3: 'locked', b1: 'locked', b2: 'locked' });
    expect(states(base()).nextLevelId).toBe('a1');
    expect(states(base()).regions.r1!.state).toBe('open');
    expect(states(base()).regions.r2!.state).toBe('locked');
  });

  it('xong màn trước thì mở màn sau, màn đã xong có sao tốt nhất', () => {
    const s = states(withDone(base(), { a1: 1 }));
    expect(s.levels.a1).toEqual({ levelId: 'a1', regionId: 'r1', tier: 'A1', state: 'done', bestStars: 1 });
    expect(s.levels.a2!.state).toBe('open');
    expect(s.levels.a2!.bestStars).toBeUndefined();
    expect(s.levels.a3!.state).toBe('locked');
    expect(s.nextLevelId).toBe('a2');
  });

  it('xong màn cuối của vùng trước thì mở vùng sau; xong hết vùng là done', () => {
    const s = states(withDone(base(), { a1: 3, a2: 2, a3: 1 }));
    expect(s.regions.r1!.state).toBe('done');
    expect(s.regions.r2!.state).toBe('open');
    expect(s.levels.b1!.state).toBe('open');
    expect(s.nextLevelId).toBe('b1');
  });

  it('xong hết đảo thì không còn màn tiếp', () => {
    const doc = withDone(base(), { a1: 3, a2: 3, a3: 3, b1: 3, b2: 3 });
    expect(nextLevelId(doc, 'en', map)).toBeNull();
    expect(tierStates(doc, 'en', map)[0]!.state).toBe('done');
  });

  it('nội dung chèn màn mới vào giữa vùng: màn cũ vẫn xong, màn mới mở vì màn trước đã xong', () => {
    const doc = withDone(base(), { a1: 2, a2: 2 });
    const inserted = [region('r1', 1, ['a1', 'new', 'a2', 'a3']), region('r2', 2, ['b1', 'b2'])];
    expect(stateOf(doc, inserted)).toMatchObject({ a1: 'done', new: 'open', a2: 'done', a3: 'open' });
    expect(states(doc, inserted).nextLevelId).toBe('new');
  });

  it('chèn vùng mới phía trước: vùng có màn đã xong không bị khoá lại', () => {
    const doc = withDone(base(), { a1: 2 });
    const list = [region('r0', 0, ['z1', 'z2']), ...map];
    const s = states(doc, list);
    expect(s.regions.r0!.state).toBe('open');
    expect(s.regions.r1!.state).toBe('open');
    expect(s.levels.a2!.state).toBe('open');
    expect(s.levels.z2!.state).toBe('locked');
  });

  it('nội dung nối màn vào cuối vùng trước: vùng sau đã mở mà chưa chơi không bị khoá lại (Yêu cầu 4.2)', () => {
    const doc = withDone(base(), { a1: 2, a2: 2, a3: 1 });
    const appended = [region('r1', 1, ['a1', 'a2', 'a3', 'a4']), region('r2', 2, ['b1', 'b2'])];
    const released = ['a1', 'a2', 'a3', 'b1', 'b2', 'a4'];
    expect(levelStates(doc, 'en', appended, released).levels.b1!.state).toBe('open');
    expect(levelStates(doc, 'en', appended, released).levels.a4!.state).toBe('open');
    expect(levelStates(doc, 'en', appended, released).regions.r2!.state).toBe('open');
    // Màn nối thêm phát hành trước vùng sau (cùng đợt, theo thứ tự bản đồ) thì vẫn là cổng của vùng sau.
    expect(levelStates(doc, 'en', appended, ['a1', 'a2', 'a3', 'a4', 'b1', 'b2']).levels.b1!.state).toBe('locked');
  });

  it('bản đồ thật: thêm en-r1-l7 (chưa phát hành) không khoá lại en-r2-l1 đã mở', () => {
    const ids = Array.from({ length: 6 }, (_, i) => `en-r1-l${i + 1}`);
    const doc = withDone(base(), Object.fromEntries(ids.map((id) => [id, 3 as const])));
    const real = levelStates(doc, 'en').regions['en-r1']!;
    const list = [{ ...regionOf('en-r1'), levels: [...regionOf('en-r1').levels, lv('en-r1-l7')] }, regionOf('en-r2')];
    expect(real.state).toBe('done');
    const s = levelStates(doc, 'en', list);
    expect(s.levels['en-r2-l1']!.state).toBe('open');
    expect(s.levels['en-r1-l7']!.state).toBe('open');
  });

  it('bỏ vùng draft và vùng không có màn, xếp vùng theo order', () => {
    const list = [region('r2', 2, ['b1']), region('rd', 1, ['d1'], { status: 'draft' }), region('re', 0, []), map[0]!];
    const s = states(base(), list);
    expect(Object.keys(s.regions)).toEqual(['r1', 'r2']);
    expect(s.levels.d1).toBeUndefined();
    expect(Object.keys(s.levels)).toEqual(['a1', 'a2', 'a3', 'b1']);
  });

  it('xem trước bản nháp: vùng draft hiện theo order, mọi màn của nó mở sẵn; vùng đã duyệt giữ luật mở', () => {
    showDraftRegions(true);
    const list = [map[0]!, map[1]!, region('rd', 3, ['d1', 'd2'], { status: 'draft' })];
    const s = states(withDone(base(), { d1: 2 }), list);
    expect(Object.keys(s.regions)).toEqual(['r1', 'r2', 'rd']);
    expect(stateOf(withDone(base(), { d1: 2 }), list)).toEqual({
      a1: 'open',
      a2: 'locked',
      a3: 'locked',
      b1: 'locked',
      b2: 'locked',
      d1: 'done',
      d2: 'open',
    });
    expect(s.regions.rd!.state).toBe('open');
    expect(s.nextLevelId).toBe('a1');
  });

  it('xem trước bản nháp: vùng draft không làm cổng, vùng đã duyệt khoá / mở như bản phát hành', () => {
    const first = [region('rd', 1, ['d1'], { status: 'draft' }), region('r2', 2, ['b1'])];
    const middle = [map[0]!, region('rd', 2, ['d1'], { status: 'draft' }), region('r3', 3, ['b1'])];
    const off = [stateOf(base(), first), stateOf(withDone(base(), { d1: 2 }), middle)];
    showDraftRegions(true);
    // Vùng draft đứng đầu: vùng đã duyệt sau nó vẫn mở như khi tắt xem trước
    expect(stateOf(base(), first)).toEqual({ d1: 'open', b1: off[0]!.b1 });
    expect(off[0]!.b1).toBe('open');
    // Vùng draft ở giữa: xong màn draft không mở vùng sau; cổng vẫn là màn cuối vùng đã duyệt phía trước
    expect(stateOf(withDone(base(), { d1: 2 }), middle).b1).toBe('locked');
    expect(off[1]!.b1).toBe('locked');
    expect(stateOf(withDone(base(), { a1: 1, a2: 1, a3: 1 }), middle).b1).toBe('open');
  });

  it('đổi nhóm tuổi không đổi trạng thái màn', () => {
    const done = { a1: 2, a2: 1 } as const;
    expect(states(withDone(base('mam'), done))).toEqual(states(withDone(base('cay'), done)));
  });

  it('mặc định đọc bản đồ thật của đảo', () => {
    const s = levelStates(base(), 'en');
    expect(s.nextLevelId).toBe('en-r1-l1');
    expect(s.levels['en-r2-l1']!.state).toBe('locked');
    expect(nextLevelId(base(), 'ja')).toBe('ja-r1-l1');
    expect(tierStates(base(), 'it')[0]!.tier).toBe('kids');
  });
});

describe('tierStates', () => {
  const tiered = [
    region('r1', 1, ['a1', 'a2']),
    region('r2', 2, ['b1']),
    region('r3', 3, ['c1'], { tier: 'A2' }),
    region('r4', 4, ['d1'], { tier: 'B1' }),
  ];

  it('tầng đầu mở, tầng sau khoá tới khi xong màn cuối của vùng cuối tầng trước', () => {
    TIERS.en = ['A1', 'A2', 'B1'];
    expect(tierStates(base(), 'en', tiered).map((t) => t.state)).toEqual(['open', 'locked', 'locked']);
    const half = withDone(base(), { a1: 1, a2: 1 });
    expect(tierStates(half, 'en', tiered).map((t) => t.state)).toEqual(['open', 'locked', 'locked']);
    const s = levelStates(withDone(base(), { a1: 1, a2: 1, b1: 1 }), 'en', tiered);
    expect(s.tiers.map((t) => t.state)).toEqual(['done', 'open', 'locked']);
    expect(s.levels.c1!.state).toBe('open');
    expect(s.levels.d1!.state).toBe('locked');
    expect(s.nextLevelId).toBe('c1');
  });

  it('tầng có màn đã xong luôn mở dù tầng trước chưa xong', () => {
    TIERS.en = ['A1', 'A2', 'B1'];
    const s = tierStates(withDone(base(), { d1: 2 }), 'en', tiered);
    expect(s.map((t) => t.state)).toEqual(['open', 'locked', 'done']);
  });

  it('nội dung nối vùng vào cuối tầng trước: tầng sau đã mở không bị khoá lại', () => {
    TIERS.en = ['A1', 'A2', 'B1'];
    const doc = withDone(base(), { a1: 1, a2: 1, b1: 1 });
    const grown = [...tiered, region('r2b', 2.5, ['e1'])];
    const released = ['a1', 'a2', 'b1', 'c1', 'd1', 'e1'];
    const s = levelStates(doc, 'en', grown, released);
    expect(s.tiers.map((t) => t.state)).toEqual(['open', 'open', 'locked']);
    expect(s.levels.c1!.state).toBe('open');
    expect(s.levels.e1!.state).toBe('open');
  });

  it('tầng chưa có vùng không chặn tầng sau', () => {
    TIERS.en = ['A1', 'X', 'A2'];
    const done = tierStates(withDone(base(), { a1: 1, a2: 1, b1: 1 }), 'en', tiered);
    expect(done.map((t) => [t.tier, t.state])).toEqual([
      ['A1', 'done'],
      ['X', 'open'],
      ['A2', 'open'],
    ]);
    expect(tierStates(base(), 'en', tiered)[1]).toEqual({ tier: 'X', state: 'locked', regions: [] });
  });
});

describe('openLevelIds / levelAfter', () => {
  it('màn đã mở gồm màn đã xong và màn đang mở, không có màn khoá', () => {
    expect(openLevelIds(states(base()))).toEqual(['a1']);
    expect(openLevelIds(states(withDone(base(), { a1: 3, a2: 1 })))).toEqual(['a1', 'a2', 'a3']);
  });

  it('màn tiếp là màn ngay sau theo bản đồ, sang vùng sau khi hết vùng; còn khoá hoặc hết màn thì null', () => {
    const fresh = states(base());
    expect(levelAfter(fresh, 'a1')).toBeNull();
    const s = states(withDone(base(), { a1: 3, a2: 2, a3: 3 }));
    expect(levelAfter(s, 'a1')).toBe('a2');
    expect(levelAfter(s, 'a3')).toBe('b1');
    expect(levelAfter(s, 'b1')).toBeNull();
    const all = states(withDone(base(), { a1: 3, a2: 3, a3: 3, b1: 3, b2: 3 }));
    expect(levelAfter(all, 'b2')).toBeNull();
    expect(levelAfter(all, 'khong-co')).toBeNull();
  });
});

describe('màn trùm (phase-2 design §5.3, B-3)', () => {
  // Dữ liệu trùm thật dùng `game: 'boss'` (việc 15.1); luật mở chỉ đọc `kind`.
  const boss = (id: string): Level => ({ id, game: 'match', kind: 'boss' });
  const withBoss = (r: Region, id: string): Region => ({ ...r, levels: [...r.levels, boss(id)] });
  const bossMap = [withBoss(region('r1', 1, ['a1', 'a2']), 'r1-boss'), region('r2', 2, ['b1', 'b2'])];

  it('isBossLevel chỉ nhận kind boss', () => {
    expect(isBossLevel(boss('x'))).toBe(true);
    expect(isBossLevel(lv('x'))).toBe(false);
  });

  it('bản đồ thật: gói có en-r1 xong 6 màn, thêm en-r1-l7 trùm: en-r1 vẫn done, en-r2 vẫn mở, Chơi tiếp sang en-r2', () => {
    const ids = Array.from({ length: 6 }, (_, i) => `en-r1-l${i + 1}`);
    const doc = withDone(base(), Object.fromEntries(ids.map((id) => [id, 3 as const])));
    const before = levelStates(doc, 'en');
    const list = [withBoss(regionOf('en-r1'), 'en-r1-l7'), regionOf('en-r2')];
    // Mã trùm nối cuối danh sách phát hành (mặc định), hoặc phát hành ngay trước en-r2: đều không thành cổng.
    const r2 = regionOf('en-r2').levels.map((l) => l.id);
    for (const released of [undefined, [...ids, 'en-r1-l7', ...r2]]) {
      const s = levelStates(doc, 'en', list, released);
      expect(s.regions['en-r1']!.state).toBe('done');
      expect(s.regions['en-r2']!.state).toBe('open');
      expect(s.levels['en-r2-l1']!.state).toBe('open');
      expect(s.levels['en-r1-l7']).toEqual({
        levelId: 'en-r1-l7',
        regionId: 'en-r1',
        tier: 'A1',
        state: 'open',
        boss: true,
      });
      expect(s.nextLevelId).toBe('en-r2-l1');
      expect(s.levels['en-r1-l6']).toEqual(before.levels['en-r1-l6']);
    }
  });

  it('trùm mở khi màn trước nó xong; vùng xong không cần trùm; vùng sau mở', () => {
    expect(stateOf(base(), bossMap)).toEqual({
      a1: 'open',
      a2: 'locked',
      'r1-boss': 'locked',
      b1: 'locked',
      b2: 'locked',
    });
    const s = states(withDone(base(), { a1: 3, a2: 2 }), bossMap);
    expect(s.regions.r1!.state).toBe('done');
    expect(s.levels['r1-boss']!.state).toBe('open');
    expect(s.levels.b1!.state).toBe('open');
    expect(s.nextLevelId).toBe('b1');
    expect(openLevelIds(s)).toEqual(['a1', 'a2', 'r1-boss', 'b1']);
  });

  it('thắng trùm: trùm done có sao, vùng vẫn done', () => {
    const s = states(withDone(base(), { a1: 3, a2: 2, 'r1-boss': 1 }), bossMap);
    expect(s.levels['r1-boss']).toMatchObject({ state: 'done', bestStars: 1, boss: true });
    expect(s.regions.r1!.state).toBe('done');
    expect(s.nextLevelId).toBe('b1');
  });

  it('Chơi tiếp không dừng ở trùm: hết màn thường của đảo thì null dù trùm chưa chơi, tầng vẫn done', () => {
    const doc = withDone(base(), { a1: 3, a2: 3, b1: 3, b2: 3 });
    const list = [bossMap[0]!, withBoss(bossMap[1]!, 'r2-boss')];
    expect(nextLevelId(doc, 'en', list)).toBeNull();
    expect(tierStates(doc, 'en', list)[0]!.state).toBe('done');
  });

  it('Màn tiếp bỏ qua trùm: từ màn cuối vùng hoặc từ trùm đều sang màn đầu vùng sau', () => {
    const s = states(withDone(base(), { a1: 3, a2: 3 }), bossMap);
    expect(levelAfter(s, 'a1')).toBe('a2');
    expect(levelAfter(s, 'a2')).toBe('b1');
    expect(levelAfter(s, 'r1-boss')).toBe('b1');
    const last = states(withDone(base(), { a1: 3, a2: 3, b1: 3, b2: 3 }), [
      bossMap[0]!,
      withBoss(bossMap[1]!, 'r2-boss'),
    ]);
    expect(levelAfter(last, 'b2')).toBeNull();
  });

  it('trùm cuối tầng không là cổng tầng sau, kể cả phát hành trước vùng tầng sau', () => {
    TIERS.en = ['A1', 'A2'];
    const list = [bossMap[0]!, region('r3', 3, ['c1'], { tier: 'A2' })];
    const doc = withDone(base(), { a1: 1, a2: 1 });
    for (const released of [undefined, ['a1', 'a2', 'r1-boss', 'c1']]) {
      const s = levelStates(doc, 'en', list, released);
      expect(s.tiers.map((t) => t.state)).toEqual(['done', 'open']);
      expect(s.levels.c1!.state).toBe('open');
      expect(s.nextLevelId).toBe('c1');
    }
  });
});

describe('vùng đã vượt (engagement design §5, chốt 2026-12-15)', () => {
  const skip = (doc: ProgressDoc, ...ids: string[]): ProgressDoc => ({
    ...doc,
    skips: Object.fromEntries(ids.map((id) => [id, { at: '2026-12-15T00:00:00.000Z', score: 11 }])),
  });
  const three = [...map, region('r3', 3, ['c1', 'c2'])];
  const bossy: Region[] = [
    region('r1', 1, ['a1']),
    { ...region('r2', 2, ['b1', 'b2']), levels: [lv('b1'), lv('b2'), { id: 'r2-boss', game: 'match', kind: 'boss' }] },
  ];

  it('màn thường của vùng vượt là skipped, vùng sau mở luôn; vùng vượt chưa done', () => {
    const s = states(skip(base(), 'r2'), three);
    expect(s.levels.b1!.state).toBe('skipped');
    expect(s.levels.b2!.state).toBe('skipped');
    expect(s.regions.r2!.state).toBe('open');
    expect(s.levels.c1!.state).toBe('open');
    expect(s.levels.c2!.state).toBe('locked');
    // Màn mở chưa xong đứng trước màn đã vượt
    expect(s.nextLevelId).toBe('a1');
  });

  it('màn đã chơi trong vùng vượt vẫn là done với sao', () => {
    const s = states(skip(withDone(base(), { b1: 2 }), 'r2'), three);
    expect(s.levels.b1).toMatchObject({ state: 'done', bestStars: 2 });
    expect(s.levels.b2!.state).toBe('skipped');
  });

  it('hết màn mở thì "Chơi tiếp" tới màn đã vượt đầu tiên', () => {
    const doc = skip(withDone(base(), { a1: 3, a2: 3, a3: 3, c1: 3, c2: 3 }), 'r2');
    expect(states(doc, three).nextLevelId).toBe('b1');
  });

  it('màn trùm của vùng vượt mở (màn trước nó đã vượt), không thành skipped', () => {
    const s = states(skip(base(), 'r2'), bossy);
    expect(s.levels['r2-boss']).toMatchObject({ state: 'open', boss: true });
    expect(openLevelIds(s)).toEqual(['a1', 'b1', 'b2', 'r2-boss']);
  });

  it('vượt vùng đầu tầng sau mở tầng đó; vùng draft không vượt được', () => {
    TIERS.en = ['A1', 'A2'];
    const list = [region('r1', 1, ['a1']), region('r2', 2, ['b1'], { tier: 'A2' })];
    const t = tierStates(skip(base(), 'r2'), 'en', list);
    expect(t[1]!.state).toBe('open');
    expect(t[1]!.regions[0]!.levels[0]!.state).toBe('skipped');
    showDraftRegions(true);
    const draft = [region('r1', 1, ['a1']), region('r2', 2, ['b1'], { status: 'draft' })];
    expect(stateOf(skip(base(), 'r2'), draft).b1).toBe('open');
  });
});

describe('đảo cờ (spec `chess` design §2.2): vùng cờ mẫu, một tầng', () => {
  const boardLv = (id: string, kind?: 'boss'): Level =>
    kind ? { id, game: 'boardboss', kind, puzzles: ['p1'], duel: 'd1' } : { id, game: 'puzzle', puzzles: ['p1'] };
  const boardRegion = (n: number, extra: Partial<BoardRegion> = {}): BoardRegion => ({
    id: `chess-r${n}`,
    island: 'chess',
    order: n,
    titleVi: `Vùng ${n}`,
    levels: [boardLv(`chess-r${n}-l1`), boardLv(`chess-r${n}-l2`), boardLv(`chess-r${n}-l7`, 'boss')],
    ...extra,
  });
  const board = [boardRegion(2), boardRegion(1)];
  const chessStates = (doc: ProgressDoc, list: BoardRegion[] = board) => levelStates(doc, 'chess', list, []);

  it('hồ sơ mới: một tầng `base`, vùng theo `order`, chỉ màn đầu vùng đầu mở', () => {
    const s = chessStates(base());
    expect(s.subject).toBe('chess');
    expect(s.tiers.map((t) => t.tier)).toEqual(['base']);
    expect(s.tiers[0]!.regions.map((r) => r.regionId)).toEqual(['chess-r1', 'chess-r2']);
    expect(s.levels['chess-r1-l1']).toEqual({
      levelId: 'chess-r1-l1',
      regionId: 'chess-r1',
      tier: 'base',
      state: 'open',
    });
    expect(s.levels['chess-r1-l2']!.state).toBe('locked');
    expect(s.regions['chess-r2']!.state).toBe('locked');
    expect(s.nextLevelId).toBe('chess-r1-l1');
  });

  it('xong màn thường của vùng thì vùng done, vùng sau mở; màn trùm không chặn, "Chơi tiếp" bỏ qua trùm', () => {
    const doc = withDone(base(), { 'chess-r1-l1': 3, 'chess-r1-l2': 2 });
    const s = chessStates(doc);
    expect(s.regions['chess-r1']!.state).toBe('done');
    expect(s.levels['chess-r1-l7']).toMatchObject({ state: 'open', boss: true });
    expect(s.levels['chess-r2-l1']!.state).toBe('open');
    expect(nextLevelId(doc, 'chess', board, [])).toBe('chess-r2-l1');
    expect(levelAfter(s, 'chess-r1-l2')).toBe('chess-r2-l1');
    expect(openLevelIds(s)).toEqual(['chess-r1-l1', 'chess-r1-l2', 'chess-r1-l7', 'chess-r2-l1']);
    expect(tierStates(doc, 'chess', board, [])[0]!.state).toBe('open');
  });

  it('vùng cờ `draft` ẩn với người chơi, hiện và mở hết khi xem trước', () => {
    const list = [boardRegion(1), boardRegion(2, { status: 'draft' })];
    expect(Object.keys(chessStates(base(), list).regions)).toEqual(['chess-r1']);
    showDraftRegions(true);
    expect(chessStates(base(), list).levels['chess-r2-l2']!.state).toBe('open');
  });

  it('mặc định đọc vùng của đảo (`regionsOfIsland`): dữ liệu cờ còn rỗng thì không có màn, tầng `base` mở', () => {
    const s = levelStates(base(), 'xiangqi');
    expect(s.levels).toEqual({});
    expect(s.tiers).toEqual([{ tier: 'base', state: 'open', regions: [] }]);
    expect(s.nextLevelId).toBeNull();
  });
});
