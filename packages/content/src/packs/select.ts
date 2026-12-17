import type { CatalogEntry, PackCatalog } from './types.js';

export interface PackSelectState {
  /** Gói đang bật trên máy. */
  installed: ReadonlySet<string>;
  /** Gói máy đã tắt vì làm app lỗi lúc khởi động (`tomo.packs.booting`): không tải lại. */
  disabled: ReadonlySet<string>;
  /** Gói máy đã từ chối (không hợp với app, ký sai, tệp sai…) mà dòng danh mục chưa đổi: không tải lại. */
  rejected?: ReadonlySet<string>;
}

/**
 * Gói cần tải theo danh mục (engagement design §8.6 bước 2): chưa có trên máy, không bị thu hồi, không bị máy tắt, mọi gói
 * `requires` đã có hoặc cũng sẽ tải trong lượt này, không bị máy từ chối; xếp theo `seq` để gói trước cài trước. Hàm thuần.
 */
export function pendingPacks(catalog: PackCatalog, state: PackSelectState): CatalogEntry[] {
  const revoked = new Set(catalog.revoked);
  const open = catalog.packs
    .filter(
      (p) =>
        !state.installed.has(p.id) && !revoked.has(p.id) && !state.disabled.has(p.id) && !state.rejected?.has(p.id),
    )
    .sort((a, b) => a.seq - b.seq);
  const chosen = new Set<string>();
  const out: CatalogEntry[] = [];
  for (const pack of open) {
    if (!pack.requires.every((id) => state.installed.has(id) || chosen.has(id))) continue;
    chosen.add(pack.id);
    out.push(pack);
  }
  return out;
}

/** Tổng byte các gói sẽ tải (nút "Tải (35 MB)" ở Góc phụ huynh, SP-3). */
export function pendingBytes(list: readonly CatalogEntry[]): number {
  return list.reduce((sum, p) => sum + p.size, 0);
}
