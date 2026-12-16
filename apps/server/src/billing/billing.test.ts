import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Request } from 'express';
import { describe, expect, it } from 'vitest';
import { loadEnv } from '../config/env.js';
import { SepayDriver, parseSepayTime, sameSecret } from './bank-feed.js';
import { billingConfig, disabledParts, parseVnTime } from './config.js';
import { applyPayment } from './payment.js';
import { webPrice } from './pricing.js';
import { revenueCsv } from './admin-billing.service.js';
import { isUniqueViolation } from './order.service.js';
import { logLine } from '../common/errors.js';

const base = {
  DATABASE_URL: 'postgres://u:p@localhost/db',
  APP_ORIGIN: 'https://tomo.example',
  OTP_PEPPER: 'p'.repeat(32),
  CONSENT_VERSION: '2026-11',
};
const bank = { BANK_BIN: '970422', BANK_ACCOUNT_NO: '0123456789', BANK_ACCOUNT_NAME: 'TOMO' };
const google = {
  GOOGLE_PLAY_PACKAGE: 'vn.tomo.game',
  GOOGLE_PLAY_PRODUCT_ID: 'no_ads',
  PURCHASE_ACCOUNT_HMAC_KEY: 'k'.repeat(32),
};
const apple = {
  APP_STORE_BUNDLE_ID: 'com.trungthong.tomo',
  APP_STORE_PRODUCT_ID: 'no_ads',
  APP_STORE_APP_ID: '1234567890',
  PURCHASE_ACCOUNT_HMAC_KEY: 'k'.repeat(32),
};
const config = (extra: Record<string, string> = {}, read?: (p: string) => string) =>
  billingConfig(loadEnv({ ...base, ...extra }), read);

