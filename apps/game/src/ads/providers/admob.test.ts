import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AdmobConsentStatus,
  BannerAdPluginEvents,
  BannerAdPosition,
  BannerAdSize,
  InterstitialAdPluginEvents,
  MaxAdContentRating,
  RewardAdPluginEvents,
  type AdmobConsentInfo,
} from '@capacitor-community/admob';
import { treatmentFor } from '../rules';
import {
  ADMOB_CLOSE_MAX_MS,
  ADMOB_TEST_UNITS,
  admobProvider,
  createAdmobProvider,
  initOptions,
  type AdmobEnv,
} from './admob';

const CHOI = treatmentFor('choi');
const CAY = treatmentFor('cay');
/** Enum của plugin không được xuất (chỉ có trong kiểu của AdmobConsentInfo). */
type PrivacyStatus = AdmobConsentInfo['privacyOptionsRequirementStatus'];
const REAL = { banner: 'unit-banner', interstitial: 'unit-inter', rewarded: 'unit-reward' };
const NONE = { banner: undefined, interstitial: undefined, rewarded: undefined };

type Listener = (info: { height?: number }) => void;

function consentInfo(over: Partial<AdmobConsentInfo> = {}): AdmobConsentInfo {
  return {
    status: AdmobConsentStatus.NOT_REQUIRED,
    isConsentFormAvailable: false,
    canRequestAds: true,
    privacyOptionsRequirementStatus: 'NOT_REQUIRED' as PrivacyStatus,
    ...over,
  };
}

/** Plugin AdMob giả: ghi lời gọi, phát sự kiện bằng `emit`. */
function mockPlugin() {
  const listeners = new Map<string, Set<Listener>>();
  return {
    initialize: vi.fn(async () => {}),
    requestConsentInfo: vi.fn(async () => consentInfo()),
    showConsentForm: vi.fn(async () => consentInfo()),
    showPrivacyOptionsForm: vi.fn(async () => {}),
    prepareRewardVideoAd: vi.fn(async () => ({ adUnitId: 'x' })),
    showRewardVideoAd: vi.fn(async () => ({ type: 'coin', amount: 1 })),
    prepareInterstitial: vi.fn(async () => ({ adUnitId: 'x' })),
    showInterstitial: vi.fn(async () => {}),
    showBanner: vi.fn(async () => {}),
    removeBanner: vi.fn(async () => {}),
    addListener: vi.fn(async (name: string, fn: Listener) => {
      const set = listeners.get(name) ?? new Set<Listener>();
      listeners.set(name, set);
      set.add(fn);
      return { remove: vi.fn(async () => void set.delete(fn)) };
    }),
    emit(name: string, info: { height?: number } = {}) {
      for (const fn of [...(listeners.get(name) ?? [])]) fn(info);
    },
    count: (name: string) => listeners.get(name)?.size ?? 0,
  };
}

function setup(env: Partial<AdmobEnv> = {}) {
  const plugin = mockPlugin();
  const provider = createAdmobProvider({ units: REAL, testing: false, ...env }, plugin);
  return { plugin, provider };
}

const cancelled = () =>
  Object.assign(new Error('Rewarded ad dismissed before earning a reward.'), {
    code: 'REWARDED_AD_CANCELLED',
  });

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  warn.mockRestore();
});

