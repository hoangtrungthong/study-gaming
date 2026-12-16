import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import { APPLE_ISSUER, type AppleJwk } from '../src/auth/apple.verifier.js';

export const APPLE_BUNDLE_ID = 'com.trungthong.tomo';

export interface AppleTestKey {
  jwk: AppleJwk;
  privateKey: KeyObject;
}

/** Cặp khoá RSA tự sinh thay cho khoá của Apple; `jwk` là phần công khai trả qua `AppleKeysLoader`. */
export function appleTestKey(kid = 'test-kid'): AppleTestKey {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const { n, e } = publicKey.export({ format: 'jwk' });
  return { jwk: { kty: 'RSA', kid, n: n!, e: e! }, privateKey };
}

const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

/**
 * Identity token giống của Apple, ký RS256 bằng khoá thử. `now` (giây) mặc định theo đồng hồ giả của test API;
 * `claims` / `header` đè từng trường.
 */
export function appleToken(
  key: AppleTestKey,
  claims: Record<string, unknown> = {},
  header: Record<string, unknown> = {},
  now = Date.parse('2026-11-20T03:00:00.000Z') / 1000,
): string {
  const head = part({ alg: 'RS256', kid: key.jwk.kid, ...header });
  const body = part({
    iss: APPLE_ISSUER,
    aud: APPLE_BUNDLE_ID,
    sub: '001234.abcdef0123456789.0123',
    email: 'abc123@privaterelay.appleid.com',
    email_verified: 'true',
    is_private_email: 'true',
    iat: now,
    exp: now + 600,
    ...claims,
  });
  const signature = sign('RSA-SHA256', Buffer.from(`${head}.${body}`), key.privateKey).toString('base64url');
  return `${head}.${body}.${signature}`;
}
