import { execFileSync } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import {
  BOARD_LIMIT_MB,
  DEFAULT_LIMIT_MB,
  INSTALL_TIME_LIMIT_MB,
  PACK_LIMIT_MB,
  checkAppSize,
  isBoardFile,
  readZipEntries,
} from './check-app-size.mjs';

const MB = 1024 * 1024;
const dir = mkdtempSync(join(tmpdir(), 'tomo-size-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

type Entry = [name: string, compressed: number];

/**
 * Dựng file ZIP chỉ gồm central directory + End of Central Directory (không có dữ liệu file: script chỉ đọc central
 * directory). Kích thước ≥ 4 GB ghi bằng trường mở rộng ZIP64; `zip64` = ghi thêm bản ghi ZIP64 EOCD.
 */
function zip(entries: Entry[], { zip64 = false, comment = '' } = {}): Buffer {
  const records = entries.map(([name, compressed]) => {
    const big = compressed >= 0xffffffff;
    const nameBuf = Buffer.from(name, 'utf8');
    // Dạng của file ZIP64 thật: cả hai kích thước đặt 0xFFFFFFFF, trường mở rộng ghi kích thước gốc trước rồi tới kích thước nén.
    // Kích thước gốc đặt khác kích thước nén để lệch 8 byte là test đỏ.
    const extra = big ? Buffer.alloc(20) : Buffer.alloc(0);
    if (big) {
      extra.writeUInt16LE(0x0001, 0);
      extra.writeUInt16LE(16, 2);
      extra.writeBigUInt64LE(BigInt(compressed) * 2n, 4);
      extra.writeBigUInt64LE(BigInt(compressed), 12);
    }
    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50, 0);
    header.writeUInt32LE(big ? 0xffffffff : compressed, 20);
    header.writeUInt32LE(big ? 0xffffffff : compressed, 24);
    header.writeUInt16LE(nameBuf.length, 28);
    header.writeUInt16LE(extra.length, 30);
    return Buffer.concat([header, nameBuf, extra]);
  });
  const cd = Buffer.concat(records);
  const parts = [cd];
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  if (zip64) {
    const record = Buffer.alloc(56);
    record.writeUInt32LE(0x06064b50, 0);
    record.writeBigUInt64LE(BigInt(entries.length), 32);
    record.writeBigUInt64LE(BigInt(cd.length), 40);
    record.writeBigUInt64LE(0n, 48);
    const locator = Buffer.alloc(20);
    locator.writeUInt32LE(0x07064b50, 0);
    locator.writeBigUInt64LE(BigInt(cd.length), 8);
    parts.push(record, locator);
    eocd.writeUInt16LE(0xffff, 10);
    eocd.writeUInt32LE(0xffffffff, 12);
    eocd.writeUInt32LE(0xffffffff, 16);
  } else {
    eocd.writeUInt16LE(entries.length, 10);
    eocd.writeUInt32LE(cd.length, 12);
    eocd.writeUInt32LE(0, 16);
  }
  const commentBuf = Buffer.from(comment);
  eocd.writeUInt16LE(commentBuf.length, 20);
  parts.push(eocd, commentBuf);
  return Buffer.concat(parts);
}

let counter = 0;
const aab = (entries: Entry[], options?: Parameters<typeof zip>[1]) => {
  const file = join(dir, `app-${counter++}.aab`);
  writeFileSync(file, zip(entries, options));
  return file;
};
/** AAB đạt chuẩn: base nhỏ, pack âm thanh đủ. */
const good = (base = 40 * MB, pack = 300 * MB): Entry[] => [
  ['BundleConfig.pb', 1000],
  ['BUNDLE-METADATA/x', 1000],
  ['META-INF/MANIFEST.MF', 1000],
  ['base/manifest/AndroidManifest.xml', 1000],
  ['base/dex/classes.dex', base - 2000],
  ['base/assets/public/audio/manifest.json', 1000],
  ['audio_bundled/manifest/AndroidManifest.xml', 1000],
  ['audio_bundled/assets/public/audio/vi/1.m4a', pack - 1000],
];

describe('readZipEntries', () => {
  const read = (buffer: Buffer) => {
    const file = join(dir, `z-${counter++}.zip`);
    writeFileSync(file, buffer);
    const fd = openSync(file, 'r');
    try {
      return readZipEntries(fd);
    } finally {
      closeSync(fd);
    }
  };

  it('đọc tên và kích thước nén, kể cả khi EOCD có chú thích', () => {
    expect(
      read(
        zip(
          [
            ['a/b.txt', 10],
            ['tiếng-việt/c', 20],
          ],
          { comment: 'xin chào' },
        ),
      ),
    ).toEqual([
      { name: 'a/b.txt', compressed: 10 },
      { name: 'tiếng-việt/c', compressed: 20 },
    ]);
  });

  it('ZIP64: bản ghi ZIP64 EOCD và mục ≥ 4 GB', () => {
    const big = 5 * 1024 * MB;
    expect(
      read(
        zip(
          [
            ['a/x', big],
            ['a/y', 1],
          ],
          { zip64: true },
        ),
      ),
    ).toEqual([
      { name: 'a/x', compressed: big },
      { name: 'a/y', compressed: 1 },
    ]);
  });

  it('file không phải ZIP / hỏng thì báo lỗi', () => {
    expect(() => read(Buffer.from('ngắn'))).toThrow('không phải file ZIP');
    expect(() => read(Buffer.alloc(100))).toThrow('End of Central Directory');
    const broken = zip([['a/b', 1]]);
    broken.writeUInt32LE(0, 0);
    expect(() => read(broken)).toThrow('central directory hỏng');
    const outside = zip([['a/b', 1]]);
    outside.writeUInt32LE(9999, outside.length - 6);
    expect(() => read(outside)).toThrow('nằm ngoài file');
    const noLocator = zip([['a/b', 1]], { zip64: true });
    noLocator.writeUInt32LE(0, noLocator.length - 42);
    expect(() => read(noLocator)).toThrow('thiếu ZIP64 locator');
    const badRecord = zip([['a/b', 1]], { zip64: true });
    badRecord.writeUInt32LE(0, badRecord.length - 98);
    expect(() => read(badRecord)).toThrow('ZIP64 End of Central Directory hỏng');
  });

  it('mục ghi 0xFFFFFFFF mà thiếu trường ZIP64 thì báo lỗi', () => {
    const buffer = zip([['a/b', 1]]);
    buffer.writeUInt32LE(0xffffffff, 20);
    expect(() => read(buffer)).toThrow('thiếu trường ZIP64 của a/b');
  });
});

describe('checkAppSize', () => {
  it('ngưỡng mặc định: base 150 MB, pack 1,5 GB, tổng install-time 4 GB', () => {
    expect([DEFAULT_LIMIT_MB, PACK_LIMIT_MB, INSTALL_TIME_LIMIT_MB]).toEqual([150, 1536, 4096]);
  });

  it('đạt: in bảng theo module, bỏ BundleConfig / META-INF', () => {
    const file = aab(good());
    const r = checkAppSize([file]);
    expect(r.code).toBe(0);
    expect(r.message).toContain('| base | base | 40.0 |');
    expect(r.message).toContain('| audio_bundled | install-time | 300.0 |');
    expect(r.message).toContain('| base + install-time | | 340.0 |');
    expect(r.message).not.toContain('META-INF');
    expect(checkAppSize([aab(good(150 * MB))]).code).toBe(0);
  });

  it('base vượt ngưỡng (mặc định hoặc tham số) thì báo lỗi, chỉ chỗ đọc cách xử lý', () => {
    const r = checkAppSize([aab(good(150 * MB + 1))]);
    expect(r.code).toBe(1);
    expect(r.message).toContain('base 150.0 MB vượt ngưỡng 150 MB');
    expect(r.message).toContain('docs/mobile-app.md');
    expect(checkAppSize([aab(good(11 * MB)), '10']).code).toBe(1);
    expect(checkAppSize([aab(good(11 * MB)), '12']).code).toBe(0);
  });

  it('pack vượt 1,5 GB; tổng install-time vượt 4 GB', () => {
    const r = checkAppSize([aab(good(40 * MB, 1537 * MB))]);
    expect(r.code).toBe(1);
    expect(r.message).toContain('pack audio_bundled 1537.0 MB vượt 1536 MB');
    // Nhiều mục lớn trong pack để tổng > 4 GB mà vẫn đọc được qua ZIP64
    const huge = checkAppSize([
      aab([...good(40 * MB, 1000 * MB), ['audio_bundled/assets/public/audio/vi/2.m4a', 3100 * MB]], { zip64: true }),
    ]);
    expect(huge.code).toBe(1);
    expect(huge.message).toContain('base + pack install-time 4140.0 MB vượt 4096 MB');
  });

  it('thiếu pack, module lạ, base còn file âm thanh: báo lỗi', () => {
    const noPack = checkAppSize([aab(good().filter(([name]) => !name.startsWith('audio_bundled/')))]);
    expect(noPack.code).toBe(1);
    expect(noPack.message).toContain('thiếu pack audio_bundled');
    const stranger = checkAppSize([aab([...good(), ['feature_x/dex/classes.dex', 10]])]);
    expect(stranger.message).toContain('| feature_x | ? | 0.0 |');
    expect(stranger.code).toBe(1);
    expect(stranger.message).toContain('module feature_x chưa khai');
    const audio = checkAppSize([aab([...good(), ['base/assets/public/audio/vi/1.m4a', 10]])]);
    expect(audio.code).toBe(1);
    expect(audio.message).toContain('base còn 1 file âm thanh (vd. base/assets/public/audio/vi/1.m4a)');
  });

  it('phần cờ trong base: cộng phông cờ, in dòng riêng, vượt 2 MB thì báo lỗi', () => {
    expect(BOARD_LIMIT_MB).toBe(2);
    for (const name of [
      'base/assets/public/fonts/tomo-xiangqi.woff2',
      'base/assets/public/fonts/OFL-NotoSansTC.txt',
      'base/assets/public/assets/noto-sans-symbols-2-symbols-400-normal-B1x2c3.woff2',
      'base/assets/public/assets/noto-sans-symbols-2-symbols-400-normal-D4e5f6.woff',
    ]) {
      expect(isBoardFile(name), name).toBe(true);
    }
    expect(isBoardFile('base/assets/public/assets/nunito-latin-600-normal-x.woff2')).toBe(false);
    expect(isBoardFile('audio_bundled/assets/public/fonts/tomo-xiangqi.woff2')).toBe(false);
    expect(checkAppSize([aab(good())]).message).toContain('| phần cờ (trong base) | | 0.0 |');

    const fonts: Entry[] = [
      ['base/assets/public/fonts/tomo-xiangqi.woff2', 4300],
      ['base/assets/public/assets/noto-sans-symbols-2-symbols-400-normal-B1x2c3.woff2', 0.4 * MB],
    ];
    const ok = checkAppSize([aab([...good(), ...fonts])]);
    expect(ok.code).toBe(0);
    expect(ok.message).toContain('| phần cờ (trong base) | | 0.4 |');
    expect(ok.message).toContain('phần cờ ≤ 2 MB');
    const heavy = checkAppSize([aab([...good(), ...fonts, ['base/assets/public/fonts/tomo-xiangqi-2.woff2', 2 * MB]])]);
    expect(heavy.code).toBe(1);
    expect(heavy.message).toContain('phần cờ trong base 2.4 MB vượt 2 MB');
  });

  it('thiếu file, file không đọc được, không phải AAB, ngưỡng sai: lỗi đầu vào', () => {
    expect(checkAppSize([]).code).toBe(2);
    expect(checkAppSize([join(dir, 'khong-co.aab')])).toEqual({
      code: 2,
      message: `Không đọc được ${join(dir, 'khong-co.aab')}: không đọc được file.`,
    });
    const notZip = join(dir, 'rac.aab');
    writeFileSync(notZip, Buffer.alloc(64));
    expect(checkAppSize([notZip]).message).toContain('không thấy End of Central Directory');
    expect(checkAppSize([aab([['assets/x', 1]])]).message).toContain('không phải file AAB');
    expect(checkAppSize(['app.aab', 'abc'], () => []).code).toBe(2);
    expect(checkAppSize(['app.aab', '0'], () => []).code).toBe(2);
  });

  it('chạy được từ dòng lệnh, mã thoát theo kết quả', () => {
    const script = join(process.cwd(), 'scripts', 'check-app-size.mjs');
    const file = aab(good(2 * MB));
    expect(execFileSync(process.execPath, [script, file], { encoding: 'utf8' })).toContain('| base | base | 2.0 |');
    expect(() => execFileSync(process.execPath, [script, file, '1'], { stdio: 'pipe' })).toThrow(
      expect.objectContaining({ status: 1 }),
    );
    expect(() => execFileSync(process.execPath, [script], { stdio: 'pipe' })).toThrow(
      expect.objectContaining({ status: 2 }),
    );
  });
});
