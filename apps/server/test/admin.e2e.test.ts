import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runCli, type CliIo } from '../src/cli/commands.js';
import { auditLogs, sessions, users } from '../src/db/schema.js';
import { CONSENT, ORIGIN, signInGoogle, startApp, type TestApp } from './app.js';
import { testDbUrl } from './db-url.js';

let t: TestApp;
beforeEach(async () => {
  t = await startApp();
});
afterEach(async () => {
  await t.close();
});

function cli(args: string[], env: Record<string, string> = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const io: CliIo = {
    env: { DATABASE_URL: testDbUrl(), ADMIN_EMAILS: 'boss@example.com', ...env },
    out: (line) => out.push(line),
    err: (line) => err.push(line),
    now: () => t.clock.now(),
  };
  return runCli(args, io).then((code) => ({ code, out: out.join('\n'), err: err.join('\n') }));
}

const adminLogin = (email: string) =>
  t.http.post('/api/auth/google').send({ idToken: `fake:g-${email}:${email}`, client: 'admin', consent: CONSENT });

describe('CLI quản trị', () => {
  it('admin:grant cần tài khoản đã đăng nhập; in email đã che; ghi audit system:cli', async () => {
    const missing = await cli(['admin:grant', 'boss@example.com']);
    expect(missing).toMatchObject({ code: 1, err: expect.stringContaining('đăng nhập ít nhất một lần') });
    await signInGoogle(t, 'boss@example.com');
    const ok = await cli(['admin:grant', 'Boss@Example.com']);
    expect(ok.code).toBe(0);
    expect(ok.out).toContain('b***@example.com');
    expect(ok.out).not.toContain('boss@example.com');
    const [audit] = await t.db.select().from(auditLogs);
    expect(audit).toMatchObject({ actor: 'system:cli', action: 'admin.role.grant', before: { role: 'user' } });
    const list = await cli(['admin:list']);
    expect(list.out).toBe('b***@example.com');
  });

  it('cảnh báo khi email chưa có trong ADMIN_EMAILS', async () => {
    await signInGoogle(t, 'other@example.com');
    expect((await cli(['admin:grant', 'other@example.com'])).out).toContain('chưa có trong ADMIN_EMAILS');
    expect((await cli(['admin:list'])).out).toBe('o***@example.com  (chưa có trong ADMIN_EMAILS)');
    expect((await cli(['admin:list'], { ADMIN_EMAILS: '' })).code).toBe(0);
  });

  it('danh sách trống, lệnh sai / thiếu biến thì in cách dùng', async () => {
    expect((await cli(['admin:list'])).out).toBe('Chưa có quản trị viên nào.');
    expect((await cli([])).code).toBe(2);
    expect((await cli(['admin:grant'])).err).toContain('Lệnh:');
    expect((await cli(['admin:list'], { DATABASE_URL: '' })).err).toContain('DATABASE_URL');
    expect((await cli(['migrate'], { DATABASE_URL: '' })).err).toContain('DATABASE_URL_MIGRATE');
  });

  it('migrate và audit:prune chạy bằng người dùng chủ sở hữu; prune chỉ xoá nhật ký quá 2 năm', async () => {
    expect((await cli(['migrate'], { DATABASE_URL_MIGRATE: testDbUrl() })).code).toBe(0);
    await t.db.insert(auditLogs).values([
      { actor: 'system:cli', action: 'x', targetType: 'user', targetId: 'old', createdAt: new Date('2024-01-01') },
      { actor: 'system:cli', action: 'x', targetType: 'user', targetId: 'new', createdAt: new Date('2026-01-01') },
    ]);
    const res = await cli(['audit:prune'], { DATABASE_URL_MIGRATE: testDbUrl() });
    expect(res.out).toContain('Đã xoá 1 dòng');
    expect((await t.db.select().from(auditLogs)).map((row) => row.targetId)).toEqual(['new']);
  });
});

