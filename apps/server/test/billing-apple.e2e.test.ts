import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { eq } from 'drizzle-orm';
import pg from 'pg';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MIGRATIONS_DIR } from '../src/db/db.js';
import { auditLogs, entitlementGrants, storePurchases, webhookEvents } from '../src/db/schema.js';
import { appAccountTokenOf } from '../src/billing/entitlement.service.js';
import { AdminBillingService } from '../src/billing/admin-billing.service.js';
import { ORIGIN, startApp, type TestApp } from './app.js';
import { AppleSigner } from './apple-signing.js';
import { FakeAppStore, FakeGooglePlay, player } from './billing-helpers.js';
import { testDbUrl } from './db-url.js';

const HMAC_KEY = 'purchase-hmac-test-key-0123456789abcdef';
const APPLE_ENV = {
  APP_STORE_BUNDLE_ID: 'com.trungthong.tomo',
  APP_STORE_PRODUCT_ID: 'no_ads',
  APP_STORE_APP_ID: '1234567890',
  PURCHASE_ACCOUNT_HMAC_KEY: HMAC_KEY,
};

let t: TestApp;
let apple: FakeAppStore;
beforeEach(async () => {
  apple = new FakeAppStore();
  t = await startApp(APPLE_ENV, { appStore: apple });
});
afterEach(async () => {
  await t.close();
});

/** `appAccountToken` app truyền vào StoreKit cho tài khoản này (F-1). */
const accountToken = (userId: string) => appAccountTokenOf(createHmac('sha256', HMAC_KEY).update(userId).digest('hex'));

function verify(signedTransaction: string, auth?: { cookie?: string; token?: string }) {
  const req = t.http.post('/api/billing/apple/verify').set('Origin', ORIGIN);
  if (auth?.cookie) req.set('Cookie', auth.cookie);
  if (auth?.token) req.set('Authorization', `Bearer ${auth.token}`);
  return req.send({ signedTransaction });
}

const notify = (signedPayload: string) => t.http.post('/api/billing/apple/notifications').send({ signedPayload });
const noAds = async (cookie: string) =>
  (await t.http.get('/api/me/entitlements').set('Cookie', cookie).expect(200)).body.noAds as boolean;

