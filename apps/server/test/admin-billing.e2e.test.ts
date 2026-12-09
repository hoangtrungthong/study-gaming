import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { auditLogs, bankTransactions, entitlementGrants, orders, storePurchases } from '../src/db/schema.js';
import { ORIGIN, signInGoogle, startApp, type TestApp } from './app.js';
import { adminCookie, createOrder, fakeSepay, player } from './billing-helpers.js';

let t: TestApp;
let admin: { cookie: string; userId: string };
beforeEach(async () => {
  t = await startApp({ GOOGLE_PLAY_PRICE: '79000' });
  admin = await adminCookie(t);
});
afterEach(async () => {
  await t.close();
});

const get = (path: string) => t.http.get(`/api/admin${path}`).set('Cookie', admin.cookie);
const post = (path: string, body: object) =>
  t.http.post(`/api/admin${path}`).set('Cookie', admin.cookie).set('Origin', ORIGIN).send(body);
const orderByCode = async (code: string) => (await t.db.select().from(orders).where(eq(orders.code, code)))[0]!;
const noAds = async (cookie: string) =>
  (await t.http.get('/api/me/entitlements').set('Cookie', cookie).expect(200)).body.noAds as boolean;

describe('quyền quản trị (CC-19)', () => {
  it('chưa đăng nhập → 401; người thường (cả cookie quản trị không có vai trò) → 403', async () => {
    await t.http.get('/api/admin/billing/orders').expect(401);
    const user = await player(t);
    await t.http.get('/api/admin/billing/orders').set('Cookie', user.cookie).expect(401);
    const res = await t.http
      .post('/api/auth/google')
      .set('Origin', ORIGIN)
      .send({ idToken: 'fake:sub-mua@example.com:mua@example.com', client: 'admin' });
    expect(res.status).toBe(403);
    expect((await get('/me').expect(200)).body).toMatchObject({ emailMasked: 'b***@example.com', role: 'admin' });
  });
});

