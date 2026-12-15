import { markRaw, reactive, watch } from 'vue';
import { dayKey, type AgeGroup } from '@study/content';
import { speaker } from '../audio';
import { entitlement } from '../billing/entitlement';
import { now } from '../progress/clock';
import { ageAnswers } from '../progress/ageAnswer';
import { newId } from '../progress/repo';
import { progress } from '../progress/store';
import { settings } from '../settings';
import { adActivity, currentAdScreen } from './activity';
import { createRemoteConfig, type RemoteConfig } from './remoteConfig';
import { loadProvider } from './providers';
import { appPlatform } from '../platform';
import { rewards } from './rewards';
import { safeLocalStorage } from './storage';
import {
  REWARD_KINDS,
  canGrantWithoutAd,
  decide,
  emptyCounters,
  recordInterstitial,
  recordResult,
  recordReward,
  treatmentFor,
} from './rules';
import type { AdContext, AdCounters, AdDecision, AdProvider, AdScreen, Placement, Platform, RewardKind } from './types';

/** Bộ đếm tần suất và trần thưởng trên máy, đọc được khi offline (Yêu cầu 7.3). */
export const COUNTERS_KEY = 'tomo.ads.counters.v1';

export type RewardOfferKind = 'watch' | 'free' | 'none';
/** `grant-failed`: đã xem đủ nhưng không cộng được thưởng (vd. không lưu được Đèn Pin); lượt trong ngày không bị trừ. */
export type RewardedResult = 'granted' | 'cancelled' | 'unavailable' | 'grant-failed';

/** Toàn màn hình không báo đóng sau chừng này thì màn tổng kết vẫn đi tiếp (SDK treo không giữ bé kẹt). */
export const INTERSTITIAL_MAX_MS = 60_000;

/** Phụ thuộc thay được trong test; mặc định là cài đặt, tiến độ, giọng đọc, `localStorage`, mạng của trình duyệt. */
export interface AdServiceDeps {
  buildEnabled: boolean;
  platform: Platform;
  loadProvider: (platform: Platform) => Promise<AdProvider>;
  /** `null`: chưa có hồ sơ (chưa trả lời tuổi, CC-7). */
  ageGroup: () => AgeGroup | null;
  noAds: () => boolean;
  speaking: () => boolean;
  stopSpeech: () => void;
  remote: RemoteConfig;
  storage: Pick<Storage, 'getItem' | 'setItem'> | null;
  now: () => Date;
  online: () => boolean;
  /** `target`: `matchId` của lời mời (mã vùng của đồ thưởng khi nhân đôi đồ, phase-2 việc 19.3). */
  grant: (kind: RewardKind, grantId: string, target?: string) => Promise<boolean>;
  newId: () => string;
}

function parseCounters(raw: string | null | undefined, today: string): AdCounters {
  const base = emptyCounters(today);
  try {
    const v = JSON.parse(raw ?? 'null') as Partial<AdCounters> | null;
    if (!v || typeof v !== 'object') return base;
    const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : 0);
    const rewardsToday = { ...base.rewardsToday };
    for (const kind of REWARD_KINDS) rewardsToday[kind] = num(v.rewardsToday?.[kind]);
    return {
      levelsSinceInterstitial: num(v.levelsSinceInterstitial),
      lastInterstitialAt: typeof v.lastInterstitialAt === 'number' ? v.lastInterstitialAt : null,
      day: typeof v.day === 'string' ? v.day : today,
      rewardsToday,
      reviveUsedMatchId: typeof v.reviveUsedMatchId === 'string' ? v.reviveUsedMatchId : null,
    };
  } catch {
    return base;
  }
}

/**
 * Cổng duy nhất của màn hình tới quảng cáo (design §AdService): gom ngữ cảnh, hỏi bộ luật, gọi nhà cung cấp, cập nhật bộ
 * đếm, cộng thưởng. Tầng 1 tắt thì mọi hàm trả ngay, không đọc mạng, không ghi gì.
 */
