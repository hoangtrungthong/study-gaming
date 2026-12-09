import { readFileSync } from 'node:fs';
import { HOUR } from '../common/clock.js';
import { ConfigError, type Env } from '../config/env.js';

/** Tài khoản nhận chuyển khoản (CC-3). */
export interface BankAccount {
  bin: string;
  accountNo: string;
  accountName: string;
  shortName: string;
}

/** Khung giá ra mắt `[from, until)` (CC-6). */
export interface LaunchWindow {
  from: Date;
  until: Date;
}

export interface GooglePlayConfig {
  packageName: string;
  productId: string;
  /** Khoá tài khoản dịch vụ (JSON đã đọc); không bao giờ ghi ra log. */
  credentials: Record<string, unknown>;
  hmacKey: string;
}

/** Cấu hình mua hàng đã kiểm (design §3.1). Phần nào `null` là phần đó tắt. */
export interface BillingConfig {
  priceWeb: number;
  priceLaunch: number;
  launch: LaunchWindow | null;
  orderTtlMs: number;
  prefix: string;
  /** Không có → không tạo được đơn chuyển khoản (`transfer_unavailable`). */
  bank: BankAccount | null;
  /** Không có → chỉ duyệt tay (`autoConfirm: false`). */
  sepay: { apiKey: string; ipAllowlist: string[] } | null;
  /** Giá niêm yết trên Google Play, chỉ để ước tính doanh thu (CC-24). */
  googlePrice: number;
  /** Không có → `POST /billing/google/*` trả 503, không đọc Voided Purchases. */
  google: GooglePlayConfig | null;
}

/** Ngày giờ Việt Nam: `YYYY-MM-DD` (0 giờ), `YYYY-MM-DDTHH:mm[:ss]`, hoặc ISO có múi giờ. */
export function parseVnTime(value: string): Date | null {
  let text = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) text += 'T00:00:00';
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(text)) text += '+07:00';
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
}

function launchWindow(env: Env): LaunchWindow | null {
  if (!env.LAUNCH_PRICE_FROM || !env.LAUNCH_PRICE_UNTIL) return null;
  const from = parseVnTime(env.LAUNCH_PRICE_FROM);
  const until = parseVnTime(env.LAUNCH_PRICE_UNTIL);
  const bad = [...(from ? [] : ['LAUNCH_PRICE_FROM']), ...(until ? [] : ['LAUNCH_PRICE_UNTIL'])];
  if (bad.length) throw new ConfigError(bad);
  if (from! >= until!) throw new ConfigError(['LAUNCH_PRICE_UNTIL']);
  return { from: from!, until: until! };
}

function bankAccount(env: Env): BankAccount | null {
  if (!env.BANK_BIN || !env.BANK_ACCOUNT_NO || !env.BANK_ACCOUNT_NAME) return null;
  const bad = [
    ...(/^\d{6}$/.test(env.BANK_BIN) ? [] : ['BANK_BIN']),
    ...(/^[0-9A-Za-z]{1,19}$/.test(env.BANK_ACCOUNT_NO) ? [] : ['BANK_ACCOUNT_NO']),
  ];
  if (bad.length) throw new ConfigError(bad);
  return {
    bin: env.BANK_BIN,
    accountNo: env.BANK_ACCOUNT_NO,
    accountName: env.BANK_ACCOUNT_NAME,
    shortName: env.BANK_SHORT_NAME ?? '',
  };
}

function credentialsOf(env: Env, read: (path: string) => string): Record<string, unknown> | null {
  const name = env.GOOGLE_SERVICE_ACCOUNT_JSON ? 'GOOGLE_SERVICE_ACCOUNT_JSON' : 'GOOGLE_SERVICE_ACCOUNT_FILE';
  let text: string;
  if (env.GOOGLE_SERVICE_ACCOUNT_JSON) text = env.GOOGLE_SERVICE_ACCOUNT_JSON;
  else if (env.GOOGLE_SERVICE_ACCOUNT_FILE) {
    try {
      text = read(env.GOOGLE_SERVICE_ACCOUNT_FILE);
    } catch {
      throw new ConfigError([name]);
    }
  } else return null;
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  } catch {
    // Lỗi phân tích có thể chứa một phần khoá: chỉ báo tên biến
  }
  throw new ConfigError([name]);
}

function googlePlay(env: Env, read: (path: string) => string): GooglePlayConfig | null {
  if (!env.GOOGLE_PLAY_PACKAGE || !env.GOOGLE_PLAY_PRODUCT_ID || !env.PURCHASE_ACCOUNT_HMAC_KEY) return null;
  const credentials = credentialsOf(env, read);
  if (!credentials) return null;
  if (env.PURCHASE_ACCOUNT_HMAC_KEY.length < 32) throw new ConfigError(['PURCHASE_ACCOUNT_HMAC_KEY']);
  return {
    packageName: env.GOOGLE_PLAY_PACKAGE,
    productId: env.GOOGLE_PLAY_PRODUCT_ID,
    credentials,
    hmacKey: env.PURCHASE_ACCOUNT_HMAC_KEY,
  };
}

/** Khoá webhook tối thiểu; khoá mẫu (chứa `change-me`) bị từ chối để không mở webhook bằng khoá ai cũng biết. */
export const SEPAY_KEY_MIN = 24;

function sepayConfig(env: Env, bank: BankAccount | null): BillingConfig['sepay'] {
  if (!env.SEPAY_ENABLED || !env.SEPAY_API_KEY || !bank) return null;
  if (env.SEPAY_API_KEY.length < SEPAY_KEY_MIN || /change-?me/i.test(env.SEPAY_API_KEY)) {
    throw new ConfigError(['SEPAY_API_KEY']);
  }
  return { apiKey: env.SEPAY_API_KEY, ipAllowlist: env.SEPAY_IP_ALLOWLIST };
}

/**
 * Đọc cấu hình mua hàng lúc khởi động (design §3.1). Thiếu biến của phần nào thì phần đó tắt, máy chủ vẫn chạy; biến có
 * mà sai định dạng thì `ConfigError` (chỉ nêu tên biến, không in giá trị).
 */
export function billingConfig(
  env: Env,
  read: (path: string) => string = (p) => readFileSync(p, 'utf8'),
): BillingConfig {
  const bank = bankAccount(env);
  return {
    priceWeb: env.PRICE_WEB,
    priceLaunch: env.PRICE_WEB_LAUNCH,
    launch: launchWindow(env),
    orderTtlMs: env.ORDER_TTL_HOURS * HOUR,
    prefix: env.ORDER_CODE_PREFIX,
    bank,
    sepay: sepayConfig(env, bank),
    googlePrice: env.GOOGLE_PLAY_PRICE,
    google: googlePlay(env, read),
  };
}

/** Tên các phần đang tắt, để ghi một dòng log lúc khởi động (không có giá trị bí mật). */
export function disabledParts(config: BillingConfig): string[] {
  return [
    ...(config.bank ? [] : ['chuyển khoản (thiếu BANK_*)']),
    ...(config.sepay ? [] : ['webhook SePay (SEPAY_ENABLED, SEPAY_API_KEY)']),
    ...(config.google ? [] : ['Google Play (GOOGLE_PLAY_*, GOOGLE_SERVICE_ACCOUNT_*, PURCHASE_ACCOUNT_HMAC_KEY)']),
  ];
}
