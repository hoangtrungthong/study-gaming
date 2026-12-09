import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildVietQrPayload } from '@study/content';
import { HOUR, DAY } from '../src/common/clock.js';
import { auditLogs, bankTransactions, entitlementGrants, orders, webhookEvents } from '../src/db/schema.js';
import { BillingMaintenanceService } from '../src/billing/billing-maintenance.service.js';
import { OrderService } from '../src/billing/order.service.js';
import { ORIGIN, TEST_BANK, startApp, type TestApp } from './app.js';
import { adminCookie, createOrder, fakeSepay, player } from './billing-helpers.js';

let t: TestApp;
beforeEach(async () => {
  t = await startApp();
});
afterEach(async () => {
  await t.close();
});

const entitlements = (cookie: string) => t.http.get('/api/me/entitlements').set('Cookie', cookie).expect(200);
const getOrder = (cookie: string, code: string) => t.http.get(`/api/billing/orders/${code}`).set('Cookie', cookie);
const orderRow = async (code: string) => (await t.db.select().from(orders).where(eq(orders.code, code)))[0]!;

describe('giá và đơn (Yêu cầu 2)', () => {
  it('GET /billing/offer không cần đăng nhập: giá web, có chuyển khoản, tự xác nhận', async () => {
    const res = await t.http.get('/api/billing/offer').expect(200);
    expect(res.body).toEqual({
      web: { amount: 59_000, listPrice: 59_000, launchUntil: null },
      transfer: true,
      autoConfirm: true,
    });
  });

  it('tạo đơn: giá từ máy chủ dù trình duyệt gửi số khác; QR đúng số tiền + mã đơn; dùng lại đơn đang chờ', async () => {
    const { cookie } = await player(t);
    const res = await t.http
      .post('/api/billing/orders')
      .set('Cookie', cookie)
      .set('Origin', ORIGIN)
      .send({ amount: 1000 })
      .expect(200);
    expect(res.body).toMatchObject({ status: 'pending', amount: 59_000, remaining: 59_000, priceKind: 'standard' });
    expect(res.body.code).toMatch(/^TOMO[0-9A-HJKMNP-TV-Z]{6}$/);
    expect(res.body.qrPayload).toBe(
      buildVietQrPayload({
        bin: TEST_BANK.bin,
        accountNo: TEST_BANK.accountNo,
        amount: 59_000,
        content: res.body.code,
      }),
    );
    expect(new Date(res.body.expiresAt).getTime() - t.clock.now().getTime()).toBe(24 * HOUR);
    const again = await createOrder(t, cookie);
    expect(again.code).toBe(res.body.code);
    expect(await t.db.select().from(orders)).toHaveLength(1);
  });

  it('cần đăng nhập; đọc đơn người khác → 404; mã sai định dạng → 400', async () => {
    await t.http.post('/api/billing/orders').expect(401);
    const a = await player(t, 'a@example.com');
    const b = await player(t, 'b@example.com');
    const order = await createOrder(t, a.cookie);
    expect((await getOrder(b.cookie, order.code)).status).toBe(404);
    expect((await getOrder(a.cookie, order.code.toLowerCase())).body.code).toBe(order.code);
    expect((await getOrder(a.cookie, 'x!')).status).toBe(400);
  });

  it('giá ra mắt theo khung giờ Việt Nam, giữ nguyên trong hạn đơn (CC-6)', async () => {
    await t.close();
    t = await startApp({ LAUNCH_PRICE_FROM: '2026-11-20', LAUNCH_PRICE_UNTIL: '2026-12-20' });
    const offer = await t.http.get('/api/billing/offer').expect(200);
    expect(offer.body.web).toEqual({
      amount: 39_000,
      listPrice: 59_000,
      launchUntil: '2026-12-19T17:00:00.000Z',
    });
    const { cookie } = await player(t);
    expect(await createOrder(t, cookie)).toMatchObject({ amount: 39_000 });
  });

  it('chưa cấu hình tài khoản nhận: 503 transfer_unavailable, offer báo không bán chuyển khoản', async () => {
    await t.close();
    t = await startApp({ BANK_BIN: '', SEPAY_ENABLED: 'false' });
    expect((await t.http.get('/api/billing/offer')).body).toMatchObject({ transfer: false, autoConfirm: false });
    const { cookie } = await player(t);
    const res = await t.http.post('/api/billing/orders').set('Cookie', cookie).set('Origin', ORIGIN).expect(503);
    expect(res.body.code).toBe('transfer_unavailable');
  });

  it('huỷ đơn chưa có tiền rồi tạo đơn mới; đơn đã có tiền không huỷ được', async () => {
    const { cookie } = await player(t);
    const first = await createOrder(t, cookie);
    const cancel = (code: string) =>
      t.http.post(`/api/billing/orders/${code}/cancel`).set('Cookie', cookie).set('Origin', ORIGIN);
    expect((await cancel(first.code).expect(200)).body).toMatchObject({ status: 'cancelled', qrPayload: null });
    const second = await createOrder(t, cookie);
    expect(second.code).not.toBe(first.code);
    await fakeSepay(t, { content: second.code, amount: 10_000 }).expect(200);
    expect((await cancel(second.code).expect(409)).body.code).toBe('order_not_cancellable');
    const audit = await t.db.select().from(auditLogs).where(eq(auditLogs.action, 'order.cancel'));
    expect(audit).toHaveLength(1);
  });

  it('đơn quá 24 giờ: đọc thì thấy hết hạn, tạo đơn mới; lệnh định kỳ ghi một dòng audit cho cả lượt', async () => {
    const a = await player(t, 'a@example.com');
    const b = await player(t, 'b@example.com');
    const c = await player(t, 'c@example.com');
    const oa = await createOrder(t, a.cookie);
    await createOrder(t, b.cookie);
    await createOrder(t, c.cookie);
    t.clock.advance(24 * HOUR + 1);
    expect((await getOrder(a.cookie, oa.code)).body).toMatchObject({ status: 'expired', qrPayload: null });
    expect((await getOrder(a.cookie, oa.code)).body.status).toBe('expired');
    const service = t.app.get(OrderService);
    expect(await service.expireDue()).toBe(2);
    expect(await service.expireDue()).toBe(0);
    const batch = await t.db.select().from(auditLogs).where(eq(auditLogs.action, 'order.expire_batch'));
    expect(batch).toHaveLength(1);
    expect(batch[0]!.after).toMatchObject({ count: 2 });
    expect((await createOrder(t, b.cookie)).status).toBe('pending');
    // Lệnh định kỳ chạy qua `run` (bắt lỗi, ghi log)
    await t.app.get(BillingMaintenanceService).expireOrders();
  });

  it('giới hạn 10 lần tạo đơn mới mỗi giờ mỗi tài khoản; mở lại đơn đang chờ không tốn lượt', async () => {
    const { cookie } = await player(t);
    for (let i = 0; i < 10; i++) {
      const order = await createOrder(t, cookie);
      await createOrder(t, cookie);
      await t.http
        .post(`/api/billing/orders/${order.code}/cancel`)
        .set('Cookie', cookie)
        .set('Origin', ORIGIN)
        .expect(200);
    }
    const res = await t.http.post('/api/billing/orders').set('Cookie', cookie).set('Origin', ORIGIN).expect(429);
    expect(res.body).toMatchObject({ code: 'rate_limited', retryAfterSeconds: expect.any(Number) });
  });

  it('hai lần tạo đơn cùng lúc chỉ ra một đơn', async () => {
    const { cookie } = await player(t);
    const [x, y] = await Promise.all([createOrder(t, cookie), createOrder(t, cookie)]);
    expect(x.code).toBe(y.code);
    expect(await t.db.select().from(orders)).toHaveLength(1);
  });
});

