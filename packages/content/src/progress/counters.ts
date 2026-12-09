import type { DeviceCountersV1, ItemCounter } from './types.js';

/** Bộ đếm một từ cộng qua mọi máy: mỗi máy chỉ tăng phần của mình (`types.ts`). */
export function totalCounters(byDevice: Record<string, Pick<DeviceCountersV1, 'items'>>): Map<string, ItemCounter> {
  const out = new Map<string, ItemCounter>();
  for (const counters of Object.values(byDevice)) {
    for (const [id, c] of Object.entries(counters.items)) {
      const old = out.get(id);
      out.set(
        id,
        old
          ? {
              seen: old.seen + c.seen,
              wrong: old.wrong + c.wrong,
              lastDay: old.lastDay > c.lastDay ? old.lastDay : c.lastDay,
            }
          : { ...c },
      );
    }
  }
  return out;
}

/** Tỉ lệ sai của một từ (0 khi chưa gặp). */
export const wrongRate = (c: ItemCounter): number => (c.seen > 0 ? c.wrong / c.seen : 0);
