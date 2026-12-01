import { describe, expect, it } from 'vitest';
import { parseCsv, parseCsvRecords } from './csv';

describe('parseCsv', () => {
  it('đọc ô thường, ô trong ngoặc kép có dấu phẩy, xuống dòng và hai dấu ngoặc kép', () => {
    const text = '﻿a,b\r\n"x, y","he said ""hi"""\n"two\nlines",\n\n';
    expect(parseCsv(text)).toEqual([
      ['a', 'b'],
      ['x, y', 'he said "hi"'],
      ['two\nlines', ''],
    ]);
  });

  it('dòng cuối không có xuống dòng vẫn được đọc; chuỗi rỗng thì không có dòng', () => {
    expect(parseCsv('a,b\nc,d')).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ]);
    expect(parseCsv('a,')).toEqual([['a', '']]);
    expect(parseCsv('')).toEqual([]);
  });
});

describe('parseCsvRecords', () => {
  it('ghép theo tiêu đề, ô thiếu thành chuỗi rỗng, bỏ khoảng trắng thừa', () => {
    expect(parseCsvRecords('name , level\n apple ,A1\nbee')).toEqual([
      { name: 'apple', level: 'A1' },
      { name: 'bee', level: '' },
    ]);
    expect(parseCsvRecords('')).toEqual([]);
  });
});
