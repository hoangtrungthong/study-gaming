import { isLittle, type AgeGroup } from '@study/content';
import type {
  AdContext,
  AdCounters,
  AdDecision,
  AdDenyReason,
  AdScreen,
  AdTreatment,
  Placement,
  Platform,
  RewardKind,
} from './types';

/** Toàn màn hình tối đa 1 lần mỗi chừng này màn (Q-12, đã chốt); cấu hình từ xa chỉ được tăng (CC-4e). */
export const MIN_EVERY_LEVELS = 3;
/** Khoảng cách tối thiểu giữa hai lần toàn màn hình (CC-4b). */
export const MIN_GAP_SECONDS = 180;
/** Trần quảng cáo có thưởng mỗi ngày (CC-4d; Đèn Pin: mục 2.3 của mvp-open-questions). */
export const DAILY_CAPS = { hint: 3, total: 10 } as const;

export const REWARD_KINDS: readonly RewardKind[] = ['hint', 'revive', 'doubleDecor'];

/** Màn được mời từng phần thưởng (design §Bộ luật, bảng vị trí). */
export const REWARD_SCREEN: Record<RewardKind, AdScreen> = {
  revive: 'result',
  // CK-1: MVP chưa có màn trùm; mời ở màn tổng kết khi kho Đèn Pin còn ít (ResultPanel)
  hint: 'result',
  doubleDecor: 'region-reward',
};

interface PlacementRule {
  ages: readonly AgeGroup[];
  screens: readonly AdScreen[];
  platforms: readonly Platform[];
}

/** Bảng vị trí × nhóm × màn × nền tảng (quyết định 3, 6; CC-10). Web chưa có quảng cáo có thưởng ở MVP. */
const PLACEMENTS: Record<Placement, PlacementRule> = {
  rewarded: { ages: ['choi', 'cay'], screens: Object.values(REWARD_SCREEN), platforms: ['android', 'ios'] },
  interstitial: { ages: ['cay'], screens: ['result'], platforms: ['android', 'ios', 'web'] },
  banner: { ages: ['cay'], screens: ['island-map'], platforms: ['android', 'ios', 'web'] },
};

const CHILD: AdTreatment = { childDirected: true, maxRating: 'G', npa: true };
// CK-5: Cây gồm cả trẻ vị thành niên (15–17 tuổi) nên cũng không cá nhân hoá
const TEEN_ADULT: AdTreatment = { childDirected: false, maxRating: 'T', npa: true };

/** Đối xử theo nhóm (CC-8): chỉ Cây được bỏ cờ trẻ em; nhóm khác (và chưa trả lời tuổi) xử lý chặt nhất. */
export function treatmentFor(ageGroup: AgeGroup | null): AdTreatment {
  return ageGroup === 'cay' ? { ...TEEN_ADULT } : { ...CHILD };
}

export function emptyRewards(): Record<RewardKind, number> {
  return { hint: 0, revive: 0, doubleDecor: 0 };
}

export function emptyCounters(today: string): AdCounters {
  return {
    levelsSinceInterstitial: 0,
    lastInterstitialAt: null,
    day: today,
    rewardsToday: emptyRewards(),
    reviveUsedMatchId: null,
  };
}

/** Sang ngày khác thì trần thưởng về 0. */
export function rollDay(counters: AdCounters, today: string): AdCounters {
  return counters.day === today ? counters : { ...counters, day: today, rewardsToday: emptyRewards() };
}

/** Hiện một màn tổng kết (CC-4a). */
export function recordResult(counters: AdCounters): AdCounters {
  return { ...counters, levelsSinceInterstitial: counters.levelsSinceInterstitial + 1 };
}

export function recordInterstitial(counters: AdCounters, now: number): AdCounters {
  return { ...counters, levelsSinceInterstitial: 0, lastInterstitialAt: now };
}

/** Một lượt thưởng đã cộng (xem quảng cáo hoặc người đã mua nhận ngay). */
export function recordReward(counters: AdCounters, kind: RewardKind, matchId: string | undefined, today: string) {
  const rolled = rollDay(counters, today);
  return {
    ...rolled,
    rewardsToday: { ...rolled.rewardsToday, [kind]: rolled.rewardsToday[kind] + 1 },
    reviveUsedMatchId: kind === 'revive' ? (matchId ?? null) : rolled.reviveUsedMatchId,
  };
}