describe('webhook SePay (Yêu cầu 3)', () => {
  it('đúng khoá + đúng mã + đủ tiền → mở khoá; gửi lại không cộng lần hai; đã có quyền thì không tạo đơn (409)', async () => {
    const { cookie } = await player(t);
    const order = await createOrder(t, cookie);
    const content = `CT tu NGUYEN VAN A ${order.code.toLowerCase()} chuyen tien`;
    const res = await fakeSepay(t, { id: 42, content, amount: 59_000 }).expect(200);
    expect(res.body).toEqual({ success: true });
    await fakeSepay(t, { id: 42, content, amount: 59_000 }).expect(200);
    const row = await orderRow(order.code);
    expect(row).toMatchObject({ status: 'paid', paidAmount: 59_000, overpaid: false });
    expect(await t.db.select().from(bankTransactions)).toHaveLength(1);
    expect((await getOrder(cookie, order.code)).body).toMatchObject({ status: 'paid', remaining: 0, qrPayload: null });
    const ent = await entitlements(cookie);
    expect(ent.body).toMatchObject({ noAds: true, sources: [{ kind: 'web_transfer' }], purchaseAccountId: null });
    const events = await t.db.select().from(webhookEvents);
    expect(events.map((e) => e.result)).toEqual(['applied', 'duplicate']);
    const again = await t.http.post('/api/billing/orders').set('Cookie', cookie).set('Origin', ORIGIN).expect(409);
    expect(again.body.code).toBe('already_ad_free');
    // Không log nội dung chuyển khoản (AGENTS.md 2.7)
    expect(t.logs.join('\n')).not.toContain('NGUYEN VAN A');
  });

  it('sai khoá → 401 + webhook_events auth_ok=false; provider không có → 404; thân sai → 400', async () => {
    await fakeSepay(t, { content: 'x', amount: 1 }, 'sai-khoa').expect(401);
    const [event] = await t.db.select().from(webhookEvents);
    expect(event).toMatchObject({ authOk: false, result: 'unauthorized', httpStatus: 401 });
    await t.http.post('/api/billing/webhooks/casso').send({}).expect(404);
    await t.http.post('/api/billing/webhooks/sepay').send({ id: 1 }).expect(401);
    const bad = await t.http
      .post('/api/billing/webhooks/sepay')
      .set('Authorization', 'Apikey sepay-test-key-0123456789')
      .send({ id: 1 })
      .expect(400);
    expect(bad.body.code).toBe('validation_failed');
    await t.http
      .post('/api/billing/webhooks/sepay')
      .set('Authorization', 'Apikey sepay-test-key-0123456789')
      .send({ id: 2, transactionDate: 'hôm qua', transferType: 'in', transferAmount: 5 })
      .expect(400);
  });

  it('tiền ra, sai tài khoản, số tiền 0: trả thành công nhưng bỏ qua', async () => {
    await fakeSepay(t, { content: 'TOMO123456', amount: 5, transferType: 'out' }).expect(200);
    await fakeSepay(t, { content: 'TOMO123456', amount: 5, accountNumber: '999' }).expect(200);
    await fakeSepay(t, { content: 'TOMO123456', amount: 0 }).expect(200);
    expect(await t.db.select().from(bankTransactions)).toHaveLength(0);
    expect((await t.db.select().from(webhookEvents)).map((e) => e.result)).toEqual(['ignored', 'ignored', 'ignored']);
  });

  it('SePay tắt (SEPAY_ENABLED=false) → 404; danh sách IP bật mà IP lạ → 401', async () => {
    await t.close();
    t = await startApp({ SEPAY_ENABLED: 'false' });
    await fakeSepay(t, { amount: 5 }).expect(404);
    await t.close();
    t = await startApp({ SEPAY_IP_ALLOWLIST: '203.0.113.7' });
    await fakeSepay(t, { amount: 5 }).expect(401);
  });

  it('chuyển thiếu → underpaid, "còn thiếu" + QR số còn thiếu; chuyển nốt (mã ở trường code) → mở khoá', async () => {
    const { cookie } = await player(t);
    const order = await createOrder(t, cookie);
    await fakeSepay(t, { content: order.code, amount: 20_000 }).expect(200);
    const view = (await getOrder(cookie, order.code)).body;
    expect(view).toMatchObject({ status: 'underpaid', paidAmount: 20_000, remaining: 39_000 });
    expect(view.qrPayload).toContain('540539000');
    t.clock.advance(25 * HOUR);
    // underpaid quá hạn không tự hết hạn (CC-8)
    expect((await getOrder(cookie, order.code)).body.status).toBe('underpaid');
    await fakeSepay(t, { content: 'chuyen tiep', code: order.code, amount: 40_000 }).expect(200);
    expect(await orderRow(order.code)).toMatchObject({ status: 'paid', paidAmount: 60_000, overpaid: true });
    expect((await entitlements(cookie)).body.noAds).toBe(true);
  });

  it('đơn hết hạn mà nhận đủ tiền → vẫn mở khoá (CC-9); đơn đã xong → giao dịch extra', async () => {
    const { cookie } = await player(t);
    const order = await createOrder(t, cookie);
    t.clock.advance(25 * HOUR);
    await getOrder(cookie, order.code);
    await fakeSepay(t, { content: order.code, amount: 59_000 }).expect(200);
    expect((await orderRow(order.code)).status).toBe('paid');
    await fakeSepay(t, { content: order.code, amount: 59_000 }).expect(200);
    const txs = await t.db.select().from(bankTransactions);
    expect(txs.map((x) => x.status).sort()).toEqual(['applied', 'extra']);
  });

  it('đơn hết hạn nhận thiếu → underpaid; đơn đã huỷ / không có mã → unmatched', async () => {
    const a = await player(t, 'a@example.com');
    const order = await createOrder(t, a.cookie);
    t.clock.advance(25 * HOUR);
    await t.app.get(OrderService).expireDue();
    await fakeSepay(t, { content: order.code, amount: 1000 }).expect(200);
    expect((await orderRow(order.code)).status).toBe('underpaid');
    const b = await player(t, 'b@example.com');
    const cancelled = await createOrder(t, b.cookie);
    await t.http
      .post(`/api/billing/orders/${cancelled.code}/cancel`)
      .set('Cookie', b.cookie)
      .set('Origin', ORIGIN)
      .expect(200);
    await fakeSepay(t, { content: cancelled.code, amount: 59_000 }).expect(200);
    await fakeSepay(t, { content: 'quen ghi ma', amount: 59_000 }).expect(200);
    await fakeSepay(t, { content: 'TOMOZZZZZZ', amount: 59_000 }).expect(200);
    const unmatched = await t.db.select().from(bankTransactions).where(eq(bankTransactions.status, 'unmatched'));
    expect(unmatched.map((x) => x.matchedCode).sort()).toEqual([cancelled.code, 'TOMOZZZZZZ', null].sort());
    expect(unmatched.every((x) => x.orderId === null)).toBe(true);
  });

  it('hai webhook song song cùng đơn (mỗi lần nửa tiền) → cộng đủ, mở khoá một lần', async () => {
    const { cookie } = await player(t);
    const order = await createOrder(t, cookie);
    await Promise.all([
      fakeSepay(t, { content: order.code, amount: 29_500 }).expect(200),
      fakeSepay(t, { content: order.code, amount: 29_500 }).expect(200),
    ]);
    expect(await orderRow(order.code)).toMatchObject({ status: 'paid', paidAmount: 59_000 });
    expect(await t.db.select().from(entitlementGrants)).toHaveLength(1);
  });
});