describe('cấu hình mua hàng (design §3.1)', () => {
  it('mặc định: giá 59.000 / 39.000, hạn 24 giờ, tiền tố TOMO; thiếu biến thì mọi phần tắt', () => {
    const c = config();
    expect(c).toMatchObject({
      priceWeb: 59_000,
      priceLaunch: 39_000,
      launch: null,
      prefix: 'TOMO',
      googlePrice: 79_000,
    });
    expect(c.orderTtlMs).toBe(24 * 3_600_000);
    expect([c.bank, c.sepay, c.google, c.appStore]).toEqual([null, null, null, null]);
    expect(disabledParts(c)).toHaveLength(4);
  });

  it('đủ biến: bật chuyển khoản, SePay, Google Play (JSON trong biến hoặc tệp)', () => {
    const c = config({
      ...bank,
      SEPAY_ENABLED: 'true',
      SEPAY_API_KEY: 'k'.repeat(24),
      SEPAY_IP_ALLOWLIST: '1.2.3.4',
      ...google,
      GOOGLE_SERVICE_ACCOUNT_JSON: '{"type":"service_account"}',
      ...apple,
    });
    expect(c.bank).toEqual({ bin: '970422', accountNo: '0123456789', accountName: 'TOMO', shortName: '' });
    expect(c.sepay).toEqual({ apiKey: 'k'.repeat(24), ipAllowlist: ['1.2.3.4'] });
    expect(c.google).toMatchObject({ packageName: 'vn.tomo.game', credentials: { type: 'service_account' } });
    expect(disabledParts(c)).toEqual([]);
    const fromFile = config({ ...google, GOOGLE_SERVICE_ACCOUNT_FILE: '/run/secrets/g.json' }, () => '{"a":1}');
    expect(fromFile.google?.credentials).toEqual({ a: 1 });
    const file = join(mkdtempSync(join(tmpdir(), 'tomo-')), 'g.json');
    writeFileSync(file, '{"b":2}');
    expect(config({ ...google, GOOGLE_SERVICE_ACCOUNT_FILE: file }).google?.credentials).toEqual({ b: 2 });
    expect(config({ ...google }).google).toBeNull();
    // SePay cần cả tài khoản nhận
    expect(config({ SEPAY_ENABLED: 'true', SEPAY_API_KEY: 'k'.repeat(24) }).sepay).toBeNull();
  });

  it('biến có mà sai định dạng: ConfigError chỉ nêu tên biến, không in giá trị', () => {
    const fails = (extra: Record<string, string>, read?: (p: string) => string) => {
      try {
        config(extra, read);
      } catch (error) {
        return (error as Error).message;
      }
      return 'không lỗi';
    };
    expect(fails({ ...bank, BANK_BIN: '97042', BANK_ACCOUNT_NO: 'có dấu' })).toContain('BANK_BIN, BANK_ACCOUNT_NO');
    expect(fails({ ...google, GOOGLE_SERVICE_ACCOUNT_JSON: '{"private_key":"bí mật"' })).not.toContain('bí mật');
    expect(fails({ ...google, GOOGLE_SERVICE_ACCOUNT_JSON: '[1]' })).toContain('GOOGLE_SERVICE_ACCOUNT_JSON');
    const missingFile = () => {
      throw new Error('ENOENT');
    };
    expect(fails({ ...google, GOOGLE_SERVICE_ACCOUNT_FILE: '/x' }, missingFile)).toContain(
      'GOOGLE_SERVICE_ACCOUNT_FILE',
    );
    expect(fails({ ...google, GOOGLE_SERVICE_ACCOUNT_JSON: '{}', PURCHASE_ACCOUNT_HMAC_KEY: 'ngan' })).toContain(
      'PURCHASE_ACCOUNT_HMAC_KEY',
    );
    expect(fails({ LAUNCH_PRICE_FROM: 'mai', LAUNCH_PRICE_UNTIL: 'kia' })).toContain(
      'LAUNCH_PRICE_FROM, LAUNCH_PRICE_UNTIL',
    );
    expect(fails({ LAUNCH_PRICE_FROM: '2026-12-02', LAUNCH_PRICE_UNTIL: '2026-12-01' })).toContain(
      'LAUNCH_PRICE_UNTIL',
    );
    expect(fails({ ORDER_CODE_PREFIX: 'tomo1' })).toContain('ORDER_CODE_PREFIX');
    // Khoá SePay ngắn hoặc là khoá mẫu: không mở webhook bằng khoá ai cũng biết
    expect(fails({ ...bank, SEPAY_ENABLED: 'true', SEPAY_API_KEY: 'ngan' })).toContain('SEPAY_API_KEY');
    expect(fails({ ...bank, SEPAY_ENABLED: 'true', SEPAY_API_KEY: 'fake-sepay-api-key-change-me' })).toContain(
      'SEPAY_API_KEY',
    );
    // App Store: môi trường lạ, Apple ID không phải số, nhận Production mà thiếu Apple ID, khoá HMAC ngắn
    expect(fails({ ...apple, APP_STORE_ENVIRONMENTS: 'Production,Xcode' })).toContain('APP_STORE_ENVIRONMENTS');
    expect(fails({ ...apple, APP_STORE_ENVIRONMENTS: ' , ' })).toContain('APP_STORE_ENVIRONMENTS');
    expect(fails({ ...apple, APP_STORE_APP_ID: 'abc' })).toContain('APP_STORE_APP_ID');
    expect(fails({ ...apple, APP_STORE_APP_ID: '' })).toContain('APP_STORE_APP_ID');
    expect(fails({ ...apple, PURCHASE_ACCOUNT_HMAC_KEY: 'ngan' })).toContain('PURCHASE_ACCOUNT_HMAC_KEY');
    // Chỉ một mốc: không có giá ra mắt
    expect(config({ LAUNCH_PRICE_FROM: '2026-12-01' }).launch).toBeNull();
  });

  it('App Store: mặc định nhận Production + Sandbox (đề xuất); chỉ Sandbox thì không cần Apple ID; thiếu biến thì tắt', () => {
    expect(config(apple).appStore).toEqual({
      bundleId: 'com.trungthong.tomo',
      productId: 'no_ads',
      appAppleId: 1234567890,
      environments: ['Production', 'Sandbox'],
      hmacKey: 'k'.repeat(32),
    });
    const sandbox = config({ ...apple, APP_STORE_APP_ID: '', APP_STORE_ENVIRONMENTS: 'Sandbox,Sandbox' }).appStore;
    expect(sandbox).toMatchObject({ appAppleId: null, environments: ['Sandbox'] });
    expect(config({ ...apple, APP_STORE_PRODUCT_ID: '' }).appStore).toBeNull();
    expect(disabledParts(config(apple))).not.toContain('App Store (APP_STORE_*, PURCHASE_ACCOUNT_HMAC_KEY)');
  });

  it('giờ Việt Nam: ngày, ngày giờ, ISO có múi giờ', () => {
    expect(parseVnTime('2026-12-01')?.toISOString()).toBe('2026-11-30T17:00:00.000Z');
    expect(parseVnTime(' 2026-12-01T08:30 ')?.toISOString()).toBe('2026-12-01T01:30:00.000Z');
    expect(parseVnTime('2026-12-01T08:30:00Z')?.toISOString()).toBe('2026-12-01T08:30:00.000Z');
    expect(parseVnTime('hôm nay')).toBeNull();
  });
});

