import { decks, type Region } from '@study/content';
import { describe, expect, it } from 'vitest';
import { planRelease } from './release';

// Tiệm Bánh (phase-2 J2): thực đơn `data/bakery/ja.json` còn `draft` thì lô có màn Tiệm Bánh không phát hành được
const region = (game: 'bakery' | 'match'): Region => ({
  id: 'ja-r1',
  subject: 'ja',
  order: 1,
  titleVi: 'Tiệm bánh',
  titleTarget: 'パンや',
  status: 'draft',
  levels: [
    { id: 'ja-r1-l1', game: 'match', items: ['ja-hitotsu', 'ja-pan'] },
    { id: 'ja-r1-l2', game, ...(game === 'match' ? { items: ['ja-pan'] } : {}) },
  ],
});
const plan = (game: 'bakery' | 'match') =>
  planRelease({
    subject: 'ja',
    numbers: [1],
    tiers: [{ tier: 'N5', regions: [region(game)] }],
    released: [],
    deck: decks.ja,
    mazes: [],
    kanaChars: new Set(),
  });
const DRAFT_ERROR = 'ja/ja-r1-l2: vùng đã duyệt không được dùng thực đơn tiệm bánh còn draft';

describe('phát hành vùng có màn Tiệm Bánh', () => {
  it('thực đơn còn draft thì chặn lô; lô không có màn Tiệm Bánh thì không báo lỗi này', () => {
    expect(plan('bakery').errors).toContain(DRAFT_ERROR);
    expect(plan('match').errors).not.toContain(DRAFT_ERROR);
  });
});
