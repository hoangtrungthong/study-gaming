import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import { phrases, type AgeGroup } from '@study/content';
import { ORDER_KEY } from './order';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock ??= createAudioMock();
  return audio.mock;
});
const h = vi.hoisted(() => ({
  account: null as unknown as { status: string; userId: string | null },
  entitlement: null as unknown as { value: { noAds: boolean } },
  openAccount: [] as unknown[],
}));
vi.mock('../account/session', async () => {
  const { reactive } = await import('vue');
  h.account ??= reactive({ status: 'guest', userId: null });
  return { account: h.account, openAccount: (o: unknown) => void h.openAccount.push(o) };
});
vi.mock('./entitlement', async () => {
  const { ref } = await import('vue');
  h.entitlement ??= ref({ noAds: false });
  return { entitlement: h.entitlement };
});
vi.mock('./TransferOrder.vue', () => ({
  default: defineComponent({ template: '<div data-testid="transfer-stub" />' }),
}));
vi.mock('./GooglePlayPurchase.vue', () => ({
  default: defineComponent({ template: '<div data-testid="play-stub" />' }),
}));

// Chạy factory của hai mock để `h.account`, `h.entitlement` có sẵn trước mỗi test
await import('../audio');
await import('../account/session');
await import('./entitlement');

type Reply = { status: number; body?: unknown };
function server(reply: () => Reply) {
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      calls.push(url);
      const r = reply();
      return new Response(JSON.stringify(r.body ?? {}), { status: r.status });
    }),
  );
  return calls;
}
const OFFER = (extra = {}) => ({
  status: 200,
  body: { web: { amount: 59000, listPrice: 59000, launchUntil: null }, transfer: true, autoConfirm: true, ...extra },
});
const online = (on: boolean) => vi.stubGlobal('navigator', { ...navigator, onLine: on });
const said = () => audio.mock!.said.map((s) => s[0]!.text);

/** Nạp lại màn (hằng `__STORE_BUILD__` đọc lúc nạp module) với nhóm tuổi của hồ sơ. */
async function load(store = false, age: AgeGroup = 'cay') {
  (globalThis as { __STORE_BUILD__?: boolean }).__STORE_BUILD__ = store;
  vi.resetModules();
  (await import('../settings')).settings.ageGroup = age;
  return (await import('./BuyAdFree.vue')).default;
}

beforeEach(() => {
  localStorage.clear();
  Object.assign(h.account, { status: 'guest', userId: null });
  h.entitlement.value = { noAds: false };
  h.openAccount = [];
  audio.mock!.said.length = 0;
  online(true);
});
afterEach(() => {
  vi.unstubAllGlobals();
  (globalThis as { __STORE_BUILD__?: boolean }).__STORE_BUILD__ = false;
});

