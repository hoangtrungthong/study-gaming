import { describe, expect, it } from 'vitest';
import released from '../data/released-level-ids.json' with { type: 'json' };
import { alphabets, regions } from './regions';
import type { Region } from './types';

const all = () => Object.values(regions).flat();
const ids = (list: Region[]) => list.flatMap((r) => r.levels.map((l) => l.id));
const isDraft = (r: Region) => r.status === 'draft';
const files = () => Object.values(alphabets);
/** Màn chữ cái (alphabet §4.2): phát hành khi file chữ cái được duyệt, mã nối vào cuối như vùng. */
const letterIds = (draft: boolean) =>
  files().flatMap((f) => ((f.status === 'draft') === draft ? f.levels.map((l) => l.id) : []));

describe('mã màn đã phát hành', () => {
  it('mọi mã đã phát hành vẫn còn trong dữ liệu vùng (tiến độ khoá theo mã màn)', () => {
    const now = new Set([...ids(all()), ...letterIds(false), ...letterIds(true)]);
    expect(released.levelIds.filter((id) => !now.has(id))).toEqual([]);
  });

  it('danh sách không trùng mã và gồm đúng mọi màn của vùng đã duyệt ở 3 đảo và màn chữ cái đã duyệt', () => {
    expect(new Set(released.levelIds).size).toBe(released.levelIds.length);
    expect([...released.levelIds].sort()).toEqual(
      [...ids(all().filter((r) => !isDraft(r))), ...letterIds(false)].sort(),
    );
  });

  it('màn của vùng draft chưa phát hành (nối vào cuối khi vùng được duyệt, D-3)', () => {
    const drafts = new Set([...ids(all().filter(isDraft)), ...letterIds(true)]);
    expect(released.levelIds.filter((id) => drafts.has(id))).toEqual([]);
  });
});
