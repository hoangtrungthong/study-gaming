import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Thư mục `tools/content-sources/fixtures/`. */
export const FIXTURES = fileURLToPath(new URL('../../fixtures/', import.meta.url));

/** Đọc một file mẫu thành chữ. */
export function fixture(name: string): string {
  return readFileSync(new URL(`../../fixtures/${name}`, import.meta.url), 'utf8');
}
