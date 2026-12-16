import { createPublicKey, verify as verifySignature, type JsonWebKey, type KeyObject } from 'node:crypto';
import { z } from 'zod';
import type { Env } from '../config/env.js';
import { HOUR, MINUTE, type Clock } from '../common/clock.js';
import { AppError } from '../common/errors.js';
import { isValidEmail, normalizeEmail } from '../common/email.js';

export interface AppleIdentity {
  sub: string;
  email: string;
}

/** Kiểm identity token của "Đăng nhập với Apple" (phase-2 design §9.3). */
export interface AppleVerifier {
  verify(identityToken: string): Promise<AppleIdentity>;
}

export const APPLE_ISSUER = 'https://appleid.apple.com';
export const APPLE_KEYS_URL = 'https://appleid.apple.com/auth/keys';
/** Lệch đồng hồ cho phép khi kiểm `exp` / `iat` (giây). */
export const APPLE_SKEW_SECONDS = 60;
/** Giữ khoá công khai trong bộ nhớ; gặp `kid` lạ (Apple đổi khoá) thì tải lại, tối đa một lần mỗi phút. */
const KEYS_TTL_MS = 24 * HOUR;
const RETRY_MS = MINUTE;
const FETCH_TIMEOUT_MS = 5000;

const invalid = () => new AppError('invalid_apple_token', 'Đăng nhập Apple không hợp lệ. Thử lại.', 401);
const unavailable = () => new AppError('apple_login_unavailable', 'Đăng nhập Apple đang tạm tắt. Hãy dùng email.', 503);

const jwkSchema = z.object({ kty: z.literal('RSA'), kid: z.string().min(1), n: z.string(), e: z.string() });
export type AppleJwk = z.infer<typeof jwkSchema>;
/** Nguồn khoá công khai (JWKS); test thay bằng khoá tự sinh. */
export type AppleKeysLoader = () => Promise<AppleJwk[]>;

export type JsonFetch = (
  url: string,
  init: { signal: AbortSignal },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/** Tải JWKS của Apple; chỉ giữ khoá RSA (Apple ký RS256). Lỗi mạng / HTTP / sai dạng thì ném lỗi. */
export async function fetchAppleKeys(fetcher: JsonFetch = fetch): Promise<AppleJwk[]> {
  const res = await fetcher(APPLE_KEYS_URL, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`Tải khoá Apple lỗi (HTTP ${res.status})`);
  const body = z.object({ keys: z.array(z.unknown()) }).parse(await res.json());
  return body.keys.flatMap((key) => {
    const parsed = jwkSchema.safeParse(key);
    return parsed.success ? [parsed.data] : [];
  });
}

/**
 * Bộ đệm khoá theo `kid`. Tải lỗi, hoặc tải về không có khoá nào dùng được, thì giữ khoá cũ; chưa có khoá nào thì 503, có khoá
 * mà `kid` lạ thì 401.
 */
export class AppleKeyStore {
  private keys = new Map<string, KeyObject>();
  private expiresAt = 0;
  private retryAt = 0;
  private pending?: Promise<void>;

  constructor(
    private readonly load: AppleKeysLoader,
    private readonly clock: Clock,
  ) {}

  async get(kid: string): Promise<KeyObject> {
    const now = this.clock.now().getTime();
    if (this.pending) await this.pending;
    else if ((now >= this.expiresAt || !this.keys.has(kid)) && now >= this.retryAt) {
      this.pending = this.refresh(now).finally(() => (this.pending = undefined));
      await this.pending;
    }
    const key = this.keys.get(kid);
    if (key) return key;
    throw this.keys.size ? invalid() : unavailable();
  }

  private async refresh(now: number): Promise<void> {
    this.retryAt = now + RETRY_MS;
    let jwks: AppleJwk[];
    try {
      jwks = await this.load();
    } catch {
      return;
    }
    const fresh = new Map<string, KeyObject>();
    for (const jwk of jwks) {
      try {
        fresh.set(jwk.kid, createPublicKey({ key: jwk as JsonWebKey, format: 'jwk' }));
      } catch {
        // Bỏ riêng khoá hỏng, giữ các khoá khác trong cùng lần tải
      }
    }
    if (fresh.size === 0) return;
    this.keys = fresh;
    this.expiresAt = now + KEYS_TTL_MS;
  }
}

const headerSchema = z.object({ alg: z.literal('RS256'), kid: z.string().min(1) });
const claimsSchema = z.object({
  iss: z.literal(APPLE_ISSUER),
  aud: z.string(),
  sub: z.string().min(1).max(255),
  exp: z.number(),
  iat: z.number(),
  email: z.string().optional(),
  // Apple gửi `email_verified` là chuỗi "true" hoặc boolean tuỳ phiên bản
  email_verified: z.union([z.boolean(), z.literal('true'), z.literal('false')]).optional(),
});

function decodePart(part: string): unknown {
  try {
    return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
  } catch {
    return undefined;
  }
}

/**
 * Kiểm JWT RS256 bằng `node:crypto` (không thêm thư viện, P2-Q35): chữ ký theo khoá JWKS của Apple (`kid`), `iss`, `aud` thuộc
 * `APPLE_CLIENT_IDS`, `exp` / `iat` (lệch ±60 giây), email đã xác minh. Email ẩn (`@privaterelay.appleid.com`) dùng như email
 * thường; không lưu `is_private_email`. Không lưu, không log identity token.
 */
export class AppleIdTokenVerifier implements AppleVerifier {
  constructor(
    private readonly audiences: readonly string[],
    private readonly keys: AppleKeyStore,
    private readonly clock: Clock,
  ) {}

  async verify(identityToken: string): Promise<AppleIdentity> {
    const parts = identityToken.split('.');
    if (parts.length !== 3) throw invalid();
    const [headerPart, payloadPart, signaturePart] = parts as [string, string, string];
    const header = headerSchema.safeParse(decodePart(headerPart));
    if (!header.success) throw invalid();
    const key = await this.keys.get(header.data.kid);
    const signed = Buffer.from(`${headerPart}.${payloadPart}`);
    if (!verifySignature('RSA-SHA256', signed, key, Buffer.from(signaturePart, 'base64url'))) throw invalid();
    const parsed = claimsSchema.safeParse(decodePart(payloadPart));
    if (!parsed.success) throw invalid();
    const claims = parsed.data;
    const now = this.clock.now().getTime() / 1000;
    if (!this.audiences.includes(claims.aud)) throw invalid();
    if (claims.exp + APPLE_SKEW_SECONDS <= now || claims.iat - APPLE_SKEW_SECONDS > now) throw invalid();
    const verified = claims.email_verified === true || claims.email_verified === 'true';
    if (!claims.email || !verified || !isValidEmail(claims.email.trim())) throw invalid();
    return { sub: claims.sub, email: normalizeEmail(claims.email) };
  }
}

/** Chưa cấu hình `APPLE_CLIENT_IDS`: đăng nhập Apple tắt, máy chủ vẫn chạy (như Google). */
export class UnavailableAppleVerifier implements AppleVerifier {
  async verify(): Promise<AppleIdentity> {
    throw unavailable();
  }
}

export function createAppleVerifier(env: Env, clock: Clock, load: AppleKeysLoader = fetchAppleKeys): AppleVerifier {
  return env.APPLE_CLIENT_IDS.length
    ? new AppleIdTokenVerifier(env.APPLE_CLIENT_IDS, new AppleKeyStore(load, clock), clock)
    : new UnavailableAppleVerifier();
}
