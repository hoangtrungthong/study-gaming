import { describe, expect, it } from 'vitest';
import { emptyCounters } from './record';
import { FREE_STALE_POOL, freshFreePlay, staleFirst } from './freshWords';

/** rng cố định: không xáo (luôn chọn phần tử cuối đứng yên). */
const still = () => 0.999;
const seen = (day: string) => ({ seen: 1, wrong: 0, lastDay: day });
const doc = {
  byDevice: {
    a: { ...emptyCounters(), items: { w1: seen('2026-12-10'), w2: seen('2026-12-01'), w3: seen('2026-12-05') } },
    // máy b gặp w2 gần hơn: lấy ngày gần nhất của mọi máy
    b: { ...emptyCounters(), items: { w2: seen('2026-12-12'), w4: seen('2026-11-20') } },
  },
};

describe('staleFirst (engagement Yêu cầu 2.2)', () => {
  it('cũ nhất trước theo ngày gặp gần nhất của mọi máy; chưa gặp xếp cuối; bỏ trùng', () => {
    expect(staleFirst(['w1', 'new', 'w2', 'w3', 'w4', 'w1'], doc, still)).toEqual(['w4', 'w3', 'w1', 'w2', 'new']);
  });

  it('xáo trong nhóm cùng ngày, không lẫn sang nhóm khác', () => {
    const same = {
      byDevice: {
        a: { ...emptyCounters(), items: { x: seen('2026-12-01'), y: seen('2026-12-01'), z: seen('2026-12-09') } },
      },
    };
    expect(staleFirst(['x', 'y', 'z'], same, () => 0)).toEqual(['y', 'x', 'z']);
    expect(staleFirst(['x', 'y', 'z'], same, still)).toEqual(['x', 'y', 'z']);
  });
});

describe('freshFreePlay', () => {
  const many = Array.from({ length: 20 }, (_, i) => `i${String(i).padStart(2, '0')}`);
  const old = {
    byDevice: {
      a: {
        ...emptyCounters(),
        items: Object.fromEntries(many.map((id, i) => [id, seen(`2026-11-${String(30 - i).padStart(2, '0')}`)])),
      },
    },
  };

  it('trò từ vựng nhiều từ: giữ đúng số từ lâu chưa gặp nhất', () => {
    const level = freshFreePlay({ id: 'en-match-free', game: 'match', items: many }, old, still);
    expect(level.items).toHaveLength(FREE_STALE_POOL);
    expect(level.items).toEqual([...many].reverse().slice(0, FREE_STALE_POOL));
    expect(level.id).toBe('en-match-free');
  });

  it('ít từ, không có từ, hoặc Dọn Kho / Thư Viện Bay: giữ nguyên', () => {
    const few = { id: 'f', game: 'match' as const, items: many.slice(0, 5) };
    expect(freshFreePlay(few, old, still)).toBe(few);
    const none = { id: 'b', game: 'binary' as const };
    expect(freshFreePlay(none, old, still)).toBe(none);
    for (const game of ['sort', 'library'] as const) {
      const level = { id: game, game, items: many };
      expect(freshFreePlay(level, old, still)).toBe(level);
    }
  });
});
