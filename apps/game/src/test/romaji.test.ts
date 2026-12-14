import { describe, expect, it } from 'vitest';
import { decks } from '@study/content';
import { romajiDeck, romajiOf } from './romaji';

describe('romajiDeck: từ gõ lại được bằng romaji Hepburn', () => {
  it('bỏ từ có っ trước ch và katakana kéo dài (gõ lại ra かな khác), giữ từ thường', () => {
    const ids = new Set(romajiDeck(decks.ja).items.map((i) => i.id));
    for (const id of ['ja-matchi', 'ja-kotchi', 'ja-fuooku', 'ja-paateii']) expect(ids.has(id)).toBe(false);
    const neko = decks.ja.items.find((i) => i.id === 'ja-neko')!;
    expect(ids.has(neko.id)).toBe(true);
    expect(romajiOf(neko)).toBe('neko');
  });

  it('môn khác không đổi', () => {
    expect(romajiDeck(decks.en)).toBe(decks.en);
  });
});
