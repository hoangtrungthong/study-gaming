import { randomInt, randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, count, desc, eq, gt, gte, isNull, sql } from 'drizzle-orm';
import type { Env } from '../config/env.js';
import { Clock, DAY, HOUR, MINUTE, startOfDayVN } from '../common/clock.js';
import { AppError } from '../common/errors.js';
import { isValidEmail, normalizeEmail } from '../common/email.js';
import { hmac, sameBytes } from '../common/secrets.js';
import { DB, ENV, MAIL_DRIVER } from '../common/tokens.js';
import type { Database, Executor } from '../db/db.js';
import { emailOtps } from '../db/schema.js';
import { otpMessage, type MailDriver } from './mail/mail.driver.js';

export interface OtpStarted {
  challengeId: string;
  resendAfterSeconds: number;
  expiresInSeconds: number;
}

/** Khoá tư vấn chung cho mọi lần xin mã: giới hạn theo email và trần ngày không bị vượt khi có yêu cầu song song. */
const OTP_LOCK = 7_316_001;

type VerifyOutcome = { ok: true } | { ok: false; expired: true } | { ok: false; expired: false; attemptsLeft: number };

/** Email chuẩn hoá và hợp lệ; sai thì 400 `validation_failed`. */
export function checkedEmail(raw: string): string {
  const email = normalizeEmail(raw);
  if (!isValidEmail(email)) {
    throw new AppError('validation_failed', 'Email không hợp lệ.', 400, { fields: ['email'] });
  }
  return email;
}

/**
 * Mã OTP email (CC-8, design §5.4): mã 6 số, hết hạn 10 phút, 5 lần sai thì huỷ, mã mới làm mã cũ hết hiệu lực; giới hạn
 * theo email (60 giây, 5/giờ, 10/ngày) và trần toàn hệ thống mỗi ngày (giờ Việt Nam). Chỉ lưu HMAC của email, mã, IP.
 */
