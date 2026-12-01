import type { WiktionaryTranslations } from '../types';

// Mẫu dịch của Wiktionary: {{t|vi|máy tính}}, {{t+|ja|…|tr=…}}, {{tt+|…}}, {{t-check|…}}.
const TRANSLATION = /\{\{(?:t|t\+|tt|tt\+|t-check|t\+check)\|([a-z-]+)\|([^|}]+)[^}]*\}\}/g;

/**
 * Đọc bảng dịch trong wikitext một trang Wiktionary tiếng Anh (`action=raw`, không dùng bản dump): mỗi khối
 * `{{trans-top|nghĩa}}` … `{{trans-bottom}}` cho các bản dịch theo ngôn ngữ cần (mặc định vi, ja).
 */
export function parseWiktionaryTranslations(
  wikitext: string,
  langs: string[] = ['vi', 'ja'],
): WiktionaryTranslations[] {
  const result: WiktionaryTranslations[] = [];
  for (const [, params, body] of wikitext.matchAll(/\{\{trans-top\|?([^}]*)\}\}([\s\S]*?)\{\{trans-bottom\}\}/g)) {
    const gloss = params!
      .split('|')
      .filter((p) => !p.includes('='))
      .join('|')
      .trim();
    const translations: Record<string, string[]> = {};
    for (const [, lang, word] of body!.matchAll(TRANSLATION)) {
      if (!langs.includes(lang!)) continue;
      const list = (translations[lang!] ??= []);
      const text = word!.replace(/\[\[|\]\]/g, '').trim();
      if (!list.includes(text)) list.push(text);
    }
    result.push({ gloss, translations });
  }
  return result;
}
