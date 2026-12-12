import { describe, expect, it } from 'vitest';
import type { LevelStateInfo, RegionStateInfo, TierStateInfo, UnlockState } from '@study/content';
import { SWING, WAVE, buildPath, stopStyle, stopX, trailD, type PathStop } from './mapPath';

const level = (id: string, state: UnlockState): LevelStateInfo => ({
  levelId: id,
  regionId: id[0]!,
  tier: 'A1',
  state,
});

function region(id: string, states: UnlockState[]): RegionStateInfo {
  const levels = states.map((s, i) => level(`${id}${i + 1}`, s));
  const state: UnlockState = states.every((s) => s === 'done') ? 'done' : states[0] === 'locked' ? 'locked' : 'open';
  return { regionId: id, tier: 'A1', state, levels };
}

const tier = (name: string, state: UnlockState, regions: RegionStateInfo[]): TierStateInfo => ({
  tier: name,
  state,
  regions,
});

const kinds = (stops: PathStop[]) => stops.map((s) => (s.kind === 'level' ? s.level.levelId : 'review'));

describe('buildPath: đường đi của đảo', () => {
  it('lượt ôn đứng ngay trước điểm "bạn ở đây"; độ lệch nối tiếp qua các vùng', () => {
    const tiers = [tier('A1', 'open', [region('a', ['done', 'done', 'open']), region('b', ['locked', 'locked'])])];
    const [t] = buildPath(tiers, 'a3');
    const [a, b] = t!.regions;
    expect(kinds(a!.stops)).toEqual(['a1', 'a2', 'review', 'a3']);
    expect(a!.stops.map((s) => s.offset)).toEqual(WAVE.slice(0, 4));
    expect(b!.stops.map((s) => s.offset)).toEqual(WAVE.slice(4, 6));
    // Số thứ tự màn trong vùng không đếm lượt ôn
    expect(a!.stops.flatMap((s) => (s.kind === 'level' ? [s.n] : []))).toEqual([1, 2, 3]);
    // Đã qua: hai màn xong và lượt ôn đứng trước "bạn ở đây"
    expect(a!.reached).toBe(3);
    expect(b!.reached).toBe(0);
  });

  it('"bạn ở đây" là màn đầu vùng thì lượt ôn mở đầu khúc của vùng đó', () => {
    const tiers = [tier('A1', 'open', [region('a', ['done']), region('b', ['open', 'locked'])])];
    const [t] = buildPath(tiers, 'b1');
    expect(kinds(t!.regions[0]!.stops)).toEqual(['a1']);
    expect(t!.regions[0]!.reached).toBe(1);
    expect(kinds(t!.regions[1]!.stops)).toEqual(['review', 'b1', 'b2']);
    expect(t!.regions[1]!.reached).toBe(1);
  });

  it('xong hết đảo: lượt ôn ở cuối đường; tầng khoá chỉ có biển tên', () => {
    const tiers = [
      tier('A1', 'done', [region('a', ['done', 'done'])]),
      tier('A2', 'locked', [region('c', ['locked'])]),
    ];
    const [a1, a2] = buildPath(tiers, null);
    expect(kinds(a1!.regions[0]!.stops)).toEqual(['a1', 'a2', 'review']);
    expect(a1!.regions[0]!.reached).toBe(3);
    expect(a2!.tier.tier).toBe('A2');
    expect(a2!.regions).toEqual([]);
  });

  it('nhiều tầng mở: độ lệch nối qua biển tầng, lượt ôn ở tầng có "bạn ở đây", nét tính sẵn', () => {
    const tiers = [
      tier('A1', 'done', [region('a', ['done', 'done'])]),
      tier('A2', 'open', [region('b', ['open', 'locked'])]),
    ];
    const [a1, a2] = buildPath(tiers, 'b1');
    const a = a1!.regions[0]!;
    const b = a2!.regions[0]!;
    expect(kinds(a.stops)).toEqual(['a1', 'a2']);
    expect(a.reached).toBe(2);
    expect(kinds(b.stops)).toEqual(['review', 'b1', 'b2']);
    expect(b.stops.map((s) => s.offset)).toEqual(WAVE.slice(2, 5));
    expect(a.trail).toBe(trailD(a.stops));
    expect(a.trailDone).toBe(trailD(a.stops, 0, 3));
    expect(b.trailDone).toBe(trailD(b.stops, 0, 2));
  });

  it('độ lệch lặp lại khi đường dài hơn một vòng sóng', () => {
    const states = Array.from({ length: WAVE.length + 2 }, () => 'locked' as const);
    const [t] = buildPath([tier('A1', 'open', [region('a', states)])], 'zz');
    expect(t!.regions[0]!.stops.at(-1)!.offset).toBe(WAVE[1]);
  });

  it('không có vùng nào: không có lượt ôn', () => {
    expect(buildPath([tier('A1', 'open', [])], null)).toEqual([{ tier: tier('A1', 'open', []), regions: [] }]);
  });
});

