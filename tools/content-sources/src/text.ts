const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** Giải các thực thể HTML / XML thường gặp (`&amp;`, `&#26085;`, `&#x65E5;`). Thực thể lạ giữ nguyên. */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body: string) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return String.fromCodePoint(code);
    }
    return NAMED[body.toLowerCase()] ?? whole;
  });
}

/** Bỏ thẻ HTML, giải thực thể, gộp khoảng trắng. */
export function stripTags(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

/** Chữ Hán (CJK cơ bản + mở rộng A), giống `validate.ts` của gói content. */
export const KANJI = /[一-龯㐀-䶿々]/;

/** Chỉ gồm hiragana / katakana (kể cả dấu kéo dài ー). */
export function isKana(text: string): boolean {
  return /^[ぁ-ゖァ-ヺー]+$/.test(text);
}
