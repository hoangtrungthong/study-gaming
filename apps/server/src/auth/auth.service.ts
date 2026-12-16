import { Inject, Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { Subject } from 'rxjs';
import type { Env } from '../config/env.js';
import { Clock } from '../common/clock.js';
import { AppError } from '../common/errors.js';
import { DB, ENV } from '../common/tokens.js';
import type { Database, Tx } from '../db/db.js';
import { authIdentities, users } from '../db/schema.js';
import { SessionService, type CreatedSession, type SessionClient } from './session.service.js';

export type Provider = 'google' | 'apple' | 'email';

/** Ô đồng ý của người lớn (CC-12): `{ version: CONSENT_VERSION, adult: true }`. */
export interface Consent {
  version: string;
  adult: true;
}

export interface SignInIdentity {
  provider: Provider;
  /** `sub` của Google / Apple, hoặc email đã chuẩn hoá. */
  subject: string;
  email: string;
}

export interface PublicUser {
  id: string;
  email: string;
  providers: Provider[];
  createdAt: string;
  consentVersion: string | null;
}

export interface SignedIn {
  user: PublicUser;
  isNewUser: boolean;
  session: CreatedSession;
}

/** Sự kiện vừa đăng nhập (mvp-purchases đăng ký nếu cần phía máy chủ). Không mang email. */
export interface SignedInEvent {
  userId: string;
  isNewUser: boolean;
}

type Outcome =
  | { kind: 'ok'; userId: string; isNewUser: boolean; session: CreatedSession }
  | { kind: 'consent' }
  | { kind: 'not_admin' };

/**
 * Tạo hoặc gắn tài khoản rồi mở phiên (design §5.5). Mỗi email một tài khoản: đăng nhập bằng cách mới mà email đã có tài
 * khoản thì gắn vào tài khoản đó (CC-10). Tài khoản mới, hoặc chưa đồng ý phiên bản chính sách hiện tại, phải gửi kèm
 * `consent` đúng phiên bản (409 `consent_required`, CC-12). Đăng nhập quản trị chỉ khi `role = 'admin'` và email thuộc
 * `ADMIN_EMAILS`.
 */
@Injectable()
export class AuthService {
  readonly signedIn$ = new Subject<SignedInEvent>();

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(ENV) private readonly env: Env,
    private readonly sessions: SessionService,
    private readonly clock: Clock,
  ) {}

  isAdminEmail(email: string): boolean {
    return this.env.ADMIN_EMAILS.includes(email.toLowerCase());
  }

  /**
   * `accept` chạy trong giao dịch tạo phiên, sau khi đã qua kiểm quyền quản trị / đồng ý (vd. dùng mã OTP): lỗi thì không tạo
   * phiên; bị 409 `consent_required` thì chưa chạy.
   */
  async signIn(
    identity: SignInIdentity,
    client: SessionClient,
    consent?: Consent,
    accept?: (tx: Tx) => Promise<void>,
  ): Promise<SignedIn> {
    const now = this.clock.now();
    const consentOk = consent?.adult === true && consent.version === this.env.CONSENT_VERSION;
    const outcome = await this.db.transaction(async (tx): Promise<Outcome> => {
      const [linked] = await tx
        .select({ userId: authIdentities.userId })
        .from(authIdentities)
        .where(and(eq(authIdentities.provider, identity.provider), eq(authIdentities.subject, identity.subject)));
      const [found] = await tx
        .select()
        .from(users)
        .where(linked ? eq(users.id, linked.userId) : eq(users.email, identity.email))
        .for('update');
      let user = found;
      if (client === 'admin') {
        if (!user || user.role !== 'admin' || !this.isAdminEmail(user.email)) return { kind: 'not_admin' };
      } else if (!user || user.consentVersion !== this.env.CONSENT_VERSION) {
        if (!consentOk) return { kind: 'consent' };
      }
      await accept?.(tx);
      const isNewUser = !user;
      if (!user) {
        // Hai lần đăng nhập đầu cùng email chạy song song: lần sau không tạo trùng, đọc lại dòng vừa có
        await tx.insert(users).values({ email: identity.email }).onConflictDoNothing();
        [user] = await tx.select().from(users).where(eq(users.email, identity.email)).for('update');
      }
      const consentChange = consentOk && user!.consentVersion !== this.env.CONSENT_VERSION;
      await tx
        .update(users)
        .set({
          lastLoginAt: now,
          ...(consentChange ? { consentAt: now, consentVersion: this.env.CONSENT_VERSION } : {}),
        })
        .where(eq(users.id, user!.id));
      await tx
        .insert(authIdentities)
        .values({ userId: user!.id, provider: identity.provider, subject: identity.subject, lastUsedAt: now })
        .onConflictDoUpdate({
          target: [authIdentities.provider, authIdentities.subject],
          set: { lastUsedAt: sql`excluded.last_used_at` },
        });
      const session = await this.sessions.create(user!.id, client, tx);
      return { kind: 'ok', userId: user!.id, isNewUser, session };
    });
    if (outcome.kind === 'not_admin') {
      throw new AppError('not_admin', 'Tài khoản này không có quyền quản trị.', 403);
    }
    if (outcome.kind !== 'ok') {
      throw new AppError('consent_required', 'Cần người lớn xác nhận đồng ý trước khi tạo tài khoản.', 409, {
        consentVersion: this.env.CONSENT_VERSION,
      });
    }
    this.signedIn$.next({ userId: outcome.userId, isNewUser: outcome.isNewUser });
    return { user: await this.publicUser(outcome.userId), isNewUser: outcome.isNewUser, session: outcome.session };
  }

  /** Thông tin tài khoản trả cho máy khách (`GET /api/me`). */
  async publicUser(userId: string): Promise<PublicUser> {
    const [user] = await this.db.select().from(users).where(eq(users.id, userId));
    const identities = await this.db
      .select({ provider: authIdentities.provider })
      .from(authIdentities)
      .where(eq(authIdentities.userId, userId));
    return {
      id: user!.id,
      email: user!.email,
      providers: [...new Set(identities.map((row) => row.provider as Provider))].sort(),
      createdAt: user!.createdAt.toISOString(),
      consentVersion: user!.consentVersion,
    };
  }
}
