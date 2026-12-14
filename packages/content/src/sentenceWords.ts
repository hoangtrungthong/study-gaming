import type { Deck, LearnItem, Sentence, SentenceDeck } from './types.js';

/**
 * Các dạng của một từ tiếng Anh để tìm trong câu: nguyên dạng, thêm -s / -es / -ies cho từ từ 3 chữ cái (từ ngắn như
 * "a", "I" thêm -s thành "as", "is" là từ khác). Động từ bất quy tắc (is, are của be) không nhận ra được.
 */
export function englishForms(term: string): string[] {
  const lower = term.toLowerCase();
  if (lower.length < 3) return [lower];
  return [lower, `${lower}s`, `${lower}es`, lower.replace(/y$/, 'ies')];
}

/** Từ tiếng Anh của bộ bài có trong một đoạn chữ (cụm nhiều chữ thì khớp nguyên cụm). Heuristic, không tách từ loại. */
export function englishItemsInText(text: string, items: readonly LearnItem[]): LearnItem[] {
  const tokens = text
    .toLowerCase()
    .split(/[^a-z0-9'-]+/)
    .filter(Boolean);
  const joined = ` ${tokens.join(' ')} `;
  return items.filter((item) => {
    const term = item.term.toLowerCase();
    if (term.includes(' ')) return joined.includes(` ${term} `);
    const forms = englishForms(term);
    return tokens.some((t) => forms.includes(t));
  });
}

/**
 * Hàm tra id các từ của bộ bài có trong một câu Xếp Câu, cho `validateRegionShape`. Chỉ tiếng Anh: tách từ tiếng Nhật
 * không chắc nên câu tiếng Nhật chỉ được liệt kê ở `pnpm content-check` (spec `content-sources`, việc 7.2).
 */
export function sentenceItemResolver(
  deck: Deck,
  sentences: SentenceDeck | undefined,
): ((sentenceId: string) => string[]) | undefined {
  if (deck.subject !== 'en' || !sentences) return undefined;
  const byId = new Map<string, Sentence>(sentences.sentences.map((s) => [s.id, s]));
  return (id) => {
    const sentence = byId.get(id);
    return sentence ? englishItemsInText(sentence.chunks.join(' '), deck.items).map((i) => i.id) : [];
  };
}
