import { readFileSync } from 'node:fs';
import { eq } from 'drizzle-orm';
import pg from 'pg';
import { afterEach, describe, expect, it } from 'vitest';
import { MIGRATIONS_DIR } from '../src/db/db.js';
import { authIdentities, users } from '../src/db/schema.js';
import { appleTestKey, appleToken, APPLE_BUNDLE_ID, type AppleTestKey } from './apple-helpers.js';
import { CONSENT, ORIGIN, signInGoogle, startApp, type TestApp } from './app.js';
import { testDbUrl } from './db-url.js';

const key = appleTestKey('apple-k1');
const SUB = '001234.abcdef0123456789.0123';
const RELAY = 'abc123@privaterelay.appleid.com';

let t: TestApp | undefined;
afterEach(async () => {
  await t?.close();
  t = undefined;
});

async function start(extra: Record<string, string> = { APPLE_CLIENT_IDS: APPLE_BUNDLE_ID }): Promise<TestApp> {
  t = await startApp(extra, { appleKeys: async () => [key.jwk] });
  return t;
}

const apple = (app: TestApp, identityToken: string, extra: Record<string, unknown> = {}) =>
  app.http
    .post('/api/auth/apple')
    .set('Origin', ORIGIN)
    .send({ identityToken, client: 'android', consent: CONSENT, ...extra });

const tokenFor = (signer: AppleTestKey = key, claims: Record<string, unknown> = {}) => appleToken(signer, claims);

describe('đăng nhập với Apple', () => {
  it('tạo tài khoản: app nhận token Bearer; chỉ lưu sub + email (email ẩn của Apple), không lưu token', async () => {
    const app = await start();
    const identityToken = tokenFor();
    const res = await apple(app, identityToken).expect(200);
    expect(res.body).toMatchObject({ isNewUser: true, user: { email: RELAY, providers: ['apple'] } });
    expect(res.headers['set-cookie']).toBeUndefined();
    const me = await app.http.get('/api/me').set('Authorization', `Bearer ${res.body.token}`).expect(200);
    expect(me.body).toMatchObject({ email: RELAY, providers: ['apple'] });
    const rows = await app.db.select().from(authIdentities);
    expect(rows).toEqual([expect.objectContaining({ provider: 'apple', subject: SUB })]);
    const [user] = await app.db.select().from(users);
    expect(JSON.stringify({ rows, user })).not.toContain(identityToken.split('.')[2]);
  });

  it('lần sau cùng sub: isNewUser false; web nhận cookie', async () => {
    const app = await start();
    await apple(app, tokenFor()).expect(200);
    const res = await apple(app, tokenFor(), { client: 'web' }).expect(200);
    expect(res.body.isNewUser).toBe(false);
    expect(res.body.token).toBeUndefined();
    expect(String(res.headers['set-cookie'])).toMatch(/^tomo_sid=/);
    expect(await app.db.select().from(authIdentities)).toHaveLength(1);
  });

  it('cùng email với tài khoản Google thì gắn vào tài khoản đó (CC-10)', async () => {
    const app = await start();
    const google = await signInGoogle(app, 'mai@example.com');
    const res = await apple(app, tokenFor(key, { email: 'Mai@Example.com' })).expect(200);
    expect(res.body.user).toMatchObject({ id: google.userId, providers: ['apple', 'google'] });
    expect(await app.db.select().from(users)).toHaveLength(1);
  });

  it('token sai (khoá khác, aud khác, iss khác, rác) → 401 invalid_apple_token, không tạo tài khoản', async () => {
    const app = await start();
    const tokens = [
      tokenFor(appleTestKey('apple-k1')),
      tokenFor(key, { aud: 'com.other.app' }),
      tokenFor(key, { iss: 'https://accounts.google.com' }),
      tokenFor(key, { email_verified: 'false' }),
      'abc.def.ghi',
    ];
    for (const identityToken of tokens) {
      const res = await apple(app, identityToken).expect(401);
      expect(res.body.code).toBe('invalid_apple_token');
    }
    expect(await app.db.select().from(users)).toHaveLength(0);
  });

  it('token hết hạn → 401 (lệch đồng hồ quá 60 giây)', async () => {
    const app = await start();
    const identityToken = tokenFor();
    app.clock.advance(10 * 60_000 + 61_000);
    const res = await apple(app, identityToken).expect(401);
    expect(res.body.code).toBe('invalid_apple_token');
  });

  it('thân sai → 400; quản trị không đăng nhập bằng Apple; tài khoản mới thiếu đồng ý → 409', async () => {
    const app = await start();
    const bad = await app.http.post('/api/auth/apple').send({ client: 'admin' }).expect(400);
    expect(bad.body).toMatchObject({ code: 'validation_failed', fields: ['identityToken', 'client'] });
    const res = await apple(app, tokenFor(), { consent: undefined }).expect(409);
    expect(res.body.code).toBe('consent_required');
    expect(await app.db.select().from(users)).toHaveLength(0);
  });

  it('chưa cấu hình APPLE_CLIENT_IDS → 503 apple_login_unavailable', async () => {
    const app = await start({});
    const res = await apple(app, tokenFor()).expect(503);
    expect(res.body.code).toBe('apple_login_unavailable');
  });

  it('log không lộ identity token, email hay sub', async () => {
    const app = await start();
    const good = tokenFor(key, { email: 'lan@example.com' });
    await apple(app, good).expect(200);
    const expired = tokenFor(key, { exp: 1 });
    await apple(app, expired).expect(401);
    await app.close();
    t = undefined;
    const off = await start({});
    await apple(off, good).expect(503);
    const logs = [...app.logs, ...off.logs].join('\n');
    expect(logs).toContain('/api/auth/apple');
    for (const secret of [good, expired, ...good.split('.'), 'lan@example.com', SUB]) {
      expect(logs).not.toContain(secret);
    }
  });
});

