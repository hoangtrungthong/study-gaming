import { decodeEntities } from '../text';
import type { KanjiEntry } from '../types';

const values = (body: string, pattern: RegExp) => [...body.matchAll(pattern)].map(([, text]) => decodeEntities(text!));

/**
 * Đọc KANJIDIC2: chữ (`literal`), âm Hán Việt (`reading r_type="vietnam"`), on / kun và nghĩa tiếng Anh (`meaning` không
 * có `m_lang`).
 */
export function parseKanjidic2(xml: string): Map<string, KanjiEntry> {
  const result = new Map<string, KanjiEntry>();
  for (const [, body] of xml.matchAll(/<character>([\s\S]*?)<\/character>/g)) {
    const literal = /<literal>([^<]+)<\/literal>/.exec(body!)?.[1];
    if (!literal) continue;
    result.set(literal, {
      literal,
      vietnam: values(body!, /<reading r_type="vietnam">([^<]*)<\/reading>/g),
      meanings: values(body!, /<meaning>([^<]*)<\/meaning>/g),
      onyomi: values(body!, /<reading r_type="ja_on"[^>]*>([^<]*)<\/reading>/g),
      kunyomi: values(body!, /<reading r_type="ja_kun"[^>]*>([^<]*)<\/reading>/g),
    });
  }
  return result;
}
