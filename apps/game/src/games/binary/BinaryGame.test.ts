import { describe, expect, it } from 'vitest';
import { AGE_GROUPS } from '@study/content';
import { BINARY_CONFIG } from '../ageConfig';
import { seededRng } from '../random';
import { BinaryGame, bulbValues, toBits } from './BinaryGame';

/** Bật đúng các bóng của số đang hỏi (lượt mới: mọi bóng đang tắt). */
function solve(g: BinaryGame) {
  for (const v of g.values()) if ((g.round.target & v) !== 0) g.toggle(v);
}

describe('BinaryGame — số trong khoảng theo tuổi (phase-2 design §4.2)', () => {
  it('Mầm 3 bóng (số 1–7), Chồi 4 → 6 bóng tăng dần, Cây 8 bóng (số 1–255)', () => {
    expect(BINARY_CONFIG.mam.bulbs.every((n) => n === 3)).toBe(true);
    expect(BINARY_CONFIG.choi.bulbs).toEqual([4, 4, 5, 5, 6, 6]);
    expect(BINARY_CONFIG.cay.bulbs.every((n) => n === 8)).toBe(true);
    expect(BINARY_CONFIG.hat).toEqual(BINARY_CONFIG.mam);
    for (const age of AGE_GROUPS) {
      for (let seed = 1; seed <= 40; seed++) {
        const g = new BinaryGame(BINARY_CONFIG[age], seededRng(seed));
        expect(g.rounds.map((r) => r.bulbs)).toEqual(BINARY_CONFIG[age].bulbs);
        for (const r of g.rounds) {
          expect(r.target).toBeGreaterThanOrEqual(1);
          expect(r.target).toBeLessThanOrEqual(2 ** r.bulbs - 1);
        }
      }
    }
  });

  it('không lặp số cùng số bóng khi còn số khác; hết số khác thì được lặp', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const g = new BinaryGame({ bulbs: [3, 3, 3, 3, 3, 3, 3], showSum: true }, seededRng(seed));
      expect(new Set(g.rounds.map((r) => r.target)).size).toBe(7);
    }
    const one = new BinaryGame({ bulbs: [1, 1], showSum: true }, seededRng(3));
    expect(one.rounds.map((r) => r.target)).toEqual([1, 1]);
  });

  it('bóng xếp lớn trước, số nhị phân đủ chữ số', () => {
    expect(bulbValues(3)).toEqual([4, 2, 1]);
    expect(bulbValues(8)[0]).toBe(128);
    expect(toBits(5, 4)).toBe('0101');
    expect(toBits(0, 3)).toBe('000');
  });
});

describe('BinaryGame — luật', () => {
  it('bật / tắt bóng đổi tổng; bóng không có ở lượt này thì bỏ qua', () => {
    const g = new BinaryGame({ bulbs: [3], showSum: true }, seededRng(1));
    expect(g.toggle(4)).toBe(true);
    expect(g.toggle(1)).toBe(true);
    expect(g.sum).toBe(5);
    expect(g.isOn(4) && g.isOn(1) && !g.isOn(2)).toBe(true);
    expect(g.toggle(4)).toBe(true);
    expect(g.sum).toBe(1);
    expect(g.toggle(8)).toBe(false);
    expect(g.sum).toBe(1);
  });

  it('"Xong" sai tính một lỗi mỗi cách bật bóng và giữ bóng; đúng thì xong lượt, không bật / tắt được nữa', () => {
    const g = new BinaryGame({ bulbs: [3, 3], showSum: true }, seededRng(2));
    g.rounds[0]!.target = 6;
    g.toggle(4);
    g.toggle(1);
    expect(g.check()).toBe('wrong');
    // Bấm lại khi chưa đổi bóng: không tính thêm lỗi; đổi bóng rồi vẫn sai thì tính
    expect(g.check()).toBe('wrong');
    expect(g.mistakes).toBe(1);
    g.toggle(4);
    expect(g.check()).toBe('wrong');
    g.toggle(4);
    expect(g.check()).toBe('wrong');
    expect(g.mistakes).toBe(3);
    expect(g.solved).toBe(false);
    expect(g.lit).toBe(5);
    g.toggle(1);
    g.toggle(2);
    expect(g.check()).toBe('right');
    expect(g.solved).toBe(true);
    expect(g.toggle(1)).toBe(false);
    expect(g.check()).toBe('ignored');
    expect(g.done).toBe(false);
  });

  it('sang lượt sau chỉ khi đã đúng; lượt mới tắt hết bóng; lượt cuối thì done', () => {
    const g = new BinaryGame({ bulbs: [3, 4], showSum: true }, seededRng(5));
    expect(g.next()).toBe(false);
    solve(g);
    g.check();
    expect(g.next()).toBe(true);
    expect(g.index).toBe(1);
    expect(g.lit).toBe(0);
    expect(g.solved).toBe(false);
    expect(g.values()).toEqual([8, 4, 2, 1]);
    solve(g);
    g.check();
    expect(g.done).toBe(true);
    expect(g.next()).toBe(false);
  });

  it('sao theo số lần sai trên số lượt (starsByMistakes)', () => {
    const g = new BinaryGame({ bulbs: [3, 3, 3, 3, 3], showSum: true }, seededRng(8));
    expect(g.stars()).toBe(3);
    g.mistakes = 2;
    expect(g.stars()).toBe(2);
    g.mistakes = 3;
    expect(g.stars()).toBe(1);
  });
});

describe('BinaryGame — Đèn Pin', () => {
  it('bật sẵn bóng lớn nhất cần sáng; đã đủ bóng cần sáng thì tắt bóng thừa lớn nhất; dùng rồi tối đa 2 sao', () => {
    const g = new BinaryGame({ bulbs: [4], showSum: true }, () => 0);
    g.rounds[0]!.target = 5;
    // Đang sáng 2 (thừa): Đèn Pin bật 4 trước (bóng lớn nhất cần sáng), rồi 1, rồi mới tắt 2
    g.toggle(2);
    expect(g.hint()).toBe(4);
    expect(g.hint()).toBe(1);
    expect(g.lit).toBe(7);
    expect(g.hint()).toBe(2);
    expect(g.lit).toBe(5);
    expect(g.canHint).toBe(false);
    expect(g.hint()).toBeNull();
    expect(g.usedHint).toBe(true);
    expect(g.check()).toBe('right');
    expect(g.stars()).toBe(2);
  });

  it('không gợi ý khi lượt đã đúng', () => {
    const g = new BinaryGame({ bulbs: [3], showSum: true }, seededRng(4));
    solve(g);
    g.check();
    expect(g.canHint).toBe(false);
    expect(g.hint()).toBeNull();
    expect(g.usedHint).toBe(false);
  });
});
