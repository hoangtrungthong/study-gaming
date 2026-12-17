import en from '../data/en.json' with { type: 'json' };
import ja from '../data/ja.json' with { type: 'json' };
import it from '../data/it.json' with { type: 'json' };
import { contentOverlay } from './contentOverlay.js';
import type { Deck, Subject } from './types.js';

export const decks: Record<Subject, Deck> = {
  en: en as Deck,
  ja: ja as Deck,
  it: it as Deck,
};

export const subjects: Subject[] = ['en', 'ja', 'it'];

/** Bộ từ hiệu lực của đảo: bộ từ đóng gói, cộng từ của gói nội dung đã cài (engagement design §8.6). */
export function deckOf(subject: Subject): Deck {
  return contentOverlay()?.decks[subject] ?? decks[subject];
}
