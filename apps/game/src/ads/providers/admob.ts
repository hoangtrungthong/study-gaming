import {
  AdMob,
  AdmobConsentStatus,
  BannerAdPluginEvents,
  BannerAdPosition,
  BannerAdSize,
  InterstitialAdPluginEvents,
  MaxAdContentRating,
  RewardAdPluginEvents,
  type AdMobInitializationOptions,
  type AdmobConsentInfo,
  type AdOptions,
  type BannerAdOptions,
} from '@capacitor-community/admob';
import type { AdProvider, AdTreatment } from '../types';

/** Dạng quảng cáo có mã đơn vị riêng. */
export type AdmobUnit = 'banner' | 'interstitial' | 'rewarded';

/**
 * Mã đơn vị thử công khai của Google cho Android (CC-12, https://developers.google.com/admob/android/test-ads). Chỉ dùng ở
 * bản dev khi chưa đặt biến; mã thật luôn đến từ biến build, không bao giờ viết vào code.
 */
export const ADMOB_TEST_UNITS: Record<AdmobUnit, string> = {
  banner: 'ca-app-pub-3940256099942544/9214589741',
  interstitial: 'ca-app-pub-3940256099942544/1033173712',
  rewarded: 'ca-app-pub-3940256099942544/5224354917',
};

/** Chờ quảng cáo toàn màn hình báo đóng tối đa chừng này (có thưởng gồm video + màn kết). */
export const ADMOB_CLOSE_MAX_MS = 120_000;

const RATING: Record<AdTreatment['maxRating'], MaxAdContentRating> = {
  G: MaxAdContentRating.General,
  PG: MaxAdContentRating.ParentalGuidance,
  T: MaxAdContentRating.Teen,
  MA: MaxAdContentRating.MatureAudience,
};

interface ListenerHandle {
  remove(): Promise<void>;
}

/** Phần plugin AdMob mà provider dùng (test thay bằng mock). */
export interface AdmobPlugin {
  initialize(options: AdMobInitializationOptions): Promise<void>;
  requestConsentInfo(): Promise<AdmobConsentInfo>;
  showConsentForm(): Promise<AdmobConsentInfo>;
  showPrivacyOptionsForm(): Promise<void>;
  prepareRewardVideoAd(options: AdOptions): Promise<unknown>;
  showRewardVideoAd(): Promise<unknown>;
  prepareInterstitial(options: AdOptions): Promise<unknown>;
  showInterstitial(): Promise<void>;
  showBanner(options: BannerAdOptions): Promise<void>;
  removeBanner(): Promise<void>;
  addListener(eventName: string, listener: (info: { height?: number }) => void): Promise<ListenerHandle>;
}

export interface AdmobEnv {
  /** `VITE_ADMOB_UNIT_BANNER`, `VITE_ADMOB_UNIT_INTERSTITIAL`, `VITE_ADMOB_UNIT_REWARDED`. */
  units: Record<AdmobUnit, string | undefined>;
  /** Bản dev: quảng cáo thử, thiếu mã thì dùng mã thử của Google. */
  testing: boolean;
}

/** Cờ khởi tạo SDK theo nhóm tuổi (CC-8): Chồi gắn cờ trẻ em + dưới tuổi đồng ý, mức G; Cây không gắn cờ, mức T. */
export function initOptions(t: AdTreatment, testing: boolean): AdMobInitializationOptions {
  return {
    tagForChildDirectedTreatment: t.childDirected,
    tagForUnderAgeOfConsent: t.childDirected,
    maxAdContentRating: RATING[t.maxRating],
    initializeForTesting: testing,
  };
}

/**
 * Nhà cung cấp app (CC-1 `@capacitor-community/admob`). Bộ luật và `AdService` đã quyết có được hiện không; provider chỉ áp
 * cờ trẻ em của `treatment` trước mỗi yêu cầu, gửi `npa`, và báo kết quả. Không gửi dữ liệu người chơi vào yêu cầu quảng cáo
 * (không `ssv`, không từ khoá).
 */