describe('admob: cờ trẻ em theo nhóm (CC-8)', () => {
  it('Chồi: cờ trẻ em + dưới tuổi đồng ý, mức G; Cây: không cờ trẻ em, mức T; bản dev khởi tạo chế độ thử', () => {
    expect(initOptions(CHOI, false)).toEqual({
      tagForChildDirectedTreatment: true,
      tagForUnderAgeOfConsent: true,
      maxAdContentRating: MaxAdContentRating.General,
      initializeForTesting: false,
    });
    expect(initOptions(CAY, true)).toEqual({
      tagForChildDirectedTreatment: false,
      tagForUnderAgeOfConsent: false,
      maxAdContentRating: MaxAdContentRating.Teen,
      initializeForTesting: true,
    });
    expect(initOptions({ childDirected: false, maxRating: 'PG', npa: true }, false).maxAdContentRating).toBe(
      MaxAdContentRating.ParentalGuidance,
    );
    expect(initOptions({ childDirected: false, maxRating: 'MA', npa: true }, false).maxAdContentRating).toBe(
      MaxAdContentRating.MatureAudience,
    );
  });

  it('không khởi tạo SDK lúc mở app / đổi nhóm (Hạt, Mầm không bao giờ chạm SDK); khởi tạo ở yêu cầu đầu, cùng cờ thì không gọi lại', async () => {
    const { plugin, provider } = setup();
    await provider.init(treatmentFor('mam'));
    await provider.applyTreatment(CHOI);
    expect(plugin.initialize).not.toHaveBeenCalled();
    await provider.mountBanner(document.createElement('div'), CHOI, 'map');
    await provider.mountBanner(document.createElement('div'), CHOI, 'map');
    expect(plugin.initialize).toHaveBeenCalledTimes(1);
    expect(plugin.initialize).toHaveBeenLastCalledWith(initOptions(CHOI, false));
    await provider.mountBanner(document.createElement('div'), CAY, 'map');
    expect(plugin.initialize).toHaveBeenCalledTimes(2);
    expect(plugin.initialize).toHaveBeenLastCalledWith(initOptions(CAY, false));
  });

  it('yêu cầu mang cờ khác cờ đang áp (nhóm vừa đổi) thì áp lại trước khi xin quảng cáo', async () => {
    const { plugin, provider } = setup();
    await provider.init(CAY);
    const shown = provider.showRewarded(CHOI);
    await vi.waitFor(() => expect(plugin.showRewardVideoAd).toHaveBeenCalled());
    plugin.emit(RewardAdPluginEvents.Dismissed);
    await shown;
    expect(plugin.initialize).toHaveBeenLastCalledWith(initOptions(CHOI, false));
    expect(plugin.initialize.mock.invocationCallOrder.at(-1)!).toBeLessThan(
      plugin.prepareRewardVideoAd.mock.invocationCallOrder[0]!,
    );
  });

  it('khởi tạo lỗi thì lần sau thử lại', async () => {
    const { plugin, provider } = setup();
    plugin.initialize.mockRejectedValueOnce(new Error('sdk'));
    await expect(provider.mountBanner(document.createElement('div'), CHOI, 'map')).rejects.toThrow('sdk');
    expect(plugin.showBanner).not.toHaveBeenCalled();
    await provider.mountBanner(document.createElement('div'), CHOI, 'map');
    expect(plugin.initialize).toHaveBeenCalledTimes(2);
  });
});

describe('admob: mã đơn vị (CC-12)', () => {
  it('dùng mã từ biến build, không cá nhân hoá (npa) cho Chồi và Cây', async () => {
    const { plugin, provider } = setup();
    const shown = provider.showRewarded(CHOI);
    await vi.waitFor(() => expect(plugin.showRewardVideoAd).toHaveBeenCalled());
    plugin.emit(RewardAdPluginEvents.Dismissed);
    await shown;
    expect(plugin.prepareRewardVideoAd).toHaveBeenCalledWith({ adId: 'unit-reward', npa: true, isTesting: false });
    const inter = provider.showInterstitial(CAY);
    await vi.waitFor(() => expect(plugin.showInterstitial).toHaveBeenCalled());
    plugin.emit(InterstitialAdPluginEvents.Dismissed);
    await inter;
    expect(plugin.prepareInterstitial).toHaveBeenCalledWith({ adId: 'unit-inter', npa: true, isTesting: false });
  });

  it('bản dev thiếu mã thì dùng mã thử của Google, đánh dấu quảng cáo thử', async () => {
    const { plugin, provider } = setup({ units: NONE, testing: true });
    await provider.mountBanner(document.createElement('div'), CAY, 'map');
    expect(plugin.showBanner).toHaveBeenCalledWith(
      expect.objectContaining({ adId: ADMOB_TEST_UNITS.banner, isTesting: true }),
    );
    const shown = provider.showRewarded(CHOI);
    await vi.waitFor(() => expect(plugin.showRewardVideoAd).toHaveBeenCalled());
    plugin.emit(RewardAdPluginEvents.Dismissed);
    await shown;
    expect(plugin.prepareRewardVideoAd).toHaveBeenCalledWith({
      adId: ADMOB_TEST_UNITS.rewarded,
      npa: true,
      isTesting: true,
    });
    expect(Object.values(ADMOB_TEST_UNITS).every((id) => id.startsWith('ca-app-pub-3940256099942544/'))).toBe(true);
  });

  it('bản phát hành thiếu mã: không xin quảng cáo, chỉ cảnh báo', async () => {
    const { plugin, provider } = setup({ units: NONE });
    expect(await provider.showRewarded(CHOI)).toBe('failed');
    await provider.showInterstitial(CAY);
    const el = document.createElement('div');
    (await provider.mountBanner(el, CAY, 'map'))();
    expect(plugin.prepareRewardVideoAd).not.toHaveBeenCalled();
    expect(plugin.prepareInterstitial).not.toHaveBeenCalled();
    expect(plugin.showBanner).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith('[ads] Chưa đặt mã AdMob cho', 'rewarded');
    expect(warn).toHaveBeenCalledWith('[ads] Chưa đặt mã AdMob cho', 'interstitial');
    expect(warn).toHaveBeenCalledWith('[ads] Chưa đặt mã AdMob cho', 'banner');
  });
});

