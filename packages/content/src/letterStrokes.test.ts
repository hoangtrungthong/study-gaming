import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import kanaFile from '../data/kana-strokes.json' with { type: 'json' };
import letterFile from '../data/letter-strokes.json' with { type: 'json' };
import {
  buildLetterList,
  DOT_MAX,
  findLetterStrokes,
  formatLetterFile,
  isDotStroke,
  letterFromFileName,
  letterFromSvg,
  loadLetterStrokes,
  strokeLength,
} from './letterStrokes';
import type { TraceChar } from './types';
import { validateLetterStrokes } from './validate';

const art = new URL('../art/letters/', import.meta.url);
const svgFiles = () =>
  readdirSync(art)
    .filter((f) => f.endsWith('.svg'))
    .map((file) => ({ file, svg: readFileSync(new URL(file, art), 'utf8') }));

// SVG mẫu: nét 2 đứng trước nét 1 trong file để kiểm sắp theo số nét
const sampleI = `<svg viewBox="0 0 109 109">
  <path id="00069-s2" d="M54.5,28 L54.5,31"/>
  <path id="00069-s1" d="M54.5,45 L54.5,92"/>
</svg>`;

describe('đọc SVG chữ cái', () => {
  it('tên file → chữ, chỉ nhận A–Z, a–z', () => {
    expect(letterFromFileName('00041.svg')).toBe('A');
    expect(letterFromFileName('0007a.svg')).toBe('z');
    expect(() => letterFromFileName('03042.svg')).toThrow('Tên file chữ cái không đúng');
    expect(() => letterFromFileName('A.svg')).toThrow('Tên file chữ cái không đúng');
  });

  it('nét theo thứ tự số nét; nét chấm giữ 2 điểm', () => {
    const i = letterFromSvg('i', sampleI);
    expect(i.strokes).toEqual([
      [
        [54.5, 45],
        [54.5, 92],
      ],
      [
        [54.5, 28],
        [54.5, 31],
      ],
    ]);
    expect(i.strokes.map(isDotStroke)).toEqual([false, true]);
  });

  it('danh sách xếp A–Z rồi a–z; định dạng file mỗi chữ một dòng', () => {
    const list = buildLetterList([
      { file: '00069.svg', svg: sampleI },
      { file: '00041.svg', svg: '<path id="00041-s1" d="M0,0 L10,10"/>' },
    ]);
    expect(list.map((l) => l.char)).toEqual(['A', 'i']);
    expect(formatLetterFile(list)).toBe(
      `{\n  "letters": [\n    ${JSON.stringify(list[0])},\n    ${JSON.stringify(list[1])}\n  ]\n}\n`,
    );
  });

  it('strokeLength cộng các đoạn', () => {
    expect(
      strokeLength([
        [0, 0],
        [3, 4],
        [3, 10],
      ]),
    ).toBe(11);
    expect(strokeLength([[1, 1]])).toBe(0);
  });
});

describe('dữ liệu nét chữ cái thật (art/letters → data/letter-strokes.json)', () => {
  it('52 SVG sinh ra đúng file đã ghi (đã chạy pnpm letter-strokes), validateLetterStrokes sạch', () => {
    const list = buildLetterList(svgFiles());
    expect(formatLetterFile(list)).toBe(readFileSync(new URL('../data/letter-strokes.json', import.meta.url), 'utf8'));
    expect(validateLetterStrokes(list)).toEqual([]);
  });

  it('nạp lazy và tìm theo chữ', async () => {
    const list = await loadLetterStrokes();
    expect(list).toEqual(letterFile.letters);
    expect(findLetterStrokes(list, 'b')!.strokes).toHaveLength(1);
    expect(findLetterStrokes(list, '?')).toBeUndefined();
  });

  it('mọi nét kana dài hơn DOT_MAX (kana không đổi hành vi)', () => {
    const short = kanaFile.kana.flatMap((k) =>
      k.strokes.filter((s) => strokeLength(s as [number, number][]) < DOT_MAX).map(() => k.char),
    );
    expect(short).toEqual([]);
  });
});

describe('validateLetterStrokes', () => {
  const real = () => (letterFile.letters as TraceChar[]).map((l) => ({ ...l, strokes: l.strokes.map((s) => [...s]) }));

  it('thiếu / sai thứ tự chữ', () => {
    expect(validateLetterStrokes(real().slice(1))).toEqual([
      'letter-strokes: phải có đủ 52 hình A–Z, a–z theo thứ tự, không trùng',
    ]);
  });

  it('không có nét, nét 1 điểm, ra ngoài khung, nét chấm sai chỗ, i thiếu chấm', () => {
    const list = real();
    list[0]!.strokes = [];
    list[1]!.strokes[0] = [[10, 10]];
    list[2]!.strokes[0] = [
      [10, 10],
      [120, 10],
    ];
    list[3]!.strokes.push([
      [10, 10],
      [10, 12],
    ]);
    const i = list.findIndex((l) => l.char === 'i');
    list[i]!.strokes = [list[i]!.strokes[0]!];
    expect(validateLetterStrokes(list)).toEqual([
      'letter-strokes/A: không có nét',
      'letter-strokes/B: nét 1 cần ít nhất 2 điểm',
      'letter-strokes/B: nét 1 quá ngắn (nét chấm chỉ ở i, j)',
      'letter-strokes/C: nét 1 ra ngoài khung',
      'letter-strokes/D: nét 3 quá ngắn (nét chấm chỉ ở i, j)',
      'letter-strokes/i: thiếu nét chấm',
    ]);
  });
});
