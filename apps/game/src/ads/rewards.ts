import { AD_HINT_REWARD } from '@study/content';
import { addAdHintsToActive, grantActiveRegionBonus } from '../progress/store';
import { safeLocalStorage } from './storage';
import type { RewardKind } from './types';

/** Mã lượt thưởng đã cộng (giữ 50 mã gần nhất): sự kiện thưởng đến hai lần chỉ cộng một lần. */
export const GRANTS_KEY = 'tomo.ads.grants.v1';
export const MAX_GRANT_IDS = 50;

export interface RewardsDeps {
  storage: Pick<Storage, 'getItem' | 'setItem'> | null;
  /** Cộng Đèn Pin vào kho của hồ sơ đang chơi (`mvp-progress`). */
  addHints: (amount: number) => Promise<void>;
  /** Ghi đồ thưởng nhân đôi của vùng `regionId` vào `decor.bonus` của hồ sơ đang chơi, lưu ngay (phase-2 việc 19.3). */
  addRegionBonus: (regionId: string) => Promise<void>;
}

/**
 * Cộng phần thưởng của quảng cáo có thưởng (design §AdService). +3 Đèn Pin vào kho của `mvp-progress` (mục 2.3 của
 * mvp-open-questions: dùng ở mọi màn). Hồi chậu hoa do màn Mưa Chữ tự làm (`RainGame.revive`) khi nhận `'granted'`.
 * Nhân đôi đồ (phase-2 design §7.3): ghi đồ `bonus` của vùng vào `decor.bonus`; mã vùng đi theo `target` (là `matchId` của
 * lời mời ở màn nhận đồ).
 */
export function createRewards(deps: RewardsDeps) {
  const memory: string[] = [];

  function usedIds(): string[] {
    try {
      const raw: unknown = JSON.parse(deps.storage?.getItem(GRANTS_KEY) ?? 'null');
      return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [...memory];
    } catch {
      return [...memory];
    }
  }

  function remember(ids: string[]): void {
    memory.splice(0, memory.length, ...ids);
    try {
      deps.storage?.setItem(GRANTS_KEY, JSON.stringify(ids));
    } catch {
      // Không lưu được: vẫn chặn trùng trong phiên bằng bộ nhớ
    }
  }

  /** Mã đang cộng dở: sự kiện trùng đến trong lúc đang cộng thì bỏ qua. */
  const inFlight = new Set<string>();

  /**
   * Cộng một lượt thưởng (`target`: mã vùng của `doubleDecor`); mã lượt đã cộng (hoặc đang cộng) thì bỏ qua và trả
   * `false`. Mã chỉ được ghi nhớ sau khi cộng xong: cộng lỗi thì ném lỗi ra và mã chưa bị dùng.
   */
  async function grant(kind: RewardKind, grantId: string, target?: string): Promise<boolean> {
    if (inFlight.has(grantId) || usedIds().includes(grantId)) return false;
    inFlight.add(grantId);
    try {
      if (kind === 'hint') await deps.addHints(AD_HINT_REWARD);
      if (kind === 'doubleDecor') {
        // Thiếu mã vùng là lỗi gọi: ném ra để lượt không bị tính, người chơi được báo "chưa cộng được quà"
        if (!target) throw new Error('Thiếu mã vùng của đồ thưởng');
        await deps.addRegionBonus(target);
      }
      remember([...usedIds(), grantId].slice(-MAX_GRANT_IDS));
      return true;
    } finally {
      inFlight.delete(grantId);
    }
  }

  return { grant };
}

export const rewards = createRewards({
  storage: safeLocalStorage(),
  addHints: addAdHintsToActive,
  addRegionBonus: grantActiveRegionBonus,
});
