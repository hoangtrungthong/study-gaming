import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync, zstdCompressSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { sha256 } from './lock';
import { decodeSource, readSource } from './read';
import { SOURCES, type SourceDef } from './sources';
import { FIXTURES } from './test/fixtures';
import { makeZip } from './test/zip';

const def = (format: SourceDef['format'], extra: Partial<SourceDef> = {}): SourceDef => ({
  ...SOURCES[0]!,
  local: false,
  format,
  ...extra,
});

describe('decodeSource', () => {
  it('giải nén theo định dạng của nguồn', () => {
    expect(decodeSource(def('text'), Buffer.from('chữ'))).toBe('chữ');
    expect(decodeSource(def('gz'), gzipSync('水'))).toBe('水');
    expect(decodeSource(def('bz2'), Buffer.from('x'), () => Buffer.from('đã giải'))).toBe('đã giải');
    expect(decodeSource(def('zst'), zstdCompressSync('♞ Mã'))).toBe('♞ Mã');
    const zip = makeZip([{ name: 'Unihan_Readings.txt', data: 'U+6C34', method: 8 }]);
    expect(decodeSource(def({ zip: 'Unihan_Readings.txt' }), zip)).toBe('U+6C34');
  });
});

describe('readSource', () => {
  it('nguồn local đọc từ thư mục gói, nguồn tải đọc từ cache; chưa có file thì undefined', () => {
    const csv = readSource(def('text', { local: true, file: 'cefrj.csv' }), FIXTURES, '/không-có');
    expect(csv?.startsWith('headword,pos,CEFR')).toBe(true);
    expect(readSource(def('text', { file: 'ngsl-stats.csv' }), '/không-có', FIXTURES)).toContain('Lemma');
    expect(readSource(def('text', { file: 'không-có.txt' }), FIXTURES, FIXTURES)).toBeUndefined();
  });

  it('có sha256 của khoá thì kiểm: trùng thì đọc, khác thì báo lỗi', () => {
    const ngsl = def('text', { name: 'ngsl', file: 'ngsl-stats.csv' });
    const sha = sha256(readFileSync(join(FIXTURES, 'ngsl-stats.csv')));
    expect(readSource(ngsl, '/không-có', FIXTURES, undefined, sha)).toContain('Lemma');
    expect(() => readSource(ngsl, '/không-có', FIXTURES, undefined, 'abc')).toThrow(
      'ngsl: ngsl-stats.csv khác sha256 trong sources.lock.json',
    );
  });
});
