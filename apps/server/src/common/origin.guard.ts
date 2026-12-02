import { Inject, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { Env } from '../config/env.js';
import { AppError } from './errors.js';
import { ENV } from './tokens.js';

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);
const SESSION_COOKIES = ['tomo_sid', 'tomo_admin_sid'];

/**
 * Chống CSRF (Yêu cầu 6.6, design §5.7), cùng với cookie `SameSite=Strict`: yêu cầu đổi trạng thái có cookie phiên và không
 * có Bearer thì `Origin` phải đúng `APP_ORIGIN`; sai / thiếu → 403 `bad_origin`. Yêu cầu dùng Bearer (app) không cần.
 */
@Injectable()
export class OriginGuard implements CanActivate {
  constructor(@Inject(ENV) private readonly env: Env) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    if (SAFE.has(req.method)) return true;
    if (req.headers.authorization?.startsWith('Bearer ')) return true;
    const cookies = (req.cookies ?? {}) as Record<string, unknown>;
    if (!SESSION_COOKIES.some((name) => cookies[name])) return true;
    if (req.headers.origin === this.env.APP_ORIGIN) return true;
    throw new AppError('bad_origin', 'Yêu cầu không đến từ trang của Tomo.', 403);
  }
}
