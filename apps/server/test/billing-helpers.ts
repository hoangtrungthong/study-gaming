import { eq } from 'drizzle-orm';
import { users } from '../src/db/schema.js';
import type { GooglePlayClient, ProductPurchase, VoidedPurchase } from '../src/billing/google-play.client.js';
import { CONSENT, ORIGIN, SEPAY_TEST_KEY, TEST_BANK, signInGoogle, type TestApp } from './app.js';

let nextId = 1000;

/** Webhook SePay giả (thân theo tài liệu SePay) có khoá thử; trả phản hồi supertest. */
export function fakeSepay(
  t: TestApp,
  tx: {
    content?: string | null;
    amount: number;
    id?: number | string;
    code?: string | null;
    transferType?: string;
    accountNumber?: string;
  },
  key = SEPAY_TEST_KEY,
) {
  return t.http
    .post('/api/billing/webhooks/sepay')
    .set('Authorization', `Apikey ${key}`)
    .send({
      id: tx.id ?? nextId++,
      gateway: 'MBBank',
      transactionDate: '2026-11-20 10:05:00',
      accountNumber: tx.accountNumber ?? TEST_BANK.accountNo,
      subAccount: null,
      code: tx.code ?? null,
      content: tx.content ?? null,
      transferType: tx.transferType ?? 'in',
      description: 'BankAPINotify',
      transferAmount: tx.amount,
      referenceCode: 'FT26324000001',
      accumulated: 99_000_000,
    });
}

/** Người chơi đăng nhập web: trả cookie + id. */
export async function player(t: TestApp, email = 'mua@example.com') {
  return signInGoogle(t, email);
}

/** Quản trị: tài khoản `boss@example.com` (có trong ADMIN_EMAILS của test), gán vai trò, đăng nhập `client=admin`. */
export async function adminCookie(t: TestApp, email = 'boss@example.com'): Promise<{ cookie: string; userId: string }> {
  const { userId } = await signInGoogle(t, email);
  await t.db.update(users).set({ role: 'admin' }).where(eq(users.id, userId));
  const res = await t.http
    .post('/api/auth/google')
    .set('Origin', ORIGIN)
    .send({ idToken: `fake:sub-${email}:${email}`, client: 'admin', consent: CONSENT })
    .expect(200);
  const cookie = ([] as string[])
    .concat(res.headers['set-cookie'] ?? [])
    .map((c) => c.split(';')[0])
    .join('; ');
  return { cookie, userId };
}

/** Tạo đơn cho người chơi, trả thân đơn. */
export async function createOrder(t: TestApp, cookie: string) {
  return (await t.http.post('/api/billing/orders').set('Cookie', cookie).set('Origin', ORIGIN).expect(200)).body as {
    code: string;
    amount: number;
    status: string;
  };
}

/** Client Google Play giả: giao dịch theo token, ghi lại lần acknowledge. */
export class FakeGooglePlay implements GooglePlayClient {
  purchases = new Map<string, ProductPurchase>();
  acknowledged: string[] = [];
  ackFails = false;
  voided: VoidedPurchase[][] = [];
  voidedCalls: { start: number; page?: string }[] = [];

  async getProduct(_productId: string, token: string) {
    return this.purchases.get(token) ?? null;
  }

  async acknowledge(_productId: string, token: string) {
    if (this.ackFails) throw new Error('mạng lỗi');
    this.acknowledged.push(token);
    const p = this.purchases.get(token);
    if (p) p.acknowledgementState = 1;
  }

  async listVoided(start: number, page?: string) {
    this.voidedCalls.push({ start, page });
    const index = page ? Number(page) : 0;
    const items = this.voided[index] ?? [];
    return { items, nextPageToken: index + 1 < this.voided.length ? String(index + 1) : null };
  }
}
