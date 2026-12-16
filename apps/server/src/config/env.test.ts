import { describe, expect, it } from 'vitest';
import { ConfigError, loadEnv } from './env.js';

const base = {
  DATABASE_URL: 'postgres://u:p@localhost/db',
  APP_ORIGIN: 'https://tomo.example',
  OTP_PEPPER: 'p'.repeat(32),
  CONSENT_VERSION: '2026-11',
};

describe('loadEnv', () => {
  it('đọc giá trị mặc định theo CC-7, CC-8, CC-14', () => {
    const env = loadEnv(base);
    expect(env).toMatchObject({
      NODE_ENV: 'development',
      PORT: 3000,
      CORS_ORIGINS: ['https://localhost'],
      SESSION_IDLE_DAYS: 90,
      SESSION_MAX_PER_USER: 10,
      ADMIN_SESSION_HOURS: 12,
      OTP_LENGTH: 6,
      OTP_PER_IP_DAY: 20,
      OTP_DAILY_CAP: 90,
      SYNC_MAX_DOC_BYTES: 524_288,
      MAIL_DRIVER: 'resend',
      AUTH_GOOGLE_FAKE: false,
      ADMIN_EMAILS: [],
      APPLE_CLIENT_IDS: [],
    });
    expect(env.GOOGLE_WEB_CLIENT_ID).toBeUndefined();
  });

  it('danh sách cách nhau dấu phẩy; email quản trị viết thường; cờ true / 1', () => {
    const env = loadEnv({ ...base, ADMIN_EMAILS: ' Boss@X.vn , ,b@y.vn', CORS_ORIGINS: 'a,b', AUTH_GOOGLE_FAKE: '1' });
    expect(env.ADMIN_EMAILS).toEqual(['boss@x.vn', 'b@y.vn']);
    expect(env.CORS_ORIGINS).toEqual(['a', 'b']);
    expect(env.AUTH_GOOGLE_FAKE).toBe(true);
    expect(loadEnv({ ...base, APPLE_CLIENT_IDS: 'com.trungthong.tomo, ' }).APPLE_CLIENT_IDS).toEqual([
      'com.trungthong.tomo',
    ]);
  });

  it('thiếu / sai biến bắt buộc: dừng, nêu tên biến, không in giá trị', () => {
    const run = () => loadEnv({ ...base, DATABASE_URL: undefined, OTP_PEPPER: 'bi-mat-ngan' });
    expect(run).toThrow(ConfigError);
    try {
      run();
    } catch (error) {
      expect((error as ConfigError).variables).toEqual(['DATABASE_URL', 'OTP_PEPPER']);
      expect((error as Error).message).not.toContain('bi-mat-ngan');
    }
  });

  it('production từ chối cờ chỉ dành cho test', () => {
    expect(() => loadEnv({ ...base, NODE_ENV: 'production', AUTH_GOOGLE_FAKE: 'true', MAIL_DRIVER: 'memory' })).toThrow(
      /AUTH_GOOGLE_FAKE, MAIL_DRIVER/,
    );
    expect(() => loadEnv({ ...base, NODE_ENV: 'production', MAIL_DRIVER: 'mailpit' })).toThrow(/MAIL_DRIVER/);
    expect(loadEnv({ ...base, NODE_ENV: 'production' }).MAIL_DRIVER).toBe('resend');
  });
});
