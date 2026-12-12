import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { treatmentFor } from '../rules';
import { admobProvider } from './admob';
import { createAdsenseProvider, adsenseProvider } from './adsense';
import { fakeProvider } from './fake';
import { loadProvider } from './index';
import { noopProvider } from './noop';

const CHILD = treatmentFor('choi');
const ADULT = treatmentFor('cay');

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  warn.mockRestore();
  vi.unstubAllGlobals();
  document.head.innerHTML = '';
  document.body.innerHTML = '';
  delete window.adsbygoogle;
  delete window.__adsLog;
  delete window.__adsFakeFail;
});

describe('loadProvider (tầng 1)', () => {
  it('tắt quảng cáo lúc build thì luôn là noop', async () => {
    vi.stubGlobal('__ADS_ENABLED__', false);
    expect(await loadProvider('web')).toBe(noopProvider);
    expect(await loadProvider('android')).toBe(noopProvider);
  });

  it('bật: web dùng AdSense, Android dùng AdMob (CC-11), iOS chưa có thì noop; bản E2E dùng provider giả', async () => {
    vi.stubGlobal('__ADS_ENABLED__', true);
    vi.stubGlobal('__ADS_FAKE__', false);
    expect(await loadProvider('web')).toBe(adsenseProvider);
    expect(await loadProvider('android')).toBe(admobProvider);
    expect(await loadProvider('ios')).toBe(noopProvider);
    vi.stubGlobal('__ADS_FAKE__', true);
    expect(await loadProvider('android')).toBe(fakeProvider);
  });
});

describe('noop', () => {
  it('không làm gì, có thưởng luôn "failed"', async () => {
    await noopProvider.init(CHILD);
    await noopProvider.applyTreatment(CHILD);
    await noopProvider.showInterstitial(CHILD);
    expect(await noopProvider.consent()).toBe(true);
    expect(await noopProvider.showRewarded(CHILD)).toBe('failed');
    const el = document.createElement('div');
    (await noopProvider.mountBanner(el, ADULT, 'map'))();
    expect(el.childElementCount).toBe(0);
  });
});

describe('fake (chỉ E2E)', () => {
  it('ghi nhật ký, có thưởng: "Xem xong" → rewarded, "Đóng sớm" → closed, đặt lỗi → failed', async () => {
    await fakeProvider.init(CHILD);
    await fakeProvider.applyTreatment(ADULT);
    expect(await fakeProvider.consent()).toBe(true);
    const done = fakeProvider.showRewarded(CHILD);
    const overlay = document.querySelector<HTMLElement>('[data-testid="ad-fake-rewarded"]')!;
    expect(document.activeElement).toBe(overlay.querySelector('button'));
    document.querySelector<HTMLButtonElement>('[data-testid="ad-fake-rewarded-done"]')!.click();
    expect(await done).toBe('rewarded');
    expect(document.querySelector('[data-testid="ad-fake-rewarded"]')).toBeNull();
    const closed = fakeProvider.showRewarded(CHILD);
    document.querySelector<HTMLButtonElement>('[data-testid="ad-fake-rewarded-close"]')!.click();
    expect(await closed).toBe('closed');
    window.__adsFakeFail = true;
    expect(await fakeProvider.showRewarded(CHILD)).toBe('failed');
    expect(window.__adsLog!.map((l) => l.type)).toEqual(['init', 'treatment', 'rewarded', 'rewarded', 'rewarded']);
  });

  it('toàn màn hình chờ bấm Đóng; banner vẽ vào chỗ và gỡ được', async () => {
    const shown = fakeProvider.showInterstitial(ADULT);
    document.querySelector<HTMLButtonElement>('[data-testid="ad-fake-close"]')!.click();
    await shown;
    expect(document.querySelector('[data-testid="ad-fake-interstitial"]')).toBeNull();
    const el = document.createElement('div');
    const remove = await fakeProvider.mountBanner(el, ADULT, 'result');
    expect(el.querySelector('[data-testid="ad-fake-banner"]')!.getAttribute('data-slot')).toBe('result');
    remove();
    expect(el.childElementCount).toBe(0);
    expect(window.__adsLog!.at(-1)).toEqual({ type: 'banner', treatment: ADULT, slot: 'result' });
  });
});

