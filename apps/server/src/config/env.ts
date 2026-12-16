import { z } from 'zod';

const int = (fallback: number) => z.coerce.number().int().positive().default(fallback);
const flag = z
  .enum(['true', 'false', '1', '0', ''])
  .default('false')
  .transform((value) => value === 'true' || value === '1');
const list = (fallback = '') =>
  z
    .string()
    .default(fallback)
    .transform((value) =>
      value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
    );
const optional = z
  .string()
  .optional()
  .transform((value) => (value ? value : undefined));

/** Lược đồ biến môi trường của máy chủ (design §3). Giá trị mặc định theo CC-7, CC-8, CC-14. */
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: int(3000),
  DATABASE_URL: z.string().min(1),
  DATABASE_URL_MIGRATE: optional,
  APP_ORIGIN: z.string().url(),
  CORS_ORIGINS: list('https://localhost'),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(1),
  SESSION_IDLE_DAYS: int(90),
  SESSION_ABSOLUTE_DAYS: int(365),
  SESSION_MAX_PER_USER: int(10),
  ADMIN_SESSION_HOURS: int(12),
  GOOGLE_WEB_CLIENT_ID: optional,
  AUTH_GOOGLE_FAKE: flag,
  /** `aud` hợp lệ của identity token Apple: bundle ID của app iOS (phase-2 §9.3). Bỏ trống = tắt đăng nhập Apple. */
  APPLE_CLIENT_IDS: list(),
  MAIL_DRIVER: z.enum(['resend', 'mailpit', 'memory']).default('resend'),
  RESEND_API_KEY: optional,
  MAIL_FROM: z.string().default('Tomo <no-reply@example.invalid>'),
  MAILPIT_URL: optional,
  OTP_PEPPER: z.string().min(32),
  OTP_LENGTH: z.coerce.number().int().min(4).max(8).default(6),
  OTP_TTL_MINUTES: int(10),
  OTP_MAX_ATTEMPTS: int(5),
  OTP_RESEND_SECONDS: int(60),
  OTP_PER_EMAIL_HOUR: int(5),
  OTP_PER_EMAIL_DAY: int(10),
  OTP_PER_IP_DAY: int(20),
  OTP_DAILY_CAP: int(90),
  SYNC_MAX_DOC_BYTES: int(524_288),
  /** Số thẻ ôn tối đa mỗi gói (review-srs): ~110 byte / thẻ → 4.000 thẻ ≈ 440 KB, dưới trần 512 KB. */
  SYNC_MAX_SRS_CARDS: int(4000),
  SYNC_MAX_DOCS: int(20),
  SYNC_MAX_PROFILES: int(20),
  SYNC_PER_10_MIN: int(30),
  CONSENT_VERSION: z.string().min(1).max(16),
  ADMIN_EMAILS: list(),
  BACKUP_STATUS_FILE: optional,
  // Gói bỏ quảng cáo (mvp-purchases design §3.1). Thiếu biến của phần nào thì phần đó tắt (`billing/config.ts`).
  PRICE_WEB: int(59_000),
  PRICE_WEB_LAUNCH: int(39_000),
  LAUNCH_PRICE_FROM: optional,
  LAUNCH_PRICE_UNTIL: optional,
  ORDER_TTL_HOURS: int(24),
  ORDER_CODE_PREFIX: z
    .string()
    .regex(/^[A-Z]{2,8}$/)
    .default('TOMO'),
  BANK_BIN: optional,
  BANK_ACCOUNT_NO: optional,
  BANK_ACCOUNT_NAME: optional,
  BANK_SHORT_NAME: optional,
  SEPAY_ENABLED: flag,
  SEPAY_API_KEY: optional,
  SEPAY_IP_ALLOWLIST: list(),
  GOOGLE_PLAY_PACKAGE: optional,
  GOOGLE_PLAY_PRODUCT_ID: optional,
  GOOGLE_PLAY_PRICE: int(79_000),
  GOOGLE_SERVICE_ACCOUNT_JSON: optional,
  GOOGLE_SERVICE_ACCOUNT_FILE: optional,
  PURCHASE_ACCOUNT_HMAC_KEY: optional,
  // App Store (phase-2 §9.4): thiếu mã app / sản phẩm hoặc PURCHASE_ACCOUNT_HMAC_KEY thì phần App Store tắt.
  APP_STORE_BUNDLE_ID: optional,
  APP_STORE_PRODUCT_ID: optional,
  APP_STORE_APP_ID: optional,
  APP_STORE_ENVIRONMENTS: list('Production,Sandbox'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

export type Env = z.infer<typeof schema>;

/** Cấu hình sai: thông báo chỉ nêu tên biến, không bao giờ in giá trị (có thể là bí mật). */
export class ConfigError extends Error {
  constructor(readonly variables: string[]) {
    super(`Cấu hình máy chủ sai hoặc thiếu: ${variables.join(', ')}`);
    this.name = 'ConfigError';
  }
}

/**
 * Đọc và kiểm biến môi trường lúc khởi động (Yêu cầu 1.4, 1.5). Thiếu / sai biến bắt buộc thì dừng, nêu tên biến. Cờ chỉ
 * dành cho test (`AUTH_GOOGLE_FAKE`, `MAIL_DRIVER=memory|mailpit`) bị từ chối khi `NODE_ENV=production`.
 */
export function loadEnv(raw: Record<string, string | undefined> = process.env): Env {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new ConfigError([...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))]);
  }
  const env = parsed.data;
  if (env.NODE_ENV === 'production') {
    const forbidden: string[] = [];
    if (env.AUTH_GOOGLE_FAKE) forbidden.push('AUTH_GOOGLE_FAKE');
    if (env.MAIL_DRIVER !== 'resend') forbidden.push('MAIL_DRIVER');
    if (forbidden.length) throw new ConfigError(forbidden);
  }
  return { ...env, ADMIN_EMAILS: env.ADMIN_EMAILS.map((email) => email.toLowerCase()) };
}
