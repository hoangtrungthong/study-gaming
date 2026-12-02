import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AuthService } from '../src/auth/auth.service.js';
import { ResendDriver } from '../src/auth/mail/mail.driver.js';
import { OtpService } from '../src/auth/otp.service.js';
import { authIdentities, emailOtps, sessions, users } from '../src/db/schema.js';
import { CONSENT, ORIGIN, signInGoogle, startApp, type TestApp } from './app.js';

let t: TestApp;
beforeEach(async () => {
  t = await startApp();
});
afterEach(async () => {
  await t.close();
});

const google = (email: string, extra: Record<string, unknown> = {}) =>
  t.http
    .post('/api/auth/google')
    .set('Origin', ORIGIN)
    .send({ idToken: `fake:g-${email}:${email}`, client: 'web', consent: CONSENT, ...extra });

async function otpSignIn(email: string, client: 'web' | 'android' = 'web', consent: unknown = CONSENT) {
  const start = await t.http.post('/api/auth/email/start').send({ email }).expect(202);
  const code = t.mail.lastCode(email.trim().toLowerCase())!;
  return t.http
    .post('/api/auth/email/verify')
    .send({ email, challengeId: start.body.challengeId, code, client, ...(consent ? { consent } : {}) });
}

describe('đăng nhập Google', () => {
  it('tạo tài khoản mới, đặt cookie HttpOnly; Secure; SameSite=Strict; Path=/api, không trả token cho web', async () => {
    const res = await google('Mai@Example.com').expect(200);
    expect(res.body).toMatchObject({ isNewUser: true, user: { email: 'mai@example.com', providers: ['google'] } });
    expect(res.body.token).toBeUndefined();
    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toMatch(/^tomo_sid=[\w-]{43};/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Secure/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\/api/);
    expect(cookie).toMatch(/Max-Age=31536000/);
    const [user] = await t.db.select().from(users);
    expect(user).toMatchObject({ consentVersion: '2026-11', role: 'user' });
  });

  it('lần sau cùng tài khoản: isNewUser false; android nhận token Bearer dùng được', async () => {
    await google('mai@example.com').expect(200);
    const res = await google('mai@example.com', { client: 'android' }).expect(200);
    expect(res.body.isNewUser).toBe(false);
    expect(res.headers['set-cookie']).toBeUndefined();
    const me = await t.http.get('/api/me').set('Authorization', `Bearer ${res.body.token}`).expect(200);
    expect(me.body).toMatchObject({ email: 'mai@example.com', providers: ['google'], consentVersion: '2026-11' });
  });

  it('token sai → 401 invalid_google_token; thân sai → 400 validation_failed', async () => {
    await t.http
      .post('/api/auth/google')
      .send({ idToken: 'fake:x', client: 'web' })
      .expect(401)
      .expect((res) => expect(res.body.code).toBe('invalid_google_token'));
    const bad = await t.http.post('/api/auth/google').send({ client: 'phone' }).expect(400);
    expect(bad.body).toMatchObject({ code: 'validation_failed', fields: ['idToken', 'client'] });
  });

  it('tài khoản mới thiếu đồng ý → 409 consent_required, không tạo tài khoản, không tạo phiên', async () => {
    const res = await google('be@example.com', { consent: undefined }).expect(409);
    expect(res.body).toMatchObject({ code: 'consent_required', consentVersion: '2026-11' });
    expect(await t.db.select().from(users)).toHaveLength(0);
    expect(await t.db.select().from(sessions)).toHaveLength(0);
    await google('be@example.com', { consent: { version: '2020-01', adult: true } }).expect(409);
  });

  it('chính sách đổi phiên bản: tài khoản cũ phải đồng ý lại', async () => {
    await google('mai@example.com').expect(200);
    await t.db.update(users).set({ consentVersion: '2025-01' });
    await google('mai@example.com', { consent: undefined }).expect(409);
    await google('mai@example.com').expect(200);
    expect((await t.db.select().from(users))[0]!.consentVersion).toBe('2026-11');
  });

  it('phát sự kiện vừa đăng nhập (không mang email)', async () => {
    const events: unknown[] = [];
    t.app.get(AuthService).signedIn$.subscribe((e) => events.push(e));
    const res = await google('mai@example.com').expect(200);
    expect(events).toEqual([{ userId: res.body.user.id, isNewUser: true }]);
  });

  it('quá 30 lần / 10 phút / IP → 429 rate_limited có retryAfterSeconds', async () => {
    for (let i = 0; i < 30; i++) {
      await t.http.post('/api/auth/google').set('X-Forwarded-For', '203.0.113.9').send({}).expect(400);
    }
    const res = await t.http.post('/api/auth/google').set('X-Forwarded-For', '203.0.113.9').send({}).expect(429);
    expect(res.body.code).toBe('rate_limited');
    expect(res.body.retryAfterSeconds).toBeGreaterThan(0);
    await t.http.post('/api/auth/google').set('X-Forwarded-For', '203.0.113.10').send({}).expect(400);
  });
});

