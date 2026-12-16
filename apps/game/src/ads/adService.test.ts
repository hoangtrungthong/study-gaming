import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, ref } from 'vue';
import { Capacitor } from '@capacitor/core';
import type { AgeGroup } from '@study/content';
import { pushAdScreen, adActivity, resetAdActivity } from './activity';
import { COUNTERS_KEY, adService, createAdService, detectPlatform, type AdServiceDeps } from './adService';
import { defaultConfig, type RemoteConfig } from './remoteConfig';
import { emptyCounters, treatmentFor } from './rules';
import type { AdProvider, AdsRemoteConfig, Platform, RewardedOutcome } from './types';

const DAY = '2026-11-30';
const START = new Date(2026, 10, 30, 9, 0, 0);

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: vi.fn((k: string, v: string) => void data.set(k, v)),
  };
}

function fakeProvider(over: Partial<AdProvider> = {}) {
  const calls: string[] = [];
  let rewarded: RewardedOutcome = 'rewarded';
  const provider = {
    name: 'fake',
    calls,
    setRewarded: (o: RewardedOutcome) => (rewarded = o),
    init: vi.fn(async () => void calls.push('init')),
    applyTreatment: vi.fn(async () => void calls.push('treatment')),
    consent: vi.fn(async () => true),
    showRewarded: vi.fn(async () => {
      calls.push('rewarded');
      return rewarded;
    }),
    showInterstitial: vi.fn(async () => void calls.push('interstitial')),
    mountBanner: vi.fn(async (el: HTMLElement) => {
      const b = document.createElement('div');
      el.append(b);
      return () => b.remove();
    }),
    ...over,
  } as AdProvider & { calls: string[]; setRewarded: (o: RewardedOutcome) => void };
  return provider;
}

function fakeRemote(config: AdsRemoteConfig | null = defaultConfig()) {
  return {
    state: { current: config, fetchedAt: config ? 0 : null },
    refresh: vi.fn(async () => true),
    refreshIfDue: vi.fn(async () => true),
  } as unknown as RemoteConfig & { refreshIfDue: ReturnType<typeof vi.fn> };
}

interface Harness {
  service: ReturnType<typeof createAdService>;
  provider: ReturnType<typeof fakeProvider>;
  remote: ReturnType<typeof fakeRemote>;
  storage: ReturnType<typeof memoryStorage>;
  age: ReturnType<typeof ref<AgeGroup | null>>;
  noAds: ReturnType<typeof ref<boolean>>;
  speaking: ReturnType<typeof ref<boolean>>;
  stopSpeech: ReturnType<typeof vi.fn>;
  grant: ReturnType<typeof vi.fn>;
  clock: { now: Date };
}

let created: Harness[] = [];

function harness(over: Partial<AdServiceDeps> & { platform?: Platform; ageGroup0?: AgeGroup | null } = {}): Harness {
  const provider = fakeProvider();
  const remote = fakeRemote();
  const storage = memoryStorage();
  const age = ref<AgeGroup | null>(over.ageGroup0 === undefined ? 'cay' : over.ageGroup0);
  const noAds = ref(false);
  const speaking = ref(false);
  const stopSpeech = vi.fn(() => (speaking.value = false));
  const grant = vi.fn(async () => true);
  const clock = { now: START };
  let id = 0;
  const service = createAdService({
    buildEnabled: true,
    platform: 'android',
    loadProvider: async () => provider,
    ageGroup: () => age.value,
    noAds: () => noAds.value,
    speaking: () => speaking.value,
    stopSpeech,
    remote,
    storage,
    now: () => clock.now,
    online: () => true,
    grant,
    newId: () => `g${++id}`,
    ...over,
  });
  const h = { service, provider, remote, storage, age, noAds, speaking, stopSpeech, grant, clock };
  created.push(h);
  return h;
}

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  resetAdActivity();
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  for (const h of created) h.service.dispose();
  created = [];
  warn.mockRestore();
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  vi.mocked(Capacitor.isNativePlatform).mockRestore?.();
  vi.mocked(Capacitor.getPlatform).mockRestore?.();
});

