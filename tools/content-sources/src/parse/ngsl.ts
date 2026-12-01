import { parseCsvRecords } from '../csv';
import type { NgslEntry } from '../types';

/** Đọc `NGSL_12_stats.csv` (Lemma, SFI Rank, …). NGSL chỉ dùng để xem tần suất (CS-2). */
export function parseNgsl(csv: string): NgslEntry[] {
  return parseCsvRecords(csv)
    .map((row) => ({ lemma: row['Lemma'] ?? '', rank: Number(row['SFI Rank']) }))
    .filter((e) => e.lemma && Number.isFinite(e.rank) && e.rank > 0);
}
