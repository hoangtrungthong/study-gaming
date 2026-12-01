import { shallowReactive } from 'vue';
import { DAILY_CAPS, MIN_EVERY_LEVELS, MIN_GAP_SECONDS } from './rules';
import type { AdsRemoteConfig, Platform, RewardKind } from './types';

/** Khoá `localStorage` giữ bản cấu hình hợp lệ gần nhất (không có hạn dùng: quyết định 2 giữ bản cuối). */
export const CONFIG_KEY = 'tomo.ads.config.v1';
/** Quay lại từ nền thì đọc lại nếu lần đọc trước đã quá chừng này (CC-3). */
export const REFRESH_AFTER_MS = 6 * 60 * 60 * 1000;
export const FETCH_TIMEOUT_MS = 5000;

const PLATFORMS: readonly Platform[] = ['android', 'ios', 'web'];
const REWARDS: readonly RewardKind[] = ['hint', 'revive', 'doubleDecor'];

/** Cấu hình bật hết ở đúng các mức đã chốt (mẫu cho `ads-config.json` và cho test). */
export function defaultConfig(): AdsRemoteConfig {
  return {
    schema: 1,
    enabled: true,
    placements: {
      rewarded: { enabled: true },
      interstitial: { enabled: true, everyLevels: MIN_EVERY_LEVELS, minGapSeconds: MIN_GAP_SECONDS },
      banner: { enabled: true },
    },
    rewards: { hint: true, revive: true, doubleDecor: true },
    dailyCaps: { ...DAILY_CAPS },
    platforms: { android: true, ios: false, web: true },
  };
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => v !== null && typeof v === 'object' && !Array.isArray(v);
const flag = (o: unknown, key: string): boolean | null => (isObj(o) && typeof o[key] === 'boolean' ? o[key] : null);

/** Số tuỳ chọn: thiếu thì `fallback`; có mà không phải số hữu hạn ≥ 0 thì sai lược đồ (`null`). */
function optionalNumber(o: Obj, key: string, fallback: number): number | null {
  if (!(key in o)) return fallback;
  const v = o[key];
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;
}

function flags<K extends string>(o: unknown, keys: readonly K[]): Record<K, boolean> | null {
  const out = {} as Record<K, boolean>;
  for (const key of keys) {
    const v = flag(o, key);
    if (v === null) return null;
    out[key] = v;
  }
  return out;
}

/**
 * Kiểm lược đồ `ads-config.json` (viết tay, không thêm thư viện) và kẹp giá trị (CC-4e): cấu hình chỉ được làm chặt hơn các
 * mức đã chốt. Sai lược đồ / `schema` lạ thì `null`.
 */
export function parseConfig(raw: unknown): AdsRemoteConfig | null {
  if (!isObj(raw) || raw.schema !== 1 || typeof raw.enabled !== 'boolean') return null;
  const p = raw.placements;
  if (!isObj(p)) return null;
  const rewarded = flag(p.rewarded, 'enabled');
  const banner = flag(p.banner, 'enabled');
  const inter = p.interstitial;
  const interOn = flag(inter, 'enabled');
  if (rewarded === null || banner === null || interOn === null) return null;
  const everyLevels = optionalNumber(inter as Obj, 'everyLevels', MIN_EVERY_LEVELS);
  const minGapSeconds = optionalNumber(inter as Obj, 'minGapSeconds', MIN_GAP_SECONDS);
  const rewards = flags(raw.rewards, REWARDS);
  const platforms = flags(raw.platforms, PLATFORMS);
  const caps = raw.dailyCaps ?? {};
  if (everyLevels === null || minGapSeconds === null || !rewards || !platforms || !isObj(caps)) return null;
  const hintCap = optionalNumber(caps, 'hint', DAILY_CAPS.hint);
  const totalCap = optionalNumber(caps, 'total', DAILY_CAPS.total);
  if (hintCap === null || totalCap === null) return null;
  return {
    schema: 1,
    enabled: raw.enabled,
    placements: {
      rewarded: { enabled: rewarded },
      interstitial: {
        enabled: interOn,
        everyLevels: Math.max(MIN_EVERY_LEVELS, Math.ceil(everyLevels)),
        minGapSeconds: Math.max(MIN_GAP_SECONDS, minGapSeconds),
      },
      banner: { enabled: banner },
    },
    rewards,
    dailyCaps: {
      hint: Math.min(DAILY_CAPS.hint, Math.floor(hintCap)),
      total: Math.min(DAILY_CAPS.total, Math.floor(totalCap)),
    },
    platforms,
  };
}

export interface StoredConfig {
  config: AdsRemoteConfig;
  fetchedAt: number;
}

type ConfigStorage = Pick<Storage, 'getItem' | 'setItem'> | null;

/** Bản đã lưu trên máy; hỏng hoặc không đọc được thì `null`. */
export function loadStored(storage: ConfigStorage): StoredConfig | null {
  try {
    const raw: unknown = JSON.parse(storage?.getItem(CONFIG_KEY) ?? 'null');
    if (!isObj(raw) || typeof raw.fetchedAt !== 'number') return null;
    const config = parseConfig(raw.config);
    return config ? { config, fetchedAt: raw.fetchedAt } : null;
  } catch {
    return null;
  }
}

export interface RemoteConfigDeps {
  /** `VITE_ADS_CONFIG_URL` (CC-2); không đặt thì không bao giờ có cấu hình (không quảng cáo). */
  url: string | undefined;
  storage: ConfigStorage;
  fetch: (input: string, init: RequestInit) => Promise<Response>;
  now: () => number;
  timeoutMs?: number;
}

export interface RefreshWhen {
  online: boolean;
  playing: boolean;
  /** Bỏ qua chu kỳ 6 giờ (lúc mở app). */
  force?: boolean;
}

export type RemoteConfig = ReturnType<typeof createRemoteConfig>;

/** Cấu hình quyết định có quảng cáo cho trẻ hay không: chỉ đọc qua `https:`; `http:` chỉ cho máy mình (dev, E2E). */
export function isSafeConfigUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol === 'https:') return true;
  return parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname);
}

