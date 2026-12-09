import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { ORDER, TX, fail, ok, server } from '../test/server';
import LoginView from './LoginView.vue';
import OrdersView from './OrdersView.vue';
import TransactionsView from './TransactionsView.vue';
import UsersView from './UsersView.vue';
import RevenueView from './RevenueView.vue';
import AuditView from './AuditView.vue';

const google = vi.hoisted(() => ({ fail: false, token: null as null | ((t: string) => void) }));
vi.mock('../google', () => ({
  renderGoogleButton: async (_p: HTMLElement, _id: string, cb: (t: string) => void) => {
    if (google.fail) throw new Error('GIS');
    google.token = cb;
  },
}));

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

/** Hộp xác nhận: nhập ghi chú (nếu có), Tiếp, rồi bấm nút xác nhận. */
async function confirm(w: VueWrapper, text?: string) {
  if (text !== undefined) await w.get('[data-testid="confirm-text"]').setValue(text);
  await w.get('[data-testid="confirm-next"]').trigger('click');
  await w.get('[data-testid="confirm-yes"]').trigger('click');
  await flushPromises();
}

describe('LoginView', () => {
  it('đăng nhập Google: thành công / không có quyền / lỗi khác; không tải được nút', async () => {
    let reply = ok({});
    server({ 'POST /auth/google': () => reply() });
    const w = mount(LoginView, { props: { clientId: 'cid' } });
    await flushPromises();
    google.token!('tok');
    await flushPromises();
    expect(w.emitted('signedIn')).toHaveLength(1);
    reply = fail(403, 'not_admin');
    google.token!('tok');
    await flushPromises();
    expect(w.emitted('forbidden')).toHaveLength(1);
    reply = fail(429, 'rate_limited', 'Chờ một lát.');
    google.token!('tok');
    await flushPromises();
    expect(w.get('[data-testid="login-error"]').text()).toBe('Chờ một lát.');
    google.fail = true;
    const broken = mount(LoginView, { props: { clientId: 'cid' } });
    await flushPromises();
    expect(broken.get('[data-testid="login-error"]').text()).toContain('Không tải được nút');
    google.fail = false;
  });
});

