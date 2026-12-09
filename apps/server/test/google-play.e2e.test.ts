import { createHmac } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DAY } from '../src/common/clock.js';
import { auditLogs, entitlementGrants, storePurchases } from '../src/db/schema.js';
import { BillingMaintenanceService } from '../src/billing/billing-maintenance.service.js';
import { GooglePlayService } from '../src/billing/google-play.service.js';
import { ORIGIN, startApp, type TestApp } from './app.js';
import { FakeGooglePlay, player } from './billing-helpers.js';

const HMAC_KEY = 'purchase-hmac-test-key-0123456789abcdef';
const PRODUCT = 'no_ads';
const GOOGLE_ENV = {
  GOOGLE_PLAY_PACKAGE: 'vn.tomo.game',
  GOOGLE_PLAY_PRODUCT_ID: PRODUCT,
  GOOGLE_SERVICE_ACCOUNT_JSON: '{"type":"service_account"}',
  PURCHASE_ACCOUNT_HMAC_KEY: HMAC_KEY,
};

let t: TestApp;
let play: FakeGooglePlay;
beforeEach(async () => {
  play = new FakeGooglePlay();
  t = await startApp(GOOGLE_ENV, { googlePlay: play });
});
afterEach(async () => {
  await t.close();
});

const obf = (userId: string) => createHmac('sha256', HMAC_KEY).update(userId).digest('hex');
const bought = (extra: Record<string, unknown> = {}) => ({
  purchaseState: 0,
  acknowledgementState: 0,
  orderId: 'GPA.1234-5678',
  purchaseTimeMillis: String(Date.parse('2026-11-20T02:00:00Z')),
  regionCode: 'VN',
  ...extra,
});

function verify(token: string, auth?: { cookie?: string; token?: string }, productId = PRODUCT) {
  const req = t.http.post('/api/billing/google/verify').set('Origin', ORIGIN);
  if (auth?.cookie) req.set('Cookie', auth.cookie);
  if (auth?.token) req.set('Authorization', `Bearer ${auth.token}`);
  return req.send({ productId, purchaseToken: token });
}

