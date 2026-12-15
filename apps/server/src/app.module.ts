import { Global, Inject, Module, type DynamicModule, type OnApplicationShutdown } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import type { DestinationStream } from 'pino';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Env } from './config/env.js';
import { AccountController } from './account/account.controller.js';
import { AccountService } from './account/account.service.js';
import { AuditService } from './audit/audit.service.js';
import { BillingModule } from './billing/billing.module.js';
import type { GooglePlayClient } from './billing/google-play.client.js';
import type { AppStoreClient } from './billing/app-store.client.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthService } from './auth/auth.service.js';
import { createAppleVerifier, type AppleKeysLoader } from './auth/apple.verifier.js';
import { createGoogleVerifier } from './auth/google.verifier.js';
import { AdminGuard, AppThrottlerGuard, AuthGuard, OptionalAuthGuard } from './auth/guards.js';
import { createMailDriver, type MailDriver } from './auth/mail/mail.driver.js';
import { OtpService } from './auth/otp.service.js';
import { SessionService } from './auth/session.service.js';
import { Clock } from './common/clock.js';
import { OriginGuard } from './common/origin.guard.js';
import { REDACT_PATHS } from './common/redact.js';
import { APPLE_VERIFIER, DB, ENV, GOOGLE_VERIFIER, MAIL_DRIVER } from './common/tokens.js';
import { openDb, type DbHandle } from './db/db.js';
import { HealthController } from './health/health.controller.js';
import { MaintenanceService } from './maintenance/maintenance.service.js';
import { SyncController } from './sync/sync.controller.js';
import { SyncService } from './sync/sync.service.js';

const DB_HANDLE = Symbol('DB_HANDLE');

/** Đóng pool PostgreSQL khi tắt máy chủ / kết thúc test. */
class DbLifecycle implements OnApplicationShutdown {
  constructor(@Inject(DB_HANDLE) private readonly handle: DbHandle) {}

  async onApplicationShutdown(): Promise<void> {
    await this.handle.pool.end();
  }
}

export interface AppOptions {
  /** Nơi ghi log (test ghi vào bộ nhớ để kiểm không lộ email / mã). Mặc định stdout. */
  logStream?: DestinationStream;
  /** Thay đồng hồ / cách gửi thư (test). */
  clock?: Clock;
  mail?: MailDriver;
  /** Client Google Play giả (test mua hàng). */
  googlePlay?: GooglePlayClient;
  /** Khoá công khai Apple giả (test đăng nhập Apple ký token bằng khoá tự sinh). */
  appleKeys?: AppleKeysLoader;
  /** Client App Store giả (test mua hàng iOS). */
  appStore?: AppStoreClient;
  /** Module thêm (test: route thử `/api/admin/ping`). */
  imports?: NonNullable<DynamicModule['imports']>;
}

/**
 * Mọi provider dùng chung để mvp-purchases dùng lại: cấu hình, CSDL, đồng hồ, audit, phiên, guard (`AuthGuard`,
 * `OptionalAuthGuard`, `AdminGuard`, design §5.8).
 */
@Global()
@Module({})
export class AppModule {
  static forRoot(env: Env, options: AppOptions = {}): DynamicModule {
    const shared = [
      { provide: Clock, useValue: options.clock ?? new Clock() },
      AuditService,
      SessionService,
      AuthService,
      OtpService,
      AuthGuard,
      OptionalAuthGuard,
      AdminGuard,
      { provide: ENV, useValue: env },
      { provide: DB_HANDLE, useFactory: () => openDb(env.DATABASE_URL) },
      { provide: DB, useFactory: (handle: DbHandle) => handle.db, inject: [DB_HANDLE] },
      { provide: MAIL_DRIVER, useFactory: () => options.mail ?? createMailDriver(env) },
      { provide: GOOGLE_VERIFIER, useFactory: () => createGoogleVerifier(env) },
      {
        provide: APPLE_VERIFIER,
        useFactory: (clock: Clock) => createAppleVerifier(env, clock, options.appleKeys),
        inject: [Clock],
      },
    ];
    return {
      module: AppModule,
      imports: [
        LoggerModule.forRoot({
          pinoHttp: [
            {
              level: env.LOG_LEVEL,
              redact: { paths: REDACT_PATHS, censor: '[che]' },
              // Không log thân yêu cầu, header hay query: chỉ phương thức, đường dẫn, mã trả về
              serializers: {
                req: (req: IncomingMessage & { id?: unknown }) => ({
                  id: req.id,
                  method: req.method,
                  url: req.url?.split('?')[0],
                }),
                res: (res: ServerResponse) => ({ statusCode: res.statusCode }),
              },
            },
            options.logStream ?? process.stdout,
          ],
        }),
        // Mặc định 300 yêu cầu / phút / IP; route đăng nhập đặt giới hạn riêng (Yêu cầu phi chức năng 2)
        ThrottlerModule.forRoot({ throttlers: [{ name: 'default', ttl: 60_000, limit: 300 }] }),
        ScheduleModule.forRoot(),
        // Gói bỏ quảng cáo (mvp-purchases); cung cấp `ACCOUNT_DELETION_HOOKS` cho `AccountService`
        BillingModule.forRoot(env, { googlePlay: options.googlePlay, appStore: options.appStore }),
        ...(options.imports ?? []),
      ],
      controllers: [HealthController, AuthController, AccountController, SyncController],
      providers: [
        ...shared,
        DbLifecycle,
        AccountService,
        SyncService,
        MaintenanceService,
        { provide: APP_GUARD, useClass: AppThrottlerGuard },
        { provide: APP_GUARD, useClass: OriginGuard },
      ],
      exports: [Clock, AuditService, SessionService, AuthService, AuthGuard, OptionalAuthGuard, AdminGuard, ENV, DB],
    };
  }
}