describe('giá web (CC-6)', () => {
  const launch = { from: new Date('2026-12-01T00:00:00+07:00'), until: new Date('2026-12-31T00:00:00+07:00') };
  const c = { priceWeb: 59_000, priceLaunch: 39_000, launch };

  it('biên [from, until) theo giờ Việt Nam', () => {
    expect(webPrice(c, new Date('2026-11-30T16:59:59.999Z')).kind).toBe('standard');
    expect(webPrice(c, new Date('2026-11-30T17:00:00.000Z'))).toEqual({
      amount: 39_000,
      listPrice: 59_000,
      kind: 'launch',
      launchUntil: '2026-12-30T17:00:00.000Z',
    });
    expect(webPrice(c, new Date('2026-12-30T17:00:00.000Z'))).toEqual({
      amount: 59_000,
      listPrice: 59_000,
      kind: 'standard',
      launchUntil: null,
    });
  });

  it('giá ra mắt không rẻ hơn thì không áp; không có khung thì giá thường', () => {
    expect(webPrice({ ...c, priceLaunch: 59_000 }, new Date('2026-12-05T00:00:00Z')).kind).toBe('standard');
    expect(webPrice({ ...c, launch: null }, new Date('2026-12-05T00:00:00Z')).amount).toBe(59_000);
  });
});

describe('áp tiền vào đơn (bảng design §3.5)', () => {
  const order = (status: string, paidAmount = 0) => ({ status, amount: 59_000, paidAmount });

  it.each([
    ['pending', 0, 59_000, { status: 'paid', paidAmount: 59_000, overpaid: false }, true],
    ['pending', 0, 60_000, { status: 'paid', paidAmount: 60_000, overpaid: true }, true],
    ['pending', 0, 20_000, { status: 'underpaid', paidAmount: 20_000, overpaid: false }, false],
    ['underpaid', 20_000, 39_000, { status: 'paid', paidAmount: 59_000, overpaid: false }, true],
    ['expired', 0, 59_000, { status: 'paid', paidAmount: 59_000, overpaid: false }, true],
    ['expired', 0, 1_000, { status: 'underpaid', paidAmount: 1_000, overpaid: false }, false],
  ])('%s (đã có %i) + %i', (status, paid, amount, after, grant) => {
    expect(applyPayment(order(status, paid), amount)).toEqual({ txStatus: 'applied', order: after, grant });
  });

  it.each([
    ['paid', 'extra'],
    ['refunded', 'extra'],
    ['rejected', 'unmatched'],
    ['cancelled', 'unmatched'],
  ])('đơn %s → giao dịch %s, đơn giữ nguyên', (status, txStatus) => {
    expect(applyPayment(order(status), 59_000)).toEqual({ txStatus, order: null, grant: false });
  });
});

