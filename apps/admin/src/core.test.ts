import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { adminApi, api } from './api';
import { money, statusName, vnDate, when } from './format';
import { GIS_SRC, loadGis, renderGoogleButton, resetGis, type GisId } from './google';
import ConfirmDialog from './components/ConfirmDialog.vue';
import App from './App.vue';
import { fail, ok, server } from './test/server';

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
  document.head.innerHTML = '';
});

describe('api', () => {
  it('trả dữ liệu; lỗi có mã + lời máy chủ; thân không phải JSON; mất mạng', async () => {
    server({
      'GET /a': ok({ x: 1 }),
      'GET /b': fail(403, 'not_admin', 'Không có quyền.'),
      'GET /c': () => 'text',
      'GET /d': () => 'offline',
      'GET /e': () => ({ status: 500, body: { code: 5 } }),
      'GET /f': () => ({ status: 204 }),
    });
    expect(await api('/a')).toEqual({ ok: true, data: { x: 1 } });
    expect(await api('/b')).toEqual({ ok: false, status: 403, code: 'not_admin', message: 'Không có quyền.' });
    expect(await api('/c')).toMatchObject({ ok: false, status: 502, code: 'http_502', message: 'Máy chủ lỗi (502).' });
    expect(await api('/d')).toMatchObject({ ok: false, code: 'offline' });
    expect(await api('/e')).toMatchObject({ code: 'http_500' });
    expect(await api('/f')).toEqual({ ok: true, data: null });
  });

  it('đường dẫn và thân của từng thao tác quản trị', async () => {
    const s = server({});
    await adminApi.signIn('tok');
    await adminApi.signOut();
    await adminApi.orders({ status: 'paid', q: '', page: 2 });
    await adminApi.transactions();
    await adminApi.approve('o1', 'ghi chú', 't1');
    await adminApi.approve('o1', 'ghi chú');
    await adminApi.reject('o1', 'lý do');
    await adminApi.refunded('o1', 'hoàn');
    await adminApi.assign('t1', 'o1');
    await adminApi.grant('u1', 'bù');
    await adminApi.transfer('p1', 'u2', 'đổi');
    await adminApi.user('a@b.vn');
    await adminApi.audit({ targetType: 'order' });
    await adminApi.revenue({ from: '2026-12-01', to: '2026-12-02', group: 'day' });
    expect(s.calls).toEqual([
      { key: 'POST /auth/google', body: { idToken: 'tok', client: 'admin' } },
      { key: 'POST /auth/logout', body: {} },
      { key: 'GET /admin/billing/orders?status=paid&page=2', body: null },
      { key: 'GET /admin/billing/transactions', body: null },
      { key: 'POST /admin/billing/orders/o1/approve', body: { note: 'ghi chú', transactionId: 't1' } },
      { key: 'POST /admin/billing/orders/o1/approve', body: { note: 'ghi chú' } },
      { key: 'POST /admin/billing/orders/o1/reject', body: { reason: 'lý do' } },
      { key: 'POST /admin/billing/orders/o1/refunded', body: { note: 'hoàn' } },
      { key: 'POST /admin/billing/transactions/t1/assign', body: { orderId: 'o1' } },
      { key: 'POST /admin/billing/grants', body: { userId: 'u1', note: 'bù' } },
      { key: 'POST /admin/billing/store-purchases/p1/transfer', body: { toUserId: 'u2', note: 'đổi' } },
      { key: 'GET /admin/users?email=a%40b.vn', body: null },
      { key: 'GET /admin/audit?targetType=order', body: null },
      { key: 'GET /admin/billing/revenue?from=2026-12-01&to=2026-12-02&group=day', body: null },
    ]);
    expect(adminApi.revenueCsvUrl({ from: '2026-12-01', to: '2026-12-02', group: 'month' })).toBe(
      '/api/admin/billing/revenue?from=2026-12-01&to=2026-12-02&group=month&format=csv',
    );
  });
});

