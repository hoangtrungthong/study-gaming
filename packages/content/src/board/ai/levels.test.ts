import { describe, expect, it } from 'vitest';
import {
  AI_LEVELS,
  AI_TIME_MS_DEFAULT,
  AI_TIME_MS_MAX,
  aiTimeMs,
  hashString,
  rngInt,
  seededRng,
  type AiLevel,
} from './levels';

describe('bảng mức (design §5.3)', () => {
  it('khớp bảng của design', () => {
    const rows = ([1, 2, 3, 4, 5, 6] as AiLevel[]).map((l) => {
      const c = AI_LEVELS[l];
      return [l, c.depth, c.quiescence, c.noiseCp, c.blunderRate];
    });
    expect(rows).toEqual([
      [1, 1, false, 300, 0.35],
      [2, 2, false, 200, 0.2],
      [3, 2, true, 100, 0.1],
      [4, 3, true, 50, 0.05],
      [5, 4, true, 20, 0],
      [6, 6, true, 0, 0],
    ]);
  });

  it('thời gian nghĩ: mặc định 1.000 ms, trần 2.000 ms, không âm', () => {
    expect(AI_TIME_MS_DEFAULT).toBe(1000);
    expect(AI_TIME_MS_MAX).toBe(2000);
    expect(aiTimeMs()).toBe(1000);
    expect(aiTimeMs(300)).toBe(300);
    expect(aiTimeMs(5000)).toBe(2000);
    expect(aiTimeMs(-1)).toBe(0);
    expect(aiTimeMs(Number.NaN)).toBe(1000);
    expect(aiTimeMs(Number.POSITIVE_INFINITY)).toBe(1000);
  });
});

describe('bộ sinh số có hạt giống', () => {
  it('cùng hạt giống → cùng dãy; khác hạt giống → khác dãy', () => {
    const a = seededRng(42);
    const b = seededRng(42);
    const c = seededRng(43);
    const seqA = Array.from({ length: 5 }, a);
    expect(Array.from({ length: 5 }, b)).toEqual(seqA);
    expect(Array.from({ length: 5 }, c)).not.toEqual(seqA);
  });

  it('cùng thuật toán với seededRng của apps/game (mulberry32)', () => {
    // Giá trị đầu của mulberry32 với hạt giống 1, tính tay theo thuật toán chuẩn
    expect(seededRng(1)()).toBeCloseTo(0.6270739405881613, 12);
  });

  it('số trong [0, 1), rngInt đều trong [0, n)', () => {
    const rng = seededRng(7);
    const counts = [0, 0, 0, 0];
    for (let i = 0; i < 4000; i++) {
      const x = rng();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
      counts[rngInt(rng, 4)]!++;
    }
    for (const n of counts) expect(Math.abs(n - 1000)).toBeLessThan(120);
  });

  it('hashString tất định, khác chuỗi thì khác số', () => {
    expect(hashString('')).toBe(0x811c9dc5);
    expect(hashString('abc')).toBe(hashString('abc'));
    expect(hashString('abc')).not.toBe(hashString('abd'));
    expect(hashString('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')).toBeGreaterThanOrEqual(0);
  });
});
