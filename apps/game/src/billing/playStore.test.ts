import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlayChain, PlayPlugin, PlayProduct, PlayTransaction } from './playStore';

const h = vi.hoisted(() => ({
  account: null as unknown as { status: string; userId: string | null },
  purchaseId: { value: null as string | null },
  owned: [] as unknown[],
  forgotten: [] as string[],
  cleared: 0,
  refreshed: 0,
}));

vi.mock('../account/session', async () => {
  const { reactive } = await import('vue');
  h.account = reactive({ status: 'guest', userId: null });
  return { account: h.account };
});
vi.mock('./entitlement', () => ({
  purchaseAccountId: h.purchaseId,
  setStoreOwned: async (t: unknown) => void h.owned.push(t),
  forgetStoreToken: async (t: string) => void h.forgotten.push(t),
  clearStoreOwned: async () => void h.cleared++,
  refreshEntitlement: async () => void h.refreshed++,
}));

const { PLAY_PRODUCT_ID, buyNoAds, play, resetPlayStore, restorePlay, startPlayStore } = await import('./playStore');

/** Plugin giả: giữ các hàm nghe để test tự phát sự kiện. */
function fakePlugin() {
  const on: {
    product?: (p: PlayProduct) => void;
    approved?: (t: PlayTransaction) => void;
    pending?: (t: PlayTransaction) => void;
  } = {};
  const order = vi.fn(async () => undefined);
  const product: PlayProduct = { id: PLAY_PRODUCT_ID, owned: false, getOffer: () => ({ order }) };
  const chain: PlayChain = {
    productUpdated: (cb) => ((on.product = cb), chain),
    approved: (cb) => ((on.approved = cb), chain),
    pending: (cb) => ((on.pending = cb), chain),
  };
  const store = {
    register: vi.fn(),
    when: () => chain,
    initialize: vi.fn(async () => undefined),
    get: vi.fn((id: string) => (id === PLAY_PRODUCT_ID ? product : undefined)),
    restorePurchases: vi.fn(async () => undefined),
    obfuscator: undefined as unknown,
    applicationUsername: undefined as undefined | (() => string | undefined),
  };
  const plugin: PlayPlugin = {
    store,
    ProductType: { NON_CONSUMABLE: 'non consumable' },
    Platform: { GOOGLE_PLAY: 'android-playstore' },
  };
  return { plugin, store, on, order, product };
}

type Reply = { status: number; body?: unknown } | 'offline';
function server(reply: () => Reply) {
  const calls: unknown[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit) => {
      calls.push(JSON.parse(String(init.body)));
      const r = reply();
      if (r === 'offline') throw new TypeError('Failed to fetch');
      return new Response(JSON.stringify(r.body ?? {}), { status: r.status });
    }),
  );
  return calls;
}

const tx = (token = 'tok-1', productId = PLAY_PRODUCT_ID) => ({
  products: [{ id: productId }],
  parentReceipt: { purchaseToken: token },
  finish: vi.fn(async () => undefined),
});
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  resetPlayStore();
  h.owned = [];
  h.forgotten = [];
  h.cleared = 0;
  h.refreshed = 0;
  h.purchaseId.value = null;
  Object.assign(h.account, { status: 'guest', userId: null });
});
afterEach(() => vi.unstubAllGlobals());

