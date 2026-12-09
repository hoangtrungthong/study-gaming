import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { buildVietQrPayload, phrases, transferPhrases } from '@study/content';
import { ORDER_KEY, POLL_LIMIT_MS, POLL_MS, type TransferOrderView } from './order';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});
const h = vi.hoisted(() => ({ refreshed: 0, openAccount: [] as unknown[] }));
vi.mock('../account/session', () => ({ openAccount: (o: unknown) => void h.openAccount.push(o) }));
vi.mock('./entitlement', () => ({ refreshEntitlement: async () => void h.refreshed++ }));

const { default: TransferOrder } = await import('./TransferOrder.vue');

const BANK = { bin: '970422', accountNo: '0123456789', accountName: 'CONG TY TOMO', shortName: 'MBBank' };
function order(extra: Partial<TransferOrderView> = {}): TransferOrderView {
  const base: TransferOrderView = {
    code: 'TOMO7K3QXP',
    status: 'pending',
    amount: 39000,
    listPrice: 59000,
    priceKind: 'launch',
    paidAmount: 0,
    remaining: 39000,
    expiresAt: new Date(Date.now() + 3_590_000).toISOString(),
    decisionNote: null,
    bank: BANK,
    qrPayload: null,
  };
  const o = { ...base, ...extra };
  if (o.qrPayload === null && (o.status === 'pending' || o.status === 'underpaid')) {
    o.qrPayload = buildVietQrPayload({
      bin: BANK.bin,
      accountNo: BANK.accountNo,
      amount: o.remaining,
      content: o.code,
    });
  }
  return o;
}

type Reply = { status: number; body?: unknown } | 'offline';
function server(routes: Record<string, () => Reply>) {
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      const key = `${init.method} ${url.replace(/^.*\/api/, '')}`;
      calls.push(key);
      const reply = routes[key]?.() ?? { status: 404, body: { code: 'not_found' } };
      if (reply === 'offline') throw new TypeError('Failed to fetch');
      return new Response(JSON.stringify(reply.body ?? {}), { status: reply.status });
    }),
  );
  return calls;
}

const online = (on: boolean) =>
  vi.stubGlobal('navigator', { ...navigator, onLine: on, clipboard: navigator.clipboard });
const said = () => audio.mock!.said.map((s) => s[0]!.text);