describe('đăng nhập email + OTP', () => {
  it('luồng đầy đủ: 202, thư có mã (không trong tiêu đề), đăng nhập tạo tài khoản và gắn cách email', async () => {
    const start = await t.http.post('/api/auth/email/start').send({ email: ' Lan@Example.COM ' }).expect(202);
    expect(start.body).toEqual({
      challengeId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      resendAfterSeconds: 60,
      expiresInSeconds: 600,
    });
    const message = t.mail.sent[0]!;
    expect(message.to).toBe('lan@example.com');
    expect(message.subject).not.toMatch(/\d/);
    expect(message.text).not.toMatch(/https?:/);
    const code = t.mail.lastCode('lan@example.com')!;
    const res = await t.http
      .post('/api/auth/email/verify')
      .send({ email: 'lan@example.com', challengeId: start.body.challengeId, code, client: 'web', consent: CONSENT })
      .expect(200);
    expect(res.body).toMatchObject({ isNewUser: true, user: { email: 'lan@example.com', providers: ['email'] } });
    const [row] = await t.db.select().from(emailOtps);
    expect(row!.consumedAt).not.toBeNull();
    // Bảng OTP không có email / mã gốc
    expect(JSON.stringify(row)).not.toContain('lan@example.com');
  });

  it('phản hồi giống hệt nhau dù email đã có tài khoản hay chưa', async () => {
    await google('co@example.com').expect(200);
    const a = await t.http.post('/api/auth/email/start').send({ email: 'co@example.com' }).expect(202);
    const b = await t.http.post('/api/auth/email/start').send({ email: 'chua@example.com' }).expect(202);
    expect(Object.keys(a.body)).toEqual(Object.keys(b.body));
    expect({ ...a.body, challengeId: '' }).toEqual({ ...b.body, challengeId: '' });
  });

  it('Google và email cùng một email thì là một tài khoản (CC-10)', async () => {
    const g = await google('mot@example.com').expect(200);
    const e = await otpSignIn('MOT@example.com');
    expect(e.status).toBe(200);
    expect(e.body.user.id).toBe(g.body.user.id);
    expect(e.body.user.providers).toEqual(['email', 'google']);
    expect(await t.db.select().from(authIdentities)).toHaveLength(2);
  });

  it('mã sai: otp_invalid với số lần còn lại; sai 5 lần thì mã bị huỷ (otp_expired)', async () => {
    const start = await t.http.post('/api/auth/email/start').send({ email: 'x@example.com' }).expect(202);
    const code = t.mail.lastCode('x@example.com')!;
    const wrong = code === '000000' ? '111111' : '000000';
    const verify = (c: string) =>
      t.http.post('/api/auth/email/verify').send({
        email: 'x@example.com',
        challengeId: start.body.challengeId,
        code: c,
        client: 'web',
        consent: CONSENT,
      });
    for (const left of [4, 3, 2, 1, 0]) {
      const res = await verify(wrong).expect(400);
      expect(res.body).toMatchObject({ code: 'otp_invalid', attemptsLeft: left });
    }
    expect((await verify(code).expect(400)).body.code).toBe('otp_expired');
  });

  it('mã hết hạn sau 10 phút, mã đã dùng không dùng lại, challenge của email khác không dùng được', async () => {
    const start = await t.http.post('/api/auth/email/start').send({ email: 'h@example.com' }).expect(202);
    const code = t.mail.lastCode('h@example.com')!;
    const body = { email: 'h@example.com', challengeId: start.body.challengeId, code, client: 'web', consent: CONSENT };
    await t.http
      .post('/api/auth/email/verify')
      .send({ ...body, email: 'k@example.com' })
      .expect(400);
    t.clock.advance(10 * 60_000);
    expect((await t.http.post('/api/auth/email/verify').send(body).expect(400)).body.code).toBe('otp_expired');
    t.clock.advance(60_000);
    const again = await t.http.post('/api/auth/email/start').send({ email: 'h@example.com' }).expect(202);
    const fresh = { ...body, challengeId: again.body.challengeId, code: t.mail.lastCode('h@example.com')! };
    await t.http.post('/api/auth/email/verify').send(fresh).expect(200);
    expect((await t.http.post('/api/auth/email/verify').send(fresh).expect(400)).body.code).toBe('otp_expired');
  });

  it('hai lần gửi cùng một mã song song: chỉ một lần đăng nhập được, lần kia otp_expired', async () => {
    const start = await t.http.post('/api/auth/email/start').send({ email: 'ss@example.com' }).expect(202);
    const body = {
      email: 'ss@example.com',
      challengeId: start.body.challengeId,
      code: t.mail.lastCode('ss@example.com')!,
      client: 'web',
      consent: CONSENT,
    };
    const results = await Promise.all([1, 2].map(() => t.http.post('/api/auth/email/verify').send(body)));
    expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
    expect(results.find((r) => r.status === 400)!.body.code).toBe('otp_expired');
    expect(await t.db.select().from(sessions)).toHaveLength(1);
    // Lần thứ hai đã qua bước kiểm mã nhưng tới lúc dùng thì mã đã bị dùng: không tạo phiên
    await expect(t.app.get(OtpService).consume(t.db, body.challengeId)).rejects.toMatchObject({ code: 'otp_expired' });
  });

  it('mã mới làm mã cũ hết hiệu lực', async () => {
    const first = await t.http.post('/api/auth/email/start').send({ email: 'm@example.com' }).expect(202);
    const oldCode = t.mail.lastCode('m@example.com')!;
    t.clock.advance(61_000);
    await t.http.post('/api/auth/email/start').send({ email: 'm@example.com' }).expect(202);
    const res = await t.http
      .post('/api/auth/email/verify')
      .send({ email: 'm@example.com', challengeId: first.body.challengeId, code: oldCode, client: 'web' })
      .expect(400);
    expect(res.body.code).toBe('otp_expired');
  });

  it('giới hạn: chờ 60 giây, 5 mã/giờ, 10 mã/ngày theo email', async () => {
    const start = () => t.http.post('/api/auth/email/start').send({ email: 'r@example.com' });
    await start().expect(202);
    const soon = await start().expect(429);
    expect(soon.body).toMatchObject({ code: 'otp_rate_limited', retryAfterSeconds: 60 });
    for (let i = 0; i < 4; i++) {
      t.clock.advance(61_000);
      await start().expect(202);
    }
    t.clock.advance(61_000);
    expect((await start().expect(429)).body.code).toBe('otp_rate_limited');
    t.clock.advance(3600_000);
    // Cách nhau 15 phút để không chạm giới hạn giờ: lần thứ 11 trong ngày bị chặn theo ngày
    for (let i = 0; i < 5; i++) {
      await start().expect(202);
      t.clock.advance(15 * 60_000);
    }
    const day = await start().expect(429);
    expect(day.body.code).toBe('otp_rate_limited');
    expect(day.body.retryAfterSeconds).toBeGreaterThan(3600);
  });

  it('trần toàn hệ thống mỗi ngày (giờ Việt Nam) → 429 otp_daily_cap; sang ngày mới thì gửi lại được', async () => {
    await t.close();
    t = await startApp({ OTP_DAILY_CAP: '2' });
    await t.http.post('/api/auth/email/start').send({ email: 'a@example.com' }).expect(202);
    await t.http.post('/api/auth/email/start').send({ email: 'b@example.com' }).expect(202);
    const res = await t.http.post('/api/auth/email/start').send({ email: 'c@example.com' }).expect(429);
    expect(res.body.code).toBe('otp_daily_cap');
    // Đồng hồ giả đứng ở 10 giờ sáng giờ VN; +14 giờ là 0 giờ hôm sau
    t.clock.advance(14 * 3600_000);
    await t.http.post('/api/auth/email/start').send({ email: 'c@example.com' }).expect(202);
  });

  it('quá OTP_PER_IP_DAY mã / IP / 24 giờ → 429 otp_rate_limited (IP khác vẫn gửi được; sau 24 giờ gửi lại được)', async () => {
    await t.close();
    t = await startApp({ OTP_PER_IP_DAY: '3' });
    const start = (email: string, ip = '192.0.2.4') =>
      t.http.post('/api/auth/email/start').set('X-Forwarded-For', ip).send({ email });
    for (let i = 0; i < 3; i++) {
      await start(`ngay${i}@example.com`).expect(202);
      t.clock.advance(3 * 3600_000);
    }
    const res = await start('ngay-3@example.com').expect(429);
    // Mã đầu gửi lúc 9 giờ trước: chờ thêm 15 giờ
    expect(res.body).toEqual({ code: 'otp_rate_limited', message: expect.any(String), retryAfterSeconds: 15 * 3600 });
    await start('ngay-3@example.com', '192.0.2.5').expect(202);
    t.clock.advance(15 * 3600_000 + 1000);
    await start('ngay-4@example.com').expect(202);
  });

  it('quá 20 yêu cầu / giờ / IP → 429 otp_rate_limited', async () => {
    for (let i = 0; i < 20; i++) {
      await t.http
        .post('/api/auth/email/start')
        .set('X-Forwarded-For', '198.51.100.7')
        .send({ email: `ip${i}@example.com` });
    }
    const res = await t.http
      .post('/api/auth/email/start')
      .set('X-Forwarded-For', '198.51.100.7')
      .send({ email: 'ip-last@example.com' })
      .expect(429);
    expect(res.body.code).toBe('otp_rate_limited');
  });

  it('email sai định dạng → 400; gửi thư lỗi → 503 email_send_failed và gửi lại được ngay', async () => {
    expect((await t.http.post('/api/auth/email/start').send({ email: 'khong-hop-le' }).expect(400)).body).toMatchObject(
      {
        code: 'validation_failed',
        fields: ['email'],
      },
    );
    t.mail.fail = true;
    const res = await t.http.post('/api/auth/email/start').send({ email: 'f@example.com' }).expect(503);
    expect(res.body.code).toBe('email_send_failed');
    expect(await t.db.select().from(emailOtps)).toHaveLength(0);
    t.mail.fail = false;
    await t.http.post('/api/auth/email/start').send({ email: 'f@example.com' }).expect(202);
  });

  it('thiếu RESEND_API_KEY → 503 email_login_unavailable, máy chủ vẫn chạy', async () => {
    await t.close();
    t = await startApp({}, { mail: new ResendDriver(undefined, 'Tomo <a@b.vn>') });
    const res = await t.http.post('/api/auth/email/start').send({ email: 'n@example.com' }).expect(503);
    expect(res.body.code).toBe('email_login_unavailable');
    await t.http.get('/api/health').expect(200);
  });

  it('chưa đồng ý khi tạo tài khoản bằng email → 409, mã chưa bị dùng: gửi lại cùng mã kèm đồng ý thì vào được', async () => {
    const start = await t.http.post('/api/auth/email/start').send({ email: 'moi@example.com' }).expect(202);
    const body = {
      email: 'moi@example.com',
      challengeId: start.body.challengeId,
      code: t.mail.lastCode('moi@example.com')!,
      client: 'web',
    };
    const res = await t.http.post('/api/auth/email/verify').send(body).expect(409);
    expect(res.body.code).toBe('consent_required');
    expect(res.headers['set-cookie']).toBeUndefined();
    expect(await t.db.select().from(users)).toHaveLength(0);
    await t.http
      .post('/api/auth/email/verify')
      .send({ ...body, consent: CONSENT })
      .expect(200);
    // Đã dùng thì không dùng lại được
    expect(
      (
        await t.http
          .post('/api/auth/email/verify')
          .send({ ...body, consent: CONSENT })
          .expect(400)
      ).body.code,
    ).toBe('otp_expired');
  });
});