describe('dọn dữ liệu và xoá tài khoản', () => {
  it('nội dung chuyển khoản của giao dịch đã khớp bị xoá sau 90 ngày; webhook_events quá 90 ngày bị xoá', async () => {
    const { cookie } = await player(t);
    const order = await createOrder(t, cookie);
    await fakeSepay(t, { content: `${order.code} abc`, amount: 59_000 }).expect(200);
    await fakeSepay(t, { content: 'khong ma', amount: 5 }).expect(200);
    const maintenance = t.app.get(BillingMaintenanceService);
    expect(await maintenance.purgeOld()).toEqual({ contents: 0, events: 0 });
    t.clock.advance(91 * DAY);
    expect(await maintenance.purgeOld()).toEqual({ contents: 1, events: 2 });
    const txs = await t.db.select().from(bankTransactions);
    expect(txs.find((x) => x.status === 'applied')).toMatchObject({ content: null, matchedCode: order.code });
    expect(txs.find((x) => x.status === 'unmatched')!.content).toBe('khong ma');
    await maintenance.purge();
  });

  it('xoá tài khoản: đơn và nguồn quyền còn lại (user_id = null) cho kế toán', async () => {
    const { cookie, userId } = await player(t);
    const order = await createOrder(t, cookie);
    await fakeSepay(t, { content: order.code, amount: 59_000 }).expect(200);
    await t.http.delete('/api/me').set('Cookie', cookie).set('Origin', ORIGIN).send({ confirm: 'XOÁ' }).expect(204);
    expect(await orderRow(order.code)).toMatchObject({ userId: null, status: 'paid' });
    const [grant] = await t.db.select().from(entitlementGrants);
    expect(grant).toMatchObject({ userId: null, status: 'active' });
    expect(userId).toBeTruthy();
  });

  it('GET /me/entitlements cần đăng nhập', async () => {
    await t.http.get('/api/me/entitlements').expect(401);
  });
});

