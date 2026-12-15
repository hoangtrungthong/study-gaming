import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { nextTick, ref } from 'vue';
import { phrases } from '@study/content';
import type { AdDecision } from '../ads/types';
import type { EnergyNote } from '../progress/energy';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const { adService, INTERSTITIAL_MAX_MS } = await import('../ads/adService');
const { hintsLeft } = await import('../progress/store');
const { currentAdScreen, pushAdScreen, resetAdActivity } = await import('../ads/activity');
const { treatmentFor } = await import('../ads/rules');
const { default: RewardOffer } = await import('./RewardOffer.vue');
const { default: AdBanner } = await import('./AdBanner.vue');
const { default: ResultPanel } = await import('./ResultPanel.vue');
const { nextStepKey, resultCountsForAdsKey, resultEnergyKey } = await import('./nextStep');

const said = () => audio.mock!.said.map((s) => s[0]!.text);

beforeEach(() => {
  resetAdActivity();
  audio.mock!.said.length = 0;
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('RewardOffer', () => {
  const mountOffer = () =>
    mount(RewardOffer, { props: { kind: 'revive', screen: 'result', matchId: 'm1' }, attachTo: document.body });

  it('không được mời thì không hiện gì và báo "declined" ngay', () => {
    const w = mountOffer();
    expect(w.find('[data-testid="reward-offer"]').exists()).toBe(false);
    expect(w.emitted('declined')).toHaveLength(1);
  });

  it('mời xem quảng cáo: đọc lời mời, focus nút chính, có "Thôi" ngang hàng; chồng màn tổng kết', async () => {
    vi.spyOn(adService, 'rewardOffer').mockReturnValue('watch');
    const w = mountOffer();
    expect(currentAdScreen()).toBe('result');
    expect(said()).toEqual([phrases.adOfferRevive]);
    expect(document.activeElement).toBe(w.get('[data-testid="reward-watch"]').element);
    expect(w.get('[data-testid="reward-watch"]').text()).toContain('Xem quảng cáo');
    await w.get('[data-testid="reward-decline"]').trigger('click');
    expect(w.emitted('declined')).toHaveLength(1);
    w.unmount();
    expect(currentAdScreen()).toBe('home');
  });

  it('xem đủ thì "granted"; nút bị khoá trong lúc đang xem, bấm thêm không chạy lượt mới', async () => {
    vi.spyOn(adService, 'rewardOffer').mockReturnValue('watch');
    let finish!: (r: 'granted') => void;
    const show = vi.spyOn(adService, 'showRewarded').mockReturnValue(new Promise((r) => (finish = r)));
    const w = mountOffer();
    await w.get('[data-testid="reward-watch"]').trigger('click');
    expect(w.get('[data-testid="reward-watch"]').attributes('disabled')).toBeDefined();
    await w.get('[data-testid="reward-watch"]').trigger('click');
    (w.vm as unknown as { $: { setupState: { accept: () => Promise<void> } } }).$.setupState.accept();
    expect(show).toHaveBeenCalledTimes(1);
    expect(show).toHaveBeenCalledWith('revive', 'result', 'm1');
    finish('granted');
    await flushPromises();
    expect(w.emitted('granted')).toHaveLength(1);
  });

  it('đóng sớm thì "declined"; chưa có quảng cáo thì báo nhẹ rồi "declined"', async () => {
    vi.spyOn(adService, 'rewardOffer').mockReturnValue('watch');
    const show = vi.spyOn(adService, 'showRewarded').mockResolvedValue('cancelled');
    const w = mountOffer();
    await w.get('[data-testid="reward-watch"]').trigger('click');
    await flushPromises();
    expect(w.emitted('declined')).toHaveLength(1);
    show.mockResolvedValue('unavailable');
    await w.get('[data-testid="reward-watch"]').trigger('click');
    await flushPromises();
    expect(said()).toContain(phrases.adUnavailable);
    expect(w.emitted('declined')).toHaveLength(2);
    expect(w.emitted('granted')).toBeUndefined();
  });

  it('người đã mua thấy "Nhận ngay"; nhận được thì "granted", vượt trần thì "declined"', async () => {
    vi.spyOn(adService, 'rewardOffer').mockReturnValue('free');
    const claim = vi.spyOn(adService, 'claimFree').mockResolvedValue('granted');
    const w = mount(RewardOffer, { props: { kind: 'hint', screen: 'boss-hint' } });
    expect(said()).toEqual([phrases.adOfferHintFree]);
    expect(w.get('[data-testid="reward-free"]').text()).toContain('Nhận ngay');
    await w.get('[data-testid="reward-free"]').trigger('click');
    await flushPromises();
    expect(claim).toHaveBeenCalledWith('hint', 'boss-hint', undefined);
    expect(w.emitted('granted')).toHaveLength(1);
    claim.mockResolvedValue('unavailable');
    await w.get('[data-testid="reward-free"]').trigger('click');
    await flushPromises();
    expect(w.emitted('declined')).toHaveLength(1);
  });

  it('xem xong mà chưa cộng được quà: đọc lời báo riêng (không phải "chưa có quảng cáo") rồi "declined"', async () => {
    const offer = vi.spyOn(adService, 'rewardOffer').mockReturnValue('watch');
    vi.spyOn(adService, 'showRewarded').mockResolvedValue('grant-failed');
    const w = mountOffer();
    await w.get('[data-testid="reward-watch"]').trigger('click');
    await flushPromises();
    expect(said()).toContain(phrases.adGrantFailed);
    expect(said()).not.toContain(phrases.adUnavailable);
    expect(w.emitted('declined')).toHaveLength(1);
    offer.mockReturnValue('free');
    vi.spyOn(adService, 'claimFree').mockResolvedValue('grant-failed');
    audio.mock!.said.length = 0;
    const f = mountOffer();
    await f.get('[data-testid="reward-free"]').trigger('click');
    await flushPromises();
    expect(said()).toContain(phrases.adGrantFailed);
    expect(f.emitted('declined')).toHaveLength(1);
  });

  it('lỗi bất ngờ khi xem / nhận thì không kẹt ở lời mời', async () => {
    const offer = vi.spyOn(adService, 'rewardOffer').mockReturnValue('watch');
    vi.spyOn(adService, 'showRewarded').mockRejectedValue(new Error('x'));
    const w = mountOffer();
    await w.get('[data-testid="reward-watch"]').trigger('click');
    await flushPromises();
    expect(w.emitted('declined')).toHaveLength(1);
    expect(w.get('[data-testid="reward-watch"]').attributes('disabled')).toBeUndefined();
    offer.mockReturnValue('free');
    vi.spyOn(adService, 'claimFree').mockRejectedValue(new Error('y'));
    const f = mountOffer();
    await f.get('[data-testid="reward-free"]').trigger('click');
    await flushPromises();
    expect(f.emitted('declined')).toHaveLength(1);
  });

  it('lời mời +3 Đèn Pin đọc đúng câu', () => {
    vi.spyOn(adService, 'rewardOffer').mockReturnValue('watch');
    const w = mount(RewardOffer, { props: { kind: 'hint', screen: 'boss-hint' } });
    expect(said()).toEqual([phrases.adOfferHint]);
    expect(w.text()).toContain('+3 🔦');
  });
});

describe('AdBanner', () => {
  const ok: AdDecision = { allowed: true, reason: 'ok', treatment: treatmentFor('cay') };
  const deny = (reason: AdDecision['reason']): AdDecision => ({ ...ok, allowed: false, reason });

  // Bản test tắt quảng cáo nên `state.online` mặc định `false`: bật như máy đang có mạng
  beforeEach(() => (adService.state.online = true));
  afterEach(() => (adService.state.online = false));

  function setup(initial: AdDecision) {
    const decision = ref(initial);
    vi.spyOn(adService, 'can').mockImplementation(() => decision.value);
    const removed = vi.fn();
    const mountBanner = vi.spyOn(adService, 'mountBanner').mockImplementation(async (el) => {
      el.append(document.createElement('ins'));
      return removed;
    });
    return { decision, removed, mountBanner };
  }

  it('không được phép thì không gắn, không chiếm chỗ, không có data-testid quảng cáo', async () => {
    const { mountBanner } = setup(deny('age'));
    const w = mount(AdBanner, { props: { placement: 'banner', screen: 'island-map' } });
    await flushPromises();
    expect(mountBanner).not.toHaveBeenCalled();
    expect(w.find('[data-testid^="ad-"]').exists()).toBe(false);
    expect(w.attributes('aria-hidden')).toBe('true');
  });

  it('chờ hết "đang nghe" rồi mới gắn; mất mạng thì gỡ; rời màn thì gỡ', async () => {
    const { decision, removed, mountBanner } = setup(deny('busy'));
    const w = mount(AdBanner, { props: { placement: 'banner', screen: 'island-map' } });
    await flushPromises();
    expect(mountBanner).not.toHaveBeenCalled();
    decision.value = ok;
    await flushPromises();
    expect(mountBanner).toHaveBeenCalledWith(w.element, 'banner', 'island-map');
    expect(w.attributes('data-testid')).toBe('ad-slot-banner');
    expect(w.attributes('aria-label')).toBe('Quảng cáo');
    decision.value = deny('offline');
    await nextTick();
    expect(removed).toHaveBeenCalledTimes(1);
    expect(w.attributes('data-testid')).toBeUndefined();
    decision.value = ok;
    await flushPromises();
    expect(mountBanner).toHaveBeenCalledTimes(2);
    w.unmount();
    expect(removed).toHaveBeenCalledTimes(2);
  });

  it('cổng phụ huynh / Cài đặt chồng lên, mất mạng, cấu hình tắt thì gỡ; đang đọc nhãn nút thì giữ', async () => {
    const { decision, removed } = setup(ok);
    const w = mount(AdBanner, { props: { placement: 'banner', screen: 'island-map' } });
    await flushPromises();
    expect(w.attributes('data-testid')).toBe('ad-slot-banner');
    decision.value = deny('busy');
    await nextTick();
    expect(removed).not.toHaveBeenCalled();
    decision.value = ok;
    const pop = pushAdScreen('parent');
    await nextTick();
    expect(removed).toHaveBeenCalledTimes(1);
    pop();
    await flushPromises();
    adService.state.online = false;
    await nextTick();
    expect(removed).toHaveBeenCalledTimes(2);
    adService.state.online = true;
    await flushPromises();
    decision.value = deny('config-off');
    await nextTick();
    expect(removed).toHaveBeenCalledTimes(3);
    w.unmount();
  });

  it('nhà cung cấp không vẽ được thì không chiếm chỗ; rời màn trong lúc đang gắn thì gỡ ngay', async () => {
    const { mountBanner, removed } = setup(ok);
    mountBanner.mockResolvedValueOnce(null);
    const w = mount(AdBanner, { props: { placement: 'banner', screen: 'island-map' } });
    await flushPromises();
    expect(w.attributes('data-testid')).toBeUndefined();
    let resolve!: (remove: () => void) => void;
    mountBanner.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    const late = mount(AdBanner, { props: { placement: 'banner', screen: 'island-map' } });
    await nextTick();
    late.unmount();
    resolve(removed);
    await flushPromises();
    expect(removed).toHaveBeenCalledTimes(1);
  });

  it('cổng phụ huynh mở trong lúc banner đang tải: gỡ ngay khi tải xong; đóng cổng thì gắn lại', async () => {
    const { mountBanner, removed } = setup(ok);
    let resolve!: (remove: () => void) => void;
    mountBanner.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    const w = mount(AdBanner, { props: { placement: 'banner', screen: 'island-map' } });
    await nextTick();
    const pop = pushAdScreen('parent');
    await nextTick();
    resolve(removed);
    await flushPromises();
    expect(removed).toHaveBeenCalledTimes(1);
    expect(w.attributes('data-testid')).toBeUndefined();
    const before = mountBanner.mock.calls.length;
    pop();
    await flushPromises();
    const shown = w.attributes('data-testid');
    w.unmount();
    expect(mountBanner.mock.calls.length).toBeGreaterThan(before);
    expect(shown).toBe('ad-slot-banner');
  });

  it('khối tổng kết chỉ có trên web (app dùng toàn màn hình khi rời tổng kết)', async () => {
    const { mountBanner } = setup(ok);
    Object.defineProperty(adService, 'platform', { value: 'android', configurable: true });
    mount(AdBanner, { props: { placement: 'interstitial', screen: 'result' } });
    await flushPromises();
    expect(mountBanner).not.toHaveBeenCalled();
    Object.defineProperty(adService, 'platform', { value: 'web', configurable: true });
    mount(AdBanner, { props: { placement: 'interstitial', screen: 'result' } });
    await flushPromises();
    expect(mountBanner).toHaveBeenCalledWith(expect.any(HTMLElement), 'interstitial', 'result');
  });
});

describe('ResultPanel — lời mời +3 Đèn Pin (CK-1)', () => {
  afterEach(() => {
    hintsLeft.value = 3;
    audio.mock!.speaker.speaking.value = false;
  });

  it('kho Đèn Pin còn ≤ 1: mời qua RewardOffer (kind hint, màn tổng kết) sau khi đọc xong; nhận xong thì báo và ẩn', async () => {
    const offer = vi.spyOn(adService, 'rewardOffer').mockReturnValue('watch');
    const show = vi.spyOn(adService, 'showRewarded').mockResolvedValue('granted');
    hintsLeft.value = 1;
    // Đang đọc kết quả: chưa mời (không cắt lời)
    audio.mock!.speaker.speaking.value = true;
    const w = mount(ResultPanel, { props: { stars: 3, message: 'x' }, attachTo: document.body });
    await flushPromises();
    expect(w.find('[data-testid="reward-offer"]').exists()).toBe(false);
    audio.mock!.speaker.speaking.value = false;
    await flushPromises();
    expect(offer).toHaveBeenCalledWith('hint', 'result', undefined);
    expect(w.find('[data-testid="reward-offer"]').exists()).toBe(true);
    expect(said()).toContain(phrases.adOfferHint);
    await w.get('[data-testid="reward-watch"]').trigger('click');
    await flushPromises();
    expect(show).toHaveBeenCalledWith('hint', 'result', undefined);
    expect(w.find('[data-testid="reward-offer"]').exists()).toBe(false);
    expect(said().at(-1)).toBe(phrases.adRewardHint);
    expect(currentAdScreen()).toBe('result');
  });

  it('lời báo Đèn Năng Lượng (Cây): hiện khi lượt đã ghi, Tomo đọc sau lời kết quả, trước lời mời Đèn Pin, chỉ một lần', async () => {
    const offer = vi.spyOn(adService, 'rewardOffer').mockReturnValue('watch');
    hintsLeft.value = 1;
    const note = ref<EnergyNote | null>(null);
    audio.mock!.speaker.speaking.value = true;
    const w = mount(ResultPanel, {
      props: { stars: 1, message: 'x' },
      global: { provide: { [resultEnergyKey as symbol]: note } },
    });
    await flushPromises();
    expect(w.find('[data-testid="result-energy"]').exists()).toBe(false);
    note.value = { kind: 'lost', lost: 2, left: 3 };
    await flushPromises();
    expect(w.get('[data-testid="result-energy"]').text()).toBe(
      '🔋 Bạn mất 2 Đèn Năng Lượng. Bạn còn 3 Đèn Năng Lượng.',
    );
    // Đang đọc kết quả: chưa đọc lời báo đèn, chưa mời
    expect(said()).toEqual([]);
    expect(offer).not.toHaveBeenCalled();
    audio.mock!.speaker.speaking.value = false;
    await flushPromises();
    expect(said()).toEqual([phrases.energyLost, phrases.adOfferHint]);
    audio.mock!.speaker.speaking.value = true;
    audio.mock!.speaker.speaking.value = false;
    await flushPromises();
    expect(said().filter((t) => t === phrases.energyLost)).toHaveLength(1);
  });

  it('còn ≥ 2 Đèn Pin thì không mời; "Thôi" thì ẩn lời mời, kết quả vẫn còn', async () => {
    const offer = vi.spyOn(adService, 'rewardOffer').mockReturnValue('watch');
    hintsLeft.value = 2;
    const many = mount(ResultPanel, { props: { stars: 3, message: 'x' } });
    await flushPromises();
    expect(many.find('[data-testid="reward-offer"]').exists()).toBe(false);
    expect(offer).not.toHaveBeenCalled();
    hintsLeft.value = 0;
    const w = mount(ResultPanel, { props: { stars: 3, message: 'x' } });
    await flushPromises();
    await w.get('[data-testid="reward-decline"]').trigger('click');
    expect(w.find('[data-testid="reward-offer"]').exists()).toBe(false);
    expect(w.find('[data-testid="result"]').exists()).toBe(true);
  });
});

describe('ResultPanel và quảng cáo', () => {
  const button = (w: ReturnType<typeof mount>, label: string) => w.findAll('button').find((b) => b.text() === label)!;
  /** Bảng kết quả có nút "Màn tiếp" (sang màn mới, được hiện toàn màn hình: UI-12) hoặc bước tiếp khác. */
  const withNext = (label: string, go: () => void, interstitial?: boolean, counts = true) =>
    mount(ResultPanel, {
      props: { stars: 3, message: 'x' },
      global: {
        provide: {
          [nextStepKey as symbol]: ref({ label, go, interstitial }),
          [resultCountsForAdsKey as symbol]: ref(counts),
        },
      },
    });

  it('đếm một màn tổng kết khi hiện; "Chơi lại" / "Về đảo" đi tiếp ngay, không bao giờ hỏi toàn màn hình (UI-12, UI-14)', async () => {
    const shown = vi.spyOn(adService, 'onResultShown');
    // Dù bộ luật cho phép, hai nút này không gọi tới quảng cáo
    const inter = vi.spyOn(adService, 'maybeInterstitial').mockReturnValue(new Promise<void>(() => {}));
    const w = mount(ResultPanel, { props: { stars: 2, message: 'x' } });
    expect(shown).toHaveBeenCalledTimes(1);
    expect(currentAdScreen()).toBe('result');
    await button(w, 'Chơi lại').trigger('click');
    expect(w.emitted('again')).toHaveLength(1);
    await button(w, 'Về đảo').trigger('click');
    expect(w.emitted('exit')).toHaveLength(1);
    expect(inter).not.toHaveBeenCalled();
  });

  it('"Màn tiếp" có toàn màn hình (app) thì sang màn sau khi quảng cáo đóng; không có quảng cáo thì đi ngay', async () => {
    let close!: () => void;
    const inter = vi
      .spyOn(adService, 'maybeInterstitial')
      .mockReturnValueOnce(new Promise<void>((r) => (close = r)))
      .mockReturnValueOnce(null);
    const go = vi.fn();
    const w = withNext('Màn tiếp', go, true);
    const next = w.get('[data-testid="result-next"]');
    expect(next.text()).toBe('Màn tiếp');
    await next.trigger('click');
    expect(inter).toHaveBeenCalledTimes(1);
    expect(go).not.toHaveBeenCalled();
    close();
    await flushPromises();
    expect(go).toHaveBeenCalledTimes(1);
    await next.trigger('click');
    expect(inter).toHaveBeenCalledTimes(2);
    expect(go).toHaveBeenCalledTimes(2);
  });

  it('"Tiếp: Viết Lại Từ" (vẫn màn đó) đi tiếp ngay, không hỏi toàn màn hình', async () => {
    const inter = vi.spyOn(adService, 'maybeInterstitial');
    const go = vi.fn();
    const w = withNext('Tiếp: Viết Lại Từ', go);
    await w.get('[data-testid="result-next"]').trigger('click');
    expect(go).toHaveBeenCalledTimes(1);
    expect(inter).not.toHaveBeenCalled();
  });

  it('bấm thêm trong lúc quảng cáo đang tải (kể cả "Về đảo") không đi tiếp; chỉ sang màn sau một lần', async () => {
    let close!: () => void;
    const inter = vi
      .spyOn(adService, 'maybeInterstitial')
      .mockReturnValueOnce(new Promise<void>((r) => (close = r)))
      .mockReturnValue(null);
    const go = vi.fn();
    const w = withNext('Màn tiếp', go, true);
    const next = w.get('[data-testid="result-next"]');
    await next.trigger('click');
    await next.trigger('click');
    await button(w, 'Về đảo').trigger('click');
    await button(w, 'Chơi lại').trigger('click');
    expect(inter).toHaveBeenCalledTimes(1);
    expect(w.emitted('exit')).toBeUndefined();
    expect(w.emitted('again')).toBeUndefined();
    expect(go).not.toHaveBeenCalled();
    close();
    await flushPromises();
    expect(go).toHaveBeenCalledTimes(1);
    expect(w.emitted('exit')).toBeUndefined();
  });

  it('bảng bị gỡ (nút Back về đảo) trong lúc quảng cáo chưa đóng: không sang màn sau, kể cả khi hết giờ an toàn', async () => {
    vi.useFakeTimers();
    try {
      let close!: () => void;
      vi.spyOn(adService, 'maybeInterstitial').mockReturnValueOnce(new Promise<void>((r) => (close = r)));
      const go = vi.fn();
      const w = withNext('Màn tiếp', go, true);
      await w.get('[data-testid="result-next"]').trigger('click');
      w.unmount();
      // Gỡ bảng thì huỷ luôn hẹn giờ an toàn
      expect(vi.getTimerCount()).toBe(0);
      await vi.advanceTimersByTimeAsync(INTERSTITIAL_MAX_MS);
      close();
      await flushPromises();
      expect(go).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('toàn màn hình không bao giờ báo đóng: hết giờ an toàn thì vẫn sang màn sau, đúng một lần', async () => {
    vi.useFakeTimers();
    try {
      let close!: () => void;
      vi.spyOn(adService, 'maybeInterstitial').mockReturnValueOnce(new Promise<void>((r) => (close = r)));
      const go = vi.fn();
      const w = withNext('Màn tiếp', go, true);
      await w.get('[data-testid="result-next"]').trigger('click');
      await vi.advanceTimersByTimeAsync(INTERSTITIAL_MAX_MS - 1);
      expect(go).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(go).toHaveBeenCalledTimes(1);
      close();
      await flushPromises();
      expect(go).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('bảng giữa hai phần lượt ôn (SR-Q10): không đếm, không mời, không quảng cáo khi đi tiếp hay rời', async () => {
    const shown = vi.spyOn(adService, 'onResultShown');
    const inter = vi.spyOn(adService, 'maybeInterstitial');
    const offer = vi.spyOn(adService, 'rewardOffer').mockReturnValue('watch');
    hintsLeft.value = 0;
    try {
      const go = vi.fn();
      const mid = withNext('Màn tiếp', go, true, false);
      await flushPromises();
      expect(currentAdScreen()).toBe('result');
      expect(mid.find('[data-testid="reward-offer"]').exists()).toBe(false);
      expect(mid.findComponent(AdBanner).exists()).toBe(false);
      await mid.get('[data-testid="result-next"]').trigger('click');
      expect(go).toHaveBeenCalledTimes(1);
      await button(mid, 'Về đảo').trigger('click');
      expect(mid.emitted('exit')).toHaveLength(1);
      expect(shown).not.toHaveBeenCalled();
      expect(inter).not.toHaveBeenCalled();
      expect(offer).not.toHaveBeenCalled();

      const last = mount(ResultPanel, {
        props: { stars: 3, message: 'x' },
        global: { provide: { [resultCountsForAdsKey as symbol]: ref(true) } },
      });
      await flushPromises();
      expect(shown).toHaveBeenCalledTimes(1);
      expect(last.findComponent(AdBanner).exists()).toBe(true);
    } finally {
      hintsLeft.value = 3;
    }
  });
});