describe('tầng 1 tắt', () => {
  it('không nạp provider, không đọc cấu hình, không đếm, không mời thưởng', async () => {
    const h = harness({ buildEnabled: false });
    await h.service.init();
    expect(h.provider.init).not.toHaveBeenCalled();
    expect(h.remote.refreshIfDue).not.toHaveBeenCalled();
    h.service.onResultShown();
    expect(h.storage.setItem).not.toHaveBeenCalled();
    expect(h.service.rewardOffer('revive', 'result', 'm1')).toBe('none');
    expect(h.service.maybeInterstitial()).toBeNull();
    expect(h.service.can('banner', 'island-map').reason).toBe('build-off');
  });

  it('bản mặc định của app tắt quảng cáo (ADS_ENABLED không đặt)', async () => {
    await adService.init();
    expect(adService.state.provider).toBeNull();
    expect(adService.rewardOffer('revive', 'result')).toBe('none');
  });
});

describe('init', () => {
  it('nạp provider với cờ theo nhóm, đọc cấu hình ngay khi mở app, chỉ một lần', async () => {
    const h = harness({ ageGroup0: 'choi' });
    await h.service.init();
    await h.service.init();
    expect(h.provider.init).toHaveBeenCalledTimes(1);
    expect(h.provider.init).toHaveBeenCalledWith(treatmentFor('choi'));
    expect(h.remote.refreshIfDue).toHaveBeenCalledWith({ online: true, playing: false, force: true });
    // Chồi không hỏi UMP
    expect(h.provider.consent).not.toHaveBeenCalled();
    expect(h.service.state.consentOk).toBe(true);
  });

  it('đọc bộ đếm đã lưu; bộ đếm hỏng thì bắt đầu lại', async () => {
    const saved = { ...emptyCounters(DAY), levelsSinceInterstitial: 2, lastInterstitialAt: 5, reviveUsedMatchId: 'm1' };
    const h = harness({ storage: memoryStorage({ [COUNTERS_KEY]: JSON.stringify(saved) }) });
    await h.service.init();
    expect(h.service.state.counters).toEqual(saved);
    for (const raw of ['{', 'null', '{"levelsSinceInterstitial":-1,"rewardsToday":{"hint":"x"}}']) {
      const bad = harness({ storage: memoryStorage({ [COUNTERS_KEY]: raw }) });
      await bad.service.init();
      expect(bad.service.state.counters).toEqual(emptyCounters(DAY));
    }
  });

  it('Cây trên app chờ UMP; UMP từ chối / lỗi thì không quảng cáo (lý do consent)', async () => {
    const h = harness();
    h.provider.consent = vi.fn(async () => false);
    await h.service.init();
    expect(h.service.can('banner', 'island-map').reason).toBe('consent');
    const broken = harness();
    broken.provider.consent = vi.fn(() => Promise.reject(new Error('ump')));
    await broken.service.init();
    expect(broken.service.state.consentOk).toBe(false);
  });

  it('đổi nhóm tuổi thì áp lại cờ trẻ em và xét lại UMP', async () => {
    const h = harness({ ageGroup0: 'choi' });
    await h.service.init();
    h.age.value = 'cay';
    await nextTick();
    await vi.waitFor(() => expect(h.provider.consent).toHaveBeenCalled());
    expect(h.provider.applyTreatment).toHaveBeenCalledWith(treatmentFor('cay'));
    h.provider.applyTreatment = vi.fn(() => Promise.reject(new Error('x')));
    h.age.value = 'mam';
    await vi.waitFor(() => expect(h.provider.applyTreatment).toHaveBeenCalled());
    await vi.waitFor(() => expect(h.service.state.consentOk).toBe(true));
  });

  it('đổi nhóm tuổi trong lúc đang nạp / khởi tạo provider thì vẫn áp cờ theo nhóm mới', async () => {
    const h = harness({ ageGroup0: 'choi' });
    let finishInit!: () => void;
    h.provider.init = vi.fn(() => new Promise<void>((r) => (finishInit = r)));
    const started = h.service.init();
    await vi.waitFor(() => expect(h.provider.init).toHaveBeenCalledWith(treatmentFor('choi')));
    h.age.value = 'mam';
    await nextTick();
    expect(h.provider.applyTreatment).not.toHaveBeenCalled();
    finishInit();
    await started;
    expect(h.provider.applyTreatment).toHaveBeenCalledWith(treatmentFor('mam'));
  });

  it('kết quả UMP cũ không ghi đè sau khi đã đổi nhóm tuổi', async () => {
    const h = harness({ ageGroup0: 'choi' });
    await h.service.init();
    let answer!: (ok: boolean) => void;
    h.provider.consent = vi.fn(() => new Promise<boolean>((r) => (answer = r)));
    h.age.value = 'cay';
    await vi.waitFor(() => expect(h.provider.consent).toHaveBeenCalled());
    h.age.value = 'choi';
    await vi.waitFor(() => expect(h.provider.applyTreatment).toHaveBeenLastCalledWith(treatmentFor('choi')));
    await vi.waitFor(() => expect(h.service.state.consentOk).toBe(true));
    answer(false);
    await new Promise((r) => setTimeout(r, 0));
    expect(h.service.state.consentOk).toBe(true);
  });

  it('chuyển sang Cây: chặn quảng cáo ngay, trong lúc còn chờ áp cờ / hỏi UMP', async () => {
    const h = harness({ ageGroup0: 'choi' });
    await h.service.init();
    let applied!: () => void;
    h.provider.applyTreatment = vi.fn(() => new Promise<void>((r) => (applied = r)));
    h.age.value = 'cay';
    await vi.waitFor(() => expect(h.provider.applyTreatment).toHaveBeenCalled());
    expect(h.service.can('banner', 'island-map').reason).toBe('consent');
    applied();
    await vi.waitFor(() => expect(h.service.can('banner', 'island-map').allowed).toBe(true));
  });

  it('khởi tạo ở nhóm Cây: chưa hỏi xong UMP thì không quảng cáo', async () => {
    const h = harness();
    let answer!: (ok: boolean) => void;
    h.provider.consent = vi.fn(() => new Promise<boolean>((r) => (answer = r)));
    const started = h.service.init();
    await vi.waitFor(() => expect(h.provider.consent).toHaveBeenCalled());
    expect(h.service.can('banner', 'island-map').reason).toBe('consent');
    answer(true);
    await started;
    expect(h.service.can('banner', 'island-map').allowed).toBe(true);
  });

  it('UMP lỗi lúc mất mạng: có mạng lại thì hỏi lại; đã được phép thì không hỏi lại', async () => {
    const h = harness();
    h.provider.consent = vi.fn(() => Promise.reject(new Error('offline')));
    await h.service.init();
    expect(h.service.state.consentOk).toBe(false);
    h.provider.consent = vi.fn(async () => true);
    window.dispatchEvent(new Event('online'));
    await vi.waitFor(() => expect(h.service.state.consentOk).toBe(true));
    window.dispatchEvent(new Event('online'));
    expect(h.provider.consent).toHaveBeenCalledTimes(1);
  });

  it('web không hỏi UMP', async () => {
    const h = harness({ platform: 'web' });
    await h.service.init();
    expect(h.provider.consent).not.toHaveBeenCalled();
  });

  it('nút tuỳ chọn quyền riêng tư: chỉ khi UMP báo cần (Cây trên app); đổi sang Chồi thì ẩn', async () => {
    const h = harness();
    let required = true;
    h.provider.privacyOptionsRequired = () => required;
    await h.service.init();
    expect(h.service.state.privacyOptions).toBe(true);
    h.age.value = 'choi';
    await vi.waitFor(() => expect(h.service.state.privacyOptions).toBe(false));
    required = false;
    h.age.value = 'cay';
    await vi.waitFor(() => expect(h.provider.consent).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(h.service.state.consentOk).toBe(true));
    expect(h.service.state.privacyOptions).toBe(false);
    // Provider không có UMP (fake, adsense): không bao giờ hiện nút
    const plain = harness();
    await plain.service.init();
    expect(plain.service.state.privacyOptions).toBe(false);
  });

  it('mở tuỳ chọn quyền riêng tư rồi đọc lại UMP: rút lại đồng ý thì không quảng cáo; form lỗi chỉ cảnh báo', async () => {
    const h = harness();
    h.provider.privacyOptionsRequired = () => true;
    h.provider.showPrivacyOptions = vi.fn(async () => {});
    await h.service.init();
    expect(h.service.can('banner', 'island-map').allowed).toBe(true);
    h.provider.consent = vi.fn(async () => false);
    await h.service.openPrivacyOptions();
    expect(h.provider.showPrivacyOptions).toHaveBeenCalledTimes(1);
    expect(h.service.can('banner', 'island-map').reason).toBe('consent');
    h.provider.showPrivacyOptions = vi.fn(() => Promise.reject(new Error('form')));
    h.provider.consent = vi.fn(async () => true);
    await h.service.openPrivacyOptions();
    expect(warn).toHaveBeenCalledWith('[ads] Không mở được tuỳ chọn quyền riêng tư.', 'form');
    expect(h.service.state.consentOk).toBe(true);
    h.provider.showPrivacyOptions = vi.fn(() => Promise.reject('x'));
    await h.service.openPrivacyOptions();
    expect(warn).toHaveBeenLastCalledWith('[ads] Không mở được tuỳ chọn quyền riêng tư.', '');
  });

  it('chưa có provider / provider không có UMP: mở tuỳ chọn không làm gì', async () => {
    const h = harness();
    await h.service.openPrivacyOptions();
    await h.service.init();
    await h.service.openPrivacyOptions();
    expect(h.provider.consent).toHaveBeenCalledTimes(1);
  });

  it('provider lỗi khi khởi tạo: không quảng cáo, chỉ ghi cảnh báo', async () => {
    const h = harness({ loadProvider: () => Promise.reject(new Error('chunk')) });
    await h.service.init();
    expect(warn).toHaveBeenCalledWith('[ads] Không khởi tạo được quảng cáo.', 'chunk');
    expect(h.service.can('banner', 'island-map').allowed).toBe(false);
    const odd = harness({ loadProvider: () => Promise.reject('x') });
    await odd.service.init();
    expect(warn).toHaveBeenLastCalledWith('[ads] Không khởi tạo được quảng cáo.', '');
  });

  it('theo dõi mất mạng / có mạng; quay lại từ nền thì đọc lại cấu hình nếu đến hạn', async () => {
    const h = harness();
    await h.service.init();
    window.dispatchEvent(new Event('offline'));
    expect(h.service.can('banner', 'island-map').reason).toBe('offline');
    window.dispatchEvent(new Event('online'));
    expect(h.service.can('banner', 'island-map').allowed).toBe(true);
    h.remote.refreshIfDue.mockClear();
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValueOnce('hidden').mockReturnValueOnce('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(h.remote.refreshIfDue).not.toHaveBeenCalled();
    const stop = pushAdScreen('playing');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(h.remote.refreshIfDue).toHaveBeenCalledWith({ online: true, playing: true, force: false });
    stop();
  });
});

describe('can / ngữ cảnh', () => {
  it('chưa có hồ sơ (chưa trả lời tuổi) thì không quảng cáo; đang chơi / gõ / nghe thì không', async () => {
    const h = harness({ ageGroup0: null });
    await h.service.init();
    expect(h.service.can('banner', 'island-map').reason).toBe('age');
    h.age.value = 'cay';
    const stop = pushAdScreen('playing');
    expect(h.service.can('banner', 'island-map').reason).toBe('busy');
    stop();
    adActivity.typing = true;
    expect(h.service.can('banner', 'island-map').reason).toBe('busy');
    adActivity.typing = false;
    h.speaking.value = true;
    expect(h.service.can('banner', 'island-map').reason).toBe('busy');
  });

  it('có quyền đã mua thì không quảng cáo', async () => {
    const h = harness();
    await h.service.init();
    h.noAds.value = true;
    expect(h.service.can('banner', 'island-map').reason).toBe('entitled');
  });
});

describe('quảng cáo có thưởng', () => {
  async function ready(age: AgeGroup = 'choi') {
    const h = harness({ ageGroup0: age });
    await h.service.init();
    return h;
  }

  it('lời mời: xem quảng cáo / nhận ngay (đã mua) / không mời', async () => {
    const h = await ready();
    expect(h.service.rewardOffer('revive', 'result', 'm1')).toBe('watch');
    expect(h.service.rewardOffer('revive', 'island-map', 'm1')).toBe('none');
    // Lời mời không phải quảng cáo: Tomo đang đọc vẫn mời được
    h.speaking.value = true;
    expect(h.service.rewardOffer('revive', 'result', 'm1')).toBe('watch');
    h.speaking.value = false;
    h.noAds.value = true;
    expect(h.service.rewardOffer('revive', 'result', 'm1')).toBe('free');
    expect(h.service.rewardOffer('revive', 'island-map', 'm1')).toBe('none');
    h.age.value = 'mam';
    expect(h.service.rewardOffer('revive', 'result', 'm1')).toBe('none');
  });

  it('chỉ cộng khi xem đủ; dừng giọng đọc, tạm dừng / trả lại âm thanh, focus về nút vừa bấm', async () => {
    const h = await ready();
    const button = document.body.appendChild(document.createElement('button'));
    button.focus();
    const events: string[] = [];
    const onPause = () => events.push('pause');
    const onResume = () => events.push('resume');
    window.addEventListener('ads:pause', onPause);
    window.addEventListener('ads:resume', onResume);
    h.provider.showRewarded = vi.fn(async () => {
      button.blur();
      events.push('show');
      return 'rewarded' as const;
    });
    h.speaking.value = true;
    expect(await h.service.showRewarded('revive', 'result', 'm1')).toBe('granted');
    window.removeEventListener('ads:pause', onPause);
    window.removeEventListener('ads:resume', onResume);
    expect(h.stopSpeech).toHaveBeenCalled();
    expect(events).toEqual(['pause', 'show', 'resume']);
    expect(document.activeElement).toBe(button);
    expect(h.grant).toHaveBeenCalledWith('revive', 'g1', 'm1');
    expect(h.service.state.counters).toMatchObject({ reviveUsedMatchId: 'm1', rewardsToday: { revive: 1 } });
    expect(JSON.parse(h.storage.data.get(COUNTERS_KEY)!)).toMatchObject({ reviveUsedMatchId: 'm1' });
    // Mỗi trận 1 lần
    expect(h.service.rewardOffer('revive', 'result', 'm1')).toBe('none');
    expect(await h.service.showRewarded('revive', 'result', 'm1')).toBe('unavailable');
  });

  it('đóng sớm / lỗi tải / không có quảng cáo / provider ném lỗi thì không cộng', async () => {
    const h = await ready();
    h.provider.setRewarded('closed');
    expect(await h.service.showRewarded('revive', 'result', 'a')).toBe('cancelled');
    h.provider.setRewarded('failed');
    expect(await h.service.showRewarded('revive', 'result', 'b')).toBe('unavailable');
    h.provider.showRewarded = vi.fn(() => Promise.reject(new Error('sdk')));
    expect(await h.service.showRewarded('revive', 'result', 'c')).toBe('unavailable');
    h.provider.showRewarded = vi.fn(() => Promise.reject('sdk'));
    expect(await h.service.showRewarded('revive', 'result', 'd')).toBe('unavailable');
    expect(h.grant).not.toHaveBeenCalled();
    expect(h.service.state.counters.rewardsToday.revive).toBe(0);
  });

  it('nhân đôi đồ (phase-2 việc 19.3): chỉ ở màn nhận đồ; mã vùng đi tới bộ cộng; người đã mua nhận ngay, cả khi offline', async () => {
    const h = await ready();
    expect(h.service.rewardOffer('doubleDecor', 'result', 'en-r1')).toBe('none');
    expect(h.service.rewardOffer('doubleDecor', 'region-reward', 'en-r1')).toBe('watch');
    expect(await h.service.showRewarded('doubleDecor', 'region-reward', 'en-r1')).toBe('granted');
    expect(h.grant).toHaveBeenCalledWith('doubleDecor', 'g1', 'en-r1');
    expect(h.service.state.counters.rewardsToday.doubleDecor).toBe(1);
    window.dispatchEvent(new Event('offline'));
    expect(h.service.rewardOffer('doubleDecor', 'region-reward', 'en-r2')).toBe('none');
    h.noAds.value = true;
    expect(h.service.rewardOffer('doubleDecor', 'region-reward', 'en-r2')).toBe('free');
    expect(await h.service.claimFree('doubleDecor', 'region-reward', 'en-r2')).toBe('granted');
    expect(h.grant).toHaveBeenLastCalledWith('doubleDecor', 'g2', 'en-r2');
    // Mầm (D-1 đã nhận luôn) không bao giờ được mời, kể cả người đã mua
    h.age.value = 'mam';
    expect(h.service.rewardOffer('doubleDecor', 'region-reward', 'en-r3')).toBe('none');
    expect(await h.service.claimFree('doubleDecor', 'region-reward', 'en-r3')).toBe('unavailable');
  });

  it('bấm hai lần trong lúc đang xem chỉ chạy một lượt', async () => {
    const h = await ready();
    let finish!: (o: RewardedOutcome) => void;
    h.provider.showRewarded = vi.fn(() => new Promise<RewardedOutcome>((r) => (finish = r)));
    const a = h.service.showRewarded('revive', 'result', 'm1');
    const b = h.service.showRewarded('revive', 'result', 'm1');
    expect(b).toBe(a);
    await vi.waitFor(() => expect(h.provider.showRewarded).toHaveBeenCalledTimes(1));
    finish('rewarded');
    expect(await b).toBe('granted');
    expect(h.grant).toHaveBeenCalledTimes(1);
  });

  it('mất mạng thì không xem được; người đã mua vẫn nhận ngay khi offline', async () => {
    const h = await ready();
    window.dispatchEvent(new Event('offline'));
    expect(h.service.rewardOffer('revive', 'result', 'm1')).toBe('none');
    expect(await h.service.showRewarded('revive', 'result', 'm1')).toBe('unavailable');
    h.noAds.value = true;
    expect(await h.service.claimFree('revive', 'result', 'm1')).toBe('granted');
    expect(h.grant).toHaveBeenCalledWith('revive', 'g1', 'm1');
    expect(await h.service.claimFree('revive', 'result', 'm1')).toBe('unavailable');
    expect(h.provider.showRewarded).not.toHaveBeenCalled();
  });

  it('cộng thưởng lỗi: báo "grant-failed", không ghi bộ đếm, không mất lượt trong ngày', async () => {
    const h = await ready();
    h.grant.mockRejectedValueOnce(new Error('db'));
    expect(await h.service.showRewarded('hint', 'result')).toBe('grant-failed');
    expect(warn).toHaveBeenCalledWith('[ads] Không cộng được phần thưởng.', 'db');
    expect(h.service.state.counters.rewardsToday.hint).toBe(0);
    expect(h.storage.data.has(COUNTERS_KEY)).toBe(false);
    h.grant.mockRejectedValueOnce('x');
    h.noAds.value = true;
    expect(await h.service.claimFree('hint', 'result')).toBe('grant-failed');
    expect(h.service.state.counters.rewardsToday.hint).toBe(0);
    h.noAds.value = false;
    expect(await h.service.showRewarded('hint', 'result')).toBe('granted');
    expect(h.service.state.counters.rewardsToday.hint).toBe(1);
  });

  it('mã chống cộng trùng là mã của lượt quảng cáo: tạo một lần khi bắt đầu lượt, trước khi quảng cáo hiện', async () => {
    const order: string[] = [];
    let n = 0;
    const h = harness({
      ageGroup0: 'choi',
      newId: () => {
        order.push('id');
        return `lượt${++n}`;
      },
    });
    await h.service.init();
    h.provider.showRewarded = vi.fn(async () => {
      order.push('show');
      return 'rewarded' as const;
    });
    expect(await h.service.showRewarded('hint', 'result')).toBe('granted');
    expect(order).toEqual(['id', 'show']);
    expect(h.grant).toHaveBeenCalledWith('hint', 'lượt1', undefined);
    // Bộ cộng báo mã đã cộng (sự kiện trùng): không đếm thêm lượt
    h.grant.mockResolvedValueOnce(false);
    expect(await h.service.showRewarded('hint', 'result')).toBe('granted');
    expect(h.service.state.counters.rewardsToday.hint).toBe(1);
  });

  it('+3 Đèn Pin tối đa 3 lần mỗi ngày, sang ngày thì lại được', async () => {
    const h = await ready();
    for (let i = 0; i < 3; i++) expect(await h.service.showRewarded('hint', 'result')).toBe('granted');
    expect(h.service.rewardOffer('hint', 'result')).toBe('none');
    h.clock.now = new Date(2026, 11, 1, 9);
    expect(h.service.rewardOffer('hint', 'result')).toBe('watch');
  });
});

describe('toàn màn hình và khối trong trang (Cây)', () => {
  it('đếm màn tổng kết; app hiện toàn màn hình khi rời tổng kết đủ 3 màn, rồi đếm lại', async () => {
    const h = harness();
    await h.service.init();
    const stop = pushAdScreen('result');
    h.service.onResultShown();
    expect(h.service.maybeInterstitial()).toBeNull();
    h.service.onResultShown();
    expect(h.service.maybeInterstitial()).toBeNull();
    h.service.onResultShown();
    h.speaking.value = true;
    const shown = h.service.maybeInterstitial();
    expect(shown).not.toBeNull();
    await shown;
    expect(h.stopSpeech).toHaveBeenCalled();
    expect(h.provider.calls).toEqual(['init', 'interstitial']);
    expect(h.service.state.counters).toMatchObject({ levelsSinceInterstitial: 0, lastInterstitialAt: START.getTime() });
    h.service.onResultShown();
    expect(h.service.maybeInterstitial()).toBeNull();
    stop();
  });

  it('toàn màn hình lỗi chỉ ghi cảnh báo', async () => {
    const h = harness();
    await h.service.init();
    h.service.onResultShown();
    h.service.onResultShown();
    h.service.onResultShown();
    h.provider.showInterstitial = vi.fn(() => Promise.reject(new Error('no fill')));
    await h.service.maybeInterstitial();
    expect(warn).toHaveBeenCalledWith('[ads] Quảng cáo toàn màn hình lỗi.', 'no fill');
    h.clock.now = new Date(START.getTime() + 3_600_000);
    for (let i = 0; i < 3; i++) h.service.onResultShown();
    h.provider.showInterstitial = vi.fn(() => Promise.reject('x'));
    await h.service.maybeInterstitial();
    expect(warn).toHaveBeenLastCalledWith('[ads] Quảng cáo toàn màn hình lỗi.', '');
  });

  it('web không có toàn màn hình khi rời tổng kết: khối trong trang tính như một lần toàn màn hình', async () => {
    const h = harness({ platform: 'web' });
    await h.service.init();
    for (let i = 0; i < 3; i++) h.service.onResultShown();
    expect(h.service.maybeInterstitial()).toBeNull();
    const el = document.createElement('div');
    const remove = await h.service.mountBanner(el, 'interstitial', 'result');
    expect(h.provider.mountBanner).toHaveBeenCalledWith(el, treatmentFor('cay'), 'result');
    expect(h.service.state.counters.levelsSinceInterstitial).toBe(0);
    remove!();
    expect(el.childElementCount).toBe(0);
    expect(await h.service.mountBanner(el, 'interstitial', 'result')).toBeNull();
  });

  it('banner chỉ ở bản đồ đảo; lỗi provider thì không chừa chỗ', async () => {
    const h = harness();
    await h.service.init();
    const el = document.createElement('div');
    expect(await h.service.mountBanner(el, 'banner', 'home')).toBeNull();
    expect(await h.service.mountBanner(el, 'banner', 'island-map')).toBeTypeOf('function');
    expect(h.provider.mountBanner).toHaveBeenCalledWith(el, treatmentFor('cay'), 'map');
    h.provider.mountBanner = vi.fn(() => Promise.reject(new Error('boom')));
    expect(await h.service.mountBanner(el, 'banner', 'island-map')).toBeNull();
    h.provider.mountBanner = vi.fn(() => Promise.reject('boom'));
    expect(await h.service.mountBanner(el, 'banner', 'island-map')).toBeNull();
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('lưu bộ đếm lỗi vẫn đếm trong phiên', async () => {
    const storage = memoryStorage();
    storage.setItem.mockImplementation(() => {
      throw new Error('full');
    });
    const h = harness({ storage });
    await h.service.init();
    h.service.onResultShown();
    expect(h.service.state.counters.levelsSinceInterstitial).toBe(1);
  });
});

describe('detectPlatform', () => {
  it('lấy nền tảng từ platform.ts', () => {
    expect(detectPlatform()).toBe('web');
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
    expect(detectPlatform()).toBe('android');
  });

  it('bản E2E (fake) được giả app qua window.__adsFakePlatform; bản thường bỏ qua', () => {
    vi.stubGlobal('__adsFakePlatform', 'ios');
    vi.stubGlobal('__ADS_FAKE__', false);
    expect(detectPlatform()).toBe('web');
    vi.stubGlobal('__ADS_FAKE__', true);
    expect(detectPlatform()).toBe('ios');
    vi.stubGlobal('__adsFakePlatform', 'android');
    expect(detectPlatform()).toBe('android');
    vi.stubGlobal('__adsFakePlatform', 'electron');
    expect(detectPlatform()).toBe('web');
  });
});
