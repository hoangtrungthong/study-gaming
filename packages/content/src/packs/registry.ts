import packsData from '../../data/packs.json' with { type: 'json' };
import type { Subject } from '../types.js';

/** Một gói đã phát, ghi ở `data/packs.json` để lần build app sau biết vùng nào đã phát qua gói (engagement design §8.5). */
export interface PublishedPack {
  id: string;
  seq: number;
  subject: Subject;
  /** Vùng của gói (rỗng ở gói giọng `pack-voice`). */
  regions: string[];
  /** Mã màn của gói, đúng thứ tự trong `released-level-ids.json`. */
  levelIds: string[];
  /** Tổng byte của gói. */
  size: number;
  requires: string[];
}

/** `data/packs.json`: gói đã phát, gói thu hồi, khoá thôi tin; `catalog-sign` dựng `catalog.json` từ file này. */
export interface PacksFile {
  packs: PublishedPack[];
  revoked: string[];
  retiredKeys: string[];
}

export const packsFile: PacksFile = packsData as PacksFile;

/**
 * Kiểm `data/packs.json`: mã gói không trùng, `seq` tăng dần theo thứ tự ghi, mã màn của mỗi gói là một đoạn liên tục của
 * `released` (đúng thứ tự), `requires` và `revoked` trỏ tới gói có thật đã ghi trước. Trả các dòng lỗi.
 */
export function checkPacksFile(file: PacksFile, released: readonly string[]): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  let lastSeq = 0;
  for (const pack of file.packs) {
    if (seen.has(pack.id)) errors.push(`${pack.id}: trùng mã gói`);
    if (pack.seq <= lastSeq) errors.push(`${pack.id}: seq ${pack.seq} phải lớn hơn ${lastSeq}`);
    for (const id of pack.requires) if (!seen.has(id)) errors.push(`${pack.id}: requires ${id} chưa có trước`);
    seen.add(pack.id);
    lastSeq = Math.max(lastSeq, pack.seq);
    if (pack.levelIds.length === 0) continue;
    const start = released.indexOf(pack.levelIds[0]!);
    const segment = start < 0 ? [] : released.slice(start, start + pack.levelIds.length);
    if (segment.join('\n') !== pack.levelIds.join('\n'))
      errors.push(`${pack.id}: mã màn phải là một đoạn liên tục của released-level-ids.json`);
  }
  for (const id of file.revoked) if (!seen.has(id)) errors.push(`revoked ${id}: không có gói này`);
  return errors;
}