describe('đăng nhập quản trị và AdminGuard', () => {
  it('người thường → 403 not_admin, không tạo phiên', async () => {
    await signInGoogle(t, 'boss@example.com');
    const before = (await t.db.select().from(sessions)).length;
    expect((await adminLogin('boss@example.com').expect(403)).body.code).toBe('not_admin');
    expect((await adminLogin('nobody@example.com').expect(403)).body.code).toBe('not_admin');
    expect(await t.db.select().from(sessions)).toHaveLength(before);
  });

  it('admin + ADMIN_EMAILS: cookie tomo_admin_sid 12 giờ không trượt; bỏ email khỏi ADMIN_EMAILS → 403 ngay', async () => {
    await signInGoogle(t, 'boss@example.com');
    await cli(['admin:grant', 'boss@example.com']);
    const res = await adminLogin('boss@example.com').expect(200);
    const cookie = String(res.headers['set-cookie']).split(';')[0]!;
    expect(cookie).toMatch(/^tomo_admin_sid=/);
    expect(String(res.headers['set-cookie'])).toMatch(/Max-Age=43200/);
    expect((await t.http.get('/api/admin/ping').set('Cookie', cookie).expect(200)).body).toEqual({
      ok: true,
      role: 'admin',
    });
    // Cookie quản trị không dùng cho route người chơi, cookie người chơi không dùng cho quản trị
    await t.http.get('/api/me').set('Cookie', cookie).expect(401);
    await t.http.post('/api/admin/ping').set('Cookie', cookie).expect(403);
    await t.http.post('/api/admin/ping').set('Cookie', cookie).set('Origin', ORIGIN).expect(201);
    t.clock.advance(11 * 3600_000);
    await t.http.get('/api/admin/ping').set('Cookie', cookie).expect(200);
    t.clock.advance(3600_000);
    await t.http.get('/api/admin/ping').set('Cookie', cookie).expect(401);

    const again = String((await adminLogin('boss@example.com').expect(200)).headers['set-cookie']).split(';')[0]!;
    (t.env.ADMIN_EMAILS as string[]).length = 0;
    expect((await t.http.get('/api/admin/ping').set('Cookie', again).expect(403)).body.code).toBe('not_admin');
  });

  it('người chơi không có cookie quản trị → 401; admin:revoke thu hồi phiên quản trị', async () => {
    const player = await signInGoogle(t, 'boss@example.com');
    await t.http.get('/api/admin/ping').set('Cookie', player.cookie).expect(401);
    await cli(['admin:grant', 'boss@example.com']);
    const cookie = String((await adminLogin('boss@example.com').expect(200)).headers['set-cookie']).split(';')[0]!;
    const revoked = await cli(['admin:revoke', 'boss@example.com']);
    expect(revoked.out).toContain('Đã bỏ');
    await t.http.get('/api/admin/ping').set('Cookie', cookie).expect(401);
    await t.http.get('/api/me').set('Cookie', player.cookie).expect(200);
    const actions = (await t.db.select().from(auditLogs)).map((row) => row.action);
    expect(actions).toEqual(['admin.role.grant', 'admin.role.revoke']);
    expect((await t.db.select().from(users))[0]!.role).toBe('user');
  });
});

describe('quyền CSDL', () => {
  it('tomo_app chỉ INSERT / SELECT audit_logs: UPDATE và DELETE bị từ chối', async () => {
    await t.db.insert(auditLogs).values({ actor: 'system:cli', action: 'x', targetType: 'user', targetId: '1' });
    const asApp = (statement: string) =>
      t.db.transaction(async (tx) => {
        await tx.execute(sql`set local role tomo_app`);
        await tx.execute(sql.raw(statement));
      });
    await expect(asApp("update audit_logs set reason = 'sửa'")).rejects.toThrow();
    await expect(asApp('delete from audit_logs')).rejects.toThrow();
    await expect(
      asApp("insert into audit_logs (actor, action, target_type, target_id) values ('a', 'b', 'c', 'd')"),
    ).resolves.toBeUndefined();
    await expect(asApp('update users set role = role')).resolves.toBeUndefined();
  });
});
