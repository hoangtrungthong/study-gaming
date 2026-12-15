import { eq } from 'drizzle-orm';
import { users } from '../src/db/schema.js';
import type { GooglePlayClient, ProductPurchase, VoidedPurchase } from '../src/billing/google-play.client.js';
import { createAppStoreClient, type AppleTransaction, type AppStoreClient } from '../src/billing/app-store.client.js';
import type { AppStoreConfig } from '../src/billing/config.js';
import { AppleSigner } from './apple-signing.js';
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

/** Cấu hình App Store của test (khớp biến `APP_STORE_*` trong `APPLE_ENV` của `billing-apple.e2e.test.ts`). */
export const APPLE_TEST: Omit<AppStoreConfig, 'hmacKey'> = {
  bundleId: 'com.trungthong.tomo',
  productId: 'no_ads',
  appAppleId: 1234567890,
  environments: ['Production', 'Sandbox'],
};

/**
 * App Store giả (phase-2 §9.4): ký giao dịch / thông báo bằng chuỗi chứng chỉ giả; kiểm bằng client thật
 * (`SignedDataVerifier` của Apple) chỉ tin chứng chỉ gốc giả đó, tắt OCSP.
 */
export class FakeAppStore implements AppStoreClient {
  readonly signer = new AppleSigner();
  private readonly real: AppStoreClient;
  private nextId = 2000000000000001;

  constructor(config: Omit<AppStoreConfig, 'hmacKey'> = APPLE_TEST) {
    this.real = createAppStoreClient({ ...config, hmacKey: 'x'.repeat(32) }, [this.signer.rootDer], false);
  }

  transaction(signed: string) {
    return this.real.transaction(signed);
  }

  notification(signedPayload: string) {
    return this.real.notification(signedPayload);
  }

  /** Giao dịch mua một lần `no_ads` (môi trường Production), ghi đè trường bằng `fields`. */
  transactionPayload(fields: Partial<AppleTransaction> = {}): AppleTransaction {
    const id = String(this.nextId++);
    return {
      transactionId: id,
      originalTransactionId: id,
      bundleId: APPLE_TEST.bundleId,
      productId: APPLE_TEST.productId,
      purchaseDate: Date.parse('2026-11-20T02:00:00Z'),
      originalPurchaseDate: Date.parse('2026-11-20T02:00:00Z'),
      quantity: 1,
      type: 'Non-Consumable',
      inAppOwnershipType: 'PURCHASED',
      signedDate: Date.parse('2026-11-20T02:00:01Z'),
      environment: 'Production',
      transactionReason: 'PURCHASE',
      storefront: 'VNM',
      storefrontId: '143471',
      ...fields,
    };
  }

  signTransaction(payload: AppleTransaction): string {
    return this.signer.sign(payload);
  }

  /** Thông báo máy chủ V2 (`data.signedTransactionInfo` ký lồng bên trong). */
  signNotification(
    notificationType: string,
    transaction: AppleTransaction | null,
    extra: { environment?: string; bundleId?: string; uuid?: string } = {},
  ): string {
    return this.signer.sign({
      notificationType,
      notificationUUID: extra.uuid ?? `00000000-0000-4000-8000-${String(this.nextId++).slice(-12)}`,
      version: '2.0',
      signedDate: Date.parse('2026-11-21T00:00:00Z'),
      data: {
        appAppleId: APPLE_TEST.appAppleId,
        bundleId: extra.bundleId ?? APPLE_TEST.bundleId,
        environment: extra.environment ?? transaction?.environment ?? 'Production',
        ...(transaction ? { signedTransactionInfo: this.signTransaction(transaction) } : {}),
      },
    });
  }
}
