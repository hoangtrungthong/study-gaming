import { Injectable, SetMetadata, createParamDecorator, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ThrottlerGuard, type ThrottlerLimitDetail } from '@nestjs/throttler';
import type { CookieOptions, Request, Response } from 'express';
import { AppError } from '../common/errors.js';
import { AuthService } from './auth.service.js';
import { SessionService, type ActiveSession, type AuthUser, type SessionClient } from './session.service.js';

export const SESSION_COOKIE = 'tomo_sid';
export const ADMIN_COOKIE = 'tomo_admin_sid';

export interface AuthState {
  user: AuthUser;
  session: ActiveSession;
}

/** Yêu cầu sau khi qua guard: `auth` là phiên đã kiểm (null khi `OptionalAuthGuard` không thấy phiên). */
export type AuthedRequest = Request & { auth?: AuthState | null };

/** Mã phiên trong `Authorization: Bearer` (app Android, CC-6). */
export function bearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  return header?.startsWith('Bearer ') ? header.slice(7).trim() || undefined : undefined;
}

function cookie(req: Request, name: string): string | undefined {
  const value = (req.cookies as Record<string, unknown> | undefined)?.[name];
  return typeof value === 'string' && value ? value : undefined;
}

/** Thuộc tính cookie phiên (Yêu cầu 6.2): HttpOnly, Secure, SameSite=Strict, chỉ gửi cho `/api`. */
export function cookieOptions(maxAgeMs?: number): CookieOptions {
  return { httpOnly: true, secure: true, sameSite: 'strict', path: '/api', ...(maxAgeMs ? { maxAge: maxAgeMs } : {}) };
}

export function clearSessionCookies(res: Response): void {
  res.clearCookie(SESSION_COOKIE, cookieOptions());
  res.clearCookie(ADMIN_COOKIE, cookieOptions());
}

/** Phiên người chơi: Bearer (app) hoặc cookie `tomo_sid` (web). */
async function playerSession(sessions: SessionService, req: Request): Promise<AuthState | null> {
  const bearer = bearerToken(req);
  if (bearer) return sessions.resolve(bearer, ['android']);
  const token = cookie(req, SESSION_COOKIE);
  return token ? sessions.resolve(token, ['web']) : null;
}

/** Bắt buộc đăng nhập (người chơi); không có / hết hạn / bị thu hồi → 401 `unauthenticated`. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly sessions: SessionService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    req.auth = await playerSession(this.sessions, req);
    if (!req.auth) throw new AppError('unauthenticated', 'Cần đăng nhập.', 401);
    return true;
  }
}

/** Không bắt buộc đăng nhập: `req.auth` là phiên hoặc `null`. */
@Injectable()
export class OptionalAuthGuard implements CanActivate {
  constructor(private readonly sessions: SessionService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    req.auth = await playerSession(this.sessions, req);
    return true;
  }
}

/**
 * Quản trị (mvp-purchases CC-19): chỉ cookie `tomo_admin_sid`, phiên `admin`, và **mỗi yêu cầu** kiểm lại `role = 'admin'`
 * cùng email thuộc `ADMIN_EMAILS` (bỏ email khỏi danh sách là mất quyền ngay).
 */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(
    private readonly sessions: SessionService,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const token = cookie(req, ADMIN_COOKIE);
    const state = token ? await this.sessions.resolve(token, ['admin']) : null;
    if (!state) throw new AppError('unauthenticated', 'Cần đăng nhập.', 401);
    if (state.user.role !== 'admin' || !this.auth.isAdminEmail(state.user.email)) {
      throw new AppError('not_admin', 'Tài khoản này không có quyền quản trị.', 403);
    }
    req.auth = state;
    return true;
  }
}

/** `@CurrentUser()`: tài khoản của phiên đã qua guard (null với `OptionalAuthGuard` khi chưa đăng nhập). */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthUser | null =>
    context.switchToHttp().getRequest<AuthedRequest>().auth?.user ?? null,
);

/** `@CurrentSession()`: phiên đang dùng (xoá tài khoản cần biết phiên tạo lúc nào). */
export const CurrentSession = createParamDecorator(
  (_data: unknown, context: ExecutionContext): ActiveSession | null =>
    context.switchToHttp().getRequest<AuthedRequest>().auth?.session ?? null,
);

/** Tìm mọi phiên có trong yêu cầu (đăng xuất thu hồi tất cả). */
export async function allSessions(sessions: SessionService, req: Request): Promise<AuthState[]> {
  const found: [string | undefined, SessionClient[]][] = [
    [bearerToken(req), ['android']],
    [cookie(req, SESSION_COOKIE), ['web']],
    [cookie(req, ADMIN_COOKIE), ['admin']],
  ];
  const states = await Promise.all(found.map(([token, clients]) => (token ? sessions.resolve(token, clients) : null)));
  return states.filter((state): state is AuthState => state !== null);
}

/** Mã lỗi riêng khi vượt giới hạn theo IP của một route (mặc định `rate_limited`). */
export const RATE_CODE = 'rateLimitCode';
export const RateLimitCode = (code: string) => SetMetadata(RATE_CODE, code);

/** Giới hạn tần suất theo IP (`@nestjs/throttler`, trong bộ nhớ); lỗi trả `{ code, message, retryAfterSeconds }`. */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  protected override async throwThrottlingException(
    context: ExecutionContext,
    detail: ThrottlerLimitDetail,
  ): Promise<void> {
    const code = new Reflector().get<string | undefined>(RATE_CODE, context.getHandler()) ?? 'rate_limited';
    throw new AppError(code, 'Bạn thao tác nhiều quá. Chờ một lát rồi thử lại.', 429, {
      retryAfterSeconds: Math.max(1, Math.ceil(detail.timeToBlockExpire)),
    });
  }
}