describe('adsense (web)', () => {
  const env = { client: 'ca-pub-123', slots: { map: '111', result: '222' }, adtest: true };
  const scripts = () => document.head.querySelectorAll('script');

  it('chèn script đúng 1 lần ở lần đầu, thẻ ins đáp ứng đúng thuộc tính, gỡ được', async () => {
    const p = createAdsenseProvider(env);
    await p.init(ADULT);
    await p.applyTreatment(ADULT);
    await p.showInterstitial(ADULT);
    expect(await p.consent()).toBe(true);
    expect(await p.showRewarded(ADULT)).toBe('failed');
    expect(scripts()).toHaveLength(0);
    const el = document.createElement('div');
    const remove = await p.mountBanner(el, ADULT, 'map');
    await p.mountBanner(document.createElement('div'), ADULT, 'result');
    expect(scripts()).toHaveLength(1);
    expect(scripts()[0]!.src).toBe('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-123');
    expect(scripts()[0]!.async).toBe(true);
    const ins = el.querySelector('ins')!;
    expect(ins.className).toBe('adsbygoogle');
    expect({ ...ins.dataset }).toEqual({
      adClient: 'ca-pub-123',
      adSlot: '111',
      adFormat: 'auto',
      fullWidthResponsive: 'true',
      adtest: 'on',
    });
    expect(window.adsbygoogle).toHaveLength(2);
    remove();
    expect(el.querySelector('ins')).toBeNull();
  });

  it('không cá nhân hoá (npa, mọi nhóm kể cả Cây — CK-5): báo AdSense trước khi đẩy khối', async () => {
    delete window.adsbygoogle;
    const p = createAdsenseProvider(env);
    await p.mountBanner(document.createElement('div'), ADULT, 'map');
    expect((window.adsbygoogle as unknown as { requestNonPersonalizedAds?: number }).requestNonPersonalizedAds).toBe(1);
    delete window.adsbygoogle;
    await p.mountBanner(document.createElement('div'), { ...ADULT, npa: false }, 'map');
    expect(
      (window.adsbygoogle as unknown as { requestNonPersonalizedAds?: number }).requestNonPersonalizedAds,
    ).toBeUndefined();
  });

  it('nhóm trẻ em gắn thẻ age treatment; bản phát hành không có adtest', async () => {
    const p = createAdsenseProvider({ ...env, adtest: false });
    const el = document.createElement('div');
    await p.mountBanner(el, CHILD, 'result');
    const ins = el.querySelector('ins')!;
    expect(ins.dataset.tagForAgeTreatment).toBe('1');
    expect(ins.dataset.adSlot).toBe('222');
    expect(ins.dataset.adtest).toBeUndefined();
  });

  it('script tải lỗi thì gỡ, lần sau chèn lại; push lỗi chỉ cảnh báo', async () => {
    const p = createAdsenseProvider(env);
    await p.mountBanner(document.createElement('div'), ADULT, 'map');
    scripts()[0]!.dispatchEvent(new Event('error'));
    expect(scripts()).toHaveLength(0);
    window.adsbygoogle = {
      push: () => {
        throw new Error('no slot');
      },
    } as unknown as unknown[];
    await p.mountBanner(document.createElement('div'), ADULT, 'map');
    expect(scripts()).toHaveLength(1);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('chưa đặt mã thì không chèn gì', async () => {
    const el = document.createElement('div');
    (await createAdsenseProvider({ ...env, client: undefined }).mountBanner(el, ADULT, 'map'))();
    (await createAdsenseProvider({ ...env, slots: { map: undefined, result: '2' } }).mountBanner(el, ADULT, 'map'))();
    expect(el.childElementCount).toBe(0);
    expect(scripts()).toHaveLength(0);
  });
});