/** Lượt thưởng còn được không: hồi chậu hoa mỗi trận 1 lần, trần từng loại và tổng mỗi ngày. */
function rewardLimit(ctx: AdContext, reward: RewardKind): AdDenyReason | null {
  if (reward === 'revive' && ctx.matchId !== undefined && ctx.counters.reviveUsedMatchId === ctx.matchId) {
    return 'revive-used';
  }
  const today = rollDay(ctx.counters, ctx.today).rewardsToday;
  const caps = ctx.config?.dailyCaps ?? DAILY_CAPS;
  const total = REWARD_KINDS.reduce((sum, kind) => sum + today[kind], 0);
  if (reward === 'hint' && today.hint >= caps.hint) return 'daily-cap';
  return total >= caps.total ? 'daily-cap' : null;
}

function interstitialDue(ctx: AdContext): boolean {
  const c = ctx.config!.placements.interstitial;
  const last = ctx.counters.lastInterstitialAt;
  return (
    ctx.counters.levelsSinceInterstitial >= c.everyLevels &&
    (last === null || ctx.now - last >= c.minGapSeconds * 1000) &&
    ctx.sessionResultCount > 1
  );
}

/**
 * Bộ luật vị trí (design §Bộ luật): mọi màn, mọi nhà cung cấp hỏi hàm này trước khi hiện quảng cáo. Kiểm theo thứ tự, dừng
 * ở điều đầu tiên không đạt; `reason` cho biết vì sao.
 */
export function decide(placement: Placement, ctx: AdContext): AdDecision {
  const treatment = treatmentFor(ctx.ageGroup);
  const deny = (reason: AdDenyReason): AdDecision => ({ allowed: false, reason, treatment });
  if (!ctx.buildEnabled) return deny('build-off');
  if (ctx.noAdsEntitlement) return deny('entitled');
  if (ctx.ageGroup === null || isLittle(ctx.ageGroup)) return deny('age');
  if (ctx.screen === 'parent' || ctx.screen === 'settings') return deny('screen');
  const { playing, typing, listening } = ctx.activity;
  if (playing || typing || listening) return deny('busy');
  if (!ctx.online) return deny('offline');

  const config = ctx.config;
  if (config === null) return deny('no-config');
  if (!config.enabled) return deny('config-off');
  if (!config.platforms[ctx.platform]) return deny('platform-off');
  if (!config.placements[placement].enabled) return deny('placement-off');
  if (ctx.reward && !config.rewards[ctx.reward]) return deny('placement-off');

  const rule = PLACEMENTS[placement];
  if (!rule.ages.includes(ctx.ageGroup)) return deny('age');
  const screens = placement === 'rewarded' && ctx.reward ? [REWARD_SCREEN[ctx.reward]] : rule.screens;
  if (!screens.includes(ctx.screen)) return deny('screen');
  if (!rule.platforms.includes(ctx.platform)) return deny('platform-off');

  if (!ctx.consentOk) return deny('consent');

  if (placement === 'interstitial' && !interstitialDue(ctx)) return deny('frequency');
  if (placement === 'rewarded' && ctx.reward) {
    const limit = rewardLimit(ctx, ctx.reward);
    if (limit) return deny(limit);
  }
  return { allowed: true, reason: 'ok', treatment };
}

/**
 * Người đã mua gói bỏ quảng cáo nhận thưởng ngay, không xem (CC-15): nhóm Chồi / Cây, đúng màn của phần thưởng, chưa vượt
 * trần. Không xét mạng, cấu hình (quyền đọc được khi offline).
 */
export function canGrantWithoutAd(ctx: AdContext): boolean {
  const reward = ctx.reward;
  if (!ctx.buildEnabled || !ctx.noAdsEntitlement || !reward) return false;
  if (ctx.ageGroup !== 'choi' && ctx.ageGroup !== 'cay') return false;
  if (ctx.screen !== REWARD_SCREEN[reward]) return false;
  return rewardLimit(ctx, reward) === null;
}
