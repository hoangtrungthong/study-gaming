import { toRomaji } from 'wanakana';
import { isCorrectAnswer, primaryAnswer, type Deck, type LearnItem } from '@study/content';

/** Romaji Hepburn của đáp án (`toRomaji`), để test gõ như người chơi gõ romaji. */
export const romajiOf = (item: LearnItem): string => toRomaji(primaryAnswer(item));

/**
 * Bộ từ chỉ giữ từ mà romaji Hepburn gõ lại vẫn chấm đúng. `toRomaji` viết っ trước ch thành `tch` (マッチ → `matchi`, bộ gõ là
 * `macchi`) và kéo dài katakana thành nguyên âm đôi (フォーク → `fuooku`), nên gõ lại ra かな khác. Người chơi gõ theo kiểu bộ
 * gõ không gặp lỗi này; chỉ test lấy romaji bằng `toRomaji` mới gặp. Test chọn từ ngẫu nhiên (hạt mưa đầu tiên) phải dùng bộ
 * này, không thì đỏ chập chờn khi rơi trúng một trong các từ đó.
 */
export function romajiDeck(deck: Deck): Deck {
  if (deck.subject !== 'ja') return deck;
  return { ...deck, items: deck.items.filter((i) => isCorrectAnswer('ja', i, romajiOf(i))) };
}
