import { emptyCounters } from './record.js';
import type { DeviceCounters, ProgressDoc } from './types.js';

/** Đèn Pin của hồ sơ mới. */
export const START_HINTS = 3;
/** Đèn Pin nhận cho một lần xem quảng cáo có thưởng. */
export const AD_HINT_REWARD = 3;

export interface HintContext {
  deviceId: string;
}

/**
 * Kho Đèn Pin = 3 + số ngày được quà + Σ rương + Σ quảng cáo − Σ đã dùng (Yêu cầu 12, learning-loop design §5.3). Rương
 * gộp theo khoá nên hai máy cùng nhận một rương chỉ cộng một lần. Hai máy cùng dùng lượt cuối khi chưa đồng bộ thì tổng
 * đã dùng có thể vượt, nên chặn ở 0. Không trần trên (LL-Q17).
 */
export function hintCount(doc: ProgressDoc<object>): number {
  let total = START_HINTS + doc.hintGiftDays.length;
  for (const claim of Object.values(doc.claims ?? {})) total += claim.hints;
  for (const counters of Object.values(doc.byDevice)) total += counters.adHints - counters.hintsUsed;
  return Math.max(0, total);
}

function withCounters<S extends object>(
  doc: ProgressDoc<S>,
  deviceId: string,
  change: (counters: DeviceCounters) => DeviceCounters,
): ProgressDoc<S> {
  return { ...doc, byDevice: { ...doc.byDevice, [deviceId]: change(doc.byDevice[deviceId] ?? emptyCounters()) } };
}

/** Dùng một Đèn Pin; hết thì trả `null` (gói giữ nguyên, nút vẫn bấm được và Tomo báo hết). */
export function useHintIn<S extends object>(doc: ProgressDoc<S>, ctx: HintContext): ProgressDoc<S> | null {
  if (hintCount(doc) === 0) return null;
  return withCounters(doc, ctx.deviceId, (counters) => ({ ...counters, hintsUsed: counters.hintsUsed + 1 }));
}

/** Cộng Đèn Pin từ quảng cáo có thưởng. Giới hạn số lần mỗi ngày thuộc spec quảng cáo, không kiểm ở đây. */
export function addAdHints<S extends object>(
  doc: ProgressDoc<S>,
  ctx: HintContext,
  amount = AD_HINT_REWARD,
): ProgressDoc<S> {
  return withCounters(doc, ctx.deviceId, (counters) => ({ ...counters, adHints: counters.adHints + amount }));
}
