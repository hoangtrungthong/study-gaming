import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { phrases } from '@study/content';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});
const h = vi.hoisted(() => ({
  account: null as unknown as { status: string },
  play: null as unknown as Record<string, unknown>,
  restore: 'none' as 'restored' | 'none',
  buy: 0,
  openAccount: [] as unknown[],
}));
vi.mock('../account/session', async () => {
  const { reactive } = await import('vue');
  h.account = reactive({ status: 'guest' });
  return { account: h.account, openAccount: (o: unknown) => void h.openAccount.push(o) };
});
vi.mock('./playStore', async () => {
  const { reactive } = await import('vue');
  h.play = reactive({ ready: false, price: null, pending: false, busy: false, ownedByOther: null, error: false });
  return {
    play: h.play,
    buyNoAds: async () => void h.buy++,
    restorePlay: async () => h.restore,
  };
});

const ent = vi.hoisted(() => ({ value: null as unknown as { value: { noAds: boolean } } }));
vi.mock('./entitlement', async () => {
  const { ref } = await import('vue');
  ent.value = ref({ noAds: false });
  return { entitlement: ent.value };
});

const { default: GooglePlayPurchase } = await import('./GooglePlayPurchase.vue');
const said = () => audio.mock!.said.map((s) => s[0]!.text);

beforeEach(() => {
  Object.assign(h.play, { ready: false, price: null, pending: false, busy: false, ownedByOther: null, error: false });
  Object.assign(h.account, { status: 'guest' });
  h.openAccount = [];
  h.buy = 0;
  audio.mock!.said.length = 0;
  ent.value.value = { noAds: false };
  vi.stubGlobal('navigator', { ...navigator, onLine: true });
});

describe('GooglePlayPurchase (Yêu cầu 4.2, 4.5, 4.9, CC-17)', () => {
  it('chờ kết nối; giá do Google Play trả; Mua; khách thấy lời mời đăng nhập (không nhắc web)', async () => {
    const w = mount(GooglePlayPurchase);
    expect(w.find('[data-testid="play-loading"]').exists()).toBe(true);
    Object.assign(h.play, { ready: true, price: '79.000 ₫' });
    await flushPromises();
    expect(w.get('[data-testid="play-price"]').text()).toBe('79.000 ₫');
    await w.get('[data-testid="play-buy"]').trigger('click');
    expect(h.buy).toBe(1);
    expect(w.get('[data-testid="play-sign-in"]').text()).toContain(phrases.buySignedElsewhere);
    await w.get('[data-testid="play-sign-in-open"]').trigger('click');
    expect(h.openAccount).toEqual([{ reason: 'purchase' }]);
    Object.assign(h.account, { status: 'signedIn' });
    await flushPromises();
    expect(w.find('[data-testid="play-sign-in"]').exists()).toBe(false);
    expect(w.text()).not.toMatch(/chuyển khoản|VietQR/i);
    w.unmount();
  });

  it('chưa có giá thì khoá Mua; chờ thanh toán, tài khoản khác, lỗi: hiện và đọc lời', async () => {
    Object.assign(h.play, { ready: true });
    const w = mount(GooglePlayPurchase);
    expect(w.get('[data-testid="play-buy"]').attributes('disabled')).toBeDefined();
    Object.assign(h.play, { pending: true, ownedByOther: 'a***@gmail.com', error: true });
    await flushPromises();
    expect(w.get('[data-testid="play-pending"]').text()).toBe(phrases.buyPending);
    expect(w.get('[data-testid="play-owned-other"]').text()).toContain('a***@gmail.com');
    expect(w.get('[data-testid="play-error"]').text()).toBe(phrases.buyFailed);
    expect(said()).toEqual(expect.arrayContaining([phrases.buyPending, phrases.buyOwnedByOther, phrases.buyFailed]));
    Object.assign(h.play, { pending: false, ownedByOther: '', error: false });
    await flushPromises();
    expect(w.find('[data-testid="play-pending"]').exists()).toBe(false);
    expect(w.get('[data-testid="play-owned-other"]').text()).toBe(phrases.buyOwnedByOther);
  });

  it('Khôi phục giao dịch: "Đã khôi phục" / "Không tìm thấy giao dịch nào"', async () => {
    Object.assign(h.play, { ready: true, price: '79.000 ₫' });
    const w = mount(GooglePlayPurchase);
    await w.get('[data-testid="play-restore"]').trigger('click');
    await flushPromises();
    expect(w.get('[data-testid="play-restore-result"]').text()).toBe(phrases.buyNothingToRestore);
    h.restore = 'restored';
    await w.get('[data-testid="play-restore"]').trigger('click');
    await flushPromises();
    expect(w.get('[data-testid="play-restore-result"]').text()).toBe(phrases.buyRestored);
    expect(said()).toContain(phrases.buyRestored);
  });

  it('mất mạng: khoá Mua, "Cần có mạng để mua"; có mạng lại thì mở; mua xong: "Đã mở khoá"', async () => {
    vi.stubGlobal('navigator', { ...navigator, onLine: false });
    Object.assign(h.play, { ready: true, price: '79.000 ₫' });
    const w = mount(GooglePlayPurchase);
    expect(w.get('[data-testid="buy-offline"]').text()).toBe(phrases.buyNeedsNetwork);
    expect(said()).toContain(phrases.buyNeedsNetwork);
    expect(w.get('[data-testid="play-buy"]').attributes('disabled')).toBeDefined();
    window.dispatchEvent(new Event('online'));
    await flushPromises();
    expect(w.get('[data-testid="play-buy"]').attributes('disabled')).toBeUndefined();
    window.dispatchEvent(new Event('offline'));
    await flushPromises();
    expect(w.find('[data-testid="buy-offline"]').exists()).toBe(true);
    ent.value.value = { noAds: true };
    await flushPromises();
    expect(w.get('[data-testid="play-unlocked"]').text()).toContain(phrases.buyUnlocked);
    expect(said()).toContain(phrases.buyUnlocked);
    w.unmount();
    vi.unstubAllGlobals();
  });
});
