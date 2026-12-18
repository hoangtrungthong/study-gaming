import { readFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { decks, phrases } from '@study/content';
import {
  canvasFontsReady,
  canvasSample,
  FONT_CREDITS,
  installXiangqiFont,
  XIANGQI_CHARS,
  XIANGQI_FONT_FAMILY,
  XIANGQI_FONT_FILE,
  xiangqiFontFace,
} from './fonts';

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

/** Số nguyên UIntBase128 của WOFF2 (tối đa 5 byte, 7 bit mỗi byte, bit cao = còn byte sau). */
function base128(buf: Buffer, at: { pos: number }): number {
  let value = 0;
  for (let i = 0; i < 5; i++) {
    const byte = buf[at.pos++]!;
    value = value * 128 + (byte & 0x7f);
    if (!(byte & 0x80)) return value;
  }
  throw new Error('UIntBase128 dài quá 5 byte');
}

/**
 * Mã chữ có glyph trong bảng `cmap` của một file WOFF2, đọc bằng Node thuần (`zlib` có Brotli) để khỏi thêm thư viện.
 * WOFF2: đầu 48 byte → danh mục bảng → một khối Brotli chứa các bảng nối nhau theo thứ tự danh mục. `cmap` không bao giờ
 * bị biến đổi; chỉ `glyf` / `loca` (biến đổi khi bản 0) và bảng khác có bản ≠ 0 mới mang thêm `transformLength`.
 */
function woff2Cmap(file: string): Set<number> {
  const buf = readFileSync(file);
  expect(buf.toString('latin1', 0, 4), file).toBe('wOF2');
  const numTables = buf.readUInt16BE(12);
  const compressedSize = buf.readUInt32BE(20);
  const at = { pos: 48 };
  let offset = 0;
  let cmap: { offset: number; length: number } | undefined;
  for (let i = 0; i < numTables; i++) {
    const flags = buf[at.pos++]!;
    const index = flags & 0x3f;
    let tag = index === 0 ? 'cmap' : index === 10 ? 'glyf' : index === 11 ? 'loca' : '';
    if (index === 0x3f) {
      tag = buf.toString('latin1', at.pos, at.pos + 4);
      at.pos += 4;
    }
    const version = flags >> 6;
    let length = base128(buf, at);
    if (tag === 'glyf' || tag === 'loca' ? version === 0 : version !== 0) length = base128(buf, at);
    if (tag === 'cmap') cmap = { offset, length };
    offset += length;
  }
  expect(cmap, `${file} không có cmap`).toBeDefined();
  const data = brotliDecompressSync(buf.subarray(at.pos, at.pos + compressedSize));
  const table = data.subarray(cmap!.offset, cmap!.offset + cmap!.length);
  const codes = new Set<number>();
  for (let r = 0; r < table.readUInt16BE(2); r++) {
    const sub = table.subarray(table.readUInt32BE(4 + r * 8 + 4));
    const format = sub.readUInt16BE(0);
    if (format === 4) {
      const segs = sub.readUInt16BE(6) / 2;
      for (let s = 0; s < segs; s++) {
        const end = sub.readUInt16BE(14 + s * 2);
        const start = sub.readUInt16BE(16 + segs * 2 + s * 2);
        const delta = sub.readInt16BE(16 + segs * 4 + s * 2);
        const rangeAt = 16 + segs * 6 + s * 2;
        const rangeOffset = sub.readUInt16BE(rangeAt);
        for (let c = start; c <= end && c !== 0xffff; c++) {
          const glyph = rangeOffset ? sub.readUInt16BE(rangeAt + rangeOffset + (c - start) * 2) : (c + delta) & 0xffff;
          if (glyph !== 0) codes.add(c);
        }
      }
    } else if (format === 12) {
      for (let g = 0; g < sub.readUInt32BE(12); g++) {
        const start = sub.readUInt32BE(16 + g * 12);
        const end = sub.readUInt32BE(20 + g * 12);
        for (let c = start; c <= end; c++) codes.add(c);
      }
    }
  }
  return codes;
}

const chars = (codes: Set<number>) => [...codes].sort((a, b) => a - b).map((c) => String.fromCodePoint(c));

function missing(text: Set<string>, ranges: [number, number][]): string[] {
  return [...text].filter((ch) => !ranges.some(([a, b]) => ch.codePointAt(0)! >= a && ch.codePointAt(0)! <= b));
}

// Mọi chữ giao diện và bài học có trong gói nội dung (lời Tomo, nghĩa tiếng Việt, từ tiếng Anh / Nhật / IT).
const all = [...JSON.stringify({ phrases, decks })];
const latin = new Set(all.filter((ch) => /\p{Script=Latin}/u.test(ch)));
const japanese = new Set(all.filter((ch) => /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(ch)));

describe('phông đóng gói (UI-5)', () => {
  it('chỉ nạp cỡ chữ giao diện dùng: Nunito 600 / 800, Baloo 2 700 / 800, Andika 400 / 700, M PLUS Rounded 1c 500 / 800, ký hiệu cờ', () => {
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
      '@fontsource/noto-sans-symbols-2/symbols-400.css',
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

  it('ghi công đủ sáu phông, cùng giấy phép OFL 1.1', () => {
    expect(FONT_CREDITS.map((f) => f.family)).toEqual([
      'Nunito',
      'Baloo 2',
      'Andika',
      'M PLUS Rounded 1c',
      'Noto Sans Symbols 2',
      'Noto Sans TC',
    ]);
    for (const f of FONT_CREDITS) expect(f.license).toBe('SIL Open Font License 1.1');
  });
});

describe('phông bàn cờ (CH-Q32, CH-Q34)', () => {
  const xiangqiFile = `${import.meta.dirname}/../../public/${XIANGQI_FONT_FILE}`;

  it('file cắt Noto Sans TC có đúng 18 chữ của quân cờ tướng và sông, không thừa chữ nào', () => {
    expect([...XIANGQI_CHARS]).toHaveLength(18);
    expect(new Set(XIANGQI_CHARS).size).toBe(18);
    for (const ch of '帥仕相俥傌炮兵將士象車馬砲卒楚河漢界') expect(XIANGQI_CHARS).toContain(ch);
    expect(chars(woff2Cmap(xiangqiFile))).toEqual(
      [...XIANGQI_CHARS].sort((a, b) => a.codePointAt(0)! - b.codePointAt(0)!),
    );
  });

  it('file cắt đi kèm giấy phép OFL 1.1 và ghi cách cắt', () => {
    const license = readFileSync(`${import.meta.dirname}/../../public/fonts/OFL-NotoSansTC.txt`, 'utf8');
    expect(license).toContain('SIL OPEN FONT LICENSE Version 1.1');
    expect(license).toContain('Adobe');
    const readme = readFileSync(`${import.meta.dirname}/../../../../docs/ui-ux/board-fonts.md`, 'utf8');
    expect(readme).toContain('pyftsubset');
    expect(readme).toContain(XIANGQI_CHARS);
  });

  it('phần `symbols` của Noto Sans Symbols 2 có đủ 12 ký hiệu quân cờ vua ♔…♟', () => {
    const file = css('@fontsource/noto-sans-symbols-2/symbols-400.css');
    expect(file).toContain("font-family: 'Noto Sans Symbols 2'");
    const woff2 = /url\(\.\/(files\/[^)]+\.woff2)\)/.exec(file)![1]!;
    const codes = woff2Cmap(`${import.meta.dirname}/../../node_modules/@fontsource/noto-sans-symbols-2/${woff2}`);
    expect(chars(codes).filter((ch) => ch >= '♔' && ch <= '♟')).toEqual([...'♔♕♖♗♘♙♚♛♜♝♞♟']);
  });

  it('`@font-face` của phông cờ tướng theo BASE_URL, nét 700, chỉ 18 chữ', () => {
    const face = xiangqiFontFace('/game/');
    expect(face).toContain(`font-family:"${XIANGQI_FONT_FAMILY}"`);
    expect(face).toContain('src:url("/game/fonts/tomo-xiangqi.woff2") format("woff2")');
    expect(face).toContain('font-weight:700');
    expect(face).toContain('unicode-range:U+5E25,U+4ED5,');
    expect(/unicode-range:([^}]+)/.exec(face)![1]!.split(',')).toHaveLength(18);
  });

  it('gắn `@font-face` vào trang khi nạp fonts.ts, chỉ một lần', () => {
    expect(document.querySelectorAll('#tomo-xiangqi-font')).toHaveLength(1);
    expect(document.getElementById('tomo-xiangqi-font')!.textContent).toBe(xiangqiFontFace('/'));
    installXiangqiFont(document, '/other/');
    expect(document.querySelectorAll('#tomo-xiangqi-font')).toHaveLength(1);
    expect(document.getElementById('tomo-xiangqi-font')!.textContent).toContain('url("/fonts/');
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