describe('xác minh Google Play (Yêu cầu 4)', () => {
  it('đã đăng nhập: xác minh, cấp quyền, máy chủ acknowledge; purchaseAccountId là HMAC của users.id', async () => {
    const me = await player(t);
    const ent = await t.http.get('/api/me/entitlements').set('Cookie', me.cookie).expect(200);
    expect(ent.body).toMatchObject({ noAds: false, purchaseAccountId: obf(me.userId) });
    play.purchases.set('tok-1', bought({ obfuscatedExternalAccountId: obf(me.userId) }));
    expect((await verify('tok-1', me).expect(200)).body).toEqual({ status: 'granted', noAds: true });
    expect(play.acknowledged).toEqual(['tok-1']);
    const [sp] = await t.db.select().from(storePurchases);
    expect(sp).toMatchObject({ userId: me.userId, state: 'purchased', acknowledged: true, regionCode: 'VN' });
    // Gọi lại: không tạo nguồn quyền mới, không acknowledge lại
    await verify('tok-1', me).expect(200);
    expect(play.acknowledged).toHaveLength(1);
    expect(await t.db.select().from(entitlementGrants)).toHaveLength(1);
    expect((await t.http.get('/api/me/entitlements').set('Cookie', me.cookie)).body.sources).toEqual([
      { kind: 'google_play', grantedAt: expect.any(String) },
    ]);
  });

  it('chưa đăng nhập: lưu user_id = null; đăng nhập rồi claim → gộp vào tài khoản (Bearer của app)', async () => {
    play.purchases.set('tok-guest', bought());
    expect((await verify('tok-guest').expect(200)).body.status).toBe('granted');
    const [grant] = await t.db.select().from(entitlementGrants);
    expect(grant!.userId).toBeNull();
    const me = await player(t, 'app@example.com');
    const android = await t.http
      .post('/api/auth/google')
      .send({ idToken: 'fake:sub-app@example.com:app@example.com', client: 'android' })
      .expect(200);
    const res = await t.http
      .post('/api/billing/google/claim')
      .set('Authorization', `Bearer ${android.body.token}`)
      .send({
        purchases: [
          { productId: PRODUCT, purchaseToken: 'tok-guest' },
          { productId: PRODUCT, purchaseToken: 'gia' },
        ],
      })
      .expect(200);
    expect(res.body).toEqual({
      noAds: true,
      results: [
        { status: 'granted', noAds: true },
        { status: 'error', code: 'invalid_token' },
      ],
    });
    const [after] = await t.db.select().from(entitlementGrants);
    expect(after!.userId).toBe(me.userId);
  });

  it('giao dịch đã gắn tài khoản A, tài khoản B gửi lên → giữ ở A, báo email đã che (CC-15)', async () => {
    const a = await player(t, 'alice@gmail.com');
    const b = await player(t, 'bob@gmail.com');
    play.purchases.set('tok-a', bought());
    await verify('tok-a', a).expect(200);
    const res = await verify('tok-a', b).expect(200);
    expect(res.body).toEqual({ status: 'owned_by_other', noAds: true, maskedEmail: 'a***@gmail.com' });
    expect((await t.http.get('/api/me/entitlements').set('Cookie', b.cookie)).body.noAds).toBe(false);
  });

  it('pending → không cấp quyền; sau khi thanh toán xong thì cấp', async () => {
    const me = await player(t);
    play.purchases.set('tok-p', bought({ purchaseState: 2 }));
    expect((await verify('tok-p', me).expect(200)).body).toEqual({ status: 'pending', noAds: false });
    expect(await t.db.select().from(entitlementGrants)).toHaveLength(0);
    expect((await t.db.select().from(storePurchases))[0]!.state).toBe('pending');
    play.purchases.set('tok-p', bought());
    expect((await verify('tok-p', me).expect(200)).body.status).toBe('granted');
  });

  it('sai sản phẩm / token giả / đã huỷ / sai tài khoản: không cấp, không acknowledge, log chỉ 8 ký tự cuối', async () => {
    const me = await player(t);
    expect((await verify('tok-x', me, 'other').expect(400)).body.code).toBe('wrong_product');
    expect((await verify('token-gia-rat-dai-ABCDEFGH', me).expect(400)).body.code).toBe('invalid_token');
    play.purchases.set('tok-c', bought({ purchaseState: 1 }));
    expect((await verify('tok-c', me).expect(400)).body.code).toBe('not_purchased');
    expect(await t.db.select().from(entitlementGrants)).toHaveLength(0);
    expect(play.acknowledged).toHaveLength(0);
    const logs = t.logs.join('\n');
    expect(logs).toContain('…ABCDEFGH');
    expect(logs).not.toContain('token-gia-rat-dai');
  });

  it('mua bằng tài khoản khác (obfuscatedAccountId không khớp, kể cả tài khoản đã xoá): không gắn vào người gọi, máy vẫn bỏ quảng cáo (CC-15)', async () => {
    const b = await player(t, 'bob@gmail.com');
    play.purchases.set('tok-m', bought({ obfuscatedExternalAccountId: 'hmac-cua-tai-khoan-khac', purchaseState: 2 }));
    // Đang chờ thanh toán: không gắn vào người gọi trước
    await verify('tok-m', b).expect(200);
    expect((await t.db.select().from(storePurchases))[0]!.userId).toBeNull();
    play.purchases.set('tok-m', bought({ obfuscatedExternalAccountId: 'hmac-cua-tai-khoan-khac' }));
    expect((await verify('tok-m', b).expect(200)).body).toEqual({
      status: 'owned_by_other',
      noAds: true,
      maskedEmail: null,
    });
    const [grant] = await t.db.select().from(entitlementGrants);
    expect(grant!.userId).toBeNull();
    expect((await t.http.get('/api/me/entitlements').set('Cookie', b.cookie)).body.noAds).toBe(false);
    expect(t.logs.join('\n')).toContain('không gắn');
  });

  it('acknowledge lỗi: vẫn cấp quyền, lần verify sau thử lại', async () => {
    play.purchases.set('tok-ack', bought());
    play.ackFails = true;
    await verify('tok-ack').expect(200);
    expect((await t.db.select().from(storePurchases))[0]!.acknowledged).toBe(false);
    play.ackFails = false;
    await verify('tok-ack').expect(200);
    expect((await t.db.select().from(storePurchases))[0]!.acknowledged).toBe(true);
  });

  it('hai lần verify song song cùng token: một dòng giao dịch, một nguồn quyền', async () => {
    play.purchases.set('tok-race', bought());
    await Promise.all([verify('tok-race').expect(200), verify('tok-race').expect(200)]);
    expect(await t.db.select().from(storePurchases)).toHaveLength(1);
    expect(await t.db.select().from(entitlementGrants)).toHaveLength(1);
  });

  it('claim cần đăng nhập, tối đa 5 token mỗi lượt', async () => {
    await t.http.post('/api/billing/google/claim').send({ purchases: [] }).expect(401);
    const me = await player(t);
    const many = Array.from({ length: 6 }, (_, i) => ({ productId: PRODUCT, purchaseToken: `t${i}` }));
    await t.http
      .post('/api/billing/google/claim')
      .set('Cookie', me.cookie)
      .set('Origin', ORIGIN)
      .send({ purchases: many })
      .expect(400);
  });

  it('giới hạn 30 lần xác minh mỗi giờ mỗi tài khoản', async () => {
    const me = await player(t);
    for (let i = 0; i < 30; i++) await verify(`none-${i}`, me).expect(400);
    const res = await verify('none-x', me).expect(429);
    expect(res.body).toMatchObject({ code: 'rate_limited', retryAfterSeconds: expect.any(Number) });
    // Chưa đăng nhập: chỉ giới hạn theo IP
    await verify('none-guest').expect(400);
  });
});