describe('admob: có thưởng', () => {
  it('được thưởng thì chờ người xem đóng quảng cáo rồi mới báo "rewarded"', async () => {
    const { plugin, provider } = setup();
    let done = false;
    const shown = provider.showRewarded(CHOI).then((r) => ((done = true), r));
    await vi.waitFor(() => expect(plugin.showRewardVideoAd).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(done).toBe(false);
    plugin.emit(RewardAdPluginEvents.Dismissed);
    expect(await shown).toBe('rewarded');
    expect(plugin.count(RewardAdPluginEvents.Dismissed)).toBe(0);
    expect(plugin.count(RewardAdPluginEvents.FailedToShow)).toBe(0);
  });

  it('đóng sớm → "closed"; lỗi hiện → "failed"; tải lỗi thì ném cho AdService', async () => {
    const { plugin, provider } = setup();
    plugin.showRewardVideoAd.mockRejectedValueOnce(cancelled());
    expect(await provider.showRewarded(CHOI)).toBe('closed');
    plugin.showRewardVideoAd.mockRejectedValueOnce(Object.assign(new Error('show'), { code: '1' }));
    expect(await provider.showRewarded(CHOI)).toBe('failed');
    plugin.showRewardVideoAd.mockRejectedValueOnce('lạ');
    expect(await provider.showRewarded(CHOI)).toBe('failed');
    expect(plugin.count(RewardAdPluginEvents.Dismissed)).toBe(0);
    plugin.prepareRewardVideoAd.mockRejectedValueOnce(new Error('No fill'));
    await expect(provider.showRewarded(CHOI)).rejects.toThrow('No fill');
  });
});

describe('admob: không treo (Dismissed / FailedToShow)', () => {
  afterEach(() => vi.useRealTimers());

  it('lỗi hiện đến mà plugin chưa trả lời: "failed", gỡ nghe sự kiện', async () => {
    const { plugin, provider } = setup();
    plugin.showRewardVideoAd.mockReturnValueOnce(new Promise(() => {}));
    const shown = provider.showRewarded(CHOI);
    await vi.waitFor(() => expect(plugin.showRewardVideoAd).toHaveBeenCalled());
    plugin.emit(RewardAdPluginEvents.FailedToShow);
    expect(await shown).toBe('failed');
    expect(plugin.count(RewardAdPluginEvents.Dismissed)).toBe(0);
  });

  it('được thưởng nhưng không bao giờ báo đóng: vẫn trả "rewarded" sau thời gian chờ tối đa', async () => {
    vi.useFakeTimers();
    const { plugin, provider } = setup();
    const shown = provider.showRewarded(CHOI);
    await vi.advanceTimersByTimeAsync(0);
    expect(plugin.showRewardVideoAd).toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(ADMOB_CLOSE_MAX_MS);
    expect(await shown).toBe('rewarded');
    expect(plugin.count(RewardAdPluginEvents.Dismissed)).toBe(0);
  });

  it('toàn màn hình không bao giờ báo đóng: vẫn trả sau thời gian chờ tối đa', async () => {
    vi.useFakeTimers();
    const { plugin, provider } = setup();
    let done = false;
    const shown = provider.showInterstitial(CAY).then(() => (done = true));
    await vi.advanceTimersByTimeAsync(ADMOB_CLOSE_MAX_MS - 1);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await shown;
    expect(plugin.count(InterstitialAdPluginEvents.Dismissed)).toBe(0);
  });
});

describe('admob: toàn màn hình', () => {
  it('chờ quảng cáo đóng (hoặc không hiện được) rồi mới trả', async () => {
    const { plugin, provider } = setup();
    let done = false;
    const shown = provider.showInterstitial(CAY).then(() => (done = true));
    await vi.waitFor(() => expect(plugin.showInterstitial).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(done).toBe(false);
    plugin.emit(InterstitialAdPluginEvents.Dismissed);
    await shown;
    const failed = provider.showInterstitial(CAY);
    await vi.waitFor(() => expect(plugin.showInterstitial).toHaveBeenCalledTimes(2));
    plugin.emit(InterstitialAdPluginEvents.FailedToShow);
    await failed;
    expect(plugin.count(InterstitialAdPluginEvents.Dismissed)).toBe(0);
  });

  it('hiện lỗi thì gỡ nghe sự kiện và ném cho AdService', async () => {
    const { plugin, provider } = setup();
    plugin.showInterstitial.mockRejectedValueOnce(new Error('expired'));
    await expect(provider.showInterstitial(CAY)).rejects.toThrow('expired');
    expect(plugin.count(InterstitialAdPluginEvents.Dismissed)).toBe(0);
    expect(plugin.count(InterstitialAdPluginEvents.FailedToShow)).toBe(0);
  });
});

describe('admob: banner (CC-5)', () => {
  it('banner thích ứng neo ở đáy, chừa đúng chiều cao banner, gỡ thì xoá banner', async () => {
    const { plugin, provider } = setup();
    const el = document.createElement('div');
    const remove = await provider.mountBanner(el, CAY, 'map');
    expect(plugin.showBanner).toHaveBeenCalledWith({
      adId: 'unit-banner',
      npa: true,
      isTesting: false,
      adSize: BannerAdSize.ADAPTIVE_BANNER,
      position: BannerAdPosition.BOTTOM_CENTER,
    });
    plugin.emit(BannerAdPluginEvents.SizeChanged, { height: 56 });
    expect(el.style.height).toBe('56px');
    plugin.emit(BannerAdPluginEvents.SizeChanged, { height: 0 });
    expect(el.style.height).toBe('');
    plugin.emit(BannerAdPluginEvents.SizeChanged, { height: 50 });
    remove();
    expect(el.style.height).toBe('');
    expect(plugin.removeBanner).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(plugin.count(BannerAdPluginEvents.SizeChanged)).toBe(0));
  });

  it('hiện lỗi thì dọn và ném cho AdService; gỡ lỗi chỉ bỏ qua', async () => {
    const { plugin, provider } = setup();
    plugin.showBanner.mockRejectedValueOnce(new Error('no fill'));
    await expect(provider.mountBanner(document.createElement('div'), CAY, 'map')).rejects.toThrow('no fill');
    expect(plugin.removeBanner).toHaveBeenCalledTimes(1);
    plugin.removeBanner.mockRejectedValueOnce(new Error('gone'));
    const remove = await provider.mountBanner(document.createElement('div'), CAY, 'map');
    remove();
    await new Promise((r) => setTimeout(r, 0));
    expect(plugin.removeBanner).toHaveBeenCalledTimes(2);
  });
});

describe('admob: UMP (CC-9)', () => {
  it('không cần đồng ý: không hiện form, được quảng cáo, không cần nút tuỳ chọn', async () => {
    const { plugin, provider } = setup();
    expect(await provider.consent()).toBe(true);
    expect(plugin.showConsentForm).not.toHaveBeenCalled();
    expect(provider.privacyOptionsRequired!()).toBe(false);
  });

  it('cần đồng ý: hiện form; từ chối (canRequestAds sai) thì không quảng cáo; có nút tuỳ chọn khi UMP báo', async () => {
    const { plugin, provider } = setup();
    plugin.requestConsentInfo.mockResolvedValueOnce(
      consentInfo({ status: AdmobConsentStatus.REQUIRED, isConsentFormAvailable: true, canRequestAds: false }),
    );
    plugin.showConsentForm.mockResolvedValueOnce(
      consentInfo({
        status: AdmobConsentStatus.REQUIRED,
        canRequestAds: false,
        privacyOptionsRequirementStatus: 'REQUIRED' as PrivacyStatus,
      }),
    );
    expect(await provider.consent()).toBe(false);
    expect(plugin.showConsentForm).toHaveBeenCalledTimes(1);
    expect(provider.privacyOptionsRequired!()).toBe(true);
    await provider.showPrivacyOptions!();
    expect(plugin.showPrivacyOptionsForm).toHaveBeenCalledTimes(1);
  });

  it('cần đồng ý nhưng không có form: không hiện form, theo canRequestAds', async () => {
    const { plugin, provider } = setup();
    plugin.requestConsentInfo.mockResolvedValueOnce(
      consentInfo({ status: AdmobConsentStatus.REQUIRED, isConsentFormAvailable: false, canRequestAds: false }),
    );
    expect(await provider.consent()).toBe(false);
    expect(plugin.showConsentForm).not.toHaveBeenCalled();
  });

  it('UMP lỗi thì ném cho AdService (AdService coi như không đồng ý)', async () => {
    const { plugin, provider } = setup();
    plugin.requestConsentInfo.mockRejectedValueOnce(new Error('network'));
    await expect(provider.consent()).rejects.toThrow('network');
  });
});

describe('admobProvider', () => {
  it('bản dùng plugin thật có tên admob', () => {
    expect(admobProvider.name).toBe('admob');
  });
});