describe('xác minh App Store (phase-2 §9.4, P2-Q36)', () => {
  it('đã đăng nhập: appAccountToken khớp → cấp nguồn app_store; gọi lại không cấp thêm (chống trùng)', async () => {
    const me = await player(t);
    const ent = await t.http.get('/api/me/entitlements').set('Cookie', me.cookie).expect(200);
    expect(ent.body).toMatchObject({ noAds: false, appAccountToken: accountToken(me.userId), purchaseAccountId: null });
    const tx = apple.transactionPayload({ appAccountToken: accountToken(me.userId).toUpperCase() });
    const signed = apple.signTransaction(tx);
    expect((await verify(signed, me).expect(200)).body).toEqual({ status: 'granted', noAds: true });
    const [sp] = await t.db.select().from(storePurchases);
    expect(sp).toMatchObject({
      store: 'app_store',
      purchaseToken: tx.originalTransactionId,
      orderIdStore: tx.transactionId,
      obfuscatedAccountId: accountToken(me.userId),
      userId: me.userId,
      state: 'purchased',
      acknowledged: true,
      regionCode: 'VNM',
      environment: 'Production',
    });
    // Gửi lại cùng giao dịch (app bị tắt trước finish, khôi phục giao dịch): một dòng, một nguồn quyền
    await verify(signed, me).expect(200);
    await verify(apple.signTransaction({ ...tx, signedDate: tx.signedDate! + 1000 }), me).expect(200);
    expect(await t.db.select().from(storePurchases)).toHaveLength(1);
    expect(await t.db.select().from(entitlementGrants)).toHaveLength(1);
    expect((await t.http.get('/api/me/entitlements').set('Cookie', me.cookie)).body.sources).toEqual([
      { kind: 'app_store', grantedAt: expect.any(String) },
    ]);
  });

  it('chưa đăng nhập: lưu user_id = null; đăng nhập rồi xác minh lại (Bearer của app) → gắn tài khoản', async () => {
    const tx = apple.transactionPayload();
    expect((await verify(apple.signTransaction(tx)).expect(200)).body.status).toBe('granted');
    expect((await t.db.select().from(entitlementGrants))[0]!.userId).toBeNull();
    const me = await player(t, 'ios@example.com');
    const app = await t.http
      .post('/api/auth/google')
      .send({ idToken: 'fake:sub-ios@example.com:ios@example.com', client: 'android' })
      .expect(200);
    expect((await verify(apple.signTransaction(tx), { token: app.body.token }).expect(200)).body.status).toBe(
      'granted',
    );
    expect((await t.db.select().from(entitlementGrants))[0]!.userId).toBe(me.userId);
    expect(await noAds(me.cookie)).toBe(true);
  });

  it('giao dịch đã gắn A, B gửi lên → giữ ở A, báo email đã che', async () => {
    const a = await player(t, 'alice@gmail.com');
    const b = await player(t, 'bob@gmail.com');
    const signed = apple.signTransaction(apple.transactionPayload());
    await verify(signed, a).expect(200);
    expect((await verify(signed, b).expect(200)).body).toEqual({
      status: 'owned_by_other',
      noAds: true,
      maskedEmail: 'a***@gmail.com',
    });
    expect(await noAds(b.cookie)).toBe(false);
  });

  it('appAccountToken của tài khoản khác / chia sẻ trong gia đình: không gắn vào người gọi, máy vẫn bỏ quảng cáo', async () => {
    const b = await player(t, 'bob@gmail.com');
    const other = apple.transactionPayload({ appAccountToken: '11111111-2222-8333-8444-555555555555' });
    expect((await verify(apple.signTransaction(other), b).expect(200)).body).toEqual({
      status: 'owned_by_other',
      noAds: true,
      maskedEmail: null,
    });
    const family = apple.transactionPayload({
      appAccountToken: accountToken(b.userId),
      inAppOwnershipType: 'FAMILY_SHARED',
    });
    expect((await verify(apple.signTransaction(family), b).expect(200)).body.status).toBe('owned_by_other');
    expect((await t.db.select().from(entitlementGrants)).map((g) => g.userId)).toEqual([null, null]);
    expect(await noAds(b.cookie)).toBe(false);
    expect(t.logs.join('\n')).toContain('không gắn');
  });

  it('sai sản phẩm / sai mã app / sai môi trường / chữ ký giả / đã hoàn: không cấp; log không lộ chuỗi ký', async () => {
    const me = await player(t);
    const wrongProduct = apple.signTransaction(apple.transactionPayload({ productId: 'coins' }));
    expect((await verify(wrongProduct, me).expect(400)).body.code).toBe('wrong_product');
    const wrongApp = apple.signTransaction(apple.transactionPayload({ bundleId: 'com.other.app' }));
    // Lý do chỉ nằm trong log, không trả cho máy gọi
    const wrongAppBody = (await verify(wrongApp, me).expect(400)).body;
    expect(wrongAppBody).toEqual({ code: 'invalid_transaction', message: expect.any(String) });
    expect(t.logs.join('\n')).toContain('INVALID_APP_IDENTIFIER');
    const xcode = apple.signTransaction(apple.transactionPayload({ environment: 'Xcode' }));
    expect((await verify(xcode, me).expect(400)).body.code).toBe('invalid_transaction');
    expect(t.logs.join('\n')).toContain('INVALID_ENVIRONMENT');
    const forged = new AppleSigner().sign(apple.transactionPayload());
    expect((await verify(forged, me).expect(400)).body.code).toBe('invalid_transaction');
    const refunded = apple.transactionPayload({
      revocationDate: Date.parse('2026-11-21T00:00:00Z'),
      revocationReason: 0,
    });
    expect((await verify(apple.signTransaction(refunded), me).expect(400)).body.code).toBe('not_purchased');
    expect(await t.db.select().from(entitlementGrants)).toHaveLength(0);
    // Giao dịch đã hoàn được ghi lại: gửi bản chưa hoàn của cùng giao dịch cũng không cấp
    const plain = { ...refunded, revocationDate: undefined, revocationReason: undefined };
    expect((await verify(apple.signTransaction(plain), me).expect(400)).body.code).toBe('not_purchased');
    const logs = t.logs.join('\n');
    for (const signed of [wrongProduct, wrongApp, xcode, forged]) {
      expect(logs).not.toContain(signed.split('.')[1]!.slice(0, 40));
      expect(logs).not.toContain(signed.split('.')[2]!);
    }
    expect(logs).toContain(`…${refunded.originalTransactionId!.slice(-8)}`);
  });

  it('môi trường Sandbox được nhận (đề xuất: Apple duyệt app bằng sandbox), ghi environment', async () => {
    await verify(apple.signTransaction(apple.transactionPayload({ environment: 'Sandbox' }))).expect(200);
    expect((await t.db.select().from(storePurchases))[0]!.environment).toBe('Sandbox');
  });

  it('hai lần xác minh song song cùng giao dịch: một dòng, một nguồn quyền', async () => {
    const signed = apple.signTransaction(apple.transactionPayload());
    await Promise.all([verify(signed).expect(200), verify(signed).expect(200)]);
    expect(await t.db.select().from(storePurchases)).toHaveLength(1);
    expect(await t.db.select().from(entitlementGrants)).toHaveLength(1);
  });

  it('thân sai → 400; quá dài → 400; giới hạn 30 lần mỗi giờ mỗi tài khoản', async () => {
    await t.http.post('/api/billing/apple/verify').send({}).expect(400);
    await verify('x'.repeat(15_001)).expect(400);
    const me = await player(t);
    for (let i = 0; i < 30; i++) await verify(`sai-${i}`, me).expect(400);
    expect((await verify('sai-x', me).expect(429)).body.code).toBe('rate_limited');
  });

  it('Google Play và App Store cùng một mã: hai dòng riêng (khoá theo cửa hàng)', async () => {
    await t.close();
    const play = new FakeGooglePlay();
    t = await startApp(
      {
        ...APPLE_ENV,
        GOOGLE_PLAY_PACKAGE: 'com.trungthong.tomo',
        GOOGLE_PLAY_PRODUCT_ID: 'no_ads',
        GOOGLE_SERVICE_ACCOUNT_JSON: '{"type":"service_account"}',
      },
      { appStore: apple, googlePlay: play },
    );
    const tx = apple.transactionPayload();
    play.purchases.set(tx.originalTransactionId!, {
      purchaseState: 0,
      acknowledgementState: 1,
      purchaseTimeMillis: String(Date.parse('2026-11-20T02:00:00Z')),
    });
    await verify(apple.signTransaction(tx)).expect(200);
    await t.http
      .post('/api/billing/google/verify')
      .send({ productId: 'no_ads', purchaseToken: tx.originalTransactionId })
      .expect(200);
    expect((await t.db.select().from(storePurchases)).map((r) => r.store).sort()).toEqual(['app_store', 'google_play']);
    // Doanh thu Google Play không đếm giao dịch App Store
    const rows = await t.app.get(AdminBillingService).revenue({ from: '2026-11-01', to: '2026-11-30', group: 'month' });
    expect(rows.reduce((n, r) => n + r.googlePurchases, 0)).toBe(1);
  });
});

