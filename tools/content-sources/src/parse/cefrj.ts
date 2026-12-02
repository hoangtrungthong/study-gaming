import { CEFR_LEVELS, type CefrLevel } from '@study/content';
import { parseCsvRecords } from '../csv';
import type { CefrjEntry } from '../types';

/**
 * Đọc `data/cefrj-1.6.csv` (trang ALL của bảng tính CEFR-J 1.6, đổi tay một lần — D-1).
 * Cột: headword, pos, CEFR, CoreInventory 1, CoreInventory 2, Threshold. Dòng có cấp lạ bị bỏ.
 */
export function parseCefrj(csv: string): CefrjEntry[] {
  const entries: CefrjEntry[] = [];
  for (const row of parseCsvRecords(csv)) {
    const cefr = row['CEFR'] as CefrLevel;
    const headword = row['headword'] ?? '';
    if (!headword || !CEFR_LEVELS.includes(cefr)) continue;
    entries.push({
      headword,
      forms: headword
        .split('/')
        .map((f) => f.trim())
        .filter(Boolean),
      pos: row['pos'] ?? '',
      cefr,
      topics: [row['CoreInventory 1'], row['CoreInventory 2'], row['Threshold']].filter((t): t is string => !!t),
    });
  }
  return entries;
}

/** Tra theo dạng viết thường: một dạng có thể có nhiều mục (mỗi từ loại một mục). */
export function indexCefrj(entries: CefrjEntry[]): Map<string, CefrjEntry[]> {
  const index = new Map<string, CefrjEntry[]>();
  for (const entry of entries) {
    for (const form of new Set(entry.forms.map((f) => f.toLowerCase()))) {
      const list = index.get(form) ?? [];
      list.push(entry);
      index.set(form, list);
    }
  }
  return index;
}
