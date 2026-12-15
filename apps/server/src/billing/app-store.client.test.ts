import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { X509Certificate } from 'node:crypto';
import { SignedDataVerifier, VerificationException, VerificationStatus } from '@apple/app-store-server-library';
import { describe, expect, it, vi } from 'vitest';
import { APPLE_TEST, FakeAppStore } from '../../test/billing-helpers.js';
import { AppleSigner } from '../../test/apple-signing.js';
import { APPLE_ROOTS_DIR, createAppStoreClient, loadAppleRoots } from './app-store.client.js';
import type { AppStoreConfig } from './config.js';
import { appAccountTokenOf } from './entitlement.service.js';

const config = (extra: Partial<AppStoreConfig> = {}): AppStoreConfig => ({
  ...APPLE_TEST,
  hmacKey: 'k'.repeat(32),
  ...extra,
});

describe('chứng chỉ gốc Apple', () => {
  it('thư mục certs/apple có Apple Root CA - G3 đúng dấu vân tay (README)', () => {
    const [g3] = loadAppleRoots();
    const cert = new X509Certificate(g3!);
    expect(cert.subject).toContain('CN=Apple Root CA - G3');
    expect(cert.fingerprint256).toBe(
      '63:34:3A:BF:B8:9A:6A:03:EB:B5:7E:9B:3F:5F:A7:BE:7C:4F:5C:75:6F:30:17:B3:A8:C4:88:C3:65:3E:91:79',
    );
    expect(APPLE_ROOTS_DIR.replace(/\\/g, '/')).toMatch(/apps\/server\/certs\/apple$/);
  });

  it('thư mục không có *.cer → lỗi lúc khởi động; client mặc định đọc gốc thật', () => {
    const dir = mkdtempSync(join(tmpdir(), 'apple-'));
    writeFileSync(join(dir, 'README.md'), 'x');
    expect(() => loadAppleRoots(dir)).toThrow(/\*\.cer/);
    expect(createAppStoreClient(config())).toBeDefined();
  });
});

describe('client App Store (SignedDataVerifier thật, chuỗi chứng chỉ giả)', () => {
  it('giao dịch ký đúng → trả nội dung; mỗi môi trường được nhận', async () => {
    const fake = new FakeAppStore();
    const prod = fake.transactionPayload({ appAccountToken: 'abc' });
    expect(await fake.transaction(fake.signTransaction(prod))).toMatchObject({
      originalTransactionId: prod.originalTransactionId,
      appAccountToken: 'abc',
    });
    const sandbox = fake.transactionPayload({ environment: 'Sandbox' });
    expect((await fake.transaction(fake.signTransaction(sandbox))).environment).toBe('Sandbox');
  });

  it('sai mã app / môi trường không nhận / gốc lạ / chuỗi thiếu / không phải JWS → 400 invalid_transaction', async () => {
    const fake = new FakeAppStore();
    const reject = (signed: string, reason: string) =>
      expect(fake.transaction(signed)).rejects.toMatchObject({
        code: 'invalid_transaction',
        status: 400,
        reason,
      });
    await reject(fake.signTransaction(fake.transactionPayload({ bundleId: 'com.other' })), 'INVALID_APP_IDENTIFIER');
    await reject(fake.signTransaction(fake.transactionPayload({ environment: 'Xcode' })), 'INVALID_ENVIRONMENT');
    await reject(new AppleSigner().sign(fake.transactionPayload()), 'VERIFICATION_FAILURE');
    await reject(fake.signer.signShortChain(fake.transactionPayload()), 'INVALID_CERTIFICATE');
    await reject('khong-phai-jws', 'VERIFICATION_FAILURE');
    // Chỉ nhận Production: giao dịch sandbox bị từ chối
    const prodOnly = new FakeAppStore({ ...APPLE_TEST, environments: ['Production'] });
    await expect(
      prodOnly.transaction(prodOnly.signTransaction(prodOnly.transactionPayload({ environment: 'Sandbox' }))),
    ).rejects.toMatchObject({ reason: 'INVALID_ENVIRONMENT' });
  });

  it('thông báo V2: kiểm cả chuỗi ký ngoài lẫn giao dịch lồng bên trong', async () => {
    const fake = new FakeAppStore();
    const tx = fake.transactionPayload({ environment: 'Sandbox', revocationDate: Date.parse('2026-11-21T00:00:00Z') });
    const n = await fake.notification(fake.signNotification('REFUND', tx, { uuid: 'u-1' }));
    expect(n).toMatchObject({ type: 'REFUND', subtype: null, uuid: 'u-1' });
    expect(n.transaction?.originalTransactionId).toBe(tx.originalTransactionId);
    const test = await fake.notification(fake.signNotification('TEST', null));
    expect(test.transaction).toBeNull();
    // Thiếu trường: giá trị rỗng
    const bare = await fake.notification(
      fake.signer.sign({ data: { bundleId: APPLE_TEST.bundleId, appAppleId: 1234567890, environment: 'Production' } }),
    );
    expect(bare).toEqual({ type: '', subtype: null, uuid: null, transaction: null });
  });

  it('thông báo sai mã app / giao dịch lồng bên trong sai → 400 invalid_notification', async () => {
    const fake = new FakeAppStore();
    const tx = fake.transactionPayload();
    await expect(
      fake.notification(fake.signNotification('REFUND', tx, { bundleId: 'com.other' })),
    ).rejects.toMatchObject({ code: 'invalid_notification', reason: 'INVALID_APP_IDENTIFIER' });
    const forged = fake.signer.sign({
      notificationType: 'REFUND',
      data: {
        bundleId: APPLE_TEST.bundleId,
        appAppleId: 1234567890,
        environment: 'Production',
        signedTransactionInfo: new AppleSigner().sign(tx),
      },
    });
    await expect(fake.notification(forged)).rejects.toMatchObject({
      code: 'invalid_notification',
      reason: 'VERIFICATION_FAILURE',
    });
  });

  it('kiểm thu hồi chứng chỉ lỗi mạng → 503 app_store_unavailable; lỗi lạ → 503', async () => {
    const fake = new FakeAppStore();
    const client = createAppStoreClient(config({ environments: ['Production'] }), [fake.signer.rootDer], false);
    // Thay hàm của thư viện để giả lỗi OCSP (mạng) và lỗi lạ
    const spy = vi
      .spyOn(SignedDataVerifier.prototype, 'verifyAndDecodeTransaction')
      .mockRejectedValueOnce(new VerificationException(VerificationStatus.RETRYABLE_VERIFICATION_FAILURE))
      .mockRejectedValueOnce(new Error('lạ'));
    await expect(client.transaction('x')).rejects.toMatchObject({ code: 'app_store_unavailable', status: 503 });
    await expect(client.transaction('x')).rejects.toMatchObject({ status: 503, reason: 'UNKNOWN', extra: {} });
    spy.mockRestore();
  });
});

describe('appAccountToken (F-1)', () => {
  it('UUID phiên bản 8 suy từ 32 ký tự đầu của purchaseAccountId, chữ thường, ổn định', () => {
    const hmac = 'ABCDEF0123456789abcdef0123456789' + 'f'.repeat(32);
    const token = appAccountTokenOf(hmac);
    expect(token).toBe('abcdef01-2345-8789-abcd-ef0123456789');
    expect(token).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(appAccountTokenOf('0'.repeat(64))).toBe('00000000-0000-8000-8000-000000000000');
    expect(appAccountTokenOf(hmac)).toBe(token);
  });
});