describe('OrdersView', () => {
  it('lọc, tìm, phân trang; lỗi tải', async () => {
    const s = server({ 'GET /admin/billing/orders': ok({ page: 1, items: [ORDER] }) });
    const w = mount(OrdersView);
    await flushPromises();
    expect(w.get(`[data-testid="order-${ORDER.code}"]`).text()).toContain('an@example.com');
    await w.get('[data-testid="orders-status"]').setValue('underpaid');
    await w.get('[data-testid="orders-q"]').setValue(' TOMO ');
    await w.get('form').trigger('submit');
    await flushPromises();
    expect(s.keys().at(-1)).toBe('GET /admin/billing/orders?status=underpaid&q=TOMO&page=1');
    expect(w.get('[data-testid="orders-next"]').attributes('disabled')).toBeDefined();
    server({
      'GET /admin/billing/orders': ok({
        page: 2,
        items: Array.from({ length: 50 }, (_, i) => ({ ...ORDER, id: `o${i}`, code: `C${i}`, email: null })),
      }),
    });
    await w.get('form').trigger('submit');
    await flushPromises();
    expect(w.text()).toContain('(đã xoá tài khoản)');
    await w.get('[data-testid="orders-next"]').trigger('click');
    await flushPromises();
    expect(w.get('[data-testid="orders-page"]').text()).toBe('Trang 2');
    await w.get('[data-testid="orders-prev"]').trigger('click');
    await flushPromises();
    server({ 'GET /admin/billing/orders': fail(500, 'internal_error', 'Máy chủ gặp lỗi.') });
    await w.get('form').trigger('submit');
    await flushPromises();
    expect(w.get('[data-testid="orders-error"]').text()).toBe('Máy chủ gặp lỗi.');
    server({ 'GET /admin/billing/orders': ok({ page: 1, items: [] }) });
    await w.get('form').trigger('submit');
    await flushPromises();
    expect(w.find('[data-testid="orders-empty"]').exists()).toBe(true);
  });

  it('duyệt kèm giao dịch chưa khớp; từ chối; đã hoàn tiền; lỗi thao tác hiện trong hộp', async () => {
    let approve = ok({ ...ORDER, status: 'paid', paidAmount: 59000, decisionNote: 'Khớp' });
    const s = server({
      'GET /admin/billing/orders': ok({ page: 1, items: [ORDER] }),
      'GET /admin/billing/transactions': ok({ items: [TX] }),
      'POST /admin/billing/orders/o1/approve': () => approve(),
      'POST /admin/billing/orders/o1/refunded': ok({ ...ORDER, status: 'refunded' }),
      'POST /admin/billing/orders/o1/reject': ok({ ...ORDER, status: 'rejected', decisionNote: 'Sai' }),
    });
    const w = mount(OrdersView, { attachTo: document.body });
    await flushPromises();
    await w.get(`[data-testid="order-open-${ORDER.code}"]`).trigger('click');
    expect(w.get('[data-testid="order-detail-status"]').text()).toContain('Thiếu tiền');
    await w.get('[data-testid="order-approve"]').trigger('click');
    await flushPromises();
    await w.get('[data-testid="approve-transaction"]').setValue('t1');
    approve = fail(409, 'transaction_used', 'Giao dịch này đã được gán.');
    await confirm(w, 'Khớp sao kê');
    expect(w.get('[data-testid="confirm-error"]').text()).toBe('Giao dịch này đã được gán.');
    approve = ok({ ...ORDER, status: 'paid', paidAmount: 59000, decisionNote: 'Khớp' });
    await w.get('[data-testid="confirm-yes"]').trigger('click');
    await flushPromises();
    expect(s.calls.find((c) => c.key.endsWith('/approve'))!.body).toEqual({ note: 'Khớp sao kê', transactionId: 't1' });
    expect(w.get('[data-testid="order-detail-status"]').text()).toContain('Đã thanh toán');
    expect(w.text()).toContain('Ghi chú: Khớp');
    await w.get('[data-testid="order-refunded"]').trigger('click');
    await confirm(w, 'Hoàn theo yêu cầu');
    expect(w.get('[data-testid="order-detail-status"]').text()).toContain('Đã hoàn tiền');
    await w.get('[data-testid="order-close"]').trigger('click');
    await w.get(`[data-testid="order-open-${ORDER.code}"]`).trigger('click');
    await w.get('[data-testid="order-reject"]').trigger('click');
    await confirm(w, 'Sai số tiền');
    expect(w.get('[data-testid="order-detail-status"]').text()).toContain('Bị từ chối');
    await w.get('[data-testid="order-close"]').trigger('click');
    await w.get(`[data-testid="order-open-${ORDER.code}"]`).trigger('click');
    await w.get('[data-testid="order-approve"]').trigger('click');
    server({ 'GET /admin/billing/transactions': fail(500, 'x') });
    await w.get('[data-testid="confirm-cancel"]').trigger('click');
    expect(w.find('[data-testid="confirm-dialog"]').exists()).toBe(false);
    w.unmount();
  });

  it('không lấy được danh sách giao dịch khi duyệt: vẫn duyệt bằng sao kê', async () => {
    server({
      'GET /admin/billing/orders': ok({ page: 1, items: [{ ...ORDER, overpaid: true }] }),
      'GET /admin/billing/transactions': fail(500, 'x'),
    });
    const w = mount(OrdersView);
    await flushPromises();
    expect(w.text()).toContain('thừa tiền');
    await w.get(`[data-testid="order-open-${ORDER.code}"]`).trigger('click');
    await w.get('[data-testid="order-approve"]').trigger('click');
    await flushPromises();
    expect(w.findAll('[data-testid="approve-transaction"] option')).toHaveLength(1);
  });
});

