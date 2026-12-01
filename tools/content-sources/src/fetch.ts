import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { entryFor, sha256, type LockEntry, type LockFile } from './lock';
import type { SourceDef } from './sources';

/** Tải một URL về dạng byte. Tách ra để test không cần mạng. */
export type Fetcher = (url: string) => Promise<Uint8Array>;

export const httpFetcher: Fetcher = async (url) => {
  const response = await fetch(url, { headers: { 'User-Agent': 'content-sources-tool/0.1' } });
  if (!response.ok) throw new Error(`Tải ${url} lỗi HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
};

/**
 * - `skipped`: file đã có, checksum trùng khoá → không tải lại.
 * - `downloaded`: tải mới (chưa có trong khoá, hoặc thiếu file nhưng bản tải trùng khoá).
 * - `recorded`: ghi khoá cho file đã có (nguồn commit trong repo, hoặc file cache chưa có trong khoá).
 * - `updated`: nguồn đã đổi bản, chạy với `--update` nên nhận bản mới.
 * - `changed`: nguồn đã đổi bản mà không có `--update` → không ghi gì, báo lỗi.
 */
export type FetchStatus = 'skipped' | 'downloaded' | 'recorded' | 'updated' | 'changed';

export interface FetchResult {
  name: string;
  status: FetchStatus;
  message: string;
}

export interface FetchOptions {
  defs: SourceDef[];
  /** Thư mục `tools/content-sources/` (gốc của đường dẫn nguồn `local`). */
  baseDir: string;
  cacheDir: string;
  lock: LockFile;
  fetcher: Fetcher;
  /** Ngày ghi vào khoá, yyyy-mm-dd. */
  today: string;
  /** Nhận bản mới khi checksum khác khoá (JMdict / KANJIDIC2 mỗi bản phát hành, CS-1). */
  update?: boolean;
}

/** Tải các nguồn vào cache, kiểm / ghi checksum. Trả về khoá mới và kết quả từng nguồn. */
export async function fetchSources(options: FetchOptions): Promise<{ lock: LockFile; results: FetchResult[] }> {
  const { defs, baseDir, cacheDir, fetcher, today, update = false } = options;
  const entries = new Map(options.lock.sources.map((e) => [e.name, e]));
  const results: FetchResult[] = [];
  mkdirSync(cacheDir, { recursive: true });

  const changed = (def: SourceDef, locked: LockEntry, actual: string): FetchResult => ({
    name: def.name,
    status: 'changed',
    message: `checksum ${actual.slice(0, 12)}… khác khoá ${locked.sha256.slice(0, 12)}… — chạy lại với --update để nhận bản mới`,
  });

  for (const def of defs) {
    const locked = entries.get(def.name);

    if (def.local) {
      const data = readFileSync(join(baseDir, def.file));
      const actual = sha256(data);
      if (locked && locked.sha256 !== actual && !update) {
        results.push(changed(def, locked, actual));
        continue;
      }
      const same = locked?.sha256 === actual;
      entries.set(def.name, entryFor(def, data, same ? locked!.retrieved : today));
      results.push({ name: def.name, status: same ? 'skipped' : 'recorded', message: def.file });
      continue;
    }

    const path = join(cacheDir, def.file);
    if (existsSync(path)) {
      const cached = readFileSync(path);
      const actual = sha256(cached);
      if (locked?.sha256 === actual || !locked) {
        entries.set(def.name, entryFor(def, cached, locked?.retrieved ?? today));
        results.push({ name: def.name, status: locked ? 'skipped' : 'recorded', message: def.file });
        continue;
      }
    }

    const data = await fetcher(def.url);
    const actual = sha256(data);
    if (locked && locked.sha256 !== actual && !update) {
      results.push(changed(def, locked, actual));
      continue;
    }
    writeFileSync(path, data);
    const same = !locked || locked.sha256 === actual;
    entries.set(def.name, entryFor(def, data, same && locked ? locked.retrieved : today));
    results.push({
      name: def.name,
      status: same ? 'downloaded' : 'updated',
      message: `${(data.byteLength / 1024).toFixed(0)} KB`,
    });
  }

  return { lock: { note: options.lock.note, sources: [...entries.values()] }, results };
}
