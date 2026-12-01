import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CONFIG_KEY,
  FETCH_TIMEOUT_MS,
  REFRESH_AFTER_MS,
  createRemoteConfig,
  defaultConfig,
  loadStored,
  parseConfig,
  type RemoteConfigDeps,
} from './remoteConfig';

const URL = 'https://game.example/ads-config.json';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: vi.fn((k: string, v: string) => void data.set(k, v)),
  };
}

const json = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  warn.mockRestore();
  vi.useRealTimers();
});

describe('parseConfig', () => {
  it('nhận cấu hình mẫu đầy đủ', () => {
    expect(parseConfig(defaultConfig())).toEqual(defaultConfig());
  });

  it('trường tần suất / trần thiếu thì lấy mức đã chốt', () => {
    const raw: Record<string, unknown> = JSON.parse(JSON.stringify(defaultConfig()));
    delete raw.dailyCaps;
    raw.placements = { rewarded: { enabled: true }, interstitial: { enabled: false }, banner: { enabled: true } };
    expect(parseConfig(raw)).toEqual({
      ...defaultConfig(),
      placements: {
        ...defaultConfig().placements,
        interstitial: { enabled: false, everyLevels: 3, minGapSeconds: 180 },
      },
    });
  });

  it('kẹp giá trị: chỉ được chặt hơn mức đã chốt', () => {
    const loose = defaultConfig();
    loose.placements.interstitial.everyLevels = 1;
    loose.placements.interstitial.minGapSeconds = 10;
    loose.dailyCaps = { hint: 99, total: 50 };
    expect(parseConfig(loose)).toMatchObject({
      placements: { interstitial: { everyLevels: 3, minGapSeconds: 180 } },
      dailyCaps: { hint: 3, total: 10 },
    });
    const strict = defaultConfig();
    strict.placements.interstitial.everyLevels = 4.2;
    strict.placements.interstitial.minGapSeconds = 600;
    strict.dailyCaps = { hint: 1.7, total: 5 };
    expect(parseConfig(strict)).toMatchObject({
      placements: { interstitial: { everyLevels: 5, minGapSeconds: 600 } },
      dailyCaps: { hint: 1, total: 5 },
    });
  });

  it('sai lược đồ thì null', () => {
    const variants: ((c: Record<string, unknown>) => unknown)[] = [
      () => null,
      () => [],
      (c) => ({ ...c, schema: 2 }),
      (c) => ({ ...c, enabled: 'yes' }),
      (c) => ({ ...c, placements: null }),
      (c) => ({ ...c, placements: { ...(c.placements as object), banner: {} } }),
      (c) => ({ ...c, placements: { ...(c.placements as object), rewarded: null } }),
      (c) => ({ ...c, placements: { ...(c.placements as object), interstitial: { enabled: 1 } } }),
      (c) => ({ ...c, placements: { ...(c.placements as object), interstitial: { enabled: true, everyLevels: 'x' } } }),
      (c) => ({
        ...c,
        placements: { ...(c.placements as object), interstitial: { enabled: true, minGapSeconds: -1 } },
      }),
      (c) => ({ ...c, rewards: { hint: true } }),
      (c) => ({ ...c, platforms: { android: true, ios: true } }),
      (c) => ({ ...c, dailyCaps: 3 }),
      (c) => ({ ...c, dailyCaps: { hint: Number.POSITIVE_INFINITY } }),
      (c) => ({ ...c, dailyCaps: { total: null } }),
    ];
    for (const make of variants) {
      expect(parseConfig(make(JSON.parse(JSON.stringify(defaultConfig()))))).toBeNull();
    }
  });
});

describe('loadStored', () => {
  it('đọc bản đã lưu; hỏng / thiếu / sai lược đồ / không có kho thì null', () => {
    const good = JSON.stringify({ config: defaultConfig(), fetchedAt: 5 });
    expect(loadStored(memoryStorage({ [CONFIG_KEY]: good }))).toEqual({ config: defaultConfig(), fetchedAt: 5 });
    expect(loadStored(memoryStorage({ [CONFIG_KEY]: '{' }))).toBeNull();
    expect(loadStored(memoryStorage({ [CONFIG_KEY]: '{"config":{}}' }))).toBeNull();
    expect(loadStored(memoryStorage({ [CONFIG_KEY]: '{"config":{},"fetchedAt":1}' }))).toBeNull();
    expect(loadStored(memoryStorage())).toBeNull();
    expect(loadStored(null)).toBeNull();
  });
});