export function createAdmobProvider(env: AdmobEnv, plugin: AdmobPlugin): AdProvider {
  /** Cờ đang áp trong SDK; đổi nhóm tuổi thì khởi tạo lại trước yêu cầu kế tiếp (Yêu cầu 6.1). */
  let applied: string | null = null;
  let privacyRequired = false;

  async function ensureTreatment(t: AdTreatment): Promise<void> {
    const key = `${t.childDirected}|${t.maxRating}`;
    if (key === applied) return;
    // Gọi lại `initialize` thì plugin đặt lại RequestConfiguration (cờ trẻ em, mức nội dung) cho mọi yêu cầu sau
    await plugin.initialize(initOptions(t, env.testing));
    applied = key;
  }

  function unit(kind: AdmobUnit): string | undefined {
    const id = env.units[kind] || (env.testing ? ADMOB_TEST_UNITS[kind] : undefined);
    if (!id) console.warn('[ads] Chưa đặt mã AdMob cho', kind);
    return id;
  }

  function requestOptions(adId: string, t: AdTreatment): AdOptions {
    return { adId, npa: t.npa, isTesting: env.testing };
  }

  /** Chờ quảng cáo toàn màn hình đóng (hoặc không hiện được); nghe trước khi gọi hiện để không lỡ sự kiện. */
  async function closeSignal(names: string[]): Promise<{ closed: Promise<void>; stop: () => void }> {
    let done!: () => void;
    const closed = new Promise<void>((resolve) => (done = resolve));
    const handles = await Promise.all(names.map((name) => plugin.addListener(name, () => done())));
    const stop = () => handles.forEach((h) => void h.remove());
    void closed.then(stop);
    return { closed, stop };
  }

  /**
   * Chờ sự kiện đóng nhưng không quá `ADMOB_CLOSE_MAX_MS`: mất sự kiện (Activity dựng lại, WebView nạp lại) thì vẫn trả, để
   * `AdService` trả lại âm thanh / màn chơi và mở khoá nút xem quảng cáo.
   */
  async function waitClosed(closed: Promise<void>, stop: () => void): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([closed, new Promise<void>((resolve) => (timer = setTimeout(resolve, ADMOB_CLOSE_MAX_MS)))]);
    clearTimeout(timer);
    stop();
  }

  return {
    name: 'admob',
    // Không khởi tạo SDK lúc mở app: Hạt / Mầm / chưa có hồ sơ không bao giờ chạm SDK, Cây chỉ khởi tạo sau khi UMP cho phép
    // (yêu cầu đầu tiên chỉ đến khi bộ luật đã cho phép). Cờ theo nhóm áp ngay trước mỗi yêu cầu (`ensureTreatment`).
    init: async () => {},
    applyTreatment: async () => {},

    /** UMP (CC-9), chỉ `AdService` gọi cho Cây: hiện form khi cần; `canRequestAds` sai thì không quảng cáo. */
    async consent() {
      let info = await plugin.requestConsentInfo();
      if (info.isConsentFormAvailable && info.status === AdmobConsentStatus.REQUIRED)
        info = await plugin.showConsentForm();
      // Enum PrivacyOptionsRequirementStatus của plugin không được xuất lúc chạy (chỉ có kiểu), so bằng chuỗi
      privacyRequired = (info.privacyOptionsRequirementStatus as string) === 'REQUIRED';
      return info.canRequestAds;
    },
    privacyOptionsRequired: () => privacyRequired,
    showPrivacyOptions: () => plugin.showPrivacyOptionsForm(),

    async showRewarded(t) {
      const adId = unit('rewarded');
      if (!adId) return 'failed';
      await ensureTreatment(t);
      await plugin.prepareRewardVideoAd(requestOptions(adId, t));
      const { closed, stop } = await closeSignal([RewardAdPluginEvents.Dismissed, RewardAdPluginEvents.FailedToShow]);
      // Plugin trả khi người xem được thưởng (quảng cáo vẫn còn trên màn); đóng sớm thì từ chối với mã riêng. Sự kiện đóng /
      // lỗi hiện đến trước mà plugin chưa trả thì coi như không được thưởng (không treo lượt xem).
      const outcome = await Promise.race([
        plugin.showRewardVideoAd().then(
          () => 'rewarded' as const,
          (e: unknown) => ((e as { code?: unknown }).code === 'REWARDED_AD_CANCELLED' ? 'closed' : 'failed'),
        ),
        closed.then(() => 'failed' as const),
      ]);
      if (outcome !== 'rewarded') {
        stop();
        return outcome;
      }
      // Đã được thưởng: chờ người xem đóng quảng cáo rồi mới trả lại âm thanh / màn chơi
      await waitClosed(closed, stop);
      return 'rewarded';
    },

    async showInterstitial(t) {
      const adId = unit('interstitial');
      if (!adId) return;
      await ensureTreatment(t);
      await plugin.prepareInterstitial(requestOptions(adId, t));
      const { closed, stop } = await closeSignal([
        InterstitialAdPluginEvents.Dismissed,
        InterstitialAdPluginEvents.FailedToShow,
      ]);
      try {
        await plugin.showInterstitial();
      } catch (e) {
        stop();
        throw e;
      }
      await waitClosed(closed, stop);
    },

    /**
     * Banner thích ứng neo ở đáy (CC-5). Banner gốc nằm đè WebView, nên `el` (chỗ của `AdBanner.vue`) được đặt chiều cao bằng
     * banner (sự kiện `SizeChanged`) để cuộn hết bản đồ thì nút cuối không bị che.
     */
    async mountBanner(el, t) {
      const adId = unit('banner');
      if (!adId) return () => {};
      await ensureTreatment(t);
      const size = await plugin.addListener(BannerAdPluginEvents.SizeChanged, (info) => {
        el.style.height = info.height ? `${info.height}px` : '';
      });
      const remove = () => {
        void size.remove();
        el.style.height = '';
        void plugin.removeBanner().catch(() => {});
      };
      try {
        await plugin.showBanner({
          ...requestOptions(adId, t),
          adSize: BannerAdSize.ADAPTIVE_BANNER,
          position: BannerAdPosition.BOTTOM_CENTER,
        });
      } catch (e) {
        remove();
        throw e;
      }
      return remove;
    },
  };
}

export const admobProvider = createAdmobProvider(
  {
    units: {
      banner: import.meta.env.VITE_ADMOB_UNIT_BANNER,
      interstitial: import.meta.env.VITE_ADMOB_UNIT_INTERSTITIAL,
      rewarded: import.meta.env.VITE_ADMOB_UNIT_REWARDED,
    },
    testing: import.meta.env.DEV,
  },
  AdMob as unknown as AdmobPlugin,
);