beforeEach(() => {
  localStorage.clear();
  h.refreshed = 0;
  h.openAccount = [];
  audio.mock!.said.length = 0;
  online(true);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('TransferOrder (Yêu cầu 2, CC-8, CC-10)', () => {
  it('tạo đơn: QR SVG, số tiền, mã đơn, giá gốc gạch ngang, đếm hạn; lưu đơn đang chờ trên máy; đọc lời hướng dẫn', async () => {
    server({ 'POST /billing/orders': () => ({ status: 200, body: order() }) });
    const w = mount(TransferOrder);
    await flushPromises();
    await flushPromises();
    expect(w.get('[data-testid="transfer-qr"]').html()).toContain('<svg');
    expect(w.get('[data-testid="transfer-code"]').text()).toBe('TOMO7K3QXP');
    expect(w.get('[data-testid="transfer-amount"]').text()).toContain('39.000');
    expect(w.get('[data-testid="transfer-amount"] s').text()).toContain('59.000');
    expect(w.get('[data-testid="transfer-countdown"]').text()).toMatch(/^00:59:\d\d$/);
    expect(w.text()).toContain('MBBank');
    expect(JSON.parse(localStorage.getItem(ORDER_KEY)!).code).toBe('TOMO7K3QXP');
    expect(said()).toContain(transferPhrases.transferHint);
    expect(w.find('[data-testid="transfer-support"]').exists()).toBe(false);
    w.unmount();
  });

  it('hỏi trạng thái mỗi 3 giây khi màn hiện; còn thiếu → QR số còn thiếu; đủ → "Đã mở khoá", làm mới quyền, dừng hỏi', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    let current = order();
    const calls = server({
      'POST /billing/orders': () => ({ status: 200, body: current }),
      'GET /billing/orders/TOMO7K3QXP': () => ({ status: 200, body: current }),
    });
    const w = mount(TransferOrder);
    await flushPromises();
    current = order({ status: 'underpaid', paidAmount: 20000, remaining: 19000 });
    // Tab ẩn: không hỏi
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    await vi.advanceTimersByTimeAsync(POLL_MS);
    expect(calls.filter((c) => c.startsWith('GET'))).toHaveLength(0);
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    await vi.advanceTimersByTimeAsync(POLL_MS);
    await flushPromises();
    expect(w.get('[data-testid="transfer-remaining"]').text()).toContain('19.000');
    expect(w.get('[data-testid="transfer-status"]').text()).toBe(transferPhrases.transferConfirming);
    expect(w.find('[data-testid="transfer-cancel"]').exists()).toBe(false);
    expect(said()).toContain(transferPhrases.transferUnderpaid);
    current = order({ status: 'paid', paidAmount: 39000, remaining: 0, qrPayload: null });
    await vi.advanceTimersByTimeAsync(POLL_MS);
    await flushPromises();
    expect(w.get('[data-testid="transfer-unlocked"]').text()).toContain(phrases.buyUnlocked);
    expect(h.refreshed).toBe(1);
    expect(localStorage.getItem(ORDER_KEY)).toBeNull();
    const before = calls.length;
    await vi.advanceTimersByTimeAsync(POLL_MS * 3);
    expect(calls.length).toBe(before);
    w.unmount();
  });

  it('dừng tự hỏi sau 30 phút, "Kiểm tra lại" hỏi ngay và hỏi tiếp', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    const calls = server({
      'POST /billing/orders': () => ({ status: 200, body: order() }),
      'GET /billing/orders/TOMO7K3QXP': () => ({ status: 200, body: order() }),
    });
    const w = mount(TransferOrder);
    await flushPromises();
    // Tab ẩn trong lúc chờ: đồng hồ vẫn chạy nhưng không hỏi (giữ test nhanh)
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    await vi.advanceTimersByTimeAsync(POLL_LIMIT_MS + POLL_MS);
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    await flushPromises();
    expect(w.find('[data-testid="transfer-poll-stopped"]').exists()).toBe(true);
    const n = calls.length;
    await vi.advanceTimersByTimeAsync(POLL_MS * 2);
    expect(calls.length).toBe(n);
    await w.get('[data-testid="transfer-recheck"]').trigger('click');
    await flushPromises();
    expect(calls.length).toBe(n + 1);
    expect(w.find('[data-testid="transfer-poll-stopped"]').exists()).toBe(false);
    w.unmount();
  });

  it('chép mã đơn; liên hệ hỗ trợ điền sẵn mã đơn (CC-11); trình duyệt chặn chép thì thôi', async () => {
    vi.stubEnv('VITE_SUPPORT_EMAIL', 'hotro@tomo.vn');
    vi.resetModules();
    const { default: Fresh } = await import('./TransferOrder.vue');
    server({ 'POST /billing/orders': () => ({ status: 200, body: order() }) });
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { ...navigator, onLine: true, clipboard: { writeText } });
    const w = mount(Fresh);
    await flushPromises();
    expect(w.get('[data-testid="transfer-support"]').attributes('href')).toBe(
      'mailto:hotro@tomo.vn?subject=%C4%90%C6%A1n%20TOMO7K3QXP',
    );
    await w.get('[data-testid="transfer-copy"]').trigger('click');
    await flushPromises();
    expect(writeText).toHaveBeenCalledWith('TOMO7K3QXP');
    expect(w.get('[data-testid="transfer-copy"]').text()).toBe('Đã chép');
    vi.stubGlobal('navigator', { onLine: true, clipboard: { writeText: () => Promise.reject(new Error('no')) } });
    await w.get('[data-testid="transfer-copy"]').trigger('click');
    await flushPromises();
    w.unmount();
    vi.unstubAllEnvs();
  });

  it('huỷ đơn rồi tạo đơn mới; hết hạn / bị từ chối hiện lý do', async () => {
    let created = order();
    server({
      'POST /billing/orders': () => ({ status: 200, body: created }),
      'POST /billing/orders/TOMO7K3QXP/cancel': () => ({ status: 200, body: order({ status: 'cancelled' }) }),
    });
    const w = mount(TransferOrder);
    await flushPromises();
    await w.get('[data-testid="transfer-cancel"]').trigger('click');
    await flushPromises();
    expect(w.get('[data-testid="transfer-closed"]').text()).toBe('Đơn đã huỷ.');
    created = order({ status: 'rejected', decisionNote: 'Không thấy tiền' });
    await w.get('[data-testid="transfer-new"]').trigger('click');
    await flushPromises();
    expect(w.get('[data-testid="transfer-reason"]').text()).toBe('Không thấy tiền');
    created = order({ status: 'expired' });
    await w.get('[data-testid="transfer-new"]').trigger('click');
    await flushPromises();
    expect(w.get('[data-testid="transfer-closed"]').text()).toBe(transferPhrases.transferExpired);
    created = order({ status: 'refunded' });
    await w.get('[data-testid="transfer-new"]').trigger('click');
    await flushPromises();
    expect(w.get('[data-testid="transfer-closed"]').text()).toBe('Đơn đã được hoàn tiền.');
    w.unmount();
  });

  it('mất mạng: hiện lại đơn đã lưu và báo chưa kiểm tra được; không có đơn thì "Cần có mạng"', async () => {
    online(false);
    const calls = server({});
    const empty = mount(TransferOrder);
    await flushPromises();
    expect(empty.get('[data-testid="transfer-offline"]').text()).toBe(phrases.buyNeedsNetwork);
    empty.unmount();
    localStorage.setItem(ORDER_KEY, JSON.stringify(order()));
    const w = mount(TransferOrder);
    await flushPromises();
    expect(w.get('[data-testid="transfer-offline"]').text()).toBe(transferPhrases.transferOffline);
    expect(w.get('[data-testid="transfer-code"]').text()).toBe('TOMO7K3QXP');
    expect(calls).toHaveLength(0);
    // Mạng chập chờn khi hỏi lại: vẫn giữ đơn
    online(true);
    server({ 'GET /billing/orders/TOMO7K3QXP': () => 'offline' });
    await w.get('[data-testid="transfer-recheck"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="transfer-offline"]').exists()).toBe(true);
    w.unmount();
  });

  it('hết phiên → mở màn Tài khoản; đã bỏ quảng cáo → làm mới quyền; lỗi khác hiện lời máy chủ', async () => {
    let reply: Reply = { status: 401, body: { code: 'unauthenticated' } };
    server({ 'POST /billing/orders': () => reply });
    const a = mount(TransferOrder);
    await flushPromises();
    expect(h.openAccount).toEqual([{ reason: 'purchase' }]);
    a.unmount();
    reply = { status: 409, body: { code: 'already_ad_free', message: 'x' } };
    const b = mount(TransferOrder);
    await flushPromises();
    expect(h.refreshed).toBe(1);
    b.unmount();
    reply = { status: 503, body: { code: 'transfer_unavailable', message: 'Chưa mở bán.' } };
    const c = mount(TransferOrder);
    await flushPromises();
    expect(c.get('[data-testid="transfer-error"]').text()).toBe('Chưa mở bán.');
    c.unmount();
    reply = { status: 500, body: 'lỗi' };
    const d = mount(TransferOrder);
    await flushPromises();
    expect(d.get('[data-testid="transfer-error"]').text()).toBe(phrases.buyFailed);
    d.unmount();
  });
});