describe('migration 0002_apple_sign_in', () => {
  async function withClient<T>(run: (client: pg.Client) => Promise<T>): Promise<T> {
    const client = new pg.Client({ connectionString: testDbUrl() });
    await client.connect();
    try {
      return await run(client);
    } finally {
      await client.end();
    }
  }

  const checkDef = (client: pg.Client) =>
    client
      .query<{ def: string }>(
        `select pg_get_constraintdef(oid) as def from pg_constraint where conname = 'auth_identities_provider_check'`,
      )
      .then((r) => r.rows[0]!.def);

  it("lên: provider nhận 'apple', vẫn từ chối giá trị lạ; xuống: bỏ dòng Apple, check về google / email", async () => {
    const app = await start();
    const [user] = await app.db.insert(users).values({ email: 'x@example.com' }).returning();
    await app.db.insert(authIdentities).values({ userId: user!.id, provider: 'apple', subject: 's' });
    await app.db.insert(authIdentities).values({ userId: user!.id, provider: 'google', subject: 'g' });
    await expect(
      app.db.insert(authIdentities).values({ userId: user!.id, provider: 'facebook', subject: 's' }),
    ).rejects.toThrow();
    const down = readFileSync(`${MIGRATIONS_DIR}/down/0002_apple_sign_in.sql`, 'utf8');
    await withClient(async (client) => {
      expect(await checkDef(client)).toContain("'apple'");
      await client.query('begin');
      try {
        for (const statement of down.split('--> statement-breakpoint')) await client.query(statement);
        expect(await checkDef(client)).not.toContain("'apple'");
        const left = await client.query(`select provider from auth_identities`);
        expect(left.rows).toEqual([{ provider: 'google' }]);
      } finally {
        await client.query('rollback');
      }
      expect(await checkDef(client)).toContain("'apple'");
    });
    expect(await app.db.select().from(authIdentities).where(eq(authIdentities.provider, 'apple'))).toHaveLength(1);
  });
});