/**
 * Cấu hình từ xa (tầng 2). `state.current` là bản hợp lệ gần nhất; lỗi mạng / JSON / lược đồ thì giữ nguyên bản cũ; chưa
 * từng có bản hợp lệ thì `null` (không quảng cáo). Không bao giờ ném lỗi ra người gọi.
 */
export function createRemoteConfig(deps: RemoteConfigDeps) {
  const stored = loadStored(deps.storage);
  const state = shallowReactive({
    current: stored?.config ?? null,
    fetchedAt: stored?.fetchedAt ?? null,
  });

  async function fetchJson(url: string): Promise<unknown> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), deps.timeoutMs ?? FETCH_TIMEOUT_MS);
    try {
      const res = await deps.fetch(url, { cache: 'no-store', signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  /** Đọc lại file; trả `true` khi có bản mới hợp lệ. */
  async function refresh(): Promise<boolean> {
    if (!deps.url) return false;
    if (!isSafeConfigUrl(deps.url)) {
      console.warn('[ads] Địa chỉ cấu hình quảng cáo phải là https.');
      return false;
    }
    try {
      const config = parseConfig(await fetchJson(deps.url));
      if (!config) throw new Error('sai lược đồ');
      const fetchedAt = deps.now();
      Object.assign(state, { current: config, fetchedAt });
      try {
        deps.storage?.setItem(CONFIG_KEY, JSON.stringify({ config, fetchedAt }));
      } catch {
        // Hết chỗ / bị chặn: vẫn dùng trong phiên này
      }
      return true;
    } catch (e) {
      console.warn('[ads] Không đọc được cấu hình quảng cáo, giữ bản trước.', e instanceof Error ? e.message : '');
      return false;
    }
  }

  /** Đọc lại khi đến hạn (CC-3): không đọc khi mất mạng hay đang chơi màn. */
  function refreshIfDue(when: RefreshWhen): Promise<boolean> {
    if (!when.online || when.playing) return Promise.resolve(false);
    const due = when.force || state.fetchedAt === null || deps.now() - state.fetchedAt > REFRESH_AFTER_MS;
    return due ? refresh() : Promise.resolve(false);
  }

  return { state, refresh, refreshIfDue };
}