describe('trailD và vị trí điểm', () => {
  const stops: PathStop[] = [
    { kind: 'review', offset: 0 },
    { kind: 'review', offset: 0.5 },
    { kind: 'review', offset: -0.5 },
  ];

  it('đường cong nối tâm các điểm, mỗi điểm một hàng', () => {
    expect(trailD(stops)).toBe(
      `M 50 0.5 C 50 1 ${stopX(0.5)} 1 ${stopX(0.5)} 1.5 C ${stopX(0.5)} 2 ${stopX(-0.5)} 2 ${stopX(-0.5)} 2.5`,
    );
    expect(trailD(stops, 1, 3)).toBe(`M ${stopX(0.5)} 1.5 C ${stopX(0.5)} 2 ${stopX(-0.5)} 2 ${stopX(-0.5)} 2.5`);
  });

  it('ít hơn hai điểm thì không có nét', () => {
    expect(trailD(stops, 0, 1)).toBe('');
    expect(trailD([])).toBe('');
  });

  it('stopX lệch theo SWING; stopStyle dời tâm bằng padding hai bên', () => {
    expect(stopX(1)).toBe(50 + SWING);
    expect(stopStyle(0.5)).toEqual({ paddingLeft: `${SWING}%`, paddingRight: '0%' });
    expect(stopStyle(-0.5)).toEqual({ paddingLeft: '0%', paddingRight: `${SWING}%` });
    expect(stopStyle(0)).toEqual({ paddingLeft: '0%', paddingRight: '0%' });
  });
});

describe('buildPath: nhóm "ABC" của Mầm (alphabet AB-Q9 (a))', () => {
  const abc = (states: UnlockState[]) => states.map((s, i) => ({ ...level(`x${i + 1}`, s), regionId: 'b' }));

  it('khúc riêng ngay trước khúc của vùng chứa, số màn đếm riêng; "bạn ở đây" ở màn chữ cái thì lượt ôn đứng trước nó', () => {
    const tiers = [tier('A1', 'open', [region('a', ['done']), region('b', ['open', 'locked'])])];
    const [t] = buildPath(tiers, 'x2', abc(['done', 'open', 'locked']));
    expect(t!.regions.map((r) => [r.region.regionId, r.abc ?? false])).toEqual([
      ['a', false],
      ['b', true],
      ['b', false],
    ]);
    const group = t!.regions[1]!;
    expect(group.region.state).toBe('open');
    expect(group.region.tier).toBe('A1');
    expect(kinds(group.stops)).toEqual(['x1', 'review', 'x2', 'x3']);
    expect(group.stops.flatMap((s) => (s.kind === 'level' ? [s.n] : []))).toEqual([1, 2, 3]);
    expect(group.reached).toBe(2);
    expect(kinds(t!.regions[2]!.stops)).toEqual(['b1', 'b2']);
  });

  it('xong hết màn chữ cái thì khúc "ABC" ghi đã xong; vùng chứa ở tầng khoá thì không vẽ', () => {
    const open = buildPath([tier('A1', 'open', [region('b', ['open'])])], 'b1', abc(['done', 'done']));
    expect(open[0]!.regions[0]!.region.state).toBe('done');
    const locked = buildPath([tier('A1', 'locked', [region('b', ['locked'])])], null, abc(['open']));
    expect(locked[0]!.regions).toEqual([]);
  });
});