describe('SePay (CC-2)', () => {
  const KEY = 'khoa-sepay-0123456789abcdef';
  const c = config({ ...bank, SEPAY_ENABLED: 'true', SEPAY_API_KEY: KEY });
  const driver = new SepayDriver(c);
  const req = (authorization?: string, ip = '1.1.1.1') => ({ headers: { authorization }, ip }) as unknown as Request;

  it('xác thực Apikey so sánh hằng thời gian; thiếu / sai → từ chối; danh sách IP', () => {
    expect(driver.enabled()).toBe(true);
    expect(driver.authorize(req(`Apikey ${KEY}`))).toBe(true);
    expect(driver.authorize(req('Apikey sai'))).toBe(false);
    expect(driver.authorize(req())).toBe(false);
    expect(sameSecret('a', 'abc')).toBe(false);
    const withIp = new SepayDriver({ ...c, sepay: { apiKey: KEY, ipAllowlist: ['2.2.2.2'] } });
    expect(withIp.authorize(req(`Apikey ${KEY}`))).toBe(false);
    expect(withIp.authorize(req(`Apikey ${KEY}`, '2.2.2.2'))).toBe(true);
    expect(withIp.authorize({ headers: { authorization: `Apikey ${KEY}` } } as unknown as Request)).toBe(false);
    expect(new SepayDriver(config()).enabled()).toBe(false);
    expect(driver.success()).toEqual({ status: 200, body: { success: true } });
  });

  it('đọc tiền vào: cắt nội dung 140 ký tự, giờ Việt Nam; mã số dạng chuỗi', () => {
    const parsed = driver.parse({
      id: '123',
      transactionDate: '2026-12-01 14:02:37',
      accountNumber: '0123456789',
      code: null,
      content: 'x'.repeat(200),
      transferType: 'in',
      transferAmount: 59_000,
      referenceCode: null,
      accumulated: 1,
    });
    expect(parsed).toMatchObject({
      ok: true,
      externalId: '123',
      items: [{ externalId: '123', amount: 59_000, code: null, bankRef: null }],
    });
    const item = parsed.ok ? parsed.items[0]! : null;
    expect(item?.content).toHaveLength(140);
    expect(item?.transactionAt.toISOString()).toBe('2026-12-01T07:02:37.000Z');
    expect(driver.parse({ id: 1, transactionDate: '01/12/2026', transferType: 'in', transferAmount: 1 })).toEqual({
      ok: false,
    });
    expect(driver.parse(null)).toEqual({ ok: false });
  });

  it('giờ SePay sai → null', () => {
    expect(parseSepayTime('2026-13-45 99:99:99')).toBeNull();
    expect(parseSepayTime('2026-12-01T00:00:00')?.toISOString()).toBe('2026-11-30T17:00:00.000Z');
  });
});

describe('linh tinh', () => {
  it('CSV doanh thu rỗng chỉ có dòng tiêu đề', () => {
    expect(revenueCsv([]).split('\n')).toHaveLength(2);
  });

  it('nhận lỗi trùng unique của PostgreSQL (có / không bọc cause)', () => {
    expect(isUniqueViolation({ code: '23505', constraint: 'a' }, 'a')).toBe(true);
    expect(isUniqueViolation({ cause: { code: '23505', constraint: 'b' } }, 'a')).toBe(false);
  });
});

describe('log lỗi 500 (AGENTS.md 2.7)', () => {
  it('lỗi câu lệnh drizzle: chỉ mã PostgreSQL và câu lệnh, không có tham số', () => {
    const error = Object.assign(new Error('Failed query: insert … params: TOMO123456,nội dung riêng'), {
      name: 'DrizzleQueryError',
      query: 'insert into "bank_transactions" …',
      cause: { code: '22003' },
    });
    expect(logLine(error)).toBe('Lỗi CSDL 22003: insert into "bank_transactions" …');
    const bare = new Error('Failed query: select … params: token-day-du');
    expect(logLine(bare)).toBe('Lỗi CSDL không rõ mã: (câu lệnh)');
    expect(logLine('chuỗi')).toBe('chuỗi');
    const plain = new Error('khác');
    expect(logLine(plain)).toContain('khác');
    expect(logLine(Object.assign(new Error('x'), { stack: undefined }))).toBe('x');
  });
});