export function createAdService(deps: AdServiceDeps) {
  const today = () => dayKey(deps.now());
  const state = reactive({
    online: deps.buildEnabled && deps.online(),
    counters: emptyCounters(''),
    sessionResultCount: 0,
    /** UMP (CC-9): chỉ Cây trên app phải chờ; web và Chồi không hỏi. */
    consentOk: true,
    /** UMP báo cần nút "Tuỳ chọn quyền riêng tư quảng cáo" trong Cài đặt (CC-9): chỉ Cây trên app. */
    privacyOptions: false,
    provider: null as AdProvider | null,
  });
  let pending: Promise<RewardedResult> | null = null;
  let stops: (() => void)[] = [];
  /** Lần hỏi UMP gần nhất: kết quả của lần hỏi cũ (nhóm tuổi đã đổi) không ghi đè. */
  let consentSeq = 0;

  function saveCounters(next: AdCounters): void {
    state.counters = next;
    try {
      deps.storage?.setItem(COUNTERS_KEY, JSON.stringify(next));
    } catch {
      // Không lưu được: vẫn đếm trong phiên
    }
  }

  function context(screen: AdScreen, reward?: RewardKind, matchId?: string, ignoreListening = false): AdContext {
    return {
      buildEnabled: deps.buildEnabled,
      platform: deps.platform,
      ageGroup: deps.ageGroup(),
      screen,
      activity: {
        playing: currentAdScreen() === 'playing',
        typing: adActivity.typing,
        listening: !ignoreListening && deps.speaking(),
      },
      online: state.online,
      noAdsEntitlement: deps.noAds(),
      consentOk: state.consentOk,
      config: deps.remote.state.current,
      counters: state.counters,
      sessionResultCount: state.sessionResultCount,
      now: deps.now().getTime(),
      today: today(),
      reward,
      matchId,
    };
  }

  async function checkConsent(age: AgeGroup | null): Promise<void> {
    const seq = ++consentSeq;
    const provider = state.provider;
    if (!provider || deps.platform === 'web' || age !== 'cay') {
      state.consentOk = true;
      state.privacyOptions = false;
      return;
    }
    state.consentOk = false;
    // UMP lỗi (mất mạng, form lỗi) hay chưa cho phép: không quảng cáo (Yêu cầu 6.3)
    const ok = await provider.consent().catch(() => false);
    if (seq !== consentSeq) return;
    state.consentOk = ok;
    state.privacyOptions = provider.privacyOptionsRequired?.() ?? false;
  }

  /**
   * Vừa chuyển sang Cây trên app: chặn quảng cáo ngay (đồng bộ) cho tới khi UMP trả lời, để không có quảng cáo nào lọt ra
   * trong lúc còn chờ áp cờ / hỏi UMP; kết quả UMP đang chờ của nhóm cũ cũng bị bỏ.
   */
  function holdConsent(age: AgeGroup | null): void {
    if (deps.platform === 'web' || age !== 'cay') return;
    consentSeq++;
    state.consentOk = false;
  }

  /** Nút "Tuỳ chọn quyền riêng tư quảng cáo" ở Cài đặt (CC-9): mở form UMP, rồi đọc lại quyết định (có thể đã rút lại). */
  async function openPrivacyOptions(): Promise<void> {
    const provider = state.provider;
    if (!provider?.showPrivacyOptions) return;
    try {
      await provider.showPrivacyOptions();
    } catch (e) {
      console.warn('[ads] Không mở được tuỳ chọn quyền riêng tư.', e instanceof Error ? e.message : '');
    }
    await checkConsent(deps.ageGroup());
  }

  function refreshConfig(force = false): void {
    void deps.remote.refreshIfDue({ online: state.online, playing: currentAdScreen() === 'playing', force });
  }

  /** Nạp nhà cung cấp, đọc cấu hình nền (không chờ), UMP cho Cây; theo dõi mạng, quay lại từ nền, đổi nhóm tuổi. */
  async function init(): Promise<void> {
    if (!deps.buildEnabled || state.provider) return;
    state.counters = parseCounters(deps.storage?.getItem(COUNTERS_KEY), today());
    refreshConfig(true);
    const onOnline = () => {
      state.online = true;
      // UMP lỗi lúc mất mạng (Cây): có mạng lại thì hỏi lại, không phải chờ mở lại app
      if (!state.consentOk && state.provider) void checkConsent(deps.ageGroup());
    };
    const onOffline = () => (state.online = false);
    const onVisible = () => {
      if (document.visibilityState === 'visible') refreshConfig();
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisible);
    stops.push(() => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisible);
    });
    // Theo dõi trước khi chờ nạp provider: đổi nhóm tuổi lúc đang nạp / khởi tạo không bị bỏ sót
    stops.push(
      watch(deps.ageGroup, async (age) => {
        // Provider chưa sẵn sàng: bước khởi tạo bên dưới áp theo nhóm mới nhất
        if (!state.provider) return;
        holdConsent(age);
        // Đổi nhóm tuổi: áp lại cờ trẻ em trước yêu cầu quảng cáo kế tiếp (Yêu cầu 6.1)
        await state.provider.applyTreatment(treatmentFor(age)).catch(() => {});
        await checkConsent(age);
      }),
    );
    try {
      const provider = markRaw(await deps.loadProvider(deps.platform));
      const age = deps.ageGroup();
      await provider.init(treatmentFor(age));
      holdConsent(deps.ageGroup());
      state.provider = provider;
      if (deps.ageGroup() !== age) await provider.applyTreatment(treatmentFor(deps.ageGroup())).catch(() => {});
      await checkConsent(deps.ageGroup());
    } catch (e) {
      console.warn('[ads] Không khởi tạo được quảng cáo.', e instanceof Error ? e.message : '');
    }
  }

  /**
   * Hỏi bộ luật. `afterTap`: người chơi vừa bấm (xem quảng cáo, "Màn tiếp") — lời đang đọc sẽ bị dừng ngay trước khi hiện,
   * nên không tính là "đang nghe".
   */
  function can(
    placement: Placement,
    screen: AdScreen,
    reward?: RewardKind,
    matchId?: string,
    afterTap = false,
  ): AdDecision {
    const decision = decide(placement, context(screen, reward, matchId, afterTap));
    if (decision.allowed && !state.provider) return { ...decision, allowed: false, reason: 'build-off' };
    return decision;
  }

  /**
   * Lời mời thưởng: xem quảng cáo, nhận ngay (người đã mua, CC-15) hay không mời. Lời mời không phải quảng cáo: lời Tomo đang
   * đọc (vd. "hạt mưa rơi mất rồi" ngay lúc hết chậu hoa) không chặn lời mời; quảng cáo chỉ hiện sau khi bấm, lúc đó lời đọc
   * đã dừng (`showRewarded`).
   */
  function rewardOffer(kind: RewardKind, screen: AdScreen, matchId?: string): RewardOfferKind {
    if (!deps.buildEnabled) return 'none';
    if (deps.noAds()) return canGrantWithoutAd(context(screen, kind, matchId)) ? 'free' : 'none';
    return can('rewarded', screen, kind, matchId, true).allowed ? 'watch' : 'none';
  }

  /** Dừng giọng đọc, báo màn tạm dừng âm thanh / cảnh, chạy `show`, rồi trả lại như cũ và focus về nút vừa bấm. */
  async function presenting<T>(show: () => Promise<T>): Promise<T> {
    const focused = document.activeElement as HTMLElement | null;
    window.dispatchEvent(new Event('ads:pause'));
    try {
      return await show();
    } finally {
      window.dispatchEvent(new Event('ads:resume'));
      if (focused?.isConnected) focused.focus();
    }
  }

  /**
   * Cộng thưởng với mã của lượt; chỉ ghi bộ đếm (trần ngày, hồi chậu mỗi trận) sau khi cộng xong — cộng lỗi thì không mất
   * lượt. Bộ cộng báo mã đã cộng (sự kiện trùng) thì không đếm lần nữa.
   */
  async function grantReward(kind: RewardKind, grantId: string, matchId?: string): Promise<RewardedResult> {
    let added: boolean;
    try {
      added = await deps.grant(kind, grantId, matchId);
    } catch (e) {
      console.warn('[ads] Không cộng được phần thưởng.', e instanceof Error ? e.message : '');
      return 'grant-failed';
    }
    if (added) saveCounters(recordReward(state.counters, kind, matchId, today()));
    return 'granted';
  }

  async function runRewarded(kind: RewardKind, screen: AdScreen, matchId?: string): Promise<RewardedResult> {
    const decision = can('rewarded', screen, kind, matchId, true);
    if (!decision.allowed) return 'unavailable';
    // Mã chống cộng trùng thuộc về lượt quảng cáo này, tạo một lần trước khi hiện
    const grantId = deps.newId();
    deps.stopSpeech();
    const outcome = await presenting(() => state.provider!.showRewarded(decision.treatment)).catch((e: unknown) => {
      console.warn('[ads] Quảng cáo có thưởng lỗi.', e instanceof Error ? e.message : '');
      return 'failed' as const;
    });
    if (outcome === 'closed') return 'cancelled';
    if (outcome === 'failed') return 'unavailable';
    return grantReward(kind, grantId, matchId);
  }

  /** Xem quảng cáo có thưởng; chỉ cộng khi nhà cung cấp báo đã xem đủ. Bấm lần hai trong lúc đang chạy nhận cùng kết quả. */
  function showRewarded(kind: RewardKind, screen: AdScreen, matchId?: string): Promise<RewardedResult> {
    pending ??= runRewarded(kind, screen, matchId).finally(() => (pending = null));
    return pending;
  }

  /** Người đã mua nhận thưởng ngay, không xem quảng cáo (CC-15), cùng trần mỗi ngày. */
  async function claimFree(kind: RewardKind, screen: AdScreen, matchId?: string): Promise<RewardedResult> {
    if (!canGrantWithoutAd(context(screen, kind, matchId))) return 'unavailable';
    return grantReward(kind, deps.newId(), matchId);
  }

  /** Một màn tổng kết vừa hiện (CC-4a): đếm cho luật 1 lần mỗi 3 màn và "không hiện ở lần tổng kết đầu". */
  function onResultShown(): void {
    if (!deps.buildEnabled) return;
    state.sessionResultCount++;
    saveCounters(recordResult(state.counters));
  }

  /**
   * Toàn màn hình trên app khi bấm "Màn tiếp" ở màn tổng kết (CC-16, ui-redesign UI-12): `ResultPanel` chỉ gọi ở nút đó.
   * `null` khi không hiện — người gọi đi tiếp ngay, trong cùng lần chạm (iOS chỉ bật bàn phím khi `focus()` nằm trong cử
   * chỉ người dùng). Web không có toàn màn hình: khối trong trang ở `ResultPanel` (CC-10).
   */
  function maybeInterstitial(): Promise<void> | null {
    if (!deps.buildEnabled || deps.platform === 'web') return null;
    // Người chơi đã bấm "Màn tiếp" (không cắt lời đang nghe khi tổng kết vừa hiện): dừng lời đọc rồi mới hiện
    const decision = can('interstitial', 'result', undefined, undefined, true);
    if (!decision.allowed) return null;
    deps.stopSpeech();
    saveCounters(recordInterstitial(state.counters, deps.now().getTime()));
    return presenting(() => state.provider!.showInterstitial(decision.treatment)).catch((e: unknown) => {
      console.warn('[ads] Quảng cáo toàn màn hình lỗi.', e instanceof Error ? e.message : '');
    });
  }

  /**
   * Khối quảng cáo trong trang: banner ở bản đồ đảo (CC-5), hoặc khối web ở tổng kết thay cho toàn màn hình (CC-10, tính
   * như một lần toàn màn hình). Không được phép thì `null` (không chừa chỗ trống). Trả hàm gỡ.
   */
  async function mountBanner(
    el: HTMLElement,
    placement: 'banner' | 'interstitial',
    screen: AdScreen,
  ): Promise<(() => void) | null> {
    const decision = can(placement, screen);
    if (!decision.allowed) return null;
    if (placement === 'interstitial') saveCounters(recordInterstitial(state.counters, deps.now().getTime()));
    try {
      return await state.provider!.mountBanner(el, decision.treatment, placement === 'banner' ? 'map' : 'result');
    } catch (e) {
      console.warn('[ads] Không hiện được khối quảng cáo.', e instanceof Error ? e.message : '');
      return null;
    }
  }

  /** Test: gỡ theo dõi. */
  function dispose(): void {
    for (const stop of stops) stop();
    stops = [];
    state.provider = null;
  }

  return {
    platform: deps.platform,
    state,
    init,
    can,
    rewardOffer,
    showRewarded,
    claimFree,
    onResultShown,
    maybeInterstitial,
    mountBanner,
    openPrivacyOptions,
    dispose,
  };
}

