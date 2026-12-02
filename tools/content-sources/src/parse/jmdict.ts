import { decodeEntities } from '../text';
import type { JmdictEntry } from '../types';

const all = (body: string, tag: string) =>
  [...body.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([^<]*)</${tag}>`, 'g'))].map(([, text]) => decodeEntities(text!));

/**
 * Đọc JMdict (`JMdict_e`): mỗi `<entry>` lấy dạng kanji (`keb`), cách đọc (`reb` + `re_restr` + `re_nokanji`) và nghĩa
 * tiếng Anh theo từng `<sense>`. Đọc bằng biểu thức chính quy vì chỉ cần vài thẻ, khỏi thêm thư viện XML.
 */
export function parseJmdict(xml: string): JmdictEntry[] {
  const entries: JmdictEntry[] = [];
  for (const [, body] of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const id = Number(/<ent_seq>(\d+)<\/ent_seq>/.exec(body!)?.[1] ?? 0);
    const kanji = all(body!, 'keb');
    const readings = [...body!.matchAll(/<r_ele>([\s\S]*?)<\/r_ele>/g)].map(([, r]) => ({
      text: all(r!, 'reb')[0] ?? '',
      restr: all(r!, 're_restr'),
      noKanji: /<re_nokanji\s*\/?>/.test(r!),
    }));
    const senses = [...body!.matchAll(/<sense>([\s\S]*?)<\/sense>/g)].map(([, s]) => all(s!, 'gloss'));
    entries.push({ id, kanji, readings, senses });
  }
  return entries;
}

/** Tra JMdict theo dạng viết (kanji hoặc かな). */
export class JmdictIndex {
  private readonly byForm = new Map<string, JmdictEntry[]>();

  constructor(entries: JmdictEntry[]) {
    for (const entry of entries) {
      const forms = new Set([...entry.kanji, ...entry.readings.map((r) => r.text)]);
      for (const form of forms) {
        const list = this.byForm.get(form) ?? [];
        list.push(entry);
        this.byForm.set(form, list);
      }
    }
  }

  /** Mục có dạng viết này (kanji hoặc cách đọc). */
  lookup(form: string): JmdictEntry[] {
    return this.byForm.get(form) ?? [];
  }

  /** Mục có dạng kanji này. */
  withKanji(form: string): JmdictEntry[] {
    return this.lookup(form).filter((e) => e.kanji.includes(form));
  }

  /** Cách đọc hợp lệ của một dạng kanji (bỏ cách đọc `re_nokanji`, tôn trọng `re_restr`). */
  readingsOf(kanjiForm: string): string[] {
    const result = new Set<string>();
    for (const entry of this.withKanji(kanjiForm)) {
      for (const r of entry.readings) {
        if (!r.noKanji && (r.restr.length === 0 || r.restr.includes(kanjiForm))) result.add(r.text);
      }
    }
    return [...result];
  }

  /** Nghĩa tiếng Anh của các mục khớp cả dạng viết và cách đọc (cách đọc bỏ trống = mọi mục của dạng viết). */
  glossesOf(form: string, reading?: string): string[] {
    const glosses: string[] = [];
    for (const entry of this.lookup(form)) {
      if (reading && !entry.readings.some((r) => r.text === reading)) continue;
      for (const sense of entry.senses) glosses.push(...sense);
    }
    return [...new Set(glosses)];
  }
}