describe('đơn và giao dịch (Yêu cầu 5)', () => {
  it('danh sách lọc theo trạng thái / mã / email; giao dịch chưa khớp', async () => {
    const a = await player(t, 'an@example.com');
    const b = await player(t, 'binh@example.com');
    const oa = await createOrder(t, a.cookie);
    const ob = await createOrder(t, b.cookie);
    await fakeSepay(t, { content: ob.code, amount: 70_000 }).expect(200);
    await fakeSepay(t, { content: 'khong ma', amount: 59_000 }).expect(200);
    expect((await get('/billing/orders').expect(200)).body.items).toHaveLength(2);
    expect((await get('/billing/orders?status=pending')).body.items.map((o: { code: string }) => o.code)).toEqual([
      oa.code,
    ]);
    expect((await get('/billing/orders?status=overpaid')).body.items[0]).toMatchObject({
      code: ob.code,
      email: 'binh@example.com',
    });
    expect((await get(`/billing/orders?q=${oa.code.toLowerCase()}`)).body.items).toHaveLength(1);
    expect((await get('/billing/orders?q=binh%25')).body.items).toHaveLength(1);
    expect((await get('/billing/orders?page=2')).body).toEqual({ page: 2, items: [] });
    await get('/billing/orders?status=lạ').expect(400);
    const tx = (await get('/billing/transactions').expect(200)).body.items;
    expect(tx).toHaveLength(1);
    expect(tx[0]).toMatchObject({ status: 'unmatched', content: 'khong ma' });
    expect((await get('/billing/transactions?status=extra')).body.items).toHaveLength(0);
  });

  it('gán giao dịch chưa khớp vào đơn → mở khoá; gán lại → 409; audit trong cùng giao dịch', async () => {
    const u = await player(t);
    const order = await createOrder(t, u.cookie);
    await fakeSepay(t, { content: 'quen ma', amount: 59_000 }).expect(200);
    const [tx] = await t.db.select().from(bankTransactions);
    const row = await orderByCode(order.code);
    const res = await post(`/billing/transactions/${tx!.id}/assign`, { orderId: row.id }).expect(200);
    expect(res.body).toMatchObject({ status: 'paid', paidAmount: 59_000 });
    expect(await noAds(u.cookie)).toBe(true);
    const [after] = await t.db.select().from(bankTransactions);
    expect(after).toMatchObject({ status: 'applied', orderId: row.id, assignedBy: admin.userId });
    expect((await post(`/billing/transactions/${tx!.id}/assign`, { orderId: row.id }).expect(409)).body.code).toBe(
      'transaction_used',
    );
    const actions = (await t.db.select().from(auditLogs)).map((a) => a.action);
    expect(actions).toEqual(expect.arrayContaining(['order.payment', 'entitlement.grant', 'bank_tx.assign']));
    const trail = (await get(`/audit?targetType=order&targetId=${row.id}`).expect(200)).body.items;
    expect(trail[0]).toMatchObject({ actor: `admin:${admin.userId}`, action: 'order.payment' });
    expect((await get('/audit').expect(200)).body.items.length).toBeGreaterThan(2);
  });

  it('gán vào đơn đã xong → 409 order_final; giao dịch / đơn không có → 404', async () => {
    const u = await player(t);
    const order = await createOrder(t, u.cookie);
    await fakeSepay(t, { content: order.code, amount: 59_000 }).expect(200);
    await fakeSepay(t, { content: 'x', amount: 1 }).expect(200);
    const tx = (await t.db.select().from(bankTransactions).where(eq(bankTransactions.status, 'unmatched')))[0]!;
    const row = await orderByCode(order.code);
    expect((await post(`/billing/transactions/${tx.id}/assign`, { orderId: row.id }).expect(409)).body.code).toBe(
      'order_final',
    );
    const missing = '00000000-0000-4000-8000-000000000000';
    await post(`/billing/transactions/${missing}/assign`, { orderId: row.id }).expect(404);
    await post(`/billing/transactions/${tx.id}/assign`, { orderId: missing }).expect(404);
    await post(`/billing/transactions/khong-phai-uuid/assign`, { orderId: row.id }).expect(400);
  });

  it('duyệt đơn thiếu tiền bằng sao kê (ghi chú bắt buộc) → paid, cấp quyền; duyệt lại → 409', async () => {
    const u = await player(t);
    const order = await createOrder(t, u.cookie);
    await fakeSepay(t, { content: order.code, amount: 50_000 }).expect(200);
    const row = await orderByCode(order.code);
    await post(`/billing/orders/${row.id}/approve`, { note: '' }).expect(400);
    const res = await post(`/billing/orders/${row.id}/approve`, { note: 'Đã đối chiếu sao kê' }).expect(200);
    expect(res.body).toMatchObject({ status: 'paid', paidAmount: 59_000, decidedBy: admin.userId });
    expect(await noAds(u.cookie)).toBe(true);
    expect((await post(`/billing/orders/${row.id}/approve`, { note: 'lần hai' }).expect(409)).body.code).toBe(
      'order_final',
    );
  });

  it('duyệt kèm giao dịch chưa khớp → cộng tiền giao dịch; giao dịch đã dùng → 409', async () => {
    const u = await player(t);
    const order = await createOrder(t, u.cookie);
    await fakeSepay(t, { content: 'sai ma', amount: 60_000 }).expect(200);
    const [tx] = await t.db.select().from(bankTransactions);
    const row = await orderByCode(order.code);
    const res = await post(`/billing/orders/${row.id}/approve`, { transactionId: tx!.id, note: 'Khớp sao kê' });
    expect(res.body).toMatchObject({ status: 'paid', paidAmount: 60_000, overpaid: true });
    const u2 = await player(t, 'u2@example.com');
    const o2 = await orderByCode((await createOrder(t, u2.cookie)).code);
    await post(`/billing/orders/${o2.id}/approve`, { transactionId: tx!.id, note: 'dùng lại' }).expect(409);
    await post(`/billing/orders/${o2.id}/approve`, {
      transactionId: '00000000-0000-4000-8000-000000000000',
      note: 'không có',
    }).expect(404);
  });

  it('từ chối (lý do bắt buộc) → người mua thấy lý do; tiền về sau đó → chờ duyệt tay', async () => {
    const u = await player(t);
    const order = await createOrder(t, u.cookie);
    const row = await orderByCode(order.code);
    await post(`/billing/orders/${row.id}/reject`, {}).expect(400);
    await post(`/billing/orders/${row.id}/reject`, { reason: 'Không thấy tiền trên sao kê' }).expect(200);
    const view = await t.http.get(`/api/billing/orders/${order.code}`).set('Cookie', u.cookie).expect(200);
    expect(view.body).toMatchObject({ status: 'rejected', decisionNote: 'Không thấy tiền trên sao kê' });
    await fakeSepay(t, { content: order.code, amount: 59_000 }).expect(200);
    expect((await get('/billing/transactions?status=unmatched')).body.items).toHaveLength(1);
    await post('/billing/orders/00000000-0000-4000-8000-000000000000/reject', { reason: 'không có' }).expect(404);
  });

  it('hai quản trị bấm cùng lúc: chỉ một thao tác thành công', async () => {
    const u = await player(t);
    const order = await createOrder(t, u.cookie);
    const row = await orderByCode(order.code);
    const results = await Promise.all([
      post(`/billing/orders/${row.id}/approve`, { note: 'duyệt' }),
      post(`/billing/orders/${row.id}/reject`, { reason: 'từ chối' }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await t.db.select().from(auditLogs).where(eq(auditLogs.targetId, row.id))).toHaveLength(1);
  });

  it('đã hoàn tiền (CC-20): thu hồi quyền nguồn web, còn nguồn admin thì vẫn bỏ quảng cáo; chỉ đơn paid', async () => {
    const u = await player(t);
    const order = await createOrder(t, u.cookie);
    const row = await orderByCode(order.code);
    expect((await post(`/billing/orders/${row.id}/refunded`, { note: 'hoàn' }).expect(409)).body.code).toBe(
      'order_not_paid',
    );
    await fakeSepay(t, { content: order.code, amount: 59_000 }).expect(200);
    await post('/billing/grants', { userId: u.userId, note: 'Bù sự cố' }).expect(200);
    await post(`/billing/orders/${row.id}/refunded`, { note: 'Người mua xin hoàn trong 7 ngày' }).expect(200);
    const grants = await t.db.select().from(entitlementGrants);
    expect(grants.map((g) => [g.source, g.status]).sort()).toEqual([
      ['admin', 'active'],
      ['web_transfer', 'revoked'],
    ]);
    expect(await noAds(u.cookie)).toBe(true);
    await post('/billing/orders/00000000-0000-4000-8000-000000000000/refunded', { note: 'không có' }).expect(404);
  });

  it('cấp tay cho tài khoản không có → 404', async () => {
    await post('/billing/grants', { userId: '00000000-0000-4000-8000-000000000000', note: 'thử' }).expect(404);
  });
});

describe('người dùng, chuyển quyền, doanh thu', () => {
  async function storePurchase(userId: string | null, at = '2026-11-20T02:00:00Z', state = 'purchased') {
    const [sp] = await t.db
      .insert(storePurchases)
      .values({
        purchaseToken: `tok-${Math.random()}-ABCDEFGH`,
        productId: 'no_ads',
        userId,
        state,
        purchaseTime: new Date(at),
        createdAt: new Date(at),
      })
      .returning();
    return sp!;
  }

  it('tra người dùng theo email: token che 8 ký tự cuối; chuyển quyền Google Play sang tài khoản khác', async () => {
    const a = await player(t, 'a@example.com');
    const b = await signInGoogle(t, 'b@example.com');
    const sp = await storePurchase(a.userId);
    await t.db.insert(entitlementGrants).values({
      userId: a.userId,
      source: 'google_play',
      storePurchaseId: sp.id,
      grantedAt: new Date(),
    });
    const found = (await get('/users?email=A@Example.com').expect(200)).body;
    expect(found.user).toMatchObject({ id: a.userId, email: 'a@example.com' });
    expect(found.storePurchases[0]).toMatchObject({ tokenTail: '…ABCDEFGH' });
    expect(JSON.stringify(found)).not.toContain('tok-');
    await get('/users?email=khong@example.com').expect(404);
    await post(`/billing/store-purchases/${sp.id}/transfer`, { toUserId: b.userId, note: 'Đổi tài khoản' }).expect(200);
    expect(await noAds(a.cookie)).toBe(false);
    expect(await noAds(b.cookie)).toBe(true);
    const missing = '00000000-0000-4000-8000-000000000000';
    await post(`/billing/store-purchases/${missing}/transfer`, { toUserId: b.userId, note: 'x y z' }).expect(404);
    await post(`/billing/store-purchases/${sp.id}/transfer`, { toUserId: missing, note: 'x y z' }).expect(404);
  });

  it('doanh thu theo ngày / tháng giờ Việt Nam: web tiền thật, Google ước tính 85%, CSV', async () => {
    const u = await player(t);
    const order = await createOrder(t, u.cookie);
    await fakeSepay(t, { content: order.code, amount: 60_000 }).expect(200);
    const u2 = await player(t, 'u2@example.com');
    const o2 = await createOrder(t, u2.cookie);
    await fakeSepay(t, { content: o2.code, amount: 59_000 }).expect(200);
    await post(`/billing/orders/${(await orderByCode(o2.code)).id}/refunded`, { note: 'hoàn tiền' }).expect(200);
    await storePurchase(null, '2026-11-20T02:00:00Z');
    await storePurchase(null, '2026-11-20T18:00:00Z');
    await storePurchase(null, '2026-11-20T03:00:00Z', 'voided');
    const day = (await get('/billing/revenue?from=2026-11-20&to=2026-11-21').expect(200)).body.items;
    expect(day).toEqual([
      {
        period: '2026-11-20',
        webOrders: 1,
        webAmount: 60_000,
        webRefunded: 1,
        googlePurchases: 1,
        googleEstimate: 67_150,
        googleVoided: 1,
      },
      {
        period: '2026-11-21',
        webOrders: 0,
        webAmount: 0,
        webRefunded: 0,
        googlePurchases: 1,
        googleEstimate: 67_150,
        googleVoided: 0,
      },
    ]);
    const month = (await get('/billing/revenue?from=2026-11-01&to=2026-11-30&group=month')).body.items;
    expect(month).toHaveLength(1);
    expect(month[0]).toMatchObject({ period: '2026-11', webAmount: 60_000, googlePurchases: 2 });
    const csv = await get('/billing/revenue?from=2026-11-20&to=2026-11-20&format=csv').expect(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text).toBe(
      'ky,so_don_web,tien_web,don_web_hoan,giao_dich_google,uoc_tinh_google,google_hoan_huy\n' +
        '2026-11-20,1,60000,1,1,67150,1\n',
    );
    expect((await get('/billing/revenue?from=2026-11-21&to=2026-11-20').expect(400)).body.code).toBe('bad_range');
    await get('/billing/revenue?from=hom-qua&to=2026-11-20').expect(400);
  });
});
