import type { Deck, LearnItem } from '@study/content';
import { cefrOf, jlptOf, type LevelMatch } from './levels';
import type { CefrjEntry, WallerWord } from './types';

export interface TagResult {
  deck: Deck;
  /** Từ được gắn / đổi cấp. */
  tagged: string[];
  /** Từ nguồn ghi nhiều cấp: không gắn, để chủ sản phẩm chọn. */
  ambiguous: string[];
  /** Từ nguồn không có: giữ nguyên. */
  notFound: string[];
}

/** Chép object và đặt `key` ngay sau `meaningVi` để file JSON dễ đọc (giữ thứ tự các khoá khác). */
function withKey(item: LearnItem, key: 'cefr' | 'jlpt', value: string): LearnItem {
  const entries = Object.entries(item).filter(([k]) => k !== key);
  const at = entries.findIndex(([k]) => k === 'meaningVi') + 1;
  entries.splice(at, 0, [key, value]);
  return Object.fromEntries(entries) as unknown as LearnItem;
}

function tag(deck: Deck, key: 'cefr' | 'jlpt', lookup: (item: LearnItem) => LevelMatch<string>): TagResult {
  const result: TagResult = { deck, tagged: [], ambiguous: [], notFound: [] };
  const items = deck.items.map((item) => {
    const match = lookup(item);
    const label = `${item.id} (${item.term})`;
    if (match.candidates.length === 0) {
      result.notFound.push(label);
      return item;
    }
    if (!match.level) {
      const posNote = match.posNotFound ? ` (nguồn không có từ loại ${item.pos})` : '';
      result.ambiguous.push(`${label}: ${match.candidates.map((c) => `${c.level} ${c.note}`).join(', ')}${posNote}`);
      return item;
    }
    if (item[key] === match.level) return item;
    const via = match.viaDictionaryForm ? ' (qua dạng từ điển)' : match.viaPos ? ` (theo từ loại ${item.pos})` : '';
    result.tagged.push(`${label} → ${match.level}${via}`);
    return withKey(item, key, match.level);
  });
  return { ...result, deck: { ...deck, items } };
}

/** Gắn `cefr` cho từ tiếng Anh từ CEFR-J: theo từ loại `pos` khi có, không thì chỉ khi nguồn ghi đúng một cấp (CS-8). */
export function tagCefr(deck: Deck, index: Map<string, CefrjEntry[]>): TagResult {
  return tag(deck, 'cefr', (item) => cefrOf(item, index));
}

/** Gắn `jlpt` cho từ tiếng Nhật từ danh sách Waller, chỉ khi nguồn ghi đúng một cấp (CS-3, CS-8). */
export function tagJlpt(deck: Deck, words: WallerWord[]): TagResult {
  return tag(deck, 'jlpt', (item) => jlptOf(item, words));
}
