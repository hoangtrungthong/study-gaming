import { describe, expect, it } from 'vitest';
import { subjects } from './decks';
import {
  BOARD_ISLANDS,
  BOARD_ISLAND_META,
  ISLANDS,
  SUBJECTS,
  isBoardIsland,
  isBoardRegion,
  isIslandId,
  isSubject,
  islandOf,
  islandOfLevel,
  islandTiers,
  regionsOfIsland,
} from './islands';
import { TIERS, regionsOfSubject } from './regions';
import type { BoardRegion, IslandId, Region } from './types';

const chessRegion: BoardRegion = { id: 'chess-r1', island: 'chess', order: 1, titleVi: 'Quân Xe', levels: [] };

describe('islands (spec `chess` design §2.1)', () => {
  it('thứ tự đảo: ba đảo bộ từ rồi hai đảo cờ (lưới trang chủ, CH-Q30)', () => {
    expect(SUBJECTS).toEqual(subjects);
    expect(BOARD_ISLANDS).toEqual(['chess', 'xiangqi']);
    expect(ISLANDS).toEqual(['en', 'ja', 'it', 'chess', 'xiangqi']);
  });

  it('nhận dạng mã đảo', () => {
    expect(ISLANDS.filter(isSubject)).toEqual(['en', 'ja', 'it']);
    expect(ISLANDS.filter(isBoardIsland)).toEqual(['chess', 'xiangqi']);
    expect(ISLANDS.every(isIslandId)).toBe(true);
    for (const bad of ['', 'xx', 'EN', 'typing', null, undefined, 1, {}]) {
      expect(isSubject(bad)).toBe(false);
      expect(isBoardIsland(bad)).toBe(false);
      expect(isIslandId(bad)).toBe(false);
    }
  });

  it('islandOfLevel: đảo theo tiền tố của mọi loại mã màn / mã nội dung; không có tiền tố đảo thì null', () => {
    const cases: [string, IslandId | null][] = [
      ['en-r1-l1', 'en'],
      ['en-r1-abc1', 'en'],
      ['en-match-free', 'en'],
      ['ja-r5-l7', 'ja'],
      ['it-r2-l3', 'it'],
      ['ja-mizu', 'ja'],
      ['en-dlg-hello', 'en'],
      ['chess-r1-l1', 'chess'],
      ['chess-r10-l7', 'chess'],
      ['chess-hat-l1', 'chess'],
      ['chess-duel-free', 'chess'],
      ['xiangqi-r1-l1', 'xiangqi'],
      ['xiangqi-hat-l3', 'xiangqi'],
      ['typing-l1', null],
      ['review-2026-12-01-1-1', null],
      ['en', null],
      ['chessr1', null],
      ['', null],
    ];
    for (const [id, island] of cases) expect(islandOfLevel(id), id).toBe(island);
  });

  it('regionsOfIsland: đảo bộ từ như regionsOfSubject, đảo cờ còn rỗng', () => {
    for (const s of SUBJECTS) expect(regionsOfIsland(s)).toBe(regionsOfSubject(s));
    expect(regionsOfIsland('chess')).toEqual([]);
    expect(regionsOfIsland('xiangqi')).toEqual([]);
  });

  it('islandOf / isBoardRegion: đảo của vùng bộ từ và vùng cờ', () => {
    const en: Region = regionsOfSubject('en')[0]!;
    expect(isBoardRegion(en)).toBe(false);
    expect(islandOf(en)).toBe('en');
    expect(isBoardRegion(chessRegion)).toBe(true);
    expect(islandOf(chessRegion)).toBe('chess');
  });

  it('islandTiers: đảo bộ từ theo TIERS, đảo cờ một tầng', () => {
    for (const s of SUBJECTS) expect(islandTiers(s)).toEqual(TIERS[s]);
    expect(islandTiers('chess')).toEqual(['base']);
    expect(islandTiers('xiangqi')).toEqual(['base']);
  });

  it('Record<IslandId, …> thiếu đảo cờ là lỗi kiểu (pnpm typecheck)', () => {
    // @ts-expect-error thiếu `chess`, `xiangqi`: chỗ chung phải có đủ 5 đảo
    const partial: Record<IslandId, number> = { en: 0, ja: 0, it: 0 };
    expect(Object.keys(partial)).toHaveLength(3);
  });
});

describe('BOARD_ISLAND_META (design §3.5)', () => {
  it('mỗi đảo cờ có tên, tên ngoại ngữ, biểu tượng, nhân vật; còn nháp chờ duyệt (CH-Q29)', () => {
    expect(Object.keys(BOARD_ISLAND_META)).toEqual([...BOARD_ISLANDS]);
    for (const island of BOARD_ISLANDS) {
      const meta = BOARD_ISLAND_META[island];
      expect(meta.status).toBe('draft');
      expect(meta.titleVi).not.toBe('');
      expect(meta.title.en).not.toBe('');
      expect(meta.title.ja).not.toBe('');
      expect(meta.icon).not.toBe('');
      expect(meta.character.lines.length).toBeGreaterThan(0);
    }
    expect(BOARD_ISLAND_META.chess.titleVi).toBe('Đảo Cờ Vua');
    expect(BOARD_ISLAND_META.xiangqi.title).toEqual({ en: 'Xiangqi Island', ja: 'シャンチーの島' });
    expect(BOARD_ISLAND_META.chess.character.nameVi).toBe('Cú Kỳ');
  });
});
