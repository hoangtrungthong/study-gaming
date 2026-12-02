// Dấu thanh: huyền, sắc, ngã, hỏi, nặng. Dấu mũ / trăng / móc (â ă ơ ư) là phần của chữ, không phải dấu thanh.
const TONES = /[̣̀́̃̉]/g;

/**
 * Khoá so sánh một âm tiết tiếng Việt: chữ thường, không phân biệt vị trí đặt dấu thanh ("thuỷ" = "thủy" = "THỦY").
 * Trả về `<chữ không dấu thanh>|<dấu thanh>`.
 */
export function syllableKey(syllable: string): string {
  const decomposed = syllable.trim().toLowerCase().normalize('NFD');
  const tones = decomposed.match(TONES) ?? [];
  const base = decomposed.replace(TONES, '').normalize('NFC');
  return `${base}|${tones.join('')}`;
}

/** Hai âm tiết giống nhau theo `syllableKey`. */
export function sameSyllable(a: string, b: string): boolean {
  return syllableKey(a) === syllableKey(b);
}

// Loại từ thường đứng trước danh từ trong `meaningVi` ("con mèo", "quả táo"), bỏ đi khi so nghĩa giữa hai bộ.
const CLASSIFIERS = ['con', 'quả', 'trái', 'cái', 'chiếc', 'bông', 'màu', 'số'];

/** Chuẩn hoá nghĩa tiếng Việt để so giữa các bộ: chữ thường, bỏ dấu câu, bỏ loại từ đứng đầu. */
export function normalizeMeaning(meaning: string): string {
  const words = meaning
    .toLowerCase()
    .normalize('NFC')
    .replace(/[.,;:!?()"']/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length > 1 && CLASSIFIERS.includes(words[0]!)) words.shift();
  return words.join(' ');
}
