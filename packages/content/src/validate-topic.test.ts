import { describe, expect, it } from 'vitest';
import { decks, subjects } from './decks';
import { regions } from './regions';
import { TOPICS, type Deck, type LearnItem, type Topic } from './types';
import { validateDeck } from './validate';

/** Bộ bài 6 từ tiếng Anh hợp lệ, từ đầu tiên có thêm `first`. */
function deckWith(first: Partial<LearnItem>): Deck {
  const items: LearnItem[] = Array.from({ length: 6 }, (_, i) => ({
    id: `en-w${i}`,
    term: `w${i}`,
    emoji: '🐱',
    meaningVi: 'mèo',
  }));
  items[0] = { ...items[0]!, ...first };
  return { subject: 'en', titleVi: 'x', titleTarget: 'x', termLang: 'en', items };
}

const codes = Object.keys(TOPICS).join(', ');

describe('nhóm chủ đề topic (phase-2 P2-Q13)', () => {
  it('thiếu topic hoặc topic là mã trong TOPICS thì hợp lệ', () => {
    expect(validateDeck(deckWith({}))).toEqual([]);
    for (const topic of Object.keys(TOPICS) as Topic[]) expect(validateDeck(deckWith({ topic }))).toEqual([]);
  });

  it('mã không có trong TOPICS (kể cả tên thuộc tính có sẵn của object) thì báo lỗi', () => {
    for (const odd of ['animals', 'Animal', '', 'constructor', 'toString']) {
      expect(validateDeck(deckWith({ topic: odd as Topic }))).toEqual([`en/en-w0: topic phải là một trong ${codes}`]);
    }
  });

  it('mỗi mã có tên tiếng Việt, mã viết thường không dấu', () => {
    for (const [code, label] of Object.entries(TOPICS)) {
      expect(code).toMatch(/^[a-z]+$/);
      expect(label.trim()).not.toBe('');
    }
  });

  it('từ của vùng đã duyệt và lô P2-C (vùng 1–5) đều có topic', () => {
    for (const subject of subjects) {
      const byId = new Map(decks[subject].items.map((i) => [i.id, i]));
      const ids = regions[subject]
        .filter((r) => r.order <= 5)
        .flatMap((r) => r.levels.flatMap((l) => [...(l.items ?? []), ...(l.newWords ?? [])]));
      expect(ids.length).toBeGreaterThan(0);
      expect(ids.filter((id) => !byId.get(id)?.topic)).toEqual([]);
    }
  });
});
