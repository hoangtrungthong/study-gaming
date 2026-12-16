import { Body, Controller, Get, HttpCode, Param, Post, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { HOUR } from '../common/clock.js';
import { AppError } from '../common/errors.js';
import { SlidingWindow } from '../common/rate.js';
import { ZodValidationPipe } from '../common/zod.pipe.js';
import { AuthGuard, CurrentUser, OptionalAuthGuard } from '../auth/guards.js';
import type { AuthUser } from '../auth/session.service.js';
import { AppStoreService } from './app-store.service.js';
import { EntitlementService } from './entitlement.service.js';
import { GooglePlayService } from './google-play.service.js';
import { OrderService } from './order.service.js';
import { WebhookService } from './webhook.service.js';

const code = z.string().regex(/^[0-9A-Za-z]{4,16}$/);
const purchase = z.object({
  productId: z.string().min(1).max(64),
  purchaseToken: z.string().min(1).max(4096),
});
const claimBody = z.object({ purchases: z.array(purchase).min(1).max(5) });
/** `jwsRepresentation` của StoreKit 2 (~4–5 KB: chuỗi ký kèm 3 chứng chỉ). */
const appleTransaction = z.object({ signedTransaction: z.string().min(1).max(15_000) });
/** Thân App Store Server Notifications V2 (giới hạn đọc 64 KB, `app.ts`). */
const appleNotification = z.object({ signedPayload: z.string().min(1).max(60_000) });

/**
 * Giới hạn xác minh / gộp Google Play (Yêu cầu 10.6, design §3.8): 30 lần / giờ / tài khoản; theo IP rộng hơn (`@Throttle`)
 * vì nhiều máy trong một nhà có thể chung IP.
 */
export const GOOGLE_PER_HOUR = 30;
export const GOOGLE_PER_HOUR_IP = 60;
/** Thông báo App Store không cần đăng nhập: giới hạn theo IP chặt hơn mức chung 300 / phút (Apple gửi ít, có thử lại). */
export const APPLE_NOTIFY_PER_MINUTE_IP = 60;

function limit(window: SlidingWindow, key: string): void {
  const wait = window.take(key, Date.now());
  if (wait > 0) {
    throw new AppError('rate_limited', 'Bạn thao tác nhiều quá. Chờ một lát rồi thử lại.', 429, {
      retryAfterSeconds: wait,
    });
  }
}

/** Mua gói bỏ quảng cáo (design §3.8). */
@Controller('billing')
export class BillingController {
  private readonly googleRate = new SlidingWindow(GOOGLE_PER_HOUR, HOUR);
  /** App Store dùng cùng mức giới hạn với Google Play, đếm riêng. */
  private readonly appleRate = new SlidingWindow(GOOGLE_PER_HOUR, HOUR);

  constructor(
    private readonly orders: OrderService,
    private readonly webhooks: WebhookService,
    private readonly google: GooglePlayService,
    private readonly apple: AppStoreService,
  ) {}

  @Get('offer')
  offer() {
    return this.orders.offer();
  }

  /** Thân yêu cầu bị bỏ qua: giá do máy chủ tính (Yêu cầu 2.2). */
  @Post('orders')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  create(@CurrentUser() user: AuthUser) {
    return this.orders.create(user.id);
  }

  @Get('orders/:code')
  @UseGuards(AuthGuard)
  get(@CurrentUser() user: AuthUser, @Param('code', new ZodValidationPipe(code)) orderCode: string) {
    return this.orders.get(user.id, orderCode);
  }

  @Post('orders/:code/cancel')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  cancel(@CurrentUser() user: AuthUser, @Param('code', new ZodValidationPipe(code)) orderCode: string) {
    return this.orders.cancel(user.id, orderCode);
  }

  /** Không cần đăng nhập; driver xác thực trước khi đọc nội dung (Yêu cầu 3.1). Thân ≤ 16 KB (`app.ts`). */
  @Post('webhooks/:provider')
  async webhook(@Param('provider') provider: string, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const reply = await this.webhooks.handle(provider, req);
    res.status(reply.status);
    return reply.body;
  }

  @Post('google/verify')
  @HttpCode(200)
  @UseGuards(OptionalAuthGuard)
  @Throttle({ default: { limit: GOOGLE_PER_HOUR_IP, ttl: HOUR } })
  verify(@CurrentUser() user: AuthUser | null, @Body(new ZodValidationPipe(purchase)) body: z.infer<typeof purchase>) {
    if (user) limit(this.googleRate, user.id);
    return this.google.verify(user, body);
  }

  @Post('google/claim')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  @Throttle({ default: { limit: GOOGLE_PER_HOUR_IP, ttl: HOUR } })
  claim(@CurrentUser() user: AuthUser, @Body(new ZodValidationPipe(claimBody)) body: z.infer<typeof claimBody>) {
    limit(this.googleRate, user.id);
    return this.google.claim(user, body.purchases);
  }

  /** Xác minh giao dịch App Store (phase-2 §9.4); app gọi `finish()` khi máy chủ trả thành công. */
  @Post('apple/verify')
  @HttpCode(200)
  @UseGuards(OptionalAuthGuard)
  @Throttle({ default: { limit: GOOGLE_PER_HOUR_IP, ttl: HOUR } })
  appleVerify(
    @CurrentUser() user: AuthUser | null,
    @Body(new ZodValidationPipe(appleTransaction)) body: z.infer<typeof appleTransaction>,
  ) {
    if (user) limit(this.appleRate, user.id);
    return this.apple.verify(user, body);
  }

  /** App Store Server Notifications V2: không cần đăng nhập, Apple ký thân (kiểm bằng chứng chỉ gốc của Apple). */
  @Post('apple/notifications')
  @Throttle({ default: { limit: APPLE_NOTIFY_PER_MINUTE_IP, ttl: 60_000 } })
  async appleNotify(
    @Body(new ZodValidationPipe(appleNotification)) body: z.infer<typeof appleNotification>,
    @Res({ passthrough: true }) res: Response,
  ) {
    const reply = await this.apple.notify(body.signedPayload);
    res.status(reply.status);
    return reply.body;
  }
}

/** `GET /me/entitlements` (Yêu cầu 1.2). */
@Controller('me')
@UseGuards(AuthGuard)
export class EntitlementController {
  constructor(private readonly entitlements: EntitlementService) {}

  @Get('entitlements')
  get(@CurrentUser() user: AuthUser) {
    return this.entitlements.forUser(user.id);
  }
}
