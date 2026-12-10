import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '../db';
import { migrate } from '../db/schema';
import { openSqlJs } from '../db/sqljs';
import { readEntitlementRow, writeEntitlementRow } from './entitlementDb';

const h = vi.hoisted(() => ({
  db: null as Db | null,
  persistOk: true,
  listeners: [] as ((e: { type: 'signedIn' | 'signedOut' }) => void)[],
  account: null as unknown as { status: 'guest' | 'signedIn'; userId: string | null },
}));

vi.mock('../account/session', async () => {
  const { reactive: r } = await import('vue');
  h.account = r({ status: 'guest' as 'guest' | 'signedIn', userId: null as string | null });
  return {
    account: h.account,
    onAuthChange: (cb: (e: { type: 'signedIn' | 'signedOut' }) => void) => {
      h.listeners.push(cb);
      return () => (h.listeners = h.listeners.filter((l) => l !== cb));
    },
  };
});
vi.mock('../progress/store', () => ({
  accountDb: () => h.db,
  persistAccount: async (write: (db: Db) => Promise<void>) => {
    if (!h.db || !h.persistOk) return false;
    await write(h.db);
    return true;
  },
}));

const {
  ENTITLEMENT_KEY,
  applyServerEntitlement,
  claimStoreTokens,
  entitlement,
  initEntitlement,
  loadEntitlement,
  purchaseAccountId,
  refreshEntitlement,
  resetEntitlement,
  clearStoreOwned,
  forgetStoreToken,
  setStoreOwned,
  stopEntitlement,
} = await import('./entitlement');

type Reply = { status: number; body?: unknown } | 'offline';
function server(routes: Record<string, (body: unknown) => Reply>) {
  const calls: { key: string; body: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      const key = `${init.method} ${url.replace(/^.*\/api/, '')}`;
      const body = typeof init.body === 'string' ? JSON.parse(init.body) : null;
      calls.push({ key, body });
      const reply = routes[key]?.(body) ?? { status: 404, body: { code: 'not_found' } };
      if (reply === 'offline') throw new TypeError('Failed to fetch');
      return new Response(JSON.stringify(reply.body ?? {}), { status: reply.status });
    }),
  );
  return calls;
}

const SERVER = (noAds: boolean) => ({
  status: 200,
  body: {
    noAds,
    sources: noAds ? [{ kind: 'web_transfer' as const, grantedAt: '2026-12-01T00:00:00Z' }] : [],
    purchaseAccountId: 'obf-u1',
    checkedAt: '2026-12-02T00:00:00Z',
  },
});

const signIn = (userId = 'u1') => Object.assign(h.account, { status: 'signedIn', userId });
const signOutLocal = () => Object.assign(h.account, { status: 'guest', userId: null });
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(async () => {
  h.db = await openSqlJs();
  await migrate(h.db);
  h.persistOk = true;
  h.listeners = [];
  signOutLocal();
  resetEntitlement();
  localStorage.clear();
  vi.stubGlobal('navigator', { ...navigator, onLine: true });
});
afterEach(() => {
  stopEntitlement();
  vi.unstubAllGlobals();
});

describe('quyền trên máy (design §4.1, CC-22 lưu SQLite)', () => {
  it('mặc định chưa có quyền; nạp dòng đã lưu khi offline', async () => {
    expect(entitlement.value).toEqual({ noAds: false, sources: [], userId: null, storeOwned: false, checkedAt: null });
    await writeEntitlementRow(
      h.db!,
      {
        account: { userId: null, noAds: true, sources: ['admin'], purchaseAccountId: null, checkedAt: 'c' },
        storeOwned: false,
        storeTokens: [],
      },
      new Date(),
    );
    await loadEntitlement();
    expect(entitlement.value).toMatchObject({ noAds: true, sources: ['admin'], checkedAt: 'c' });
  });

  it('chép cờ của chỗ nối tạm (localStorage) sang SQLite rồi xoá khoá cũ; lưu không được thì giữ khoá', async () => {
    localStorage.setItem(ENTITLEMENT_KEY, JSON.stringify({ noAds: true }));
    h.persistOk = false;
    await loadEntitlement();
    expect(entitlement.value.noAds).toBe(true);
    expect(localStorage.getItem(ENTITLEMENT_KEY)).not.toBeNull();
    h.persistOk = true;
    resetEntitlement();
    await loadEntitlement();
    expect(localStorage.getItem(ENTITLEMENT_KEY)).toBeNull();
    expect((await readEntitlementRow(h.db!))?.account?.noAds).toBe(true);
  });

  it('bản xem trước bản nháp: không chuyển cờ cũ sang kho xem trước, không xoá khoá của kho thật', async () => {
    localStorage.setItem(ENTITLEMENT_KEY, JSON.stringify({ noAds: true }));
    (globalThis as { __SHOW_DRAFTS__?: boolean }).__SHOW_DRAFTS__ = true;
    try {
      await loadEntitlement();
    } finally {
      (globalThis as { __SHOW_DRAFTS__?: boolean }).__SHOW_DRAFTS__ = false;
    }
    expect(entitlement.value.noAds).toBe(false);
    expect(localStorage.getItem(ENTITLEMENT_KEY)).not.toBeNull();
    localStorage.removeItem(ENTITLEMENT_KEY);
  });

  it('chưa mở kho / không có cờ cũ / đọc lỗi: giữ trạng thái, không ném lỗi', async () => {
    h.db = null;
    await loadEntitlement();
    expect(entitlement.value.noAds).toBe(false);
    h.db = { get: () => Promise.reject(new Error('hỏng')) } as unknown as Db;
    await expect(loadEntitlement()).resolves.toBeUndefined();
  });

  it('quyền tài khoản chỉ tính cho đúng tài khoản đang đăng nhập; quyền cửa hàng tính cả khi là khách', async () => {
    signIn('u1');
    await applyServerEntitlement(SERVER(true).body);
    expect(entitlement.value).toMatchObject({ noAds: true, sources: ['web_transfer'], userId: 'u1' });
    expect(purchaseAccountId.value).toBe('obf-u1');
    signIn('u2');
    expect(entitlement.value.noAds).toBe(false);
    expect(purchaseAccountId.value).toBeNull();
    await setStoreOwned({ productId: 'no_ads', purchaseToken: 't1' });
    await setStoreOwned({ productId: 'no_ads', purchaseToken: 't1' });
    expect(entitlement.value).toMatchObject({ noAds: true, sources: ['store_local'], storeOwned: true });
    expect((await readEntitlementRow(h.db!))?.storeTokens).toHaveLength(1);
    // Hoàn tiền Google Play: bỏ token, hết token thì hết quyền cửa hàng
    await setStoreOwned({ productId: 'no_ads', purchaseToken: 't2' });
    await forgetStoreToken('t1');
    expect(entitlement.value.storeOwned).toBe(true);
    await forgetStoreToken('t2');
    expect(entitlement.value).toMatchObject({ noAds: false, storeOwned: false });
    await setStoreOwned({ productId: 'no_ads', purchaseToken: 't3' });
    await clearStoreOwned();
    expect(await readEntitlementRow(h.db!)).toMatchObject({ storeOwned: false, storeTokens: [] });
  });
});

