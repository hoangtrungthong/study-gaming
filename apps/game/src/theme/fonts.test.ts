import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { decks, phrases } from '@study/content';
import { canvasFontsReady, canvasSample, FONT_CREDITS } from './fonts';

// Vitest bỏ nội dung CSS khi import nên đọc thẳng file `@font-face` mà fonts.ts nạp, từ đĩa.
const source = readFileSync(`${import.meta.dirname}/fonts.ts`, 'utf8');
const imported = [...source.matchAll(/^import '(@fontsource\/[^']+\.css)';$/gm)].map((m) => m[1]!);
const css = (spec: string) => readFileSync(`${import.meta.dirname}/../../node_modules/${spec}`, 'utf8');

/**
 * Khối `@font-face` có `unicode-range` của một file đã nạp. File một bộ chữ (`latin-600.css`) không ghi khoảng mã: lấy khối
 * của đúng bộ đó trong file gộp cùng cỡ (`600.css`).
 */
function faces(spec: string): string {
  const own = css(spec);
  const subset = /^@fontsource\/([^/]+)\/([a-z-]+)-(\d+)\.css$/.exec(spec);
  if (!subset) return own;
  const [, pkg, name, weight] = subset;
  const block = css(`@fontsource/${pkg}/${weight}.css`)
    .split('@font-face')
    .find((b) => b.includes(`-${name}-${weight}-normal.woff2`));
  expect(block, spec).toBeDefined();
  return block!;
}

/** Khoảng mã chữ phông khai trong `unicode-range` của các file CSS của một phông. */
function coverage(pkg: string): [number, number][] {
  const ranges: [number, number][] = [];
  for (const spec of imported.filter((s) => s.startsWith(`@fontsource/${pkg}/`))) {
    for (const [, list] of faces(spec).matchAll(/unicode-range:\s*([^;]+);/g)) {
      for (const part of list!.split(',')) {
        const [from, to = from] = part.trim().replace(/^U\+/i, '').split('-');
        ranges.push([parseInt(from!.replace(/\?/g, '0'), 16), parseInt(to!.replace(/\?/g, 'f'), 16)]);
      }
    }
  }
  return ranges;
}

function missing(text: Set<string>, ranges: [number, number][]): string[] {
  return [...text].filter((ch) => !ranges.some(([a, b]) => ch.codePointAt(0)! >= a && ch.codePointAt(0)! <= b));
}

// Mọi chữ giao diện và bài học có trong gói nội dung (lời Tomo, nghĩa tiếng Việt, từ tiếng Anh / Nhật / IT).
const all = [...JSON.stringify({ phrases, decks })];
const latin = new Set(all.filter((ch) => /\p{Script=Latin}/u.test(ch)));
const japanese = new Set(all.filter((ch) => /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(ch)));

describe('phông đóng gói (UI-5)', () => {
  it('chỉ nạp cỡ chữ giao diện dùng: Nunito 600 / 800, Baloo 2 700 / 800, Andika 400 / 700, M PLUS Rounded 1c 500 / 800', () => {
    expect(imported).toEqual([
      '@fontsource/nunito/latin-600.css',
      '@fontsource/nunito/latin-800.css',
      '@fontsource/nunito/vietnamese-600.css',
      '@fontsource/nunito/vietnamese-800.css',
      '@fontsource/baloo-2/latin-700.css',
      '@fontsource/baloo-2/latin-800.css',
      '@fontsource/baloo-2/vietnamese-700.css',
      '@fontsource/baloo-2/vietnamese-800.css',
      '@fontsource/andika/latin-400.css',
      '@fontsource/andika/latin-700.css',
      '@fontsource/m-plus-rounded-1c/500.css',
      '@fontsource/m-plus-rounded-1c/800.css',
    ]);
    for (const spec of imported) expect(css(spec)).toContain('@font-face');
  });

  it('Nunito và Baloo 2 có đủ chữ có dấu tiếng Việt của mọi lời đọc và bài học', () => {
    expect(latin.has('ữ') && latin.has('đ') && latin.has('ặ')).toBe(true);
    expect(missing(latin, coverage('nunito'))).toEqual([]);
    expect(missing(latin, coverage('baloo-2'))).toEqual([]);
  });

  it('M PLUS Rounded 1c có đủ kana và kanji của đảo tiếng Nhật', () => {
    expect(japanese.size).toBeGreaterThan(50);
    expect(missing(japanese, coverage('m-plus-rounded-1c'))).toEqual([]);
  });

  it('Andika có đủ chữ cái tiếng Anh', () => {
    expect(missing(new Set('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'), coverage('andika'))).toEqual([]);
  });

  it('ghi công đủ bốn phông, cùng giấy phép OFL 1.1', () => {
    expect(FONT_CREDITS.map((f) => f.family)).toEqual(['Nunito', 'Baloo 2', 'Andika', 'M PLUS Rounded 1c']);
    for (const f of FONT_CREDITS) expect(f.license).toBe('SIL Open Font License 1.1');
  });
});

describe('canvasFontsReady (cảnh Phaser)', () => {
  it('nạp nét đậm (chữ chính) và nét thường (dòng phụ) của Nunito, M PLUS Rounded 1c cho đoạn chữ của cảnh', async () => {
    const load = vi.fn(async () => []);
    await canvasFontsReady('ねこ cat', { load } as unknown as FontFaceSet);
    expect(load.mock.calls).toEqual([
      ['700 24px "Nunito"', 'ねこ cat'],
      ['400 24px "Nunito"', 'ねこ cat'],
      ['700 24px "M PLUS Rounded 1c"', 'ねこ cat'],
      ['400 24px "M PLUS Rounded 1c"', 'ねこ cat'],
    ]);
  });

  it('nạp lỗi hoặc máy không có document.fonts thì vẫn chơi tiếp', async () => {
    const load = vi.fn(async () => Promise.reject(new Error('mất mạng')));
    await expect(canvasFontsReady('a', { load } as unknown as FontFaceSet)).resolves.toBeUndefined();
    await expect(canvasFontsReady('a', null)).resolves.toBeUndefined();
    // Mặc định đọc document.fonts (jsdom không có)
    await expect(canvasFontsReady('a')).resolves.toBeUndefined();
  });

  it('mạng chậm: quá thời gian chờ thì dựng cảnh luôn, không treo', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const load = vi.fn(() => new Promise<FontFace[]>(() => {}));
      const done = vi.fn();
      void canvasFontsReady('a', { load } as unknown as FontFaceSet, 1500).then(done);
      await vi.advanceTimersByTimeAsync(1499);
      expect(done).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(done).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('canvasSample', () => {
  it('gom từ và cách đọc của đảo, thêm chữ có dấu cho dòng nghĩa tiếng Việt', () => {
    expect(canvasSample({ items: [{ term: '水', reading: 'みず' }, { term: 'cat' }] })).toBe('水みずcat Tiếng Việt');
  });
});
