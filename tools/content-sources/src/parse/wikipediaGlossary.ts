/** Bỏ liên kết wiki: `[[đích|chữ]]` → `chữ`, `[[chữ]]` → `chữ`; bỏ mẫu lồng `{{…}}` và thẻ. */
export function stripWikiMarkup(text: string): string {
  return text
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/'{2,}/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Lấy danh sách thuật ngữ (chỉ tên, không lấy định nghĩa) từ wikitext một trang "Glossary of …" của Wikipedia:
 * mẫu `{{term|…}}`, `{{term|term=…}}` hoặc `{{term|1=…}}`. Viết tắt trong ngoặc ("abstract data type (ADT)") giữ nguyên.
 */
export function parseGlossaryTerms(wikitext: string): string[] {
  const terms: string[] = [];
  for (const [, inner] of wikitext.matchAll(/\{\{term\|((?:[^{}]|\{\{[^{}]*\}\})*)\}\}/g)) {
    const params = inner!.replace(/\{\{[^{}]*\}\}/g, '').split(/\|(?![^[]*\]\])/);
    const named = params.find((p) => /^(term|1)=/.test(p));
    const raw = named ? named.replace(/^(term|1)=/, '') : params.find((p) => !p.includes('='));
    const term = stripWikiMarkup(raw ?? '');
    if (term && !terms.includes(term)) terms.push(term);
  }
  return terms;
}
