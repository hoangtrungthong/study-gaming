import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_TIMEOUT_MS, KEEPALIVE_MAX_CHARS, apiBase, apiFetch, onSessionExpired } from './api';
import { googleNative, type SocialLogin } from './googleNative';
import { GIS_SRC, loadGis, renderGoogleButton, resetGis, type GisId } from './googleWeb';
import { isNative, isOnline } from './platform';
import {
  TOKEN_KEY,
  nativeTokenStore,
  tokenStore,
  useTokenStore,
  webTokenStore,
  type SecureStorage,
} from './tokenStore';

const native = (on: boolean) =>
  Object.defineProperty(globalThis, 'Capacitor', {
    value: on ? { isNativePlatform: () => true } : undefined,
    configurable: true,
  });

afterEach(() => {
  native(false);
  useTokenStore(null);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('platform', () => {
  it('app Capacitor / trình duyệt; có mạng / mất mạng', () => {
    expect(isNative({})).toBe(false);
    expect(isNative({ Capacitor: { isNativePlatform: () => true } })).toBe(true);
    expect(isOnline({ onLine: false })).toBe(false);
    expect(isOnline(undefined)).toBe(true);
    expect(isOnline()).toBe(true);
  });
});

describe('tokenStore', () => {
  it('web không giữ mã phiên', async () => {
    await webTokenStore.set('x');
    expect(await webTokenStore.get()).toBeNull();
    await webTokenStore.clear();
    expect(tokenStore()).toBe(webTokenStore);
  });

  it('app: Keystore qua plugin nạp một lần; chưa có khoá thì null; xoá khi chưa có không lỗi', async () => {
    const items = new Map<string, string>();
    const plugin: SecureStorage = {
      get: vi.fn(async ({ key }) => {
        if (!items.has(key)) throw new Error('không có');
        return { value: items.get(key)! };
      }),
      set: async ({ key, value }) => items.set(key, value),
      remove: async ({ key }) => {
        if (!items.delete(key)) throw new Error('không có');
      },
    };
    const load = vi.fn(async () => plugin);
    const store = nativeTokenStore(load);
    expect(await store.get()).toBeNull();
    await store.set('tok');
    expect(items.get(TOKEN_KEY)).toBe('tok');
    expect(await store.get()).toBe('tok');
    await store.clear();
    await store.clear();
    expect(load).toHaveBeenCalledTimes(1);
    native(true);
    useTokenStore(null);
    expect(tokenStore()).not.toBe(webTokenStore);
  });
});

describe('apiFetch', () => {
  it('gốc API: web /api, app địa chỉ web thật', () => {
    expect(apiBase(false)).toBe('/api');
    expect(apiBase(true, 'https://tomo.vn/')).toBe('https://tomo.vn/api');
    expect(apiBase()).toBe('/api');
  });

  it('web: cookie cùng origin, JSON; trả dữ liệu', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ a: 1 }), { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    expect(await apiFetch('/me')).toEqual({ ok: true, status: 200, data: { a: 1 } });
    await apiFetch('/x', { method: 'POST', body: { b: 2 }, keepalive: true });
    const [url, init] = fetch.mock.calls[1] as unknown as [string, RequestInit];
    expect(url).toBe('/api/x');
    expect(init).toMatchObject({ method: 'POST', credentials: 'same-origin', keepalive: true, body: '{"b":2}' });
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
    // Thân quá giới hạn keepalive của trình duyệt: gửi thường
    await apiFetch('/x', { method: 'POST', body: { big: 'x'.repeat(KEEPALIVE_MAX_CHARS) }, keepalive: true });
    expect((fetch.mock.calls[2] as unknown as [string, RequestInit])[1].keepalive).toBe(false);
  });

  it('đầu trả lời rồi thân treo: hết giờ vẫn dừng (offline)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async (_url: string, init: RequestInit) =>
          ({
            ok: true,
            status: 200,
            text: () =>
              new Promise((_resolve, reject) =>
                init.signal!.addEventListener('abort', () => reject(new Error('abort'))),
              ),
          }) as unknown as Response,
      ),
    );
    const stalled = apiFetch('/me');
    await vi.advanceTimersByTimeAsync(API_TIMEOUT_MS);
    expect(await stalled).toEqual({ ok: false, kind: 'offline' });
  });

  it('app: Bearer từ tokenStore, không gửi cookie', async () => {
    native(true);
    useTokenStore({ get: async () => 'tok', set: async () => {}, clear: async () => {} });
    const fetch = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetch);
    expect(await apiFetch('/auth/logout', { method: 'POST' })).toEqual({ ok: true, status: 204, data: null });
    const init = (fetch.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.headers).toEqual({ Authorization: 'Bearer tok' });
    expect(init.credentials).toBe('omit');
    useTokenStore({ get: async () => null, set: async () => {}, clear: async () => {} });
    await apiFetch('/me');
    expect((fetch.mock.calls[1] as unknown as [string, RequestInit])[1].headers).toEqual({});
  });

  it('lỗi mạng / hết giờ → offline; lỗi HTTP có mã; 401 báo người nghe; thân không phải JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('mạng'))),
    );
    expect(await apiFetch('/me')).toEqual({ ok: false, kind: 'offline' });

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => init.signal!.addEventListener('abort', () => reject(new Error('abort')))),
      ),
    );
    const slow = apiFetch('/me');
    vi.advanceTimersByTime(API_TIMEOUT_MS);
    expect(await slow).toEqual({ ok: false, kind: 'offline' });
    vi.useRealTimers();

    const expired = vi.fn();
    const off = onSessionExpired(expired);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{"code":"unauthenticated"}', { status: 401 })),
    );
    expect(await apiFetch('/me')).toMatchObject({ ok: false, kind: 'http', status: 401, code: 'unauthenticated' });
    expect(expired).toHaveBeenCalledTimes(1);
    off();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html>', { status: 502 })),
    );
    expect(await apiFetch('/me')).toEqual({ ok: false, kind: 'http', status: 502, code: 'http_502', body: {} });
    expect(expired).toHaveBeenCalledTimes(1);
  });
});