describe('format', () => {
  it('tiền, giờ Việt Nam, tên trạng thái, ngày VN', () => {
    expect(money(59000)).toBe(`${(59000).toLocaleString('vi-VN')} đ`);
    expect(when(null)).toBe('—');
    expect(when('2026-12-01T17:30:00Z')).toContain('00:30');
    expect(statusName('underpaid')).toBe('Thiếu tiền');
    expect(statusName('lạ')).toBe('lạ');
    expect(vnDate(new Date('2026-12-01T17:30:00Z'))).toBe('2026-12-02');
  });
});

describe('google', () => {
  const fakeGis = () => {
    let callback: (r: { credential?: string }) => void = () => {};
    const gis: GisId = {
      initialize: vi.fn((o) => (callback = o.callback)),
      renderButton: vi.fn(),
    };
    return { gis, fire: (credential?: string) => callback({ credential }) };
  };

  beforeEach(() => resetGis());

  it('trang đã có google.accounts.id thì dùng luôn; nạp script một lần; lỗi thì lần sau nạp lại', async () => {
    const { gis } = fakeGis();
    expect(await loadGis(document, { google: { accounts: { id: gis } } })).toBe(gis);
    const scope: { google?: object } = {};
    const first = loadGis(document, scope);
    const script = document.head.querySelector<HTMLScriptElement>(`script[src="${GIS_SRC}"]`)!;
    script.onerror!(new Event('error'));
    await expect(first).rejects.toThrow('Không tải được GIS');
    const second = loadGis(document, scope);
    const again = document.head.querySelectorAll('script');
    again[again.length - 1]!.onload!(new Event('load'));
    await expect(second).rejects.toThrow('GIS không có google.accounts.id');
    const third = loadGis(document, scope);
    scope.google = { accounts: { id: gis } };
    const last = document.head.querySelectorAll('script');
    last[last.length - 1]!.onload!(new Event('load'));
    expect(await third).toBe(gis);
  });

  it('vẽ nút; bấm xong trả idToken; thiếu credential thì thôi', async () => {
    const { gis, fire } = fakeGis();
    const got: string[] = [];
    const parent = document.createElement('div');
    await renderGoogleButton(
      parent,
      'cid',
      (t) => got.push(t),
      async () => gis,
    );
    expect(gis.initialize).toHaveBeenCalledWith(expect.objectContaining({ client_id: 'cid', ux_mode: 'popup' }));
    expect(gis.renderButton).toHaveBeenCalledWith(parent, expect.objectContaining({ locale: 'vi' }));
    fire();
    fire('id-token');
    expect(got).toEqual(['id-token']);
  });
});

describe('ConfirmDialog (Yêu cầu 5.7)', () => {
  it('ghi chú bắt buộc ≥ 3 ký tự, hai bước, Esc / Thôi huỷ', async () => {
    const w = mount(ConfirmDialog, {
      props: { title: 'Duyệt', label: 'Ghi chú', action: 'Duyệt' },
      attachTo: document.body,
    });
    expect(w.get('[data-testid="confirm-next"]').attributes('disabled')).toBeDefined();
    await w.get('[data-testid="confirm-text"]').setValue('  ok  ');
    expect(w.get('[data-testid="confirm-next"]').attributes('disabled')).toBeDefined();
    await w.get('[data-testid="confirm-text"]').setValue(' Đã đối chiếu ');
    await w.get('[data-testid="confirm-next"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="confirm-again"]').exists()).toBe(true);
    expect(document.activeElement?.getAttribute('data-testid')).toBe('confirm-yes');
    await w.get('[data-testid="confirm-yes"]').trigger('click');
    expect(w.emitted('confirm')).toEqual([['Đã đối chiếu']]);
    await w.get('[role="dialog"]').trigger('keydown', { key: 'Escape' });
    await w.get('[data-testid="confirm-cancel"]').trigger('click');
    expect(w.emitted('cancel')).toHaveLength(2);
    await w.setProps({ error: 'Đơn đã xử lý xong.' });
    expect(w.get('[data-testid="confirm-error"]').text()).toBe('Đơn đã xử lý xong.');
    w.unmount();
  });

  it('không có ô ghi chú: chỉ xác nhận hai bước', async () => {
    const w = mount(ConfirmDialog, { props: { title: 'Gán', action: 'Gán' } });
    expect(w.find('[data-testid="confirm-text"]').exists()).toBe(false);
    await w.get('[data-testid="confirm-next"]').trigger('click');
    await w.get('[data-testid="confirm-yes"]').trigger('click');
    expect(w.emitted('confirm')).toEqual([['']]);
  });
});