describe('mã đơn trùng, đơn mở song song, lệnh định kỳ lỗi', () => {
  it('trùng mã đơn thì sinh lại; trùng mãi (5 lần) thì lỗi 500', async () => {
    const a = await player(t, 'a@example.com');
    const b = await player(t, 'b@example.com');
    const first = await createOrder(t, a.cookie);
    const service = t.app.get(OrderService);
    const codes = [first.code, 'TOMO000001'];
    service.newCode = () => codes.shift() ?? first.code;
    expect((await createOrder(t, b.cookie)).code).toBe('TOMO000001');
    const c = await player(t, 'c@example.com');
    const res = await t.http.post('/api/billing/orders').set('Cookie', c.cookie).set('Origin', ORIGIN).expect(500);
    expect(res.body.code).toBe('internal_error');
  });

  it('đơn mở vừa được tạo song song (chỉ mục một phần chặn) → trả đơn đó', async () => {
    const a = await player(t, 'a@example.com');
    const existing = await createOrder(t, a.cookie);
    const service = t.app.get(OrderService);
    const open = service as unknown as { openOrder: (id: string) => Promise<unknown> };
    const real = open.openOrder.bind(service);
    let calls = 0;
    open.openOrder = (id) => (++calls === 1 ? Promise.resolve(null) : real(id));
    expect((await service.create(a.userId)).code).toBe(existing.code);
    // Chỉ mục chặn nhưng đọc lại không thấy (đơn vừa bị huỷ): ném lỗi gốc
    calls = 0;
    open.openOrder = () => Promise.resolve(null);
    await expect(service.create(a.userId)).rejects.toThrow();
  });

  it('lệnh định kỳ lỗi chỉ ghi log, không ném ra', async () => {
    const maintenance = t.app.get(BillingMaintenanceService);
    const service = t.app.get(OrderService);
    service.expireDue = () => Promise.reject(new Error('CSDL mất kết nối'));
    await expect(maintenance.expireOrders()).resolves.toBeUndefined();
    expect(t.logs.join('\n')).toContain('CSDL mất kết nối');
  });
});