describe('TransactionsView', () => {
  it('lọc; gán giao dịch chưa khớp vào đơn (tìm đơn, chọn, xác nhận); lỗi tìm / gán / tải', async () => {
    let assign = fail(409, 'order_final', 'Đơn đã xử lý xong.');
    const s = server({
      'GET /admin/billing/transactions': ok({
        items: [TX, { ...TX, id: 't2', status: 'extra', content: null, matchedCode: 'TOMO1' }],
      }),
      'GET /admin/billing/orders': ok({ page: 1, items: [ORDER, { ...ORDER, id: 'o2', code: 'X', email: null }] }),
      'POST /admin/billing/transactions/t1/assign': () => assign(),
    });
    const w = mount(TransactionsView, { attachTo: document.body });
    await flushPromises();
    expect(w.find('[data-testid="tx-assign-t2"]').exists()).toBe(false);
    await w.get('[data-testid="tx-status"]').setValue('unmatched');
    await w.get('[data-testid="tx-status"]').trigger('change');
    await flushPromises();
    expect(s.keys().at(-1)).toBe('GET /admin/billing/transactions?status=unmatched');
    await w.get('[data-testid="tx-assign-t1"]').trigger('click');
    await w.get('[data-testid="assign-q"]').setValue('an@');
    await w.get('[data-testid="assign-box"] form').trigger('submit');
    await flushPromises();
    await w.get(`[data-testid="assign-pick-${ORDER.code}"]`).trigger('click');
    await confirm(w);
    expect(w.get('[data-testid="confirm-error"]').text()).toBe('Đơn đã xử lý xong.');
    assign = ok({ ...ORDER, status: 'paid' });
    await w.get('[data-testid="confirm-yes"]').trigger('click');
    await flushPromises();
    expect(w.get('[data-testid="tx-done"]').text()).toBe(`Đã gán vào đơn ${ORDER.code}: Đã thanh toán.`);
    await w.get('[data-testid="tx-assign-t1"]').trigger('click');
    server({ 'GET /admin/billing/orders': fail(500, 'x', 'Lỗi tìm.') });
    await w.get('[data-testid="assign-search"]').trigger('submit');
    await w.get('[data-testid="assign-box"] form').trigger('submit');
    await flushPromises();
    expect(w.get('[data-testid="assign-error"]').text()).toBe('Lỗi tìm.');
    await w.get('[data-testid="assign-q"]').setValue('');
    await w.get('[data-testid="assign-close"]').trigger('click');
    expect(w.find('[data-testid="assign-box"]').exists()).toBe(false);
    w.unmount();
    server({ 'GET /admin/billing/transactions': fail(500, 'x', 'Lỗi tải.') });
    const e = mount(TransactionsView);
    await flushPromises();
    expect(e.get('[data-testid="tx-error"]').text()).toBe('Lỗi tải.');
    server({ 'GET /admin/billing/transactions': ok({ items: [] }) });
    const empty = mount(TransactionsView);
    await flushPromises();
    expect(empty.find('[data-testid="tx-empty"]').exists()).toBe(true);
  });

  it('chọn đơn rồi thôi', async () => {
    server({
      'GET /admin/billing/transactions': ok({ items: [TX] }),
      'GET /admin/billing/orders': ok({ page: 1, items: [ORDER] }),
    });
    const w = mount(TransactionsView);
    await flushPromises();
    await w.get('[data-testid="tx-assign-t1"]').trigger('click');
    await w.get('[data-testid="assign-box"] form').trigger('submit');
    await flushPromises();
    await w.get(`[data-testid="assign-pick-${ORDER.code}"]`).trigger('click');
    await w.get('[data-testid="confirm-cancel"]').trigger('click');
    expect(w.find('[data-testid="confirm-dialog"]').exists()).toBe(false);
  });
});

describe('UsersView', () => {
  const DETAIL = {
    user: { id: 'u1', email: 'an@example.com', role: 'user', createdAt: '2026-11-20T00:00:00Z' },
    grants: [
      {
        id: 'g1',
        source: 'google_play',
        status: 'revoked',
        orderId: null,
        storePurchaseId: 'p1',
        grantedAt: '2026-11-20T00:00:00Z',
        revokeReason: 'google_voided:1',
      },
      {
        id: 'g2',
        source: 'admin',
        status: 'active',
        orderId: null,
        storePurchaseId: null,
        grantedAt: '2026-11-21T00:00:00Z',
        revokeReason: null,
      },
    ],
    orders: [ORDER],
    storePurchases: [
      {
        id: 'p1',
        productId: 'no_ads',
        orderIdStore: null,
        state: 'voided',
        acknowledged: true,
        purchaseTime: null,
        tokenTail: '…ABCDEFGH',
      },
    ],
  };

  it('tra email: nguồn quyền, đơn, giao dịch (token che); cấp tay; chuyển quyền; lỗi', async () => {
    let grant = fail(404, 'user_not_found', 'Không tìm thấy tài khoản này.');
    const s = server({
      'GET /admin/users': ok(DETAIL),
      'POST /admin/billing/grants': () => grant(),
      'POST /admin/billing/store-purchases/p1/transfer': ok({}),
    });
    const w = mount(UsersView, { attachTo: document.body });
    await w.get('[data-testid="users-email"]').setValue(' an@example.com ');
    await w.get('form').trigger('submit');
    await flushPromises();
    expect(s.keys().at(-1)).toBe('GET /admin/users?email=an%40example.com');
    expect(w.get('[data-testid="user-id"]').text()).toBe('u1');
    expect(w.get('[data-testid="grant-g1"]').text()).toContain('google_voided:1');
    expect(w.get('[data-testid="purchase-p1"]').text()).toContain('…ABCDEFGH');
    await w.get('[data-testid="user-grant"]').trigger('click');
    await confirm(w, 'Bù sự cố webhook');
    expect(w.get('[data-testid="confirm-error"]').text()).toBe('Không tìm thấy tài khoản này.');
    grant = ok({ id: 'g3' });
    await w.get('[data-testid="confirm-yes"]').trigger('click');
    await flushPromises();
    expect(w.get('[data-testid="users-done"]').text()).toBe('Đã cấp quyền bỏ quảng cáo.');
    await w.get('[data-testid="purchase-transfer-p1"]').trigger('click');
    await w.get('[data-testid="transfer-to"]').setValue(' u2 ');
    await confirm(w, 'Đổi tài khoản theo yêu cầu');
    expect(s.calls.find((c) => c.key.endsWith('/transfer'))!.body).toEqual({
      toUserId: 'u2',
      note: 'Đổi tài khoản theo yêu cầu',
    });
    expect(w.get('[data-testid="users-done"]').text()).toBe('Đã chuyển quyền sang tài khoản khác.');
    await w.get('[data-testid="user-grant"]').trigger('click');
    await w.get('[data-testid="confirm-cancel"]').trigger('click');
    server({ 'GET /admin/users': fail(404, 'user_not_found', 'Không tìm thấy tài khoản này.') });
    await w.get('form').trigger('submit');
    await flushPromises();
    expect(w.get('[data-testid="users-error"]').text()).toBe('Không tìm thấy tài khoản này.');
    expect(w.find('[data-testid="user-detail"]').exists()).toBe(false);
    w.unmount();
  });

  it('tài khoản chưa có gì: "Chưa có."', async () => {
    server({ 'GET /admin/users': ok({ ...DETAIL, grants: [], orders: [], storePurchases: [] }) });
    const w = mount(UsersView);
    await w.get('[data-testid="users-email"]').setValue('a@b.vn');
    await w.get('form').trigger('submit');
    await flushPromises();
    expect(w.findAll('p').filter((p) => p.text() === 'Chưa có.')).toHaveLength(3);
  });
});

