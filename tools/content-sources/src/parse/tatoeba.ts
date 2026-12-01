import type { TatoebaLicense, TatoebaSentence } from '../types';

const lines = (tsv: string) =>
  tsv
    .split('\n')
    .map((l) => l.replace(/\r$/, ''))
    .filter(Boolean);

/**
 * Đọc `<lang>_sentences_detailed.tsv` của Tatoeba: id, ngôn ngữ, câu, người viết, ngày thêm, ngày sửa.
 * Người viết `\N` (không ghi) thành `null`.
 */
export function parseTatoebaSentences(tsv: string): TatoebaSentence[] {
  return lines(tsv).flatMap((line) => {
    const [id, lang, text, author] = line.split('\t');
    if (!id || !lang || !text) return [];
    return [{ id: Number(id), lang, text, author: !author || author === '\\N' ? null : author }];
  });
}

/** Id câu trong `<lang>_sentences_CC0.tsv` (các câu còn lại là CC BY 2.0 FR). */
export function parseTatoebaCc0(tsv: string): Set<number> {
  return new Set(lines(tsv).map((line) => Number(line.split('\t')[0])));
}

/** Liên kết dịch `<a>-<b>_links.tsv`: id câu → các id bản dịch. */
export function parseTatoebaLinks(tsv: string): Map<number, number[]> {
  const result = new Map<number, number[]>();
  for (const line of lines(tsv)) {
    const [from, to] = line.split('\t').map(Number);
    if (!from || !to) continue;
    const list = result.get(from) ?? [];
    list.push(to);
    result.set(from, list);
  }
  return result;
}

/** Giấy phép của một câu: CC0 nếu có trong danh sách CC0, không thì CC BY 2.0 FR (mặc định của Tatoeba). */
export function tatoebaLicense(id: number, cc0: Set<number>): TatoebaLicense {
  return cc0.has(id) ? 'CC0' : 'CC BY 2.0 FR';
}

/**
 * Câu dùng được làm ví dụ (CS-5): phải có người viết để ghi công. Trả về kèm giấy phép từng câu.
 */
export function usableSentences(
  sentences: TatoebaSentence[],
  cc0: Set<number>,
): (TatoebaSentence & { author: string; license: TatoebaLicense })[] {
  return sentences.flatMap((s) => (s.author ? [{ ...s, author: s.author, license: tatoebaLicense(s.id, cc0) }] : []));
}
