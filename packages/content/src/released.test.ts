import { describe, expect, it } from 'vitest';
import released from '../data/released-level-ids.json' with { type: 'json' };
import { regions } from './regions';

const currentIds = () => Object.values(regions).flatMap((list) => list.flatMap((r) => r.levels.map((l) => l.id)));

describe('mã màn đã phát hành', () => {
  it('mọi mã đã phát hành vẫn còn trong dữ liệu vùng (tiến độ khoá theo mã màn)', () => {
    const now = new Set(currentIds());
    expect(released.levelIds.filter((id) => !now.has(id))).toEqual([]);
  });

  it('danh sách không trùng mã và đã gồm mọi màn hiện có của 3 đảo', () => {
    expect(new Set(released.levelIds).size).toBe(released.levelIds.length);
    expect([...released.levelIds].sort()).toEqual(currentIds().sort());
  });
});
