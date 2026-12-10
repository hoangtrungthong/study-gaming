import { toRomaji } from 'wanakana';
import { pathToPolyline, roundStroke, strokePaths } from './svgStrokes.js';
import type { KanaStrokes } from './types.js';

// Phần đọc SVG chung nằm ở `svgStrokes.ts`; xuất lại để chỗ gọi cũ không đổi.
export {
  pathToPolyline,
  roundStroke,
  sampleCubic,
  STROKE_BOX as KANJIVG_BOX,
  strokePaths,
  tokenizePath,
  type Point,
} from './svgStrokes.js';

/** Dữ liệu nét của một chữ từ file SVG KanjiVG. */
export function kanaFromSvg(char: string, svg: string): KanaStrokes {
  return {
    char,
    romaji: toRomaji(char),
    strokes: strokePaths(svg).map((d) => roundStroke(pathToPolyline(d))),
  };
}

/** Tên file KanjiVG (`03042.svg`) → chữ (`あ`). */
export function charFromFileName(file: string): string {
  const m = /^([0-9a-f]{5})\.svg$/.exec(file);
  if (!m) throw new Error(`Tên file KanjiVG không đúng: ${file}`);
  return String.fromCodePoint(parseInt(m[1]!, 16));
}

/** Dựng danh sách kana từ các file SVG, theo thứ tự mã chữ (hiragana theo bảng gojūon, rồi katakana). */
export function buildKanaList(files: { file: string; svg: string }[]): KanaStrokes[] {
  return files
    .map(({ file, svg }) => kanaFromSvg(charFromFileName(file), svg))
    .sort((a, b) => a.char.codePointAt(0)! - b.char.codePointAt(0)!);
}

/** Ghi công bắt buộc theo giấy phép CC BY-SA 3.0 của KanjiVG, nằm ngay trong file dữ liệu sinh ra. */
export const KANJIVG_ATTRIBUTION =
  'Stroke data derived from KanjiVG (https://kanjivg.tagaini.net), copyright Ulrich Apel, ' +
  'licensed under CC BY-SA 3.0 (https://creativecommons.org/licenses/by-sa/3.0/). ' +
  'This file is distributed under the same licence.';

/** Nội dung `data/kana-strokes.json`: mỗi chữ một dòng để diff dễ đọc. */
export function formatKanaFile(kana: KanaStrokes[]): string {
  const lines = kana.map((k) => `    ${JSON.stringify(k)}`).join(',\n');
  return `{\n  "license": ${JSON.stringify(KANJIVG_ATTRIBUTION)},\n  "kana": [\n${lines}\n  ]\n}\n`;
}
