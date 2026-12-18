import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { zstdDecompressSync } from 'node:zlib';
import { sha256 } from './lock';
import { bunzip2, gunzip, runCommand, unzipEntry, type Runner } from './decompress';
import type { SourceDef } from './sources';

/** Giải nén theo `format` của nguồn rồi đọc thành chữ UTF-8. */
export function decodeSource(def: SourceDef, data: Uint8Array, run: Runner = runCommand): string {
  const { format } = def;
  let raw = data;
  if (format === 'gz') raw = gunzip(data);
  else if (format === 'bz2') raw = bunzip2(data, run);
  // Giải nén cả file một lần: chỉ hợp file nhỏ; kho Lichess đọc theo luồng (`board/lichess.ts`)
  else if (format === 'zst') raw = zstdDecompressSync(data);
  else if (typeof format === 'object') raw = unzipEntry(data, format.zip);
  return Buffer.from(raw).toString('utf8');
}

/**
 * Đọc một nguồn đã tải (hoặc đã commit, với nguồn `local`). Chưa có file thì trả về `undefined`. Có `expectedSha256` (từ
 * `sources.lock.json`) mà file khác thì báo lỗi: báo cáo ghi sha256 của khoá nên không được đọc file khác bản đó.
 */
export function readSource(
  def: SourceDef,
  baseDir: string,
  cacheDir: string,
  run?: Runner,
  expectedSha256?: string,
): string | undefined {
  const path = def.local ? join(baseDir, def.file) : join(cacheDir, def.file);
  if (!existsSync(path)) return undefined;
  const data = readFileSync(path);
  if (expectedSha256 && sha256(data) !== expectedSha256) {
    throw new Error(`${def.name}: ${def.file} khác sha256 trong sources.lock.json — chạy pnpm content-sources fetch`);
  }
  return decodeSource(def, data, run);
}