describe('phiên, đăng xuất, CSRF, CORS', () => {
  it('GET /api/me không có phiên / phiên lạ → 401 unauthenticated', async () => {
    expect((await t.http.get('/api/me').expect(401)).body.code).toBe('unauthenticated');
    await t.http.get('/api/me').set('Cookie', 'tomo_sid=abc').expect(401);
    await t.http.get('/api/me').set('Authorization', 'Bearer abc').expect(401);
  });

  it('cookie web không dùng làm Bearer, token app không dùng làm cookie', async () => {
    const web = await signInGoogle(t, 'w@example.com');
    const app = await signInGoogle(t, 'w@example.com', 'android');
    await t.http
      .get('/api/me')
      .set('Authorization', `Bearer ${web.cookie.split('=')[1]}`)
      .expect(401);
    await t.http.get('/api/me').set('Cookie', `tomo_sid=${app.token}`).expect(401);
  });

  it('đăng xuất thu hồi phiên, xoá cookie; gọi lại vẫn 204', async () => {
    const { cookie } = await signInGoogle(t, 'o@example.com');
    await t.http.get('/api/me').set('Cookie', cookie).expect(200);
    const res = await t.http.post('/api/auth/logout').set('Cookie', cookie).set('Origin', ORIGIN).expect(204);
    expect(String(res.headers['set-cookie'])).toMatch(/tomo_sid=;/);
    await t.http.get('/api/me').set('Cookie', cookie).expect(401);
    await t.http.post('/api/auth/logout').set('Cookie', cookie).set('Origin', ORIGIN).expect(204);
    await t.http.post('/api/auth/logout').expect(204);
  });

  it('đổi trạng thái bằng cookie mà thiếu / sai Origin → 403 bad_origin; Bearer không cần Origin', async () => {
    const { cookie } = await signInGoogle(t, 'c@example.com');
    expect((await t.http.post('/api/auth/logout').set('Cookie', cookie).expect(403)).body.code).toBe('bad_origin');
    await t.http.post('/api/auth/logout').set('Cookie', cookie).set('Origin', 'https://evil.example').expect(403);
    await t.http.get('/api/me').set('Cookie', cookie).expect(200);
    const app = await signInGoogle(t, 'c@example.com', 'android');
    await t.http.post('/api/auth/logout').set('Authorization', `Bearer ${app.token}`).expect(204);
  });

  it('CORS chỉ cho app Capacitor (https://localhost), không credentials', async () => {
    const ok = await t.http
      .options('/api/sync/progress')
      .set('Origin', 'https://localhost')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'authorization,content-type');
    expect(ok.headers['access-control-allow-origin']).toBe('https://localhost');
    expect(ok.headers['access-control-allow-credentials']).toBeUndefined();
    const evil = await t.http
      .options('/api/me')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'GET');
    expect(evil.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('phiên trượt: dùng sau hơn một giờ thì gia hạn; 90 ngày không dùng thì hết; 365 ngày là hết hẳn', async () => {
    const { cookie } = await signInGoogle(t, 's@example.com');
    const day = 24 * 3600_000;
    t.clock.advance(89 * day);
    await t.http.get('/api/me').set('Cookie', cookie).expect(200);
    t.clock.advance(89 * day);
    await t.http.get('/api/me').set('Cookie', cookie).expect(200);
    for (let i = 0; i < 2; i++) {
      t.clock.advance(89 * day);
      await t.http.get('/api/me').set('Cookie', cookie).expect(200);
    }
    t.clock.advance(10 * day);
    await t.http.get('/api/me').set('Cookie', cookie).expect(401);
    const other = await signInGoogle(t, 's2@example.com');
    t.clock.advance(91 * day);
    await t.http.get('/api/me').set('Cookie', other.cookie).expect(401);
  });

  it('tối đa 10 phiên mỗi tài khoản: phiên dùng lâu nhất bị thu hồi', async () => {
    const first = await signInGoogle(t, 'p@example.com');
    for (let i = 0; i < 10; i++) {
      t.clock.advance(1000);
      await signInGoogle(t, 'p@example.com', 'android');
    }
    await t.http.get('/api/me').set('Cookie', first.cookie).expect(401);
    const [user] = await t.db.select().from(users);
    const live = (await t.db.select().from(sessions).where(eq(sessions.userId, user!.id))).filter((s) => !s.revokedAt);
    expect(live).toHaveLength(10);
  });

  it('thân JSON quá 16 KB (ngoài đồng bộ) → 413; JSON hỏng → 400, không trả HTML / stack', async () => {
    const big = await t.http
      .post('/api/auth/google')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ idToken: 'x'.repeat(17_000), client: 'web' }))
      .expect(413);
    expect(big.body.code).toBe('payload_too_large');
    const broken = await t.http.post('/api/auth/google').set('Content-Type', 'application/json').send('{').expect(400);
    expect(broken.body).toEqual({ code: 'bad_request', message: 'Yêu cầu không hợp lệ.' });
    const missing = await t.http.get('/api/khong-co').expect(404);
    expect(missing.body.code).toBe('not_found');
  });
});

describe('log không lộ dữ liệu cá nhân', () => {
  it('sau luồng OTP + Google + đồng bộ, log không chứa email, mã, token, cookie', async () => {
    const otp = await otpSignIn('bimat@example.com', 'android');
    const code = t.mail.lastCode('bimat@example.com')!;
    const g = await google('bimat2@example.com').expect(200);
    await t.http
      .post('/api/sync/progress')
      .set('Authorization', `Bearer ${otp.body.token}`)
      .send({ schema: 1, deviceId: 'dev-1', docs: [] })
      .expect(200);
    await t.http.post('/api/auth/google').send({ idToken: 'fake:x', client: 'web' });
    const log = t.logs.join('\n');
    expect(t.logs.length).toBeGreaterThan(3);
    for (const secret of ['bimat@example.com', 'bimat2@example.com', otp.body.token, code, 'fake:']) {
      expect(log).not.toContain(secret);
    }
    expect(log).not.toContain(String(g.headers['set-cookie']).split(';')[0]!.split('=')[1]);
  });
});
