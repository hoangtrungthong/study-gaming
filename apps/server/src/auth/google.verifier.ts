import { OAuth2Client } from 'google-auth-library';
import type { Env } from '../config/env.js';
import { AppError } from '../common/errors.js';
import { isValidEmail, normalizeEmail } from '../common/email.js';

export interface GoogleIdentity {
  sub: string;
  email: string;
}

/** Kiểm ID token của Google (design §5.3). */
export interface GoogleVerifier {
  verify(idToken: string): Promise<GoogleIdentity>;
}

const invalid = () => new AppError('invalid_google_token', 'Đăng nhập Google không hợp lệ. Thử lại.', 401);
const ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);

interface TokenPayload {
  iss?: string;
  sub?: string;
  email?: string;
  email_verified?: boolean;
}

/** Phần của `OAuth2Client` được dùng (test thay bằng bản giả). */
export interface IdTokenClient {
  verifyIdToken(options: { idToken: string; audience: string[] }): Promise<{ getPayload(): TokenPayload | undefined }>;
}

/**
 * Kiểm bằng `google-auth-library`: chữ ký (khoá công khai của Google có lưu đệm), `exp`, `aud` là Web client ID (web và app
 * Android cùng `aud`, CC-11); rồi tự kiểm `iss` và `email_verified`. Không lưu, không log ID token.
 */
export class GoogleIdTokenVerifier implements GoogleVerifier {
  constructor(
    private readonly clientId: string,
    private readonly client: IdTokenClient = new OAuth2Client(),
  ) {}

  async verify(idToken: string): Promise<GoogleIdentity> {
    let payload: TokenPayload | undefined;
    try {
      payload = (await this.client.verifyIdToken({ idToken, audience: [this.clientId] })).getPayload();
    } catch {
      throw invalid();
    }
    if (!payload?.sub || !payload.email || payload.email_verified !== true || !ISSUERS.has(payload.iss ?? '')) {
      throw invalid();
    }
    return { sub: payload.sub, email: normalizeEmail(payload.email) };
  }
}

/** Chỉ test / E2E (`AUTH_GOOGLE_FAKE=true`, bị chặn ở production): token `fake:<sub>:<email>`. */
export class FakeGoogleVerifier implements GoogleVerifier {
  async verify(idToken: string): Promise<GoogleIdentity> {
    const [prefix, sub, email] = idToken.split(':');
    if (prefix !== 'fake' || !sub || !email || !isValidEmail(email)) throw invalid();
    return { sub, email: normalizeEmail(email) };
  }
}

/** Chưa cấu hình `GOOGLE_WEB_CLIENT_ID`: đăng nhập Google tắt, máy chủ vẫn chạy (Yêu cầu 1.4). */
export class UnavailableGoogleVerifier implements GoogleVerifier {
  async verify(): Promise<GoogleIdentity> {
    throw new AppError('google_login_unavailable', 'Đăng nhập Google đang tạm tắt. Hãy dùng email.', 503);
  }
}

export function createGoogleVerifier(env: Env): GoogleVerifier {
  if (env.AUTH_GOOGLE_FAKE) return new FakeGoogleVerifier();
  return env.GOOGLE_WEB_CLIENT_ID
    ? new GoogleIdTokenVerifier(env.GOOGLE_WEB_CLIENT_ID)
    : new UnavailableGoogleVerifier();
}
