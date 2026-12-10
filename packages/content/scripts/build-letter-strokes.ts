// Sinh data/letter-strokes.json từ 52 file SVG tự vẽ ở art/letters (alphabet design §6.2).
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildLetterList, formatLetterFile } from '../src/letterStrokes';
import { validateLetterStrokes } from '../src/validate';

const dir = fileURLToPath(new URL('../art/letters/', import.meta.url));
const out = fileURLToPath(new URL('../data/letter-strokes.json', import.meta.url));

const files = readdirSync(dir)
  .filter((f) => f.endsWith('.svg'))
  .map((file) => ({ file, svg: readFileSync(`${dir}${file}`, 'utf8') }));
const letters = buildLetterList(files);
const errors = validateLetterStrokes(letters);
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
writeFileSync(out, formatLetterFile(letters), 'utf8');
console.log(`Đã ghi ${letters.length} chữ cái vào ${out}`);