describe('Voided Purchases (CC-14)', () => {
  it('thu hồi nguồn google_play, nguồn khác còn; mốc lần sau = lần trước − 1 giờ; nhiều trang', async () => {
    const me = await player(t);
    play.purchases.set('tok-v', bought());
    await verify('tok-v', me).expect(200);
    play.voided = [
      [{ purchaseToken: 'khong-co', voidedReason: 0 }],
      [{ purchaseToken: 'tok-v', voidedTimeMillis: String(Date.parse('2026-11-21T00:00:00Z')), voidedReason: 1 }],
    ];
    const service = t.app.get(GooglePlayService);
    expect(await service.syncVoided()).toBe(1);
    expect(play.voidedCalls.map((c) => c.page)).toEqual([undefined, '1']);
    expect(play.voidedCalls[0]!.start).toBe(t.clock.now().getTime() - 30 * DAY);
    const [sp] = await t.db.select().from(storePurchases);
    expect(sp).toMatchObject({ state: 'voided', voidedReason: 1 });
    const [grant] = await t.db.select().from(entitlementGrants);
    expect(grant).toMatchObject({ status: 'revoked', revokeReason: 'google_voided:1' });
    expect((await t.http.get('/api/me/entitlements').set('Cookie', me.cookie)).body.noAds).toBe(false);
    // Token đã bị huỷ gửi lại: không cấp lại
    expect((await verify('tok-v', me).expect(400)).body.code).toBe('not_purchased');
    play.voided = [[{ purchaseToken: 'tok-v' }]];
    t.clock.advance(DAY);
    expect(await service.syncVoided()).toBe(0);
    expect(play.voidedCalls.at(-1)!.start).toBe(t.clock.now().getTime() - DAY - 60 * 60 * 1000);
    const audits = await t.db.select().from(auditLogs).where(eq(auditLogs.action, 'google.voided_sync'));
    expect(audits).toHaveLength(2);
    await t.app.get(BillingMaintenanceService).voided();
  });

  it('thu hồi lúc chưa có thời điểm, không lý do', async () => {
    play.purchases.set('tok-n', bought());
    await verify('tok-n').expect(200);
    play.voided = [[{ purchaseToken: 'tok-n' }, { purchaseToken: null }]];
    expect(await t.app.get(GooglePlayService).syncVoided()).toBe(1);
    expect((await t.db.select().from(entitlementGrants))[0]!.revokeReason).toBe('google_voided:unknown');
  });
});

describe('Google Play tắt', () => {
  it('thiếu cấu hình → 503 google_play_unavailable; lệnh định kỳ bỏ qua', async () => {
    await t.close();
    t = await startApp();
    const res = await t.http.post('/api/billing/google/verify').send({ productId: PRODUCT, purchaseToken: 'x' });
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('google_play_unavailable');
    await t.app.get(BillingMaintenanceService).voided();
    await expect(t.app.get(GooglePlayService).syncVoided()).rejects.toMatchObject({ code: 'google_play_unavailable' });
  });
});
