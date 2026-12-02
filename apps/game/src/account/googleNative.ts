import { SocialLogin as SocialLoginPlugin } from '@capgo/capacitor-social-login';

/** Phần dùng của plugin `@capgo/capacitor-social-login` (CC-11). */
export interface SocialLogin {
  initialize(options: { google: { webClientId: string } }): Promise<unknown>;
  login(options: { provider: 'google'; options: Record<string, unknown> }): Promise<{
    result?: { idToken?: string | null };
  }>;
}

/**
 * Plugin thật (import tĩnh: `registerPlugin` của Capacitor chỉ nạp phần web khi gọi, nên bản web không kéo thêm gì lúc mở).
 * Chỉ gọi trên app Android; unit test dùng bản giả.
 */
/* v8 ignore next -- chỉ chạy trong app Android (Credential Manager); trên jsdom gọi thật sẽ nạp script Google */
const loadPlugin = async (): Promise<SocialLogin> => SocialLoginPlugin as unknown as SocialLogin;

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
