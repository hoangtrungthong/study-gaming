import { describe, expect, it } from 'vitest';
import released from '../data/released-level-ids.json' with { type: 'json' };
import { regions } from './regions';
import type { Region } from './types';

const all = () => Object.values(regions).flat();
const ids = (list: Region[]) => list.flatMap((r) => r.levels.map((l) => l.id));
const isDraft = (r: Region) => r.status === 'draft';

describe('mã màn đã phát hành', () => {
  it('mọi mã đã phát hành vẫn còn trong dữ liệu vùng (tiến độ khoá theo mã màn)', () => {
    const now = new Set(ids(all()));
    expect(released.levelIds.filter((id) => !now.has(id))).toEqual([]);
  });

  it('danh sách không trùng mã và gồm đúng mọi màn của vùng đã duyệt ở 3 đảo', () => {
    expect(new Set(released.levelIds).size).toBe(released.levelIds.length);
    expect([...released.levelIds].sort()).toEqual(ids(all().filter((r) => !isDraft(r))).sort());
  });

  it('màn của vùng draft chưa phát hành (nối vào cuối khi vùng được duyệt, D-3)', () => {
    const drafts = new Set(ids(all().filter(isDraft)));
    expect(released.levelIds.filter((id) => drafts.has(id))).toEqual([]);
  });
});
