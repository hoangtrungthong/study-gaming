import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Request } from 'express';
import { Clock } from '../common/clock.js';
import { DB } from '../common/tokens.js';
import type { Database } from '../db/db.js';
import { webhookEvents } from '../db/schema.js';
import type { BankFeedDriver } from './bank-feed.js';
import { PaymentRecorder, type RecordResult } from './payment-recorder.js';
import { BANK_FEED_DRIVERS } from './tokens.js';

export interface WebhookReply {
  status: number;
  body: unknown;
}

/**
 * `POST /billing/webhooks/:provider` (design §3.5): driver tắt → 404; sai xác thực → 401 + một dòng `webhook_events`; thân sai
 * → 400; đúng → ghi từng khoản tiền rồi trả phản hồi thành công của dịch vụ. Không bao giờ log nội dung chuyển khoản.
 */
@Injectable()
export class WebhookService {
  private readonly logger = new Logger('BankWebhook');

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(BANK_FEED_DRIVERS) private readonly drivers: BankFeedDriver[],
    private readonly recorder: PaymentRecorder,
    private readonly clock: Clock,
  ) {}

  async handle(provider: string, req: Request): Promise<WebhookReply> {
    const driver = this.drivers.find((d) => d.key === provider);
    if (!driver?.enabled()) return { status: 404, body: { code: 'not_found', message: 'Không tìm thấy.' } };
    if (!driver.authorize(req)) {
      await this.event(provider, false, null, 'unauthorized', 401);
      this.logger.warn({ provider }, 'Webhook sai xác thực');
      return { status: 401, body: { code: 'unauthenticated', message: 'Sai khoá webhook.' } };
    }
    const parsed = driver.parse(req.body);
    if (!parsed.ok) {
      await this.event(provider, true, null, 'invalid', 400);
      return { status: 400, body: { code: 'validation_failed', message: 'Dữ liệu gửi lên không hợp lệ.' } };
    }
    const reply = driver.success();
    if (parsed.items.length === 0) await this.event(provider, true, parsed.externalId, 'ignored', reply.status);
    for (const item of parsed.items) {
      const result: RecordResult = await this.recorder.record(item, `system:${provider}`);
      await this.event(provider, true, item.externalId, result, reply.status);
    }
    return reply;
  }

  private async event(
    provider: string,
    authOk: boolean,
    externalId: string | null,
    result: string,
    httpStatus: number,
  ): Promise<void> {
    await this.db
      .insert(webhookEvents)
      .values({ provider, receivedAt: this.clock.now(), authOk, externalId, result, httpStatus });
  }
}
