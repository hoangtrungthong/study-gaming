import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatJson } from './json';

const data = (path: string) => readFileSync(new URL(`../../../packages/content/data/${path}`, import.meta.url), 'utf8');

describe('formatJson', () => {
  it('ghi lại file dữ liệu thật y hệt bản Prettier đã định dạng', () => {
    for (const path of [
      'en.json',
      'ja.json',
      'it.json',
      'regions/ja/N5.json',
      'regions/en/A1.json',
      'regions/it/kids.json',
      'sentences/ja.json',
      'mazes.json',
    ]) {
      const text = data(path);
      expect(formatJson(JSON.parse(text))).toBe(text);
    }
  });

  it('mảng / object rỗng, mảng quá dài xuống dòng, mảng có object luôn xuống dòng', () => {
    expect(formatJson({ a: [], b: {}, c: null })).toBe('{\n  "a": [],\n  "b": {},\n  "c": null\n}\n');
    const long = Array.from({ length: 30 }, (_, i) => `word-${i}`);
    expect(formatJson({ long }).split('\n')).toHaveLength(35);
    expect(formatJson([[1, { x: 1 }]])).toBe('[\n  [\n    1,\n    {\n      "x": 1\n    }\n  ]\n]\n');
    expect(formatJson([['a', 'b'], 1])).toBe('[["a", "b"], 1]\n');
  });

  it('mảng dài đúng 120 cột: khoá / phần tử cuối (không dấu phẩy) giữ một dòng, còn dấu phẩy thì xuống dòng', () => {
    // `  "k": ` dài 7 cột + mảng 113 cột = đúng 120 cột.
    const arr = ['x'.repeat(50), 'y'.repeat(55)];
    expect(`  "k": ${JSON.stringify(arr).replace(',', ', ')}`).toHaveLength(120);
    expect(formatJson({ k: arr }).split('\n')).toHaveLength(4);
    expect(formatJson({ k: arr, z: 1 }).split('\n')).toHaveLength(8);
  });
});
