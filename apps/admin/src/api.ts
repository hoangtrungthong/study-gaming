/** Kết quả gọi API: lỗi luôn có `message` tiếng Việt để hiện cho người quản trị. */
export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; code: string; message: string };

const OFFLINE = {
  ok: false,
  status: 0,
  code: 'offline',
  message: 'Mất mạng hoặc máy chủ không trả lời. Thử lại sau.',
} as const;

/** Gọi `/api…` cùng nguồn (cookie `tomo_admin_sid`). Không ném lỗi. */
export async function api<T>(
  path: string,
  options: { method?: 'GET' | 'POST'; body?: unknown } = {},
): Promise<ApiResult<T>> {
  let res: Response;
  let text: string;
  try {
    res = await fetch(`/api${path}`, {
      method: options.method ?? 'GET',
      headers: options.body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: 'same-origin',
    });
    text = await res.text();
  } catch {
    return OFFLINE;
  }
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    // Không phải JSON (trang lỗi của proxy)
  }
  if (res.ok) return { ok: true, data: body as T };
  const record = (body && typeof body === 'object' ? body : {}) as { code?: unknown; message?: unknown };
  return {
    ok: false,
    status: res.status,
    code: typeof record.code === 'string' ? record.code : `http_${res.status}`,
    message: typeof record.message === 'string' ? record.message : `Máy chủ lỗi (${res.status}).`,
  };
}

const post = <T>(path: string, body: unknown = {}) => api<T>(path, { method: 'POST', body });
const query = (params: Record<string, string | number | undefined>) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params))
    if (value !== undefined && value !== '') search.set(key, String(value));
  const text = search.toString();
  return text ? `?${text}` : '';
};

export interface AdminMe {
  id: string;
  emailMasked: string;
  role: string;
}

export interface Order {
  id: string;
  code: string;
  userId: string | null;
  email: string | null;
  amount: number;
  listPrice: number;
  priceKind: string;
  paidAmount: number;
  status: string;
  overpaid: boolean;
  expiresAt: string;
  paidAt: string | null;
  decisionNote: string | null;
  createdAt: string;
}

export interface BankTx {
  id: string;
  provider: string;
  externalId: string;
  amount: number;
  content: string | null;
  matchedCode: string | null;
  orderId: string | null;
  status: string;
  transactionAt: string;
  receivedAt: string;
}

export interface Grant {
  id: string;
  source: string;
  status: string;
  orderId: string | null;
  storePurchaseId: string | null;
  grantedAt: string;
  revokeReason: string | null;
}

export interface StorePurchase {
  id: string;
  productId: string;
  orderIdStore: string | null;
  state: string;
  acknowledged: boolean;
  purchaseTime: string | null;
  tokenTail: string;
}

export interface UserDetail {
  user: { id: string; email: string; role: string; createdAt: string };
  grants: Grant[];
  orders: Order[];
  storePurchases: StorePurchase[];
}

export interface RevenueRow {
  period: string;
  webOrders: number;
  webAmount: number;
  webRefunded: number;
  googlePurchases: number;
  googleEstimate: number;
  googleVoided: number;
}

export interface AuditRow {
  id: number;
  actor: string;
  action: string;
  targetType: string;
  targetId: string;
  before: unknown;
  after: unknown;
  reason: string | null;
  createdAt: string;
}

export type RevenueQuery = {
  from: string;
  to: string;
  group: 'day' | 'month';
};

/** Các endpoint quản trị (apps/server/src/billing/admin.controller.ts). */
export const adminApi = {
  me: () => api<AdminMe>('/admin/me'),
  signIn: (idToken: string) => post<unknown>('/auth/google', { idToken, client: 'admin' }),
  signOut: () => post<unknown>('/auth/logout'),
  orders: (params: { status?: string; q?: string; page?: number }) =>
    api<{ page: number; items: Order[] }>(`/admin/billing/orders${query(params)}`),
  transactions: (status?: 'unmatched' | 'extra') =>
    api<{ items: BankTx[] }>(`/admin/billing/transactions${query({ status })}`),
  approve: (orderId: string, note: string, transactionId?: string) =>
    post<Order>(`/admin/billing/orders/${orderId}/approve`, { note, ...(transactionId ? { transactionId } : {}) }),
  reject: (orderId: string, reason: string) => post<Order>(`/admin/billing/orders/${orderId}/reject`, { reason }),
  refunded: (orderId: string, note: string) => post<Order>(`/admin/billing/orders/${orderId}/refunded`, { note }),
  assign: (transactionId: string, orderId: string) =>
    post<Order>(`/admin/billing/transactions/${transactionId}/assign`, { orderId }),
  grant: (userId: string, note: string) => post<{ id: string | null }>('/admin/billing/grants', { userId, note }),
  transfer: (purchaseId: string, toUserId: string, note: string) =>
    post<unknown>(`/admin/billing/store-purchases/${purchaseId}/transfer`, { toUserId, note }),
  user: (email: string) => api<UserDetail>(`/admin/users${query({ email })}`),
  audit: (params: { targetType?: string; targetId?: string }) =>
    api<{ items: AuditRow[] }>(`/admin/audit${query(params)}`),
  revenue: (params: RevenueQuery) => api<{ items: RevenueRow[] }>(`/admin/billing/revenue${query(params)}`),
  revenueCsvUrl: (params: RevenueQuery) => `/api/admin/billing/revenue${query({ ...params, format: 'csv' })}`,
};