describe('Google Play trên máy (design §4.4)', () => {
  it('nối plugin một lần: sản phẩm không tiêu hao, obfuscatedAccountId do máy chủ cấp, giá từ Play', async () => {
    const f = fakePlugin();
    await startPlayStore(async () => f.plugin);
    await startPlayStore(async () => f.plugin);
    expect(f.store.register).toHaveBeenCalledTimes(1);
    expect(f.store.register).toHaveBeenCalledWith([
      { id: PLAY_PRODUCT_ID, type: 'non consumable', platform: 'android-playstore' },
    ]);
    expect(f.store.initialize).toHaveBeenCalledWith(['android-playstore']);
    expect(f.store.obfuscator).toBe('disabled');
    expect(f.store.applicationUsername!()).toBeUndefined();
    h.purchaseId.value = 'obf';
    expect(f.store.applicationUsername!()).toBe('obf');
    expect(play.ready).toBe(true);
    // Tài khoản Google Play trên máy không sở hữu sản phẩm: bỏ quyền theo cửa hàng
    expect(h.cleared).toBe(1);
    f.on.product!({ ...f.product, id: 'khac', pricing: { price: '1 đ' } });
    expect(play.price).toBeNull();
    f.on.product!({ ...f.product, pricing: { price: '79.000 ₫' } });
    expect(play.price).toBe('79.000 ₫');
    f.on.product!(f.product);
    expect(play.price).toBeNull();
    f.on.pending!(tx());
    expect(play.pending).toBe(true);
  });

  it('duyệt ở máy → máy chủ xác minh → lưu quyền cửa hàng → finish; đã đăng nhập thì làm mới quyền', async () => {
    const f = fakePlugin();
    await startPlayStore(async () => f.plugin);
    const calls = server(() => ({ status: 200, body: { status: 'granted', noAds: true } }));
    const t = tx();
    f.on.approved!(t);
    await flush();
    expect(calls).toEqual([{ productId: PLAY_PRODUCT_ID, purchaseToken: 'tok-1' }]);
    expect(h.owned).toEqual([{ productId: PLAY_PRODUCT_ID, purchaseToken: 'tok-1' }]);
    expect(t.finish).toHaveBeenCalled();
    expect(h.refreshed).toBe(0);
    Object.assign(h.account, { status: 'signedIn', userId: 'u1' });
    f.on.approved!({ ...tx(), parentReceipt: undefined, purchaseId: 'tok-2' } as PlayTransaction);
    await flush();
    expect(h.refreshed).toBe(1);
  });

  it('chờ thanh toán → không finish; tài khoản khác → báo email đã che; lỗi 4xx → báo lỗi; mất mạng / 5xx → để lần sau', async () => {
    const f = fakePlugin();
    await startPlayStore(async () => f.plugin);
    let reply: Reply = { status: 200, body: { status: 'pending', noAds: false } };
    server(() => reply);
    const pending = tx();
    f.on.approved!(pending);
    await flush();
    expect(play.pending).toBe(true);
    expect(pending.finish).not.toHaveBeenCalled();
    reply = { status: 200, body: { status: 'owned_by_other', noAds: true, maskedEmail: 'a***@gmail.com' } };
    f.on.approved!(tx());
    await flush();
    expect(play).toMatchObject({ pending: false, ownedByOther: 'a***@gmail.com' });
    reply = { status: 200, body: { status: 'owned_by_other', noAds: true, maskedEmail: null } };
    f.on.approved!(tx());
    await flush();
    expect(play.ownedByOther).toBe('');
    reply = { status: 200, body: { status: 'granted', noAds: true } };
    f.on.approved!(tx());
    await flush();
    expect(play.ownedByOther).toBeNull();
    for (const r of ['offline', { status: 503, body: {} }, { status: 429, body: {} }] as Reply[]) {
      reply = r;
      f.on.approved!(tx());
      await flush();
      expect(play.error).toBe(false);
    }
    reply = { status: 400, body: { code: 'invalid_token' } };
    const bad = tx();
    f.on.approved!(bad);
    await flush();
    expect(play.error).toBe(true);
    expect(bad.finish).not.toHaveBeenCalled();
    expect(h.forgotten).toEqual([]);
    // Google báo đã huỷ / hoàn: bỏ giao dịch khỏi quyền trên máy
    reply = { status: 400, body: { code: 'not_purchased' } };
    f.on.approved!(tx('tok-voided'));
    await flush();
    expect(h.forgotten).toEqual(['tok-voided']);
  });

  it('bỏ qua giao dịch không có token hoặc sản phẩm khác', async () => {
    const f = fakePlugin();
    await startPlayStore(async () => f.plugin);
    const calls = server(() => ({ status: 200, body: {} }));
    f.on.approved!({ products: [{ id: PLAY_PRODUCT_ID }], finish: vi.fn() });
    f.on.approved!(tx('t', 'khac'));
    f.on.approved!({ products: [], parentReceipt: { purchaseToken: 't' }, finish: vi.fn() });
    await flush();
    expect(calls).toHaveLength(0);
  });

  it('Mua: mở hộp mua kèm obfuscatedAccountId; chưa nối / không có sản phẩm → lỗi', async () => {
    await buyNoAds();
    expect(play.error).toBe(true);
    const f = fakePlugin();
    await startPlayStore(async () => f.plugin);
    await buyNoAds();
    expect(f.order).toHaveBeenLastCalledWith(undefined);
    h.purchaseId.value = 'obf';
    await buyNoAds();
    expect(f.order).toHaveBeenLastCalledWith({ applicationUsername: 'obf' });
    expect(play.busy).toBe(false);
    f.store.get.mockReturnValue(undefined as never);
    await buyNoAds();
    expect(play.error).toBe(true);
  });

  it('Khôi phục: có giao dịch → restored, không → none; chưa nối → none', async () => {
    expect(await restorePlay()).toBe('none');
    const f = fakePlugin();
    await startPlayStore(async () => f.plugin);
    expect(await restorePlay()).toBe('none');
    f.product.owned = true;
    expect(await restorePlay()).toBe('restored');
    expect(f.store.restorePurchases).toHaveBeenCalledTimes(2);
  });

  it('sản phẩm đang sở hữu / chưa nạp được sản phẩm: giữ quyền cửa hàng', async () => {
    const f = fakePlugin();
    f.product.owned = true;
    await startPlayStore(async () => f.plugin);
    resetPlayStore();
    const g = fakePlugin();
    g.store.get.mockReturnValue(undefined as never);
    await startPlayStore(async () => g.plugin);
    expect(h.cleared).toBe(0);
  });
});
