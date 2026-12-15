import { describe, expect, it, vi } from 'vitest';
import { appleTestKey, appleToken, APPLE_BUNDLE_ID } from '../../test/apple-helpers.js';
import { loadEnv } from '../config/env.js';
import { Clock, DAY, MINUTE } from '../common/clock.js';
import {
  APPLE_KEYS_URL,
  AppleIdTokenVerifier,
  AppleKeyStore,
  UnavailableAppleVerifier,
  createAppleVerifier,
  fetchAppleKeys,
  type AppleJwk,
  type JsonFetch,
} from './apple.verifier.js';

const START = Date.parse('2026-11-20T03:00:00.000Z');
const NOW_S = START / 1000;

class TestClock extends Clock {
  current = START;
  override now(): Date {
    return new Date(this.current);
  }
}

const key = appleTestKey('k1');
const other = appleTestKey('k1');

function setup(keys: AppleJwk[] = [key.jwk]) {
  const clock = new TestClock();
  const load = vi.fn(async () => keys);
  const store = new AppleKeyStore(load, clock);
  const verifier = new AppleIdTokenVerifier([APPLE_BUNDLE_ID, 'com.example.web'], store, clock);
  return { clock, load, store, verifier };
}

const rejectsWith = (promise: Promise<unknown>, code: string, status: number) =>
  expect(promise).rejects.toMatchObject({ code, status });

