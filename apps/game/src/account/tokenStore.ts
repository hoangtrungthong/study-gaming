import { isNative } from './platform';

/**
 * Nơi giữ mã phiên trên máy (CC-29, chọn (C)): app Android dùng plugin lưu bảo mật trên Android Keystore (không vào sao lưu
 * Google, không đọc được khi chép file DB); web không giữ gì (cookie `HttpOnly`). Mã phiên không bao giờ vào log, gói đồng
 * bộ hay `account_state`.
 */
export interface TokenStore {
  get(): Promise<string | null>;
  set(token: string): Promise<void>;
  clear(): Promise<void>;
}

/** Phần dùng của plugin `capacitor-secure-storage-plugin` (thêm vào dự án Capacitor ở spec mvp-android). */
export interface SecureStorage {
  get(options: { key: string }): Promise<{ value: string }>;
  set(options: { key: string; value: string }): Promise<unknown>;
  remove(options: { key: string }): Promise<unknown>;
}

export const TOKEN_KEY = 'tomo.session';

/** Web: không có mã phiên trên máy. */
export const webTokenStore: TokenStore = {
  get: async () => null,
  set: async () => {},
  clear: async () => {},
};

/** App: mã phiên trong Keystore. Plugin nạp bằng `import()` chỉ khi chạy trên app; chưa có khoá thì `get` trả `null`. */
export function nativeTokenStore(load: () => Promise<SecureStorage>): TokenStore {
  let plugin: Promise<SecureStorage> | null = null;
  const storage = () => (plugin ??= load());
  return {
    async get() {
      try {
        return (await (await storage()).get({ key: TOKEN_KEY })).value || null;
      } catch {
        // Plugin báo lỗi khi chưa có khoá
        return null;
      }
    },
    async set(token) {
      await (await storage()).set({ key: TOKEN_KEY, value: token });
    },
    async clear() {
      try {
        await (await storage()).remove({ key: TOKEN_KEY });
      } catch {
        // Chưa có khoá: coi như đã xoá
      }
    },
  };
}

/** Tên gói plugin; mvp-android cài gói này (CC-29) rồi đổi `loadSecureStorage` sang `import('capacitor-secure-storage-plugin')`. */
const SECURE_STORAGE_MODULE = 'capacitor-secure-storage-plugin';

/* v8 ignore next 4 -- chỉ chạy trong app Android (cần dự án Capacitor của mvp-android); unit test dùng bản giả. */
async function loadSecureStorage(): Promise<SecureStorage> {
  const mod = (await import(/* @vite-ignore */ SECURE_STORAGE_MODULE)) as { SecureStoragePlugin: SecureStorage };
  return mod.SecureStoragePlugin;
}

let current: TokenStore | null = null;

/** Nơi giữ mã phiên của nền tảng đang chạy. */
export function tokenStore(): TokenStore {
  return (current ??= isNative() ? nativeTokenStore(loadSecureStorage) : webTokenStore);
}

/** Test thay bằng bản giả; `null` để chọn lại theo nền tảng. */
export function useTokenStore(store: TokenStore | null): void {
  current = store;
}