describe('createRemoteConfig', () => {
  let clock = 1_000_000;
  const deps = (
    over: Partial<RemoteConfigDeps> = {},
  ): RemoteConfigDeps & { storage: ReturnType<typeof memoryStorage> } =>
    ({
      url: URL,
      storage: memoryStorage(),
      fetch: vi.fn(() => json(defaultConfig())),
      now: () => clock,
      ...over,
    }) as RemoteConfigDeps & { storage: ReturnType<typeof memoryStorage> };

  beforeEach(() => {
    clock = 1_000_000;
  });

  it('chưa từng có bản hợp lệ thì current = null', () => {
    expect(createRemoteConfig(deps()).state.current).toBeNull();
  });

  it('đọc được và hợp lệ thì dùng ngay và lưu kèm thời điểm, đọc không cache', async () => {
    const d = deps();
    const rc = createRemoteConfig(d);
    expect(await rc.refresh()).toBe(true);
    expect(rc.state).toEqual({ current: defaultConfig(), fetchedAt: clock });
    expect(d.fetch).toHaveBeenCalledWith(URL, expect.objectContaining({ cache: 'no-store' }));
    expect(JSON.parse(d.storage.data.get(CONFIG_KEY)!)).toEqual({ config: defaultConfig(), fetchedAt: clock });
    // Lần mở app sau đọc lại bản đã lưu
    expect(createRemoteConfig({ ...d, url: undefined }).state.current).toEqual(defaultConfig());
  });

  it('lỗi mạng, HTTP lỗi, JSON hỏng, sai lược đồ: giữ bản cũ, không ném lỗi', async () => {
    const saved = JSON.stringify({ config: defaultConfig(), fetchedAt: 7 });
    const failures = [
      () => Promise.reject(new TypeError('Failed to fetch')),
      () => json({}, 500),
      () => Promise.resolve(new Response('{oops', { status: 200 })),
      () => json({ schema: 9 }),
    ];
    for (const fail of failures) {
      const rc = createRemoteConfig(deps({ storage: memoryStorage({ [CONFIG_KEY]: saved }), fetch: vi.fn(fail) }));
      expect(await rc.refresh()).toBe(false);
      expect(rc.state).toEqual({ current: defaultConfig(), fetchedAt: 7 });
    }
    expect(warn).toHaveBeenCalledTimes(failures.length);
    // Lỗi lạ không phải Error cũng chỉ ghi cảnh báo
    const odd = createRemoteConfig(deps({ fetch: vi.fn(() => Promise.reject('x')) }));
    expect(await odd.refresh()).toBe(false);
    expect(odd.state.current).toBeNull();
  });

  it('hết giờ 5 giây thì huỷ yêu cầu', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const fetch = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_, reject) =>
          init.signal!.addEventListener('abort', () => reject(new Error('aborted'))),
        ),
    );
    const rc = createRemoteConfig(deps({ fetch }));
    const pending = rc.refresh();
    await vi.advanceTimersByTimeAsync(FETCH_TIMEOUT_MS);
    expect(await pending).toBe(false);
    expect(rc.state.current).toBeNull();
  });

  it('không đặt địa chỉ thì không đọc mạng', async () => {
    const d = deps({ url: undefined });
    expect(await createRemoteConfig(d).refresh()).toBe(false);
    expect(d.fetch).not.toHaveBeenCalled();
  });

  it('chỉ đọc địa chỉ https (localhost được dùng http); địa chỉ khác thì không đọc mạng', async () => {
    for (const url of ['http://game.example/ads-config.json', 'ftp://game.example/a.json', 'không phải địa chỉ']) {
      const d = deps({ url });
      expect(await createRemoteConfig(d).refresh()).toBe(false);
      expect(d.fetch).not.toHaveBeenCalled();
    }
    expect(warn).toHaveBeenCalledWith('[ads] Địa chỉ cấu hình quảng cáo phải là https.');
    for (const url of ['http://localhost:4174/ads-config.json', 'http://127.0.0.1/a.json', URL]) {
      const d = deps({ url });
      expect(await createRemoteConfig(d).refresh()).toBe(true);
    }
  });

  it('lưu xuống máy lỗi vẫn dùng bản mới trong phiên', async () => {
    const storage = memoryStorage();
    storage.setItem.mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    const rc = createRemoteConfig(deps({ storage }));
    expect(await rc.refresh()).toBe(true);
    expect(rc.state.current).toEqual(defaultConfig());
  });

  it('refreshIfDue: không đọc khi mất mạng / đang chơi; chỉ đọc lại sau 6 giờ trừ khi mở app', async () => {
    const d = deps();
    const rc = createRemoteConfig(d);
    expect(await rc.refreshIfDue({ online: false, playing: false, force: true })).toBe(false);
    expect(await rc.refreshIfDue({ online: true, playing: true, force: true })).toBe(false);
    expect(d.fetch).not.toHaveBeenCalled();
    // Chưa từng đọc: đến hạn ngay
    expect(await rc.refreshIfDue({ online: true, playing: false })).toBe(true);
    clock += REFRESH_AFTER_MS;
    expect(await rc.refreshIfDue({ online: true, playing: false })).toBe(false);
    expect(await rc.refreshIfDue({ online: true, playing: false, force: true })).toBe(true);
    clock += REFRESH_AFTER_MS + 1;
    expect(await rc.refreshIfDue({ online: true, playing: false })).toBe(true);
    expect(d.fetch).toHaveBeenCalledTimes(3);
  });
});
