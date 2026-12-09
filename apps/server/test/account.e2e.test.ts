import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AccountService } from '../src/account/account.service.js';
import { SessionService } from '../src/auth/session.service.js';
import { auditLogs, authIdentities, emailOtps, progressDocs, sessions, users } from '../src/db/schema.js';
import { ORIGIN, PROFILE_A, progressDoc, signInGoogle, startApp, type TestApp } from './app.js';

let t: TestApp;
beforeEach(async () => {
  t = await startApp();
});
afterEach(async () => {
  await t.close();
});

const remove = (cookie: string, confirm = 'XOÁ') =>
  t.http.delete('/api/me').set('Cookie', cookie).set('Origin', ORIGIN).send({ confirm });

describe('DELETE /api/me', () => {
  it('xoá ngay tài khoản và mọi dữ liệu; audit không có email; đăng nhập lại là tài khoản mới', async () => {
    const web = await signInGoogle(t, 'xoa@example.com');
    const app = await signInGoogle(t, 'xoa@example.com', 'android');
    await t.http
      .post('/api/sync/progress')
      .set('Authorization', `Bearer ${app.token}`)
      .send({ schema: 1, deviceId: 'd', docs: [progressDoc(PROFILE_A, 'd')] })
      .expect(200);
    await t.http.post('/api/auth/email/start').send({ email: 'xoa@example.com' }).expect(202);
    const res = await remove(web.cookie).expect(204);
    expect(String(res.headers['set-cookie'])).toMatch(/tomo_sid=;/);
    for (const table of [users, authIdentities, sessions, progressDocs, emailOtps]) {
      expect(await t.db.select().from(table)).toHaveLength(0);
    }
    const [audit] = await t.db.select().from(auditLogs);
    expect(audit).toMatchObject({ action: 'account.delete', targetType: 'user', targetId: web.userId });
    expect(JSON.stringify(audit)).not.toContain('xoa@example.com');
    await t.http.get('/api/me').set('Authorization', `Bearer ${app.token}`).expect(401);
    const again = await signInGoogle(t, 'xoa@example.com');
    expect(again.userId).not.toBe(web.userId);
    const sync = await t.http
      .post('/api/sync/progress')
      .set('Cookie', again.cookie)
      .set('Origin', ORIGIN)
      .send({ schema: 1, deviceId: 'd', docs: [] })
      .expect(200);
    expect(sync.body.docs).toEqual([]);
  });

  it('phiên cũ hơn 15 phút → 403 reauth_required; chữ xác nhận sai → 400', async () => {
    const { cookie } = await signInGoogle(t, 'cu@example.com');
    expect((await remove(cookie, 'XOA').expect(400)).body.code).toBe('validation_failed');
    // "XOÁ" gõ bằng dấu tổ hợp vẫn nhận (chuẩn hoá NFC); chưa xoá vì phiên quá 15 phút
    t.clock.advance(16 * 60_000);
    expect((await remove(cookie, 'XOÁ').expect(403)).body.code).toBe('reauth_required');
    expect(await t.db.select().from(users)).toHaveLength(1);
  });

  it('hook của module khác chạy trong cùng giao dịch; hook lỗi thì không xoá gì', async () => {
    const { cookie } = await signInGoogle(t, 'hook@example.com');
    const service = t.app.get(AccountService) as unknown as { hooks: unknown[] };
    const seen: string[] = [];
    service.hooks.push({
      onAccountDelete: async (tx: { execute: (q: unknown) => Promise<unknown> }, userId: string) => {
        await tx.execute(sql`select 1`);
        seen.push(userId);
      },
    });
    service.hooks.push({
      onAccountDelete: async () => {
        throw new Error('hook hỏng');
      },
    });
    await remove(cookie).expect(500);
    expect(seen).toHaveLength(1);
    expect(await t.db.select().from(users)).toHaveLength(1);
    service.hooks.pop();
    await remove(cookie).expect(204);
    service.hooks.length = 0;
  });
});

describe('SessionService.revokeAll (cho module khác)', () => {
  it('thu hồi mọi phiên, hoặc chỉ một loại máy khách', async () => {
    const web = await signInGoogle(t, 'all@example.com');
    const app = await signInGoogle(t, 'all@example.com', 'android');
    const service = t.app.get(SessionService);
    await service.revokeAll(web.userId, 'android');
    await t.http.get('/api/me').set('Authorization', `Bearer ${app.token}`).expect(401);
    await t.http.get('/api/me').set('Cookie', web.cookie).expect(200);
    await service.revokeAll(web.userId);
    await t.http.get('/api/me').set('Cookie', web.cookie).expect(401);
  });
});

describe('GET /api/me', () => {
  it('trả tài khoản hiện tại kèm cách đăng nhập', async () => {
    const { cookie, userId } = await signInGoogle(t, 'me@example.com');
    const res = await t.http.get('/api/me').set('Cookie', cookie).expect(200);
    expect(res.body).toEqual({
      id: userId,
      email: 'me@example.com',
      providers: ['google'],
      createdAt: expect.any(String),
      consentVersion: '2026-11',
    });
  });

  it('OptionalAuthGuard: có hay không có phiên đều qua', async () => {
    const { cookie } = await signInGoogle(t, 'opt@example.com');
    expect((await t.http.get('/api/optional/ping').expect(200)).body).toEqual({ signedIn: false });
    expect((await t.http.get('/api/optional/ping').set('Cookie', cookie).expect(200)).body).toEqual({ signedIn: true });
  });
});