describe('RevenueView', () => {
  it('mặc định từ đầu tháng tới hôm nay (giờ VN); tổng; CSV; theo tháng; lỗi; trống', async () => {
    const ROW = {
      period: '2026-12-01',
      webOrders: 2,
      webAmount: 98000,
      webRefunded: 0,
      googlePurchases: 1,
      googleEstimate: 67150,
      googleVoided: 0,
    };
    const s = server({ 'GET /admin/billing/revenue': ok({ items: [ROW, { ...ROW, period: '2026-12-02' }] }) });
    const w = mount(RevenueView, { props: { now: () => new Date('2026-12-02T18:00:00Z') } });
    await flushPromises();
    expect(s.keys()[0]).toBe('GET /admin/billing/revenue?from=2026-12-01&to=2026-12-03&group=day');
    expect(w.get('[data-testid="revenue-total"]').text()).toContain('196.000');
    expect(w.get('[data-testid="revenue-csv"]').attributes('href')).toContain('format=csv');
    await w.get('[data-testid="revenue-group"]').setValue('month');
    server({ 'GET /admin/billing/revenue': fail(400, 'bad_range', 'Khoảng ngày không hợp lệ.') });
    await w.get('form').trigger('submit');
    await flushPromises();
    expect(w.get('[data-testid="revenue-error"]').text()).toBe('Khoảng ngày không hợp lệ.');
    server({ 'GET /admin/billing/revenue': ok({ items: [] }) });
    await w.get('form').trigger('submit');
    await flushPromises();
    expect(w.find('[data-testid="revenue-empty"]').exists()).toBe(true);
    const d = mount(RevenueView);
    await flushPromises();
    expect((d.get('[data-testid="revenue-from"]').element as HTMLInputElement).value).toMatch(/-01$/);
  });
});

describe('AuditView', () => {
  it('lọc theo loại / mã đối tượng; hiện trước → sau; lỗi; trống', async () => {
    const ROW = {
      id: 1,
      actor: 'admin:a1',
      action: 'order.approve',
      targetType: 'order',
      targetId: 'o1',
      before: { status: 'pending' },
      after: null,
      reason: 'Khớp',
      createdAt: '2026-12-01T00:00:00Z',
    };
    const s = server({ 'GET /admin/audit': ok({ items: [ROW] }) });
    const w = mount(AuditView);
    await flushPromises();
    expect(w.get('[data-testid="audit-1"]').text()).toContain('{"status":"pending"}');
    await w.get('[data-testid="audit-type"]').setValue('order');
    await w.get('[data-testid="audit-id"]').setValue(' o1 ');
    await w.get('form').trigger('submit');
    await flushPromises();
    expect(s.keys().at(-1)).toBe('GET /admin/audit?targetType=order&targetId=o1');
    server({ 'GET /admin/audit': fail(500, 'x', 'Lỗi.') });
    await w.get('form').trigger('submit');
    await flushPromises();
    expect(w.get('[data-testid="audit-error"]').text()).toBe('Lỗi.');
    server({ 'GET /admin/audit': ok({ items: [] }) });
    await w.get('form').trigger('submit');
    await flushPromises();
    expect(w.find('[data-testid="audit-empty"]').exists()).toBe(true);
  });
});
