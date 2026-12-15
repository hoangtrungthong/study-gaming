import { Module, type DynamicModule } from '@nestjs/common';
import { ACCOUNT_DELETION_HOOKS } from '../common/tokens.js';
import type { Env } from '../config/env.js';
import { AdminBillingController } from './admin.controller.js';
import { AdminBillingService } from './admin-billing.service.js';
import { createAppStoreClient, type AppStoreClient } from './app-store.client.js';
import { AppStoreService } from './app-store.service.js';
import { SepayDriver } from './bank-feed.js';
import { BillingController, EntitlementController } from './billing.controller.js';
import { BillingDeletionHook, BillingMaintenanceService } from './billing-maintenance.service.js';
import { billingConfig, type BillingConfig } from './config.js';
import { EntitlementService } from './entitlement.service.js';
import { createGooglePlayClient, type GooglePlayClient } from './google-play.client.js';
import { GooglePlayService } from './google-play.service.js';
import { OrderService } from './order.service.js';
import { PaymentRecorder } from './payment-recorder.js';
import { APP_STORE_CLIENT, BANK_FEED_DRIVERS, BILLING_CONFIG, GOOGLE_PLAY_CLIENT } from './tokens.js';
import { WebhookService } from './webhook.service.js';

export interface BillingOptions {
  /** Thay client Google Play (test). */
  googlePlay?: GooglePlayClient;
  /** Thay client App Store (test: `FakeAppStore` với chứng chỉ gốc giả). */
  appStore?: AppStoreClient;
}

/** Module gói bỏ quảng cáo (spec mvp-purchases). Dùng `DB`, `Clock`, `AuditService`, guard của `AppModule` (toàn cục). */
@Module({})
export class BillingModule {
  static forRoot(env: Env, options: BillingOptions = {}): DynamicModule {
    const config = billingConfig(env);
    return {
      module: BillingModule,
      controllers: [BillingController, EntitlementController, AdminBillingController],
      providers: [
        { provide: BILLING_CONFIG, useValue: config },
        {
          provide: GOOGLE_PLAY_CLIENT,
          useFactory: (c: BillingConfig) => options.googlePlay ?? (c.google ? createGooglePlayClient(c.google) : null),
          inject: [BILLING_CONFIG],
        },
        {
          provide: APP_STORE_CLIENT,
          useFactory: (c: BillingConfig) => options.appStore ?? (c.appStore ? createAppStoreClient(c.appStore) : null),
          inject: [BILLING_CONFIG],
        },
        {
          provide: BANK_FEED_DRIVERS,
          useFactory: (c: BillingConfig) => [new SepayDriver(c)],
          inject: [BILLING_CONFIG],
        },
        { provide: ACCOUNT_DELETION_HOOKS, useValue: [new BillingDeletionHook()] },
        EntitlementService,
        OrderService,
        PaymentRecorder,
        WebhookService,
        GooglePlayService,
        AppStoreService,
        AdminBillingService,
        BillingMaintenanceService,
      ],
      exports: [ACCOUNT_DELETION_HOOKS, EntitlementService],
    };
  }
}