describe('BuyAdFree (Yêu cầu 7, CC-16, CC-17)', () => {
  it('Hạt: cổng phụ huynh trước như Mầm', async () => {
    server(() => OFFER());
    const w = mount(await load(false, 'hat'), { attachTo: document.body });
    expect(w.findComponent({ name: 'ParentGate' }).exists()).toBe(true);
    expect(w.find('[data-testid="buy-sign-in"]').exists()).toBe(false);
    w.unmount();
  });

  it('Mầm / Chồi: cổng phụ huynh trước; Thôi thì quay lại; qua cổng thì vào màn mua', async () => {
    server(() => OFFER());
    const BuyAdFree = await load(false, 'mam');
    const w = mount(BuyAdFree, { attachTo: document.body });
    expect(w.find('[role="dialog"]').exists()).toBe(true);
    expect(w.find('[data-testid="buy-sign-in"]').exists()).toBe(false);
    w.findComponent({ name: 'ParentGate' }).vm.$emit('cancel');
    expect(w.emitted('back')).toHaveLength(1);
    w.findComponent({ name: 'ParentGate' }).vm.$emit('pass');
    // Luồng mua nạp lười: lần đầu phải chờ dịch module
    await vi.waitFor(() => expect(w.find('[data-testid="buy-sign-in"]').exists()).toBe(true));
    expect(w.get('[data-testid="buy-sign-in"]').text()).toBe(phrases.buySignInFirst);
    expect(said()).toContain(phrases.buySignInFirst);
    w.unmount();
    // Đi đăng nhập rồi quay lại màn mua trong cùng lượt: không hỏi cổng lần nữa
    const again = mount(BuyAdFree);
    expect(again.find('[role="dialog"]').exists()).toBe(false);
    again.unmount();
  });

  it('web, khách: mời đăng nhập rồi quay lại đúng màn mua', async () => {
    server(() => OFFER());
    const w = mount(await load());
    await vi.waitFor(() => expect(w.find('[data-testid="buy-sign-in-open"]').exists()).toBe(true));
    await w.get('[data-testid="buy-sign-in-open"]').trigger('click');
    expect(h.openAccount).toEqual([{ reason: 'purchase' }]);
    await w.get('[data-testid="buy-back"]').trigger('click');
    expect(w.emitted('back')).toHaveLength(1);
  });

  it('web, đã đăng nhập: giá từ máy chủ, giá ra mắt gạch giá gốc; bấm mua thì mở đơn chuyển khoản', async () => {
    Object.assign(h.account, { status: 'signedIn', userId: 'u1' });
    server(() => OFFER({ web: { amount: 39000, listPrice: 59000, launchUntil: '2026-12-30T17:00:00.000Z' } }));
    const w = mount(await load());
    await flushPromises();
    expect(w.get('[data-testid="buy-price"]').text()).toContain('39.000');
    expect(w.get('[data-testid="buy-price"] s').text()).toContain('59.000');
    expect(w.get('[data-testid="buy-launch"]').text()).toBe('Giá ra mắt tới ngày 30/12/2026');
    expect(said()).toContain(phrases.buyIntro);
    await w.get('[data-testid="buy-transfer"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="transfer-stub"]').exists()).toBe(true);
  });

  it('chưa mở bán chuyển khoản; giá thường không gạch; đăng nhập xong thì tải giá', async () => {
    const calls = server(() => OFFER({ transfer: false }));
    const w = mount(await load());
    await flushPromises();
    expect(calls).toHaveLength(0);
    Object.assign(h.account, { status: 'signedIn', userId: 'u1' });
    await flushPromises();
    expect(w.find('[data-testid="buy-unavailable"]').exists()).toBe(true);
    expect(w.find('[data-testid="buy-price"] s').exists()).toBe(false);
    expect(w.find('[data-testid="buy-launch"]').exists()).toBe(false);
  });

  it('đã có đơn chờ trên máy: mở thẳng đơn (xem được cả khi mất mạng)', async () => {
    online(false);
    localStorage.setItem(ORDER_KEY, JSON.stringify({ code: 'TOMO123456', status: 'pending' }));
    server(() => OFFER());
    const w = mount(await load());
    await flushPromises();
    expect(w.find('[data-testid="transfer-stub"]').exists()).toBe(true);
    expect(w.find('[data-testid="buy-offline"]').exists()).toBe(false);
  });

  it('mất mạng: khoá nút mua, "Cần có mạng để mua"; có mạng lại thì tải giá', async () => {
    online(false);
    Object.assign(h.account, { status: 'signedIn', userId: 'u1' });
    const calls = server(() => OFFER({ transfer: true }));
    const w = mount(await load());
    await flushPromises();
    expect(w.get('[data-testid="buy-offline"]').text()).toBe(phrases.buyNeedsNetwork);
    expect(said()).toContain(phrases.buyNeedsNetwork);
    expect(calls).toHaveLength(0);
    online(true);
    window.dispatchEvent(new Event('online'));
    await flushPromises();
    expect(w.find('[data-testid="buy-offline"]').exists()).toBe(false);
    expect(w.get('[data-testid="buy-transfer"]').attributes('disabled')).toBeUndefined();
    window.dispatchEvent(new Event('offline'));
    await flushPromises();
    expect(w.get('[data-testid="buy-transfer"]').attributes('disabled')).toBeDefined();
    w.unmount();
  });

  it('đã bỏ quảng cáo từ trước: lời cảm ơn (đọc thành tiếng), không có luồng mua', async () => {
    h.entitlement.value = { noAds: true };
    server(() => OFFER());
    const a = mount(await load());
    await flushPromises();
    expect(a.get('[data-testid="buy-thanks"]').text()).toContain(phrases.buyThanks);
    expect(said()).toContain(phrases.buyThanks);
    expect(a.find('[data-testid="web-purchase"]').exists()).toBe(false);
    a.unmount();
  });

  it('bản cửa hàng: chỉ luồng Google Play, không hỏi giá web, không có chữ chuyển khoản', async () => {
    const calls = server(() => OFFER());
    const w = mount(await load(true));
    await flushPromises();
    expect(w.find('[data-testid="play-stub"]').exists()).toBe(true);
    expect(w.find('[data-testid="buy-sign-in"]').exists()).toBe(false);
    expect(w.text()).not.toMatch(/chuyển khoản/i);
    expect(calls).toHaveLength(0);
  });
});
