import { vi } from 'vitest';

export type Reply = { status: number; body?: unknown } | 'offline' | 'text';

/** Máy chủ giả: `METHOD /đường-dẫn?query` → trả lời; ghi lại mọi yêu cầu (đường dẫn + thân). */
export function server(routes: Record<string, (body: unknown) => Reply>) {
  const calls: { key: string; body: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      const key = `${init.method ?? 'GET'} ${url.replace(/^\/api/, '')}`;
      const body = typeof init.body === 'string' ? JSON.parse(init.body) : null;
      calls.push({ key, body });
      const path = key.split('?')[0]!;
      const route = routes[key] ?? routes[path];
      const reply = route ? route(body) : { status: 404, body: { code: 'not_found', message: 'Không tìm thấy.' } };
      if (reply === 'offline') throw new TypeError('Failed to fetch');
      if (reply === 'text') return new Response('<html>lỗi proxy</html>', { status: 502 });
      return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), { status: reply.status });
    }),
  );
  return { calls, keys: () => calls.map((c) => c.key) };
}

export const ok =
  (body: unknown = {}) =>
  () =>
    ({ status: 200, body }) as Reply;
export const fail =
  (status: number, code: string, message = 'Lỗi máy chủ.') =>
  () =>
    ({ status, body: { code, message } }) as Reply;

export const ORDER = {
  id: 'o1',
  code: 'TOMO7K3QXP',
  userId: 'u1',
  email: 'an@example.com',
  amount: 59000,
  listPrice: 59000,
  priceKind: 'standard',
  paidAmount: 20000,
  status: 'underpaid',
  overpaid: false,
  expiresAt: '2026-12-02T03:00:00.000Z',
  paidAt: null,
  decisionNote: null,
  createdAt: '2026-12-01T03:00:00.000Z',
};

export const TX = {
  id: 't1',
  provider: 'sepay',
  externalId: '42',
  amount: 39000,
  content: 'quen ma',
  matchedCode: null,
  orderId: null,
  status: 'unmatched',
  transactionAt: '2026-12-01T03:05:00.000Z',
  receivedAt: '2026-12-01T03:05:01.000Z',
};