@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(ENV) private readonly env: Env,
    @Inject(MAIL_DRIVER) private readonly mail: MailDriver,
    private readonly clock: Clock,
  ) {}

  emailHmac(email: string): Buffer {
    return hmac(this.env.OTP_PEPPER, `email:${email}`);
  }

  private codeHmac(challengeId: string, code: string): Buffer {
    return hmac(this.env.OTP_PEPPER, `${challengeId}:${code}`);
  }

  async start(rawEmail: string, ip: string): Promise<OtpStarted> {
    if (!this.mail.available) {
      throw new AppError('email_login_unavailable', 'Đăng nhập bằng email đang tạm tắt. Hãy dùng Google.', 503);
    }
    const email = checkedEmail(rawEmail);
    const env = this.env;
    const now = this.clock.now();
    const emailHash = this.emailHmac(email);
    const ipHash = hmac(env.OTP_PEPPER, `ip:${ip}`);
    const length = env.OTP_LENGTH;
    const code = String(randomInt(0, 10 ** length)).padStart(length, '0');
    const challengeId = randomUUID();

    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(${OTP_LOCK})`);
      const mine = await tx
        .select({ createdAt: emailOtps.createdAt })
        .from(emailOtps)
        .where(and(eq(emailOtps.emailHmac, emailHash), gte(emailOtps.createdAt, new Date(now.getTime() - DAY))))
        .orderBy(desc(emailOtps.createdAt));
      const last = mine[0];
      const resendAt = last ? last.createdAt.getTime() + env.OTP_RESEND_SECONDS * 1000 : 0;
      if (resendAt > now.getTime()) throw limited(Math.ceil((resendAt - now.getTime()) / 1000));
      const lastHour = mine.filter((row) => row.createdAt.getTime() > now.getTime() - HOUR);
      if (lastHour.length >= env.OTP_PER_EMAIL_HOUR) {
        throw limited(Math.ceil((lastHour.at(-1)!.createdAt.getTime() + HOUR - now.getTime()) / 1000));
      }
      if (mine.length >= env.OTP_PER_EMAIL_DAY) {
        throw limited(Math.ceil((mine.at(-1)!.createdAt.getTime() + DAY - now.getTime()) / 1000));
      }
      // Một IP không gửi quá OTP_PER_IP_DAY mã trong 24 giờ (chốt 2026-12-01): không làm cạn trần ngày chung của mọi người
      const fromIp = await tx
        .select({ createdAt: emailOtps.createdAt })
        .from(emailOtps)
        .where(and(eq(emailOtps.ipHmac, ipHash), gte(emailOtps.createdAt, new Date(now.getTime() - DAY))))
        .orderBy(emailOtps.createdAt);
      if (fromIp.length >= env.OTP_PER_IP_DAY) {
        throw limited(Math.ceil((fromIp[0]!.createdAt.getTime() + DAY - now.getTime()) / 1000));
      }
      const [today] = await tx
        .select({ n: count() })
        .from(emailOtps)
        .where(gte(emailOtps.createdAt, startOfDayVN(now)));
      if (today!.n >= env.OTP_DAILY_CAP) {
        throw new AppError(
          'otp_daily_cap',
          'Hôm nay đã hết lượt gửi mã, hãy đăng nhập bằng Google hoặc thử lại ngày mai.',
          429,
        );
      }
      await tx
        .update(emailOtps)
        .set({ consumedAt: now })
        .where(and(eq(emailOtps.emailHmac, emailHash), isNull(emailOtps.consumedAt)));
      await tx.insert(emailOtps).values({
        id: challengeId,
        emailHmac: emailHash,
        codeHmac: this.codeHmac(challengeId, code),
        ipHmac: ipHash,
        expiresAt: new Date(now.getTime() + env.OTP_TTL_MINUTES * MINUTE),
        createdAt: now,
      });
    });

    try {
      await this.mail.send(otpMessage(email, code, env.OTP_TTL_MINUTES));
    } catch (error) {
      // Thư không đi: bỏ thử thách vừa tạo để lần gửi lại không bị chặn 60 giây. Log không có email / mã.
      await this.db.delete(emailOtps).where(eq(emailOtps.id, challengeId));
      this.logger.warn(`Gửi mã OTP lỗi: ${(error as Error).message}`);
      throw new AppError('email_send_failed', 'Chưa gửi được mã. Thử lại sau ít phút.', 503);
    }
    return {
      challengeId,
      resendAfterSeconds: env.OTP_RESEND_SECONDS,
      expiresInSeconds: env.OTP_TTL_MINUTES * 60,
    };
  }

  /**
   * Kiểm mã; đúng thì trả email đã chuẩn hoá nhưng **chưa dùng mã** (đăng nhập dùng mã bằng `consume` trong cùng giao dịch
   * tạo phiên: lần gửi bị 409 `consent_required` thì gửi lại cùng mã kèm `consent` được). Sai: 400 `otp_invalid
   * { attemptsLeft }`; hết hạn / hết lượt / đã dùng: `otp_expired`.
   */
  async verify(rawEmail: string, challengeId: string, code: string): Promise<string> {
    const email = checkedEmail(rawEmail);
    const now = this.clock.now();
    const outcome = await this.db.transaction(async (tx): Promise<VerifyOutcome> => {
      const [row] = await tx
        .select()
        .from(emailOtps)
        .where(and(eq(emailOtps.id, challengeId), eq(emailOtps.emailHmac, this.emailHmac(email))))
        .for('update');
      if (!row || row.consumedAt || row.expiresAt <= now) return { ok: false, expired: true };
      const attempts = row.attempts + 1;
      if (sameBytes(row.codeHmac, this.codeHmac(challengeId, code))) return { ok: true };
      const spent = attempts >= this.env.OTP_MAX_ATTEMPTS;
      await tx
        .update(emailOtps)
        .set({ attempts, consumedAt: spent ? now : null })
        .where(eq(emailOtps.id, challengeId));
      return { ok: false, expired: false, attemptsLeft: Math.max(0, this.env.OTP_MAX_ATTEMPTS - attempts) };
    });
    if (outcome.ok) return email;
    if (outcome.expired) throw new AppError('otp_expired', 'Mã đã hết hạn. Hãy xin mã mới.', 400);
    throw new AppError('otp_invalid', 'Mã chưa đúng. Thử lại.', 400, { attemptsLeft: outcome.attemptsLeft });
  }

  /** Dùng mã đã kiểm (một lần): hai lần đăng nhập song song cùng mã thì lần sau 400 `otp_expired`. */
  async consume(exec: Executor, challengeId: string): Promise<void> {
    const now = this.clock.now();
    const used = await exec
      .update(emailOtps)
      .set({ consumedAt: now })
      .where(and(eq(emailOtps.id, challengeId), isNull(emailOtps.consumedAt), gt(emailOtps.expiresAt, now)))
      .returning({ id: emailOtps.id });
    if (used.length === 0) throw new AppError('otp_expired', 'Mã đã hết hạn. Hãy xin mã mới.', 400);
  }
}

function limited(retryAfterSeconds: number): AppError {
  return new AppError('otp_rate_limited', 'Bạn xin mã nhiều quá. Chờ một lát rồi thử lại.', 429, { retryAfterSeconds });
}