describe('tải JWKS của Apple', () => {
  const response = (body: unknown, ok = true, status = 200) =>
    vi.fn<JsonFetch>(async () => ({ ok, status, json: async () => body }));

  it('GET appleid.apple.com/auth/keys có hạn giờ; chỉ giữ khoá RSA đủ trường', async () => {
    const fetcher = response({ keys: [key.jwk, { kty: 'EC', kid: 'ec', x: 'a', y: 'b' }, { kty: 'RSA' }] });
    await expect(fetchAppleKeys(fetcher)).resolves.toEqual([key.jwk]);
    const [url, init] = fetcher.mock.calls[0]!;
    expect(url).toBe(APPLE_KEYS_URL);
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('HTTP lỗi hoặc thân sai dạng → ném lỗi', async () => {
    await expect(fetchAppleKeys(response({}, false, 500))).rejects.toThrow(/HTTP 500/);
    await expect(fetchAppleKeys(response({ keys: 'x' }))).rejects.toThrow();
  });
});

describe('bộ đệm khoá', () => {
  it('tải một lần, dùng lại; nhiều yêu cầu cùng lúc chỉ tải một lần', async () => {
    const { load, store } = setup();
    await Promise.all([store.get('k1'), store.get('k1')]);
    await store.get('k1');
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('kid lạ: tải lại tối đa một lần mỗi phút, rồi 401; hết 24 giờ thì tải lại', async () => {
    const { clock, load, store } = setup();
    await store.get('k1');
    await rejectsWith(store.get('k2'), 'invalid_apple_token', 401);
    expect(load).toHaveBeenCalledTimes(1);
    clock.current += MINUTE;
    await rejectsWith(store.get('k2'), 'invalid_apple_token', 401);
    await rejectsWith(store.get('k2'), 'invalid_apple_token', 401);
    expect(load).toHaveBeenCalledTimes(2);
    clock.current += DAY;
    await store.get('k1');
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('tải lỗi hoặc không có khoá dùng được: còn khoá cũ thì dùng tiếp, kid lạ vẫn 401; chưa có khoá nào thì 503', async () => {
    const { clock, load, store } = setup();
    await store.get('k1');
    load.mockRejectedValue(new Error('mạng lỗi'));
    clock.current += DAY;
    await expect(store.get('k1')).resolves.toBeDefined();
    clock.current += MINUTE;
    await rejectsWith(store.get('k9'), 'invalid_apple_token', 401);
    load.mockResolvedValue([]);
    clock.current += MINUTE;
    await expect(store.get('k1')).resolves.toBeDefined();
    expect(load).toHaveBeenCalledTimes(4);
    const cold = setup();
    cold.load.mockRejectedValue(new Error('mạng lỗi'));
    await rejectsWith(cold.store.get('k1'), 'apple_login_unavailable', 503);
    const broken = setup([{ kty: 'RSA', kid: 'k1' } as AppleJwk]);
    await rejectsWith(broken.store.get('k1'), 'apple_login_unavailable', 503);
  });

  it('một khoá hỏng không làm mất các khoá khác cùng lần tải', async () => {
    const mixed = setup([{ kty: 'RSA', kid: 'bad' } as AppleJwk, key.jwk]);
    await expect(mixed.store.get('k1')).resolves.toBeDefined();
  });
});

describe('kiểm identity token', () => {
  it('token đúng: trả sub và email đã chuẩn hoá (cả email ẩn của Apple), không cần is_private_email', async () => {
    const { verifier } = setup();
    await expect(verifier.verify(appleToken(key, { email: ' Be@Example.com ' }))).resolves.toEqual({
      sub: '001234.abcdef0123456789.0123',
      email: 'be@example.com',
    });
    const relay = appleToken(key, { email_verified: true, is_private_email: undefined, aud: 'com.example.web' });
    await expect(verifier.verify(relay)).resolves.toMatchObject({ email: 'abc123@privaterelay.appleid.com' });
  });

  it('sai dạng / sai thuật toán / sai chữ ký → 401 invalid_apple_token', async () => {
    const { verifier } = setup();
    const good = appleToken(key);
    const [head, body] = good.split('.');
    const forged = appleToken(other);
    const cases = [
      'khong-phai-jwt',
      `%%%.${body}.sig`,
      appleToken(key, {}, { alg: 'HS256' }),
      appleToken(key, {}, { alg: 'none' }),
      appleToken(key, {}, { kid: '' }),
      forged,
      `${head}.${Buffer.from('{"sub":"khac"}').toString('base64url')}.${good.split('.')[2]}`,
    ];
    for (const token of cases) await rejectsWith(verifier.verify(token), 'invalid_apple_token', 401);
  });

  it('thân không phải JSON dù chữ ký đúng → 401', async () => {
    const { verifier } = setup();
    const { sign } = await import('node:crypto');
    const head = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'k1' })).toString('base64url');
    const body = Buffer.from('khong-json').toString('base64url');
    const signature = sign('RSA-SHA256', Buffer.from(`${head}.${body}`), key.privateKey).toString('base64url');
    await rejectsWith(verifier.verify(`${head}.${body}.${signature}`), 'invalid_apple_token', 401);
  });

  it('iss, aud sai; thiếu sub → 401', async () => {
    const { verifier } = setup();
    for (const claims of [{ iss: 'https://accounts.google.com' }, { aud: 'com.other.app' }, { sub: '' }]) {
      await rejectsWith(verifier.verify(appleToken(key, claims)), 'invalid_apple_token', 401);
    }
  });

  it('hết hạn: lệch đồng hồ ≤ 60 giây vẫn nhận, quá thì 401; iat ở tương lai quá 60 giây → 401', async () => {
    const { clock, verifier } = setup();
    const token = appleToken(key, { iat: NOW_S - 600, exp: NOW_S });
    clock.current = START + 59_000;
    await expect(verifier.verify(token)).resolves.toBeDefined();
    clock.current = START + 60_000;
    await rejectsWith(verifier.verify(token), 'invalid_apple_token', 401);
    clock.current = START;
    await expect(verifier.verify(appleToken(key, { iat: NOW_S + 60 }))).resolves.toBeDefined();
    await rejectsWith(verifier.verify(appleToken(key, { iat: NOW_S + 61 })), 'invalid_apple_token', 401);
  });

  it('thiếu email, email chưa xác minh hoặc sai dạng → 401', async () => {
    const { verifier } = setup();
    const cases = [
      { email: undefined },
      { email_verified: 'false' },
      { email_verified: undefined },
      { email: 'khong-email' },
    ];
    for (const claims of cases) await rejectsWith(verifier.verify(appleToken(key, claims)), 'invalid_apple_token', 401);
  });
});

describe('chọn cách kiểm Apple', () => {
  const env = (extra: Record<string, string> = {}) =>
    loadEnv({
      DATABASE_URL: 'postgres://x',
      APP_ORIGIN: 'https://tomo.example',
      OTP_PEPPER: 'p'.repeat(32),
      CONSENT_VERSION: '2026-11',
      ...extra,
    });

  it('có APPLE_CLIENT_IDS thì kiểm thật (không gọi mạng khi tạo); thiếu thì 503 apple_login_unavailable', async () => {
    const clock = new TestClock();
    expect(createAppleVerifier(env({ APPLE_CLIENT_IDS: APPLE_BUNDLE_ID }), clock)).toBeInstanceOf(AppleIdTokenVerifier);
    const off = createAppleVerifier(env(), clock);
    expect(off).toBeInstanceOf(UnavailableAppleVerifier);
    await rejectsWith(off.verify('t'), 'apple_login_unavailable', 503);
  });
});
