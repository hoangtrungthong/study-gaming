import { describe, expect, it } from 'vitest';
import { emptyProgress } from './migrate';
import {
  ENERGY_REFILL_MIN,
  energyActive,
  energyLevel,
  lampsNow,
  minutesToNextLamp,
  refillLamps,
  spendLamps,
} from './energy';
import { recordLevel } from './record';
import { ENERGY_MAX, type EnergyState, type ProgressDoc } from './types';

const T0 = new Date('2026-12-15T09:00:00.000Z');
const later = (min: number) => new Date(T0.getTime() + min * 60_000);
const state = (lamps: number, at = T0): EnergyState => ({
  lamps,
  at: at.toISOString(),
  updatedAt: 'x',
  updatedBy: 'd',
});
const base = (settings: Record<string, unknown> = {}): ProgressDoc =>
  emptyProgress({ profileId: 'p1', deviceId: 'dev-a', now: T0, ageGroup: 'cay', avatar: 'fox', settings });
const ctx = { deviceId: 'dev-a', now: T0 };

describe('Đèn Năng Lượng (engagement Yêu cầu 4)', () => {
  it('chỉ Cây, bố mẹ tắt được (energyOn false)', () => {
    expect((['hat', 'mam', 'choi'] as const).map((a) => energyActive(a, {}))).toEqual([false, false, false]);
    expect(energyActive('cay', {})).toBe(true);
    expect(energyActive('cay', { energyOn: true })).toBe(true);
    expect(energyActive('cay', { energyOn: false })).toBe(false);
  });

  it('chỉ màn vùng và màn trùm tính đèn', () => {
    expect(energyLevel('en-r1-l1')).toBe(true);
    for (const id of [
      undefined,
      'en-r1-l1-free',
      'review-2026-12-15-0-1',
      'theme-2026-12-14',
      'typing-l1',
      'skip-en-r2-1',
    ])
      expect(energyLevel(id)).toBe(false);
  });

  it('lampsNow: thiếu = đầy; hồi 1 đèn mỗi 30 phút, tối đa 5; giờ lùi không hồi', () => {
    expect(lampsNow(undefined, T0)).toBe(ENERGY_MAX);
    expect(lampsNow(state(1), later(ENERGY_REFILL_MIN - 1))).toBe(1);
    expect(lampsNow(state(1), later(ENERGY_REFILL_MIN))).toBe(2);
    expect(lampsNow(state(1), later(10 * 60))).toBe(ENERGY_MAX);
    expect(lampsNow(state(2), later(-90))).toBe(2);
    expect(lampsNow(state(9), T0)).toBe(ENERGY_MAX);
  });

  it('mốc hỏng hoặc xa hơn một ngày trong tương lai thì coi như đầy', () => {
    const broken = { ...state(2), at: 'x' };
    expect(lampsNow(broken, T0)).toBe(ENERGY_MAX);
    expect(spendLamps({ ...base(), energy: broken }, 1, ctx).energy).toMatchObject({ lamps: 4, at: T0.toISOString() });
    expect(lampsNow(state(0, later(60 * 24 * 365)), T0)).toBe(ENERGY_MAX);
    expect(lampsNow(state(0, later(23 * 60)), T0)).toBe(0);
    // Giờ máy lùi: chưa hồi, nhưng không nói chờ quá 30 phút
    expect(minutesToNextLamp(state(0, later(23 * 60)), T0)).toBe(ENERGY_REFILL_MIN);
  });

  it('minutesToNextLamp: đầy thì null, không thì phút còn lại của lượt hồi đang chạy', () => {
    expect(minutesToNextLamp(undefined, T0)).toBeNull();
    expect(minutesToNextLamp(state(3), later(10))).toBe(20);
    expect(minutesToNextLamp(state(3), later(40))).toBe(20);
    expect(minutesToNextLamp(state(3), later(29.99))).toBe(1);
  });

  it('spendLamps: mỗi từ sai một đèn, không dưới 0; đầy thì mốc hồi là lúc trừ; chưa đầy giữ phần lẻ', () => {
    expect(spendLamps(base(), 0, ctx)).toEqual(base());
    const once = spendLamps(base(), 2, ctx);
    expect(once.energy).toEqual({ lamps: 3, at: T0.toISOString(), updatedAt: T0.toISOString(), updatedBy: 'dev-a' });
    const twice = spendLamps(once, 9, { ...ctx, now: later(45) });
    // 45 phút sau: đã hồi 1 (4 đèn), trừ hết; mốc hồi giữ ở T0 + 30 phút
    expect(twice.energy).toMatchObject({ lamps: 0, at: later(30).toISOString() });
    expect(lampsNow(twice.energy, later(60))).toBe(1);
  });

  it('refillLamps: nạp đầy; đã đầy thì không đổi gói', () => {
    expect(refillLamps(base(), ctx)).toEqual(base());
    const empty = { ...base(), energy: state(0) };
    expect(refillLamps(empty, { ...ctx, now: later(5) }).energy).toMatchObject({
      lamps: ENERGY_MAX,
      at: later(5).toISOString(),
    });
  });

  it('recordLevel: Cây chơi màn vùng trừ đèn theo số từ sai (không trùng); ôn phần 1 nạp đầy; phần 2, Chơi tự do không đổi', () => {
    const rec = { deviceId: 'dev-a', now: T0, ageGroup: 'cay' as const };
    const play = (levelId: string, wrong: string[] = []) => ({ levelId, stars: 1, firstTry: [], wrong });
    let doc = recordLevel(base(), play('en-r1-l1', ['en-apple', 'en-apple', 'en-cat']), rec);
    expect(doc.energy?.lamps).toBe(3);
    doc = recordLevel(doc, play('en-r1-l1-free', ['en-dog']), rec);
    doc = recordLevel(doc, play('review-2026-12-15-0-2', ['en-dog']), rec);
    expect(doc.energy?.lamps).toBe(3);
    doc = recordLevel(doc, play('review-2026-12-15-0-1'), rec);
    expect(doc.energy?.lamps).toBe(ENERGY_MAX);
    // Chồi, hoặc Cây đã tắt đèn: không đổi
    expect(recordLevel(base(), play('en-r1-l1', ['en-cat']), { ...rec, ageGroup: 'choi' }).energy).toBeUndefined();
    expect(recordLevel(base({ energyOn: false }), play('en-r1-l1', ['en-cat']), rec).energy).toBeUndefined();
  });
});
