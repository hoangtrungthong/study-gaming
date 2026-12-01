import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_LIMIT_MB, checkAppSize } from './check-app-size.mjs';

const MB = 1024 * 1024;
const sized = (size: number) => () => ({ size });

describe('check-app-size', () => {
  it('dưới ngưỡng mặc định (150 MB) thì đạt', () => {
    expect(DEFAULT_LIMIT_MB).toBe(150);
    expect(checkAppSize(['app.aab'], sized(40 * MB))).toEqual({
      code: 0,
      message: 'app.aab: 40.0 MB (ngưỡng 150 MB).',
    });
    expect(checkAppSize(['app.aab'], sized(150 * MB)).code).toBe(0);
  });

  it('vượt ngưỡng thì báo lỗi, chỉ chỗ đọc cách xử lý', () => {
    const r = checkAppSize(['app.aab'], sized(150 * MB + 1));
    expect(r.code).toBe(1);
    expect(r.message).toContain('vượt ngưỡng 150 MB');
    expect(r.message).toContain('docs/mobile-app.md');
    expect(checkAppSize(['app.aab', '10'], sized(11 * MB)).code).toBe(1);
  });

  it('thiếu file, file không đọc được, ngưỡng sai: lỗi đầu vào', () => {
    expect(checkAppSize([]).code).toBe(2);
    expect(
      checkAppSize(['khong-co.aab'], () => {
        throw new Error('ENOENT');
      }),
    ).toEqual({ code: 2, message: 'Không đọc được file: khong-co.aab' });
    expect(checkAppSize(['app.aab', 'abc'], sized(1)).code).toBe(2);
    expect(checkAppSize(['app.aab', '0'], sized(1)).code).toBe(2);
  });

  it('chạy được từ dòng lệnh, mã thoát theo kết quả', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tomo-size-'));
    try {
      const file = join(dir, 'app.aab');
      writeFileSync(file, Buffer.alloc(2 * MB));
      const script = join(process.cwd(), 'scripts', 'check-app-size.mjs');
      expect(execFileSync(process.execPath, [script, file], { encoding: 'utf8' })).toContain('2.0 MB');
      expect(() => execFileSync(process.execPath, [script, file, '1'], { stdio: 'pipe' })).toThrow();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
