import 'reflect-metadata';
import { Writable } from 'node:stream';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { sql } from 'drizzle-orm';
import request from 'supertest';
import { emptyProgress, type ProgressDoc } from '@study/content';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.js';
import { loadEnv, type Env } from '../src/config/env.js';
import { Clock } from '../src/common/clock.js';
import { DB } from '../src/common/tokens.js';
import type { Database } from '../src/db/db.js';
import { MemoryMailDriver, type MailDriver } from '../src/auth/mail/mail.driver.js';
import type { AppleKeysLoader } from '../src/auth/apple.verifier.js';
import type { GooglePlayClient } from '../src/billing/google-play.client.js';
import type { AppStoreClient } from '../src/billing/app-store.client.js';
import { PingModule } from './admin-ping.js';
import { testDbUrl } from './db-url.js';

export const ORIGIN = 'http://localhost:5173';
export const CONSENT = { version: '2026-11', adult: true } as const;

/** Đồng hồ giả: đứng yên, test tự cho chạy. */
export class FakeClock extends Clock {
  constructor(public current = new Date('2026-11-20T03:00:00.000Z')) {
    super();
  }

  override now(): Date {
    return new Date(this.current);
  }

  advance(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}

export const TEST_BANK = { bin: '970422', accountNo: '0123456789' } as const;
export const SEPAY_TEST_KEY = 'sepay-test-key-0123456789';

/** Môi trường test: DB thử, Google giả, thư trong bộ nhớ. */
export function testEnv(overrides: Record<string, string> = {}): Env {
  return loadEnv({
    NODE_ENV: 'test',
    DATABASE_URL: testDbUrl(),
    APP_ORIGIN: ORIGIN,
    CORS_ORIGINS: 'https://localhost',
    AUTH_GOOGLE_FAKE: 'true',
    MAIL_DRIVER: 'memory',
    OTP_PEPPER: 'test-pepper-0123456789abcdef0123456789',
    CONSENT_VERSION: CONSENT.version,
    ADMIN_EMAILS: 'boss@example.com',
    LOG_LEVEL: 'info',
    // Mua hàng (mvp-purchases): tài khoản nhận giả, khoá SePay thử, giá ra mắt tắt
    BANK_BIN: TEST_BANK.bin,
    BANK_ACCOUNT_NO: TEST_BANK.accountNo,
    BANK_ACCOUNT_NAME: 'CONG TY TOMO',
    BANK_SHORT_NAME: 'MBBank',
    SEPAY_ENABLED: 'true',
    SEPAY_API_KEY: SEPAY_TEST_KEY,
    ...overrides,
  });
}

export interface TestApp {
  app: NestExpressApplication;
  http: ReturnType<typeof request>;
  mail: MemoryMailDriver;
  clock: FakeClock;
  db: Database;
  env: Env;
  /** Mọi dòng log JSON đã ghi. */
  logs: string[];
  close(): Promise<void>;
}

/** Dựng máy chủ đầy đủ (như `main.ts`) trên DB thử; xoá sạch dữ liệu trước. */
export async function startApp(
  overrides: Record<string, string> = {},
  options: {
    mail?: MailDriver;
    googlePlay?: GooglePlayClient;
    appleKeys?: AppleKeysLoader;
    appStore?: AppStoreClient;
  } = {},
): Promise<TestApp> {
  const env = testEnv(overrides);
  const clock = new FakeClock();
  const memory = new MemoryMailDriver();
  const mail = options.mail ?? memory;
  const logs: string[] = [];
  logSinks.add(logs);
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule.forRoot(env, {
      logStream,
      clock,
      mail,
      googlePlay: options.googlePlay,
      appleKeys: options.appleKeys,
      appStore: options.appStore,
      imports: [PingModule],
    }),
    {
      bodyParser: false,
      bufferLogs: true,
    },
  );
  configureApp(app, env);
  await app.init();
  const db = app.get<Database>(DB);
  if (!overrides.DATABASE_URL) await truncate(db);
  const close = async () => {
    await app.close();
    logSinks.delete(logs);
  };
  return { app, http: request(app.getHttpServer()), mail: memory, clock, db, env, logs, close };
}

/**
 * nestjs-pino giữ logger gốc ở biến tĩnh: app dựng sau trong cùng tiến trình test vẫn ghi qua logger của app đầu. Mọi app
 * dùng chung một luồng ghi; mỗi app đang mở nhận bản sao các dòng log.
 */
const logSinks = new Set<string[]>();
const logStream = new Writable({
  write(chunk: Buffer, _encoding, done) {
    for (const sink of logSinks) sink.push(chunk.toString());
    done();
  },
});

export async function truncate(db: Database): Promise<void> {
  await db.execute(
    sql`truncate users, auth_identities, email_otps, sessions, progress_docs, audit_logs, orders, bank_transactions,
      webhook_events, store_purchases, entitlement_grants restart identity cascade`,
  );
}

/** Đăng nhập Google giả, trả cookie phiên web (hoặc token với `android`). */
export async function signInGoogle(
  t: TestApp,
  email: string,
  client: 'web' | 'android' | 'admin' = 'web',
  sub = `sub-${email}`,
): Promise<{ cookie: string; token?: string; userId: string }> {
  const res = await t.http
    .post('/api/auth/google')
    .set('Origin', ORIGIN)
    .send({ idToken: `fake:${sub}:${email}`, client, consent: CONSENT })
    .expect(200);
  const setCookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  return { cookie: setCookie.map((c) => c.split(';')[0]).join('; '), token: res.body.token, userId: res.body.user.id };
}

const UUIDS = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
export const PROFILE_A = UUIDS[0]!;
export const PROFILE_B = UUIDS[1]!;

/** Gói tiến độ mẫu (có một màn `levelId` có sao). */
export function progressDoc(
  profileId: string,
  deviceId: string,
  stars: 1 | 2 | 3 = 2,
  levelId = 'en-r1-l1',
): ProgressDoc {
  const doc = emptyProgress({
    profileId,
    deviceId,
    now: new Date('2026-11-19T01:00:00.000Z'),
    ageGroup: 'choi',
    avatar: 'tomo',
    settings: {},
  });
  return { ...doc, levels: { [levelId]: { bestStars: stars, firstDoneAt: '2026-11-19T01:05:00.000Z' } } };
}
