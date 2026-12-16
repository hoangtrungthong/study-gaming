import { Body, Controller, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { HOUR, MINUTE } from '../common/clock.js';
import { ZodValidationPipe } from '../common/zod.pipe.js';
import { APPLE_VERIFIER, GOOGLE_VERIFIER } from '../common/tokens.js';
import { AuthService, type SignedIn } from './auth.service.js';
import type { AppleVerifier } from './apple.verifier.js';
import type { GoogleVerifier } from './google.verifier.js';
import {
  ADMIN_COOKIE,
  RateLimitCode,
  SESSION_COOKIE,
  allSessions,
  clearSessionCookies,
  cookieOptions,
} from './guards.js';
import { OtpService } from './otp.service.js';
import { SessionService, type SessionClient } from './session.service.js';

const consent = z.object({ version: z.string().max(16), adult: z.literal(true) }).optional();
const playerClient = z.enum(['web', 'android']);

const googleBody = z.object({
  idToken: z.string().min(1).max(4096),
  client: z.enum(['web', 'android', 'admin']),
  consent,
});
/** Chỉ người chơi (app iOS gửi `client: 'android'` như mọi bản app gốc, `session.ts`); quản trị vẫn đăng nhập bằng Google. */
const appleBody = z.object({
  identityToken: z.string().min(1).max(4096),
  client: playerClient,
  consent,
});
const startBody = z.object({ email: z.string().max(320) });
const verifyBody = z.object({
  email: z.string().max(320),
  challengeId: z.uuid(),
  code: z.string().regex(/^\d{4,8}$/),
  client: playerClient,
  consent,
});

/** Thân trả về sau đăng nhập; `token` chỉ có khi `client = 'android'` (web / quản trị nhận cookie). */
function respond(res: Response, client: SessionClient, signedIn: SignedIn) {
  const { session, user, isNewUser } = signedIn;
  if (client === 'android') return { user: publicPart(user), isNewUser, token: session.token };
  res.cookie(client === 'admin' ? ADMIN_COOKIE : SESSION_COOKIE, session.token, cookieOptions(session.maxAgeMs));
  return { user: publicPart(user), isNewUser };
}

const publicPart = ({ id, email, providers, createdAt }: SignedIn['user']) => ({ id, email, providers, createdAt });

/** Đăng nhập Google / Apple / email OTP, đăng xuất (design §8; Apple: phase-2 design §9.3). */
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly otp: OtpService,
    private readonly sessions: SessionService,
    @Inject(GOOGLE_VERIFIER) private readonly google: GoogleVerifier,
    @Inject(APPLE_VERIFIER) private readonly apple: AppleVerifier,
  ) {}

  @Post('google')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 10 * MINUTE } })
  async googleSignIn(
    @Body(new ZodValidationPipe(googleBody)) body: z.infer<typeof googleBody>,
    @Res({ passthrough: true }) res: Response,
  ) {
    const identity = await this.google.verify(body.idToken);
    const signedIn = await this.auth.signIn(
      { provider: 'google', subject: identity.sub, email: identity.email },
      body.client,
      body.consent,
    );
    return respond(res, body.client, signedIn);
  }

  /** Như Google: cùng email thì gắn vào tài khoản đã có (CC-10); chỉ lưu `sub` và email, không lưu token. */
  @Post('apple')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 10 * MINUTE } })
  async appleSignIn(
    @Body(new ZodValidationPipe(appleBody)) body: z.infer<typeof appleBody>,
    @Res({ passthrough: true }) res: Response,
  ) {
    const identity = await this.apple.verify(body.identityToken);
    const signedIn = await this.auth.signIn(
      { provider: 'apple', subject: identity.sub, email: identity.email },
      body.client,
      body.consent,
    );
    return respond(res, body.client, signedIn);
  }

  @Post('email/start')
  @HttpCode(202)
  @Throttle({ default: { limit: 20, ttl: HOUR } })
  @RateLimitCode('otp_rate_limited')
  async emailStart(@Body(new ZodValidationPipe(startBody)) body: z.infer<typeof startBody>, @Req() req: Request) {
    return this.otp.start(body.email, req.ip ?? '');
  }

  @Post('email/verify')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 10 * MINUTE } })
  @RateLimitCode('otp_rate_limited')
  async emailVerify(
    @Body(new ZodValidationPipe(verifyBody)) body: z.infer<typeof verifyBody>,
    @Res({ passthrough: true }) res: Response,
  ) {
    const email = await this.otp.verify(body.email, body.challengeId, body.code);
    const signedIn = await this.auth.signIn(
      { provider: 'email', subject: email, email },
      body.client,
      body.consent,
      (tx) => this.otp.consume(tx, body.challengeId),
    );
    return respond(res, body.client, signedIn);
  }

  /** Thu hồi mọi phiên có trong yêu cầu, xoá cookie; đã đăng xuất rồi vẫn 204 (Yêu cầu 6.4). */
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    for (const state of await allSessions(this.sessions, req)) await this.sessions.revoke(state.session.id);
    clearSessionCookies(res);
  }
}