describe('thông báo máy chủ V2 (REFUND / REVOKE)', () => {
  it('REFUND: thu hồi nguồn app_store, nguồn khác còn; gửi lại không ghi hai lần; giao dịch không cấp lại', async () => {
    const me = await player(t);
    const tx = apple.transactionPayload({ appAccountToken: accountToken(me.userId) });
    await verify(apple.signTransaction(tx), me).expect(200);
    // Nguồn khác của cùng tài khoản (vd. quản trị cấp tay) không bị đụng
    const admin = await t.db
      .insert(entitlementGrants)
      .values({ userId: me.userId, source: 'admin', grantedAt: t.clock.now() })
      .returning();
    const refunded = { ...tx, revocationDate: Date.parse('2026-11-21T00:00:00Z'), revocationReason: 1 };
    const payload = apple.signNotification('REFUND', refunded, { uuid: 'aaaaaaaa-0000-4000-8000-000000000001' });
    expect((await notify(payload).expect(200)).body).toEqual({ received: true });
    const [sp] = await t.db.select().from(storePurchases);
    expect(sp).toMatchObject({ state: 'voided', voidedReason: 1 });
    expect(sp!.voidedAt?.toISOString()).toBe('2026-11-21T00:00:00.000Z');
    const grants = await t.db.select().from(entitlementGrants);
    expect(grants.find((g) => g.source === 'app_store')).toMatchObject({
      status: 'revoked',
      revokeReason: 'apple_refund:1',
    });
    expect(grants.find((g) => g.id === admin[0]!.id)!.status).toBe('active');
    expect(await noAds(me.cookie)).toBe(true);
    // Apple gửi lại cùng thông báo: không thu hồi lần hai
    await notify(payload).expect(200);
    const revokes = await t.db.select().from(auditLogs).where(eq(auditLogs.action, 'entitlement.revoke'));
    expect(revokes).toHaveLength(1);
    expect(revokes[0]!.actor).toBe('system:apple');
    const events = await t.db.select().from(webhookEvents);
    expect(events.map((e) => [e.provider, e.result, e.externalId])).toEqual([
      ['app_store', 'revoked', 'aaaaaaaa-0000-4000-8000-000000000001'],
      ['app_store', 'voided', 'aaaaaaaa-0000-4000-8000-000000000001'],
    ]);
    // App gửi lại giao dịch đã hoàn: không cấp lại
    expect((await verify(apple.signTransaction(tx), me).expect(400)).body.code).toBe('not_purchased');
    const logs = t.logs.join('\n');
    expect(logs).not.toContain(payload.split('.')[2]!);
    expect(logs).not.toContain(payload.split('.')[1]!.slice(0, 40));
  });

  it('REFUND chạy song song với lần xác minh đầu: cuối cùng giao dịch voided, không còn quyền', async () => {
    const tx = apple.transactionPayload();
    const refunded = { ...tx, revocationDate: Date.parse('2026-11-21T00:00:00Z') };
    await Promise.allSettled([
      verify(apple.signTransaction(tx)),
      notify(apple.signNotification('REFUND', refunded)),
      notify(apple.signNotification('REFUND', refunded)),
    ]);
    expect((await t.db.select().from(storePurchases)).map((r) => r.state)).toEqual(['voided']);
    expect((await t.db.select().from(entitlementGrants)).filter((g) => g.status === 'active')).toHaveLength(0);
  });

  it('giới hạn 60 thông báo mỗi phút mỗi IP', async () => {
    for (let i = 0; i < 60; i++) await notify(`x${i}`).expect(400);
    await notify('x').expect(429);
  });

  it('REVOKE tới trước khi app xác minh: ghi dòng voided, lần xác minh sau không cấp', async () => {
    const tx = apple.transactionPayload({ revocationDate: Date.parse('2026-11-21T00:00:00Z') });
    await notify(apple.signNotification('REVOKE', tx)).expect(200);
    const [sp] = await t.db.select().from(storePurchases);
    expect(sp).toMatchObject({ state: 'voided', userId: null, voidedReason: null });
    const plain = { ...tx, revocationDate: undefined };
    expect((await verify(apple.signTransaction(plain)).expect(400)).body.code).toBe('not_purchased');
    expect(await t.db.select().from(entitlementGrants)).toHaveLength(0);
  });

  it('loại khác (TEST, REFUND_DECLINED, ONE_TIME_CHARGE) chỉ ghi nhật ký; REFUND thiếu giao dịch bị bỏ qua', async () => {
    const tx = apple.transactionPayload();
    await verify(apple.signTransaction(tx)).expect(200);
    await notify(apple.signNotification('TEST', null)).expect(200);
    await notify(apple.signNotification('REFUND_DECLINED', tx)).expect(200);
    await notify(apple.signNotification('ONE_TIME_CHARGE', apple.transactionPayload())).expect(200);
    await notify(apple.signNotification('REFUND', null)).expect(200);
    expect((await t.db.select().from(webhookEvents)).map((e) => e.result)).toEqual([
      'ignored',
      'ignored',
      'ignored',
      'ignored',
    ]);
    expect(await t.db.select().from(storePurchases)).toHaveLength(1);
    expect((await t.db.select().from(entitlementGrants))[0]!.status).toBe('active');
  });

  it('chữ ký giả / sai mã app → 400, ghi webhook_events auth_ok = false; thân sai → 400', async () => {
    const tx = apple.transactionPayload();
    await verify(apple.signTransaction(tx)).expect(200);
    const forged = new AppleSigner().sign({ notificationType: 'REFUND', data: {} });
    expect((await notify(forged).expect(400)).body.code).toBe('invalid_notification');
    await notify(apple.signNotification('REFUND', tx, { bundleId: 'com.other' })).expect(400);
    await t.http.post('/api/billing/apple/notifications').send({ payload: 'x' }).expect(400);
    expect((await t.db.select().from(webhookEvents)).map((e) => [e.authOk, e.result, e.httpStatus])).toEqual([
      [false, 'invalid', 400],
      [false, 'invalid', 400],
    ]);
    expect((await t.db.select().from(entitlementGrants))[0]!.status).toBe('active');
  });

  it('thân lớn hơn 16 KB (tới 64 KB) vẫn được đọc', async () => {
    const res = await notify('a'.repeat(40_000));
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('invalid_notification');
  });
});