describe('App', () => {
  it('chưa đăng nhập → màn đăng nhập; lỗi lạ hiện lời; không có quyền → "Không có quyền"', async () => {
    let me = fail(401, 'unauthenticated');
    server({ 'GET /admin/me': () => me(), 'POST /auth/logout': ok() });
    const a = mount(App, { props: { clientId: '' } });
    expect(a.find('[data-testid="app-loading"]').exists()).toBe(true);
    await flushPromises();
    expect(a.find('[data-testid="login-no-client"]').exists()).toBe(true);
    expect(a.find('[data-testid="app-error"]').exists()).toBe(false);
    // Màn đăng nhập báo: không có quyền / đã đăng nhập (hỏi lại máy chủ)
    a.findComponent({ name: 'LoginView' }).vm.$emit('forbidden');
    await flushPromises();
    expect(a.find('[data-testid="forbidden"]').exists()).toBe(true);
    await a.get('[data-testid="forbidden-signout"]').trigger('click');
    await flushPromises();
    a.findComponent({ name: 'LoginView' }).vm.$emit('signedIn');
    await flushPromises();
    expect(a.find('[data-testid="login-no-client"]').exists()).toBe(true);
    a.unmount();
    me = () => 'offline';
    const b = mount(App, { props: { clientId: '' } });
    await flushPromises();
    expect(b.get('[data-testid="app-error"]').text()).toContain('Mất mạng');
    b.unmount();
    me = fail(403, 'not_admin');
    const c = mount(App, { props: { clientId: '' } });
    await flushPromises();
    expect(c.get('[data-testid="forbidden"] h1').text()).toBe('Không có quyền');
    await c.get('[data-testid="forbidden-signout"]').trigger('click');
    await flushPromises();
    expect(c.find('[data-testid="login-no-client"]').exists()).toBe(true);
  });

  it('đã đăng nhập: email đã che, chuyển mục, đăng xuất', async () => {
    server({
      'GET /admin/me': ok({ id: 'a1', emailMasked: 'b***@example.com', role: 'admin' }),
      'GET /admin/billing/orders': ok({ page: 1, items: [] }),
      'GET /admin/billing/transactions': ok({ items: [] }),
      'GET /admin/billing/revenue': ok({ items: [] }),
      'GET /admin/audit': ok({ items: [] }),
      'POST /auth/logout': ok(),
    });
    const w = mount(App, { props: { clientId: '' } });
    await flushPromises();
    expect(w.get('[data-testid="admin-email"]').text()).toBe('b***@example.com');
    for (const tab of ['transactions', 'users', 'revenue', 'audit', 'orders']) {
      await w.get(`[data-testid="tab-${tab}"]`).trigger('click');
      await flushPromises();
      expect(w.find(`[data-testid="${tab}"]`).exists()).toBe(true);
    }
    await w.get('[data-testid="signout"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="login-no-client"]').exists()).toBe(true);
  });

  it('mặc định đọc client ID từ biến môi trường', async () => {
    vi.stubEnv('VITE_GOOGLE_WEB_CLIENT_ID', '');
    server({ 'GET /admin/me': fail(401, 'unauthenticated') });
    const w = mount(App);
    await flushPromises();
    expect(w.find('[data-testid="login-no-client"]').exists()).toBe(true);
    vi.unstubAllEnvs();
  });
});
