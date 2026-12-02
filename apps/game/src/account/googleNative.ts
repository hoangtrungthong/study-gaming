/** Phần dùng của plugin `@capgo/capacitor-social-login` (CC-11; cài vào dự án Capacitor ở spec mvp-android). */
export interface SocialLogin {
  initialize(options: { google: { webClientId: string } }): Promise<unknown>;
  login(options: { provider: 'google'; options: Record<string, unknown> }): Promise<{
    result?: { idToken?: string | null };
  }>;
}

/** Tên gói; mvp-android cài gói rồi đổi `loadPlugin` sang `import('@capgo/capacitor-social-login')`. */
const PLUGIN_MODULE = '@capgo/capacitor-social-login';

/* v8 ignore next 4 -- chỉ chạy trong app Android (cần dự án Capacitor của mvp-android); unit test dùng bản giả. */
async function loadPlugin(): Promise<SocialLogin> {
  const mod = (await import(/* @vite-ignore */ PLUGIN_MODULE)) as { SocialLogin: SocialLogin };
  return mod.SocialLogin;
}

/**
 * Đăng nhập Google gốc của Android (Credential Manager, design §5.2): khởi tạo bằng Web client ID một lần, trả ID token
 * (`aud` = Web client ID, máy chủ kiểm như web). Người dùng huỷ / không có token thì `null`.
 */
export function googleNative(webClientId: string, load: () => Promise<SocialLogin> = loadPlugin) {
  let ready: Promise<SocialLogin> | null = null;
  const plugin = () =>
    (ready ??= load().then(async (p) => {
      await p.initialize({ google: { webClientId } });
      return p;
    })).catch((error: unknown) => {
      ready = null;
      throw error;
    });
  return {
    async signIn(): Promise<string | null> {
      try {
        const result = await (await plugin()).login({ provider: 'google', options: {} });
        return result.result?.idToken ?? null;
      } catch {
        return null;
      }
    },
  };
}