describe('App Store tắt', () => {
  it('thiếu cấu hình → verify 503 app_store_unavailable, thông báo 404; entitlements không có appAccountToken', async () => {
    await t.close();
    t = await startApp();
    const res = await t.http.post('/api/billing/apple/verify').send({ signedTransaction: 'x' });
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('app_store_unavailable');
    await notify('x').expect(404);
    const me = await player(t);
    expect((await t.http.get('/api/me/entitlements').set('Cookie', me.cookie)).body.appAccountToken).toBeNull();
  });
});

describe('migration 0003_app_store', () => {
  it('check store / source; xuống: down/0003_app_store.sql (chạy trong giao dịch rồi hoàn tác)', async () => {
    const client = new pg.Client({ connectionString: testDbUrl() });
    await client.connect();
    try {
      await expect(
        client.query(
          `insert into store_purchases (store, purchase_token, product_id, state, created_at)
           values ('steam', 'x', 'no_ads', 'purchased', now())`,
        ),
      ).rejects.toThrow(/store_purchases_store_check/);
      const down = readFileSync(`${MIGRATIONS_DIR}/down/0003_app_store.sql`, 'utf8');
      await client.query('begin');
      try {
        for (const statement of down.split('--> statement-breakpoint')) await client.query(statement);
        const cols = await client.query(
          `select 1 from information_schema.columns where table_name = 'store_purchases' and column_name = 'environment'`,
        );
        expect(cols.rowCount).toBe(0);
      } finally {
        await client.query('rollback');
      }
    } finally {
      await client.end();
    }
  });
});