describe('làm mới từ máy chủ (Yêu cầu 8.2–8.4)', () => {
  it('khách / mất mạng: không gọi máy chủ', async () => {
    const calls = server({});
    await refreshEntitlement();
    signIn();
    vi.stubGlobal('navigator', { ...navigator, onLine: false });
    await refreshEntitlement();
    expect(calls).toHaveLength(0);
  });

  it('200 cập nhật; lỗi mạng / 5xx giữ nguyên; noAds=false thì tắt', async () => {
    signIn();
    let reply: Reply = SERVER(true);
    server({ 'GET /me/entitlements': () => reply });
    await refreshEntitlement();
    expect(entitlement.value.noAds).toBe(true);
    reply = 'offline';
    await refreshEntitlement();
    reply = { status: 503, body: { code: 'x' } };
    await refreshEntitlement();
    expect(entitlement.value.noAds).toBe(true);
    reply = SERVER(false);
    await refreshEntitlement();
    expect(entitlement.value.noAds).toBe(false);
  });

  it('đổi tài khoản giữa lúc hỏi: bỏ kết quả cũ', async () => {
    signIn('u1');
    server({
      'GET /me/entitlements': () => {
        signIn('u2');
        return SERVER(true);
      },
    });
    await refreshEntitlement();
    expect(entitlement.value.noAds).toBe(false);
  });

  it('gộp giao dịch Google Play sau khi đăng nhập (tối đa 5), rồi làm mới', async () => {
    const calls = server({
      'POST /billing/google/claim': () => ({ status: 200, body: { noAds: true, results: [] } }),
      'GET /me/entitlements': () => SERVER(true),
    });
    await claimStoreTokens();
    for (let i = 0; i < 6; i++) await setStoreOwned({ productId: 'no_ads', purchaseToken: `t${i}` });
    await claimStoreTokens();
    expect(calls).toHaveLength(0);
    signIn();
    await claimStoreTokens();
    expect(calls[0]).toMatchObject({ key: 'POST /billing/google/claim' });
    expect((calls[0]!.body as { purchases: unknown[] }).purchases).toHaveLength(5);
    expect(calls[1]!.key).toBe('GET /me/entitlements');
  });
});

describe('initEntitlement', () => {
  it('nạp, làm mới; đăng xuất bỏ quyền tài khoản (giữ quyền cửa hàng); đăng nhập làm mới + gộp; có mạng lại làm mới', async () => {
    signIn();
    const calls = server({ 'GET /me/entitlements': () => SERVER(true) });
    const startStore = vi.fn(async () => {});
    await initEntitlement(startStore);
    await flush();
    expect(startStore).toHaveBeenCalled();
    expect(entitlement.value.noAds).toBe(true);
    await setStoreOwned({ productId: 'no_ads', purchaseToken: 't' });
    signOutLocal();
    h.listeners.forEach((l) => l({ type: 'signedOut' }));
    await flush();
    expect((await readEntitlementRow(h.db!))?.account).toBeNull();
    expect(entitlement.value).toMatchObject({ noAds: true, storeOwned: true });
    h.listeners.forEach((l) => l({ type: 'signedOut' }));
    signIn();
    h.listeners.forEach((l) => l({ type: 'signedIn' }));
    await flush();
    window.dispatchEvent(new Event('online'));
    await flush();
    expect(calls.filter((c) => c.key === 'GET /me/entitlements').length).toBeGreaterThanOrEqual(3);
    stopEntitlement();
    expect(h.listeners).toHaveLength(0);
  });

  it('nối Google Play lỗi: chỉ cảnh báo, game vẫn chạy; mặc định (bản web) không nối', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await initEntitlement(() => Promise.reject(new Error('plugin')));
    expect(warn).toHaveBeenCalledWith('[billing] Không nối được Google Play.', expect.any(Error));
    warn.mockRestore();
    await initEntitlement();
    expect(entitlement.value.noAds).toBe(false);
  });
});
