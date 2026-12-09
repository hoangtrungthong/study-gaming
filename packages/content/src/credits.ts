import data from '../data/credits.json' with { type: 'json' };
import { TATOEBA_LICENSES, type LearnItem } from './types.js';

/** Một nguồn có dữ liệu trong app, cho màn "Nguồn dữ liệu" (spec `content-sources` Yêu cầu 5.2, CS-Q17). */
export interface CreditSource {
  name: string;
  title: string;
  license: string;
  licenseUrl: string;
  attribution: string;
}

/** Ghi công một câu Tatoeba đang dùng (câu ví dụ hoặc bản dịch tiếng Việt của nó, CS-5). */
export interface CreditSentence {
  id: number;
  /** Mã ngôn ngữ Tatoeba: `eng`, `jpn`, `vie`. */
  lang: string;
  text: string;
  author: string;
  license: (typeof TATOEBA_LICENSES)[number];
}

/** `data/credits.json`, sinh bởi `pnpm content-sources examples` — không sửa tay. */
export interface CreditsFile {
  note: string;
  sources: CreditSource[];
  tatoeba: CreditSentence[];
}

export const credits = data as CreditsFile;

/** Trang của một câu trên Tatoeba (link qua cổng phụ huynh). */
export function tatoebaUrl(id: number): string {
  return `https://tatoeba.org/sentences/show/${id}`;
}

/** Lọc ghi công Tatoeba theo người viết, chữ của câu hoặc số câu; không phân biệt hoa thường, bỏ khoảng trắng hai đầu. */
export function searchCredits(list: readonly CreditSentence[], query: string): CreditSentence[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...list];
  return list.filter((s) => s.author.toLowerCase().includes(q) || s.text.toLowerCase().includes(q) || `${s.id}` === q);
}

/**
 * Chỉ giữ ghi công câu Tatoeba của thẻ người chơi thấy (thẻ của vùng `draft` chưa duyệt thì chưa hiện, CS-11): câu ví
 * dụ theo `exampleSource`, bản dịch tiếng Việt theo chữ `exampleVi` của thẻ đó.
 */
export function visibleCredits(data: CreditsFile, items: readonly LearnItem[]): CreditsFile {
  const ids = new Set<number>();
  const vi = new Set<string>();
  for (const item of items) {
    if (!item.exampleSource) continue;
    ids.add(item.exampleSource.tatoebaId);
    if (item.exampleVi) vi.add(item.exampleVi);
  }
  const tatoeba = data.tatoeba.filter((s) => ids.has(s.id) || (s.lang === 'vie' && vi.has(s.text)));
  const sources = tatoeba.length > 0 ? data.sources : data.sources.filter((s) => s.name !== 'tatoeba');
  return { ...data, sources, tatoeba };
}