describe('Google trên web (GIS)', () => {
  afterEach(() => {
    resetGis();
    document.head.innerHTML = '';
  });

  const gis = (): GisId & { cb?: (r: { credential?: string }) => void } => {
    const g: GisId & { cb?: (r: { credential?: string }) => void } = {
      initialize: vi.fn((options) => (g.cb = options.callback)),
      renderButton: vi.fn(),
    };
    return g;
  };

  it('nạp script một lần, chờ onload; có sẵn thì dùng luôn', async () => {
    const scope: { google?: unknown } = {};
    const loading = loadGis(document, scope);
    const script = document.head.querySelector('script')!;
    expect(script.src).toBe(GIS_SRC);
    expect(loadGis(document, scope)).toBe(loading);
    const id = gis();
    scope.google = { accounts: { id } };
    script.onload!(new Event('load'));
    expect(await loading).toBe(id);
    expect(await loadGis(document, scope)).toBe(id);
  });

  it('script lỗi / thiếu google.accounts.id thì báo lỗi, lần sau nạp lại', async () => {
    const scope = {};
    const failing = loadGis(document, scope);
    document.head.querySelector('script')!.onerror!(new Event('error'));
    await expect(failing).rejects.toThrow();
    const empty = loadGis(document, scope);
    const scripts = document.head.querySelectorAll('script');
    expect(scripts).toHaveLength(2);
    scripts[1]!.onload!(new Event('load'));
    await expect(empty).rejects.toThrow();
  });

  it('vẽ nút, không One Tap; có credential thì gọi lại', async () => {
    const id = gis();
    const got = vi.fn();
    const el = document.createElement('div');
    await renderGoogleButton(el, 'client', got, async () => id);
    expect(id.initialize).toHaveBeenCalledWith(expect.objectContaining({ client_id: 'client', auto_select: false }));
    expect(id.renderButton).toHaveBeenCalledWith(el, expect.objectContaining({ locale: 'vi' }));
    id.cb!({});
    id.cb!({ credential: 'tok' });
    expect(got).toHaveBeenCalledWith('tok');
    expect(got).toHaveBeenCalledTimes(1);
  });
});

describe('Google gốc trên app', () => {
  it('khởi tạo một lần bằng Web client ID, trả ID token; huỷ / lỗi thì null', async () => {
    const plugin: SocialLogin = {
      initialize: vi.fn(async () => ({})),
      login: vi.fn(async () => ({ result: { idToken: 'id-tok' } })),
    };
    const google = googleNative('web-id', async () => plugin);
    expect(await google.signIn()).toBe('id-tok');
    expect(await google.signIn()).toBe('id-tok');
    expect(plugin.initialize).toHaveBeenCalledTimes(1);
    expect(plugin.initialize).toHaveBeenCalledWith({ google: { webClientId: 'web-id' } });
    vi.mocked(plugin.login).mockResolvedValueOnce({});
    expect(await google.signIn()).toBeNull();
    vi.mocked(plugin.login).mockRejectedValueOnce(new Error('huỷ'));
    expect(await google.signIn()).toBeNull();

    let fail = true;
    const flaky = googleNative('web-id', async () => {
      if (fail) throw new Error('chưa cài');
      return plugin;
    });
    expect(await flaky.signIn()).toBeNull();
    fail = false;
    expect(await flaky.signIn()).toBe('id-tok');
  });
});
