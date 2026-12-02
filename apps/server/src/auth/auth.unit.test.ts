import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import { loadEnv } from '../config/env.js';
import {
  FakeGoogleVerifier,
  GoogleIdTokenVerifier,
  UnavailableGoogleVerifier,
  createGoogleVerifier,
  type IdTokenClient,
} from './google.verifier.js';
import {
  MailError,
  MailpitDriver,
  MemoryMailDriver,
  ResendDriver,
  createMailDriver,
  otpMessage,
  parseFrom,
  type FetchLike,
} from './mail/mail.driver.js';

const env = (extra: Record<string, string> = {}) =>
  loadEnv({
    DATABASE_URL: 'postgres://x',
    APP_ORIGIN: 'https://tomo.example',
    OTP_PEPPER: 'p'.repeat(32),
    CONSENT_VERSION: '2026-11',
    ...extra,
  });

const client = (payload: object | undefined, fail = false): IdTokenClient => ({
  verifyIdToken: vi.fn(async () => {
    if (fail) throw new Error('chữ ký sai');
    return { getPayload: () => payload as never };
  }),
});

const good = { iss: 'https://accounts.google.com', sub: '123', email: 'An@Gmail.com', email_verified: true };

describe('GoogleIdTokenVerifier', () => {
  it('kiểm với aud là Web client ID, trả sub + email đã chuẩn hoá', async () => {
    const c = client(good);
    await expect(new GoogleIdTokenVerifier('web-id', c).verify('tok')).resolves.toEqual({
      sub: '123',
      email: 'an@gmail.com',
    });
    expect(c.verifyIdToken).toHaveBeenCalledWith({ idToken: 'tok', audience: ['web-id'] });
    await expect(
      new GoogleIdTokenVerifier('web-id', client({ ...good, iss: 'accounts.google.com' })).verify('t'),
    ).resolves.toBeTruthy();
  });

  it.each([
    ['chữ ký / aud / exp sai', client(good, true)],
    ['iss lạ', client({ ...good, iss: 'https://evil.example' })],
    ['email chưa xác minh', client({ ...good, email_verified: false })],
    ['thiếu email', client({ ...good, email: undefined })],
    ['không có payload', client(undefined)],
  ])('%s → 401 invalid_google_token', async (_name, c) => {
    await expect(new GoogleIdTokenVerifier('web-id', c).verify('tok')).rejects.toMatchObject({
      code: 'invalid_google_token',
      status: 401,
    });
  });

  it('mặc định dùng OAuth2Client thật (không gọi mạng khi tạo)', () => {
    expect(new GoogleIdTokenVerifier('web-id')).toBeInstanceOf(GoogleIdTokenVerifier);
  });
});

describe('chọn cách kiểm Google', () => {
  it('giả khi AUTH_GOOGLE_FAKE; thật khi có client ID; tắt khi thiếu', async () => {
    expect(createGoogleVerifier(env({ AUTH_GOOGLE_FAKE: 'true' }))).toBeInstanceOf(FakeGoogleVerifier);
    expect(createGoogleVerifier(env({ GOOGLE_WEB_CLIENT_ID: 'x' }))).toBeInstanceOf(GoogleIdTokenVerifier);
    const off = createGoogleVerifier(env());
    expect(off).toBeInstanceOf(UnavailableGoogleVerifier);
    await expect(off.verify('t')).rejects.toMatchObject({ code: 'google_login_unavailable', status: 503 });
  });

  it('token giả: fake:<sub>:<email>', async () => {
    const fake = new FakeGoogleVerifier();
    await expect(fake.verify('fake:s1:A@b.vn')).resolves.toEqual({ sub: 's1', email: 'a@b.vn' });
    await expect(fake.verify('real-token')).rejects.toMatchObject({ code: 'invalid_google_token' });
    await expect(fake.verify('fake:s1:khong-email')).rejects.toMatchObject({ code: 'invalid_google_token' });
  });
});

describe('gửi thư', () => {
  const message = otpMessage('a@b.vn', '123456', 10);

  it('thư OTP: mã trong thân, không trong tiêu đề, không có liên kết', () => {
    expect(message.subject).toBe('Mã đăng nhập Tomo');
    expect(message.text).toContain('123456');
    expect(message.text).toContain('10 phút');
    expect(message.html).toContain('<strong');
    expect(message.html).not.toMatch(/<a |<img /);
  });

  it('Resend: POST /emails với Bearer; lỗi HTTP → MailError không chứa người nhận', async () => {
    const fetcher = vi.fn<FetchLike>(async () => ({ ok: true, status: 200 }));
    const driver = new ResendDriver('re_key', 'Tomo <no-reply@x.vn>', fetcher);
    expect(driver.available).toBe(true);
    await driver.send(message);
    const [url, init] = fetcher.mock.calls[0]!;
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.headers.Authorization).toBe('Bearer re_key');
    expect(JSON.parse(init.body)).toMatchObject({
      from: 'Tomo <no-reply@x.vn>',
      to: ['a@b.vn'],
      subject: message.subject,
    });
    fetcher.mockResolvedValueOnce({ ok: false, status: 422 });
    const error = await driver.send(message).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(MailError);
    expect(String(error)).not.toContain('a@b.vn');
    expect(new ResendDriver(undefined, 'x').available).toBe(false);
  });

  it('Mailpit: POST /api/v1/send', async () => {
    const fetcher = vi.fn<FetchLike>(async () => ({ ok: true, status: 200 }));
    await new MailpitDriver('http://mailpit:8025/', 'Tomo <no-reply@x.vn>', fetcher).send(message);
    const [url, init] = fetcher.mock.calls[0]!;
    expect(url).toBe('http://mailpit:8025/api/v1/send');
    expect(JSON.parse(init.body)).toMatchObject({
      From: { Email: 'no-reply@x.vn', Name: 'Tomo' },
      To: [{ Email: 'a@b.vn' }],
    });
    fetcher.mockResolvedValueOnce({ ok: false, status: 500 });
    await expect(new MailpitDriver('http://m', 'x', fetcher).send(message)).rejects.toBeInstanceOf(MailError);
  });

  it('bộ nhớ: giữ thư, đọc mã gần nhất; chọn driver theo MAIL_DRIVER', async () => {
    const memory = new MemoryMailDriver();
    expect(memory.lastCode('a@b.vn')).toBeUndefined();
    await memory.send(message);
    expect(memory.lastCode('a@b.vn')).toBe('123456');
    expect(createMailDriver(env({ MAIL_DRIVER: 'memory' }))).toBeInstanceOf(MemoryMailDriver);
    expect(createMailDriver(env({ MAIL_DRIVER: 'mailpit' }))).toBeInstanceOf(MailpitDriver);
    expect(createMailDriver(env({ RESEND_API_KEY: 'k' }))).toBeInstanceOf(ResendDriver);
  });

  it('tách tên và địa chỉ người gửi', () => {
    expect(parseFrom('Tomo <a@b.vn>')).toEqual({ name: 'Tomo', email: 'a@b.vn' });
    expect(parseFrom(' a@b.vn ')).toEqual({ name: '', email: 'a@b.vn' });
  });
});
