import { emptyCounters } from './record.js';
import type { DeviceCounters, ProgressDocV1 } from './types.js';

/** Đèn Pin của hồ sơ mới. */
export const START_HINTS = 3;
/** Đèn Pin nhận cho một lần xem quảng cáo có thưởng. */
export const AD_HINT_REWARD = 3;

export interface HintContext {
  deviceId: string;
}

/**
 * Kho Đèn Pin = 3 + số ngày được quà + Σ quảng cáo − Σ đã dùng (Yêu cầu 12). Hai máy cùng dùng lượt cuối khi chưa đồng
 * bộ thì tổng đã dùng có thể vượt, nên chặn ở 0.
 */
export function hintCount(doc: ProgressDocV1<object>): number {
  let total = START_HINTS + doc.hintGiftDays.length;
  for (const counters of Object.values(doc.byDevice)) total += counters.adHints - counters.hintsUsed;
  return Math.max(0, total);
}

function withCounters<S extends object>(
  doc: ProgressDocV1<S>,
  deviceId: string,
  change: (counters: DeviceCounters) => DeviceCounters,
): ProgressDocV1<S> {
  return { ...doc, byDevice: { ...doc.byDevice, [deviceId]: change(doc.byDevice[deviceId] ?? emptyCounters()) } };
}

/** Dùng một Đèn Pin; hết thì trả `null` (gói giữ nguyên, nút vẫn bấm được và Tomo báo hết). */
export function useHintIn<S extends object>(doc: ProgressDocV1<S>, ctx: HintContext): ProgressDocV1<S> | null {
  if (hintCount(doc) === 0) return null;
  return withCounters(doc, ctx.deviceId, (counters) => ({ ...counters, hintsUsed: counters.hintsUsed + 1 }));
}

/** Cộng Đèn Pin từ quảng cáo có thưởng. Giới hạn số lần mỗi ngày thuộc spec quảng cáo, không kiểm ở đây. */
export function addAdHints<S extends object>(
  doc: ProgressDocV1<S>,
  ctx: HintContext,
  amount = AD_HINT_REWARD,
): ProgressDocV1<S> {
  return withCounters(doc, ctx.deviceId, (counters) => ({ ...counters, adHints: counters.adHints + amount }));
}
