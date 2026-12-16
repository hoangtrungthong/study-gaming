import type { IncomingMessage } from 'node:http';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import type { Env } from './config/env.js';
import { AllExceptionsFilter, toErrorBody } from './common/errors.js';

/**
 * Thân JSON tối đa: 2 MB cho đồng bộ, 64 KB cho thông báo App Store (chuỗi ký lồng chuỗi ký, mỗi chuỗi kèm 3 chứng chỉ),
 * 16 KB các endpoint khác (Yêu cầu phi chức năng 5).
 */
export const SYNC_BODY_LIMIT = '2mb';
export const APPLE_NOTIFY_BODY_LIMIT = '64kb';
export const BODY_LIMIT = '16kb';

const isJson = (req: IncomingMessage) => /^application\/json\b/i.test(req.headers['content-type'] ?? '');
const isSync = (req: IncomingMessage) => (req.url ?? '').startsWith('/api/sync/');
const isAppleNotify = (req: IncomingMessage) => (req.url ?? '').split('?')[0] === '/api/billing/apple/notifications';

/** Bộ đọc JSON cho đồng bộ (2 MB), thông báo App Store (64 KB) và mọi route khác (16 KB): mỗi yêu cầu chỉ khớp một bộ. */
export const syncJson = (req: IncomingMessage) => isJson(req) && isSync(req);
export const appleNotifyJson = (req: IncomingMessage) => isJson(req) && isAppleNotify(req);
export const otherJson = (req: IncomingMessage) => isJson(req) && !isSync(req) && !isAppleNotify(req);

/** Lỗi từ middleware chạy trước route (JSON hỏng, thân quá lớn) cũng trả `{ code, message }`, không trả HTML / stack. */
export function middlewareErrors(error: unknown, _req: Request, res: Response, _next: NextFunction): void {
  const { status, body } = toErrorBody(error);
  res.status(status).json(body);
}

/**
 * Cấu hình chung cho máy chủ thật và test API (design §2.1, §9): log pino, tiền tố `/api`, IP thật từ Caddy (`trust proxy`),
 * CORS cho app Capacitor (không `credentials`), helmet, cookie, giới hạn thân, lỗi dạng `{ code, message }`.
 * App phải tạo với `{ bodyParser: false, bufferLogs: true }`.
 */
export function configureApp(app: NestExpressApplication, env: Env): void {
  app.useLogger(app.get(Logger));
  app.setGlobalPrefix('api');
  app.set('trust proxy', env.TRUST_PROXY_HOPS);
  app.enableCors({
    origin: env.CORS_ORIGINS,
    methods: ['GET', 'POST', 'DELETE'],
    allowedHeaders: ['Authorization', 'Content-Type'],
    credentials: false,
  });
  app.use(helmet());
  app.use(cookieParser());
  app.useBodyParser('json', { limit: SYNC_BODY_LIMIT, type: syncJson });
  app.useBodyParser('json', { limit: APPLE_NOTIFY_BODY_LIMIT, type: appleNotifyJson });
  app.useBodyParser('json', { limit: BODY_LIMIT, type: otherJson });
  app.use(middlewareErrors);
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();
}