describe('đơn hết hạn, đơn mới, tiền về muộn (review)', () => {
  it('đơn hết hạn nhận thiếu tiền khi người mua đã có đơn mới: giao dịch chờ duyệt tay, webhook không lỗi; gán tay → 409', async () => {
    const { cookie } = await player(t);
    const old = await createOrder(t, cookie);
    t.clock.advance(25 * HOUR);
    const fresh = await createOrder(t, cookie);
    expect(fresh.code).not.toBe(old.code);
    await fakeSepay(t, { content: old.code, amount: 1000 }).expect(200);
    expect((await orderRow(old.code)).status).toBe('expired');
    const [tx] = await t.db.select().from(bankTransactions);
    expect(tx).toMatchObject({ status: 'unmatched', orderId: null, matchedCode: old.code });
    const admin = await adminCookie(t);
    const res = await t.http
      .post(`/api/admin/billing/transactions/${tx!.id}/assign`)
      .set('Cookie', admin.cookie)
      .set('Origin', ORIGIN)
      .send({ orderId: (await orderRow(old.code)).id })
      .expect(409);
    expect(res.body.code).toBe('order_conflict');
  });

  it('đơn hết hạn nhận đủ tiền khi đang có đơn mới chưa trả: mở khoá và huỷ đơn mới (không chuyển hai lần)', async () => {
    const { cookie } = await player(t);
    const old = await createOrder(t, cookie);
    t.clock.advance(25 * HOUR);
    const fresh = await createOrder(t, cookie);
    await fakeSepay(t, { content: old.code, amount: 59_000 }).expect(200);
    expect((await orderRow(old.code)).status).toBe('paid');
    expect(await orderRow(fresh.code)).toMatchObject({ status: 'cancelled', decisionNote: 'Đã mở khoá bằng đơn khác' });
  });

  it('số tiền vượt cột integer: thân sai (400), không có lỗi CSDL', async () => {
    await fakeSepay(t, { content: 'x', amount: 3_000_000_000 }).expect(400);
  });
});
