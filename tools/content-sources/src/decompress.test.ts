import { spawnSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { bunzip2, gunzip, runCommand, unzipEntry } from './decompress';
import { makeZip } from './test/zip';

const text = (data: Uint8Array) => Buffer.from(data).toString('utf8');

describe('giải nén', () => {
  it('gunzip trả lại dữ liệu gốc', () => {
    expect(text(gunzip(gzipSync('水 みず')))).toBe('水 みず');
  });

  it('unzipEntry đọc mục lưu thẳng và mục deflate theo tên', () => {
    const zip = makeZip([
      { name: 'a.txt', data: 'lưu thẳng', method: 0 },
      { name: 'Unihan_Readings.txt', data: 'U+6C34\tkVietnamese\tthuỷ', method: 8 },
    ]);
    expect(text(unzipEntry(zip, 'a.txt'))).toBe('lưu thẳng');
    expect(text(unzipEntry(zip, 'Unihan_Readings.txt'))).toBe('U+6C34\tkVietnamese\tthuỷ');
  });

  it('unzipEntry báo lỗi khi không phải zip, thiếu mục, kiểu nén lạ', () => {
    expect(() => unzipEntry(Buffer.from('không phải zip, đủ dài hơn hai mươi hai byte'), 'a')).toThrow(
      'Không phải file zip',
    );
    const zip = makeZip([{ name: 'b.bin', data: 'x', method: 12 }]);
    expect(() => unzipEntry(zip, 'nope')).toThrow('Không có "nope"');
    expect(() => unzipEntry(zip, 'b.bin')).toThrow('Kiểu nén 12');
  });

  it('bunzip2 gọi bzip2 -dc qua runner', () => {
    const calls: string[] = [];
    const out = bunzip2(Buffer.from('nén'), (command, args, input) => {
      calls.push(`${command} ${args.join(' ')} ${text(input)}`);
      return Buffer.from('rõ');
    });
    expect(text(out)).toBe('rõ');
    expect(calls).toEqual(['bzip2 -dc nén']);
  });

  it('runCommand chạy lệnh thật của máy (bzip2) và báo lỗi khi lệnh hỏng hoặc không có', () => {
    const packed = spawnSync('bzip2', ['-c'], { input: 'câu Tatoeba' }).stdout;
    expect(text(bunzip2(packed))).toBe('câu Tatoeba');
    expect(() => runCommand('bzip2', ['-dc'], Buffer.from('không phải bz2'))).toThrow('bzip2 lỗi');
    expect(() => runCommand('lenh-khong-co-that', [], Buffer.alloc(0))).toThrow('Không chạy được');
  });
});
