import { pathToPolyline, roundStroke, strokePaths, type Point } from './svgStrokes.js';
import type { TraceChar } from './types.js';

/** Dạng file `data/letter-strokes.json` (sinh bởi `pnpm letter-strokes` từ `art/letters/*.svg`). */
export interface LetterStrokesFile {
  letters: TraceChar[];
}

/**
 * Nét chuẩn ngắn hơn ngưỡng này (đơn vị khung 109) là **nét chấm** (chấm của `i`, `j`): bé chạm một lần là được
 * (alphabet design §6.3). Mọi nét kana đều dài hơn.
 */
export const DOT_MAX = 6;

/** Chữ có nét chấm (`validateLetterStrokes` chỉ cho nét chấm ở đây). */
export const DOT_LETTERS: ReadonlySet<string> = new Set(['i', 'j']);

/** Độ dài đường gấp khúc của một nét. */
export function strokeLength(points: readonly (readonly [number, number])[]): number {
  let total = 0;
  for (let k = 1; k < points.length; k++)
    total += Math.hypot(points[k]![0] - points[k - 1]![0], points[k]![1] - points[k - 1]![1]);
  return total;
}

/** Nét chuẩn là nét chấm. */
export const isDotStroke = (points: readonly (readonly [number, number])[]): boolean => strokeLength(points) < DOT_MAX;

/** Tên file SVG chữ cái (`00041.svg` = A, `00061.svg` = a, như KanjiVG) → chữ; chỉ nhận A–Z, a–z. */
export function letterFromFileName(file: string): string {
  const m = /^([0-9a-f]{5})\.svg$/.exec(file);
  const char = m ? String.fromCodePoint(parseInt(m[1]!, 16)) : '';
  if (!/^[A-Za-z]$/.test(char)) throw new Error(`Tên file chữ cái không đúng: ${file}`);
  return char;
}

/** Dữ liệu nét của một chữ từ file SVG tự vẽ (mỗi nét một `<path id="…-sN">`). */
export function letterFromSvg(char: string, svg: string): TraceChar {
  return { char, strokes: strokePaths(svg).map((d) => roundStroke(pathToPolyline(d)) as Point[]) };
}

/** Dựng danh sách từ các file SVG, theo mã chữ (A–Z rồi a–z). */
export function buildLetterList(files: { file: string; svg: string }[]): TraceChar[] {
  return files
    .map(({ file, svg }) => letterFromSvg(letterFromFileName(file), svg))
    .sort((a, b) => a.char.codePointAt(0)! - b.char.codePointAt(0)!);
}

/** Nội dung `data/letter-strokes.json`: mỗi chữ một dòng để diff dễ đọc. Nét do dự án tự vẽ, không cần ghi công. */
export function formatLetterFile(letters: TraceChar[]): string {
  const lines = letters.map((l) => `    ${JSON.stringify(l)}`).join(',\n');
  return `{\n  "letters": [\n${lines}\n  ]\n}\n`;
}

/** Nạp nét chữ cái. Nạp lazy như `loadKanaStrokes` để trang chủ không tải file nét; chỉ trò Tô Chữ gọi. */
export async function loadLetterStrokes(): Promise<TraceChar[]> {
  const data = await import('../data/letter-strokes.json', { with: { type: 'json' } });
  return (data.default as LetterStrokesFile).letters;
}

export function findLetterStrokes(list: readonly TraceChar[], char: string): TraceChar | undefined {
  return list.find((l) => l.char === char);
}