export type AdService = ReturnType<typeof createAdService>;

/** Nền tảng đang chạy, qua `platform.ts` (mọi nhánh "app hay web" đi qua đó, mvp-android design §1). */
export function detectPlatform(): Platform {
  // Chỉ bản E2E (`ADS_PROVIDER=fake`, không phát hành được): giả "app" để thử luật quảng cáo của app trên trình duyệt; giả
  // `window.Capacitor` thì `@capacitor/core` chuyển DB / nút Back sang plugin native và app không chạy.
  if (__ADS_FAKE__) {
    const forced = (globalThis as { __adsFakePlatform?: unknown }).__adsFakePlatform;
    if (forced === 'android' || forced === 'ios') return forced;
  }
  return appPlatform();
}

const storage = safeLocalStorage();

export const adService = createAdService({
  buildEnabled: __ADS_ENABLED__,
  platform: detectPlatform(),
  loadProvider,
  // Chưa có hồ sơ, hoặc hồ sơ chép từ bản cũ chưa chọn lại nhóm tuổi: chưa trả lời tuổi (CC-7)
  ageGroup: () => {
    const id = progress.activeProfileId;
    return id === null || ageAnswers.isUnanswered(id) ? null : settings.ageGroup;
  },
  noAds: () => entitlement.value.noAds,
  speaking: () => speaker.speaking.value,
  stopSpeech: () => speaker.stop(),
  remote: createRemoteConfig({
    url: import.meta.env.VITE_ADS_CONFIG_URL,
    storage,
    fetch: (input, init) => globalThis.fetch(input, init),
    now: () => now().getTime(),
  }),
  storage,
  now,
  online: () => globalThis.navigator.onLine,
  grant: rewards.grant,
  newId: () => newId(),
});
