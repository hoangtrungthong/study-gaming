import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

// Luật cửa hàng của gói nội dung (engagement design §8.11.1, SP-1): gói chỉ là dữ liệu. Không chỗ nào dựng chữ của gói thành
// HTML hay chạy nó như mã; yêu cầu tải không mang định danh. Kiểm trên mã nguồn để một lần sửa sau không lặng lẽ phá luật.

const appSrc = join(import.meta.dirname, '..');
const contentPacks = join(appSrc, '../../../packages/content/src/packs');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(ts|vue)$/.test(name) && !name.endsWith('.test.ts') ? [path] : [];
  });
}

const CODE_FROM_DATA =
  /v-html|innerHTML|outerHTML|insertAdjacentHTML|document\.write|new Function|\beval\(|import\(\s*[^'"`]/;
const IDENTIFIERS = /headers\s*:|deviceId|profileId|userAgent|document\.cookie|credentials:\s*'include'/;

describe('luật cửa hàng của gói nội dung', () => {
  // Mã gói + nơi âm thanh của gói đi qua (gộp manifest, phát `blob:` từ Cache Storage)
  const packFiles = [
    ...sources(join(appSrc, 'packs')),
    ...sources(contentPacks),
    join(appSrc, 'audio', 'clipSource.ts'),
    join(appSrc, 'audio', 'index.ts'),
  ];

  it('mã gói không dựng HTML, không chạy chữ thành mã', () => {
    expect(packFiles.length).toBeGreaterThan(10);
    for (const file of packFiles)
      expect(readFileSync(file, 'utf8'), relative(appSrc, file)).not.toMatch(CODE_FROM_DATA);
  });

  it('yêu cầu tải gói không kèm header, cookie hay mã máy / mã hồ sơ', () => {
    for (const file of packFiles) expect(readFileSync(file, 'utf8'), relative(appSrc, file)).not.toMatch(IDENTIFIERS);
  });

  it('cả app chỉ có một chỗ v-html (mã QR SVG của chuyển khoản, không phải dữ liệu gói)', () => {
    const withHtml = sources(appSrc)
      .filter((file) => /v-html=|innerHTML\s*=/.test(readFileSync(file, 'utf8')))
      .map((file) => relative(appSrc, file).replaceAll('\\', '/'));
    expect(withHtml).toEqual(['billing/TransferOrder.vue']);
  });
});
