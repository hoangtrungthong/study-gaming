import { createHash } from 'node:crypto';
import type { SourceDef } from './sources';

/** Một dòng của `sources.lock.json` (Yêu cầu 1.2). */
export interface LockEntry {
  name: string;
  title: string;
  url: string;
  snapshotOf?: string;
  version?: string;
  /** Ngày tải (yyyy-mm-dd). */
  retrieved: string;
  license: string;
  licenseUrl: string;
  attribution: string;
  bytes: number;
  sha256: string;
}

export interface LockFile {
  note: string;
  sources: LockEntry[];
}

export const LOCK_NOTE =
  'Sinh bởi `pnpm content-sources fetch`. Mỗi nguồn: URL, phiên bản / ngày tải, giấy phép, sha256 của file tải về ' +
  '(file nằm ở tools/content-sources/.cache/, không commit).';

export function sha256(data: Uint8Array): string {
  return createHash('sha256').update(data).digest('hex');
}

export function emptyLock(): LockFile {
  return { note: LOCK_NOTE, sources: [] };
}

/** Đọc nội dung `sources.lock.json`; chuỗi rỗng / không có file = khoá rỗng. */
export function parseLock(text: string | undefined): LockFile {
  if (!text?.trim()) return emptyLock();
  const data = JSON.parse(text) as Partial<LockFile>;
  return { note: LOCK_NOTE, sources: Array.isArray(data.sources) ? data.sources : [] };
}

/** Ghi khoá theo thứ tự của danh sách nguồn, nguồn không còn trong danh sách xếp cuối theo tên. */
export function serializeLock(lock: LockFile, order: SourceDef[]): string {
  const rank = new Map(order.map((s, i) => [s.name, i]));
  const sources = [...lock.sources].sort(
    (a, b) => (rank.get(a.name) ?? order.length) - (rank.get(b.name) ?? order.length) || a.name.localeCompare(b.name),
  );
  return `${JSON.stringify({ note: lock.note, sources }, null, 2)}\n`;
}

export function entryFor(def: SourceDef, data: Uint8Array, retrieved: string): LockEntry {
  const entry: LockEntry = {
    name: def.name,
    title: def.title,
    url: def.url,
    retrieved,
    license: def.license,
    licenseUrl: def.licenseUrl,
    attribution: def.attribution,
    bytes: data.byteLength,
    sha256: sha256(data),
  };
  if (def.snapshotOf) entry.snapshotOf = def.snapshotOf;
  if (def.version) entry.version = def.version;
  return entry;
}
