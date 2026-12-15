import { findLevel } from '../regions.js';
import type { AgeGroup } from '../types.js';
import { ENERGY_MAX, type EnergyState, type ProgressDoc } from './types.js';

/** Phút để hồi một Đèn Năng Lượng (EN-Q9 (a)). */
export const ENERGY_REFILL_MIN = 30;
const STEP_MS = ENERGY_REFILL_MIN * 60_000;
/**
 * Mốc `at` xa hơn chừng này trong tương lai là giờ sai (máy từng đặt nhầm năm, gói sửa tay): coi như hỏng. Lệch ít hơn là giờ máy
 * lùi lại, đèn chưa hồi thêm (design §6).
 */
const FUTURE_MAX_MS = 24 * 60 * 60_000;

/** Hồ sơ có Đèn Năng Lượng: chỉ Cây, bố mẹ chưa tắt (EN-Q8 (a); `energyOn` thiếu = bật). */
export const energyActive = (age: AgeGroup, settings: object): boolean =>
  age === 'cay' && (settings as { energyOn?: unknown }).energyOn !== false;

/**
 * Màn có tính đèn (EN-Q12 (a)): màn thật và màn trùm trên bản đồ vùng. Không tính ôn tập, Chơi tự do, Thử thách tuần, Luyện gõ,
 * màn chữ cái, kiểm tra vượt vùng (các mã đó không phải màn của vùng).
 */
export function energyLevel(levelId: string | undefined): boolean {
  return levelId !== undefined && findLevel(levelId) !== undefined;
}

/** Số đèn và mốc hồi tính tới `now`: hồi 1 đèn mỗi 30 phút từ `at`, kẹp 0…5; giờ máy lùi thì không hồi thêm. */
function settle(state: EnergyState | undefined, now: Date): { lamps: number; at: number } {
  const t = now.getTime();
  if (!state) return { lamps: ENERGY_MAX, at: t };
  const parsed = Date.parse(state.at);
  // Mốc hỏng (gói không qua `migrateProgress`) hoặc quá xa trong tương lai = đầy, như `readEnergy` coi đèn hỏng là thiếu: không
  // khoá đèn tới ngày đó
  if (!Number.isFinite(parsed) || parsed > t + FUTURE_MAX_MS) return { lamps: ENERGY_MAX, at: t };
  const at = parsed;
  const base = Math.min(ENERGY_MAX, Math.max(0, state.lamps));
  const steps = t > at ? Math.floor((t - at) / STEP_MS) : 0;
  const lamps = Math.min(ENERGY_MAX, base + steps);
  // Đầy thì mốc là bây giờ; chưa đầy thì giữ phần lẻ của lượt hồi đang chạy
  return { lamps, at: lamps >= ENERGY_MAX ? t : at + steps * STEP_MS };
}

/** Số đèn còn lúc `now` (thiếu trạng thái = đầy). */
export function lampsNow(state: EnergyState | undefined, now: Date): number {
  return settle(state, now).lamps;
}

/** Phút tới khi có thêm một đèn (1…30: giờ máy lùi thì không nói chờ hàng trăm phút); đầy thì `null`. */
export function minutesToNextLamp(state: EnergyState | undefined, now: Date): number | null {
  const { lamps, at } = settle(state, now);
  if (lamps >= ENERGY_MAX) return null;
  const minutes = Math.ceil((at + STEP_MS - now.getTime()) / 60_000);
  return Math.min(ENERGY_REFILL_MIN, Math.max(1, minutes));
}

interface EnergyContext {
  deviceId: string;
  now: Date;
}

/**
 * Trừ đèn sau một màn có tính đèn (design §6, chủ sản phẩm chốt 2026-12-15: trừ khi xong màn): mỗi từ sai một đèn, không dưới
 * 0. Không sai thì không đổi gói. Không sửa `doc`.
 */
export function spendLamps<S extends object>(doc: ProgressDoc<S>, wrong: number, ctx: EnergyContext): ProgressDoc<S> {
  if (wrong <= 0) return doc;
  const { lamps, at } = settle(doc.energy, ctx.now);
  const energy: EnergyState = {
    lamps: Math.max(0, lamps - wrong),
    at: new Date(at).toISOString(),
    updatedAt: ctx.now.toISOString(),
    updatedBy: ctx.deviceId,
  };
  return { ...doc, energy };
}

/** Nạp đầy đèn (xong phần 1 của một lượt ôn, EN-Q9 (a)). Đã đầy thì không đổi gói. Không sửa `doc`. */
export function refillLamps<S extends object>(doc: ProgressDoc<S>, ctx: EnergyContext): ProgressDoc<S> {
  if (lampsNow(doc.energy, ctx.now) >= ENERGY_MAX) return doc;
  const at = ctx.now.toISOString();
  return { ...doc, energy: { lamps: ENERGY_MAX, at, updatedAt: at, updatedBy: ctx.deviceId } };
}
