import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gt, inArray, isNull, sql } from 'drizzle-orm';
import type { Env } from '../config/env.js';
import { Clock, DAY, HOUR } from '../common/clock.js';
import { newToken, sha256 } from '../common/secrets.js';
import { DB, ENV } from '../common/tokens.js';
import type { Database, Executor } from '../db/db.js';
import { sessions, users } from '../db/schema.js';

export type SessionClient = 'web' | 'android' | 'admin';

export interface AuthUser {
  id: string;
  email: string;
  role: 'user' | 'admin';
}

export interface ActiveSession {
  id: string;
  client: SessionClient;
  createdAt: Date;
}

export interface CreatedSession {
  token: string;
  /** Thời hạn cookie (ms): hết hạn khi rảnh (người chơi) hoặc tuyệt đối (quản trị). */
  maxAgeMs: number;
}

/** Ghi lại `last_seen_at` tối đa mỗi giờ một lần (CC-7): không ghi DB ở mỗi yêu cầu. */
const SLIDE_EVERY_MS = HOUR;

/**
 * Phiên đăng nhập (CC-6, CC-7, design §5.6): mã ngẫu nhiên, chỉ lưu SHA-256; hết hạn khi rảnh (trượt) và tuyệt đối; tối đa
 * `SESSION_MAX_PER_USER` phiên người chơi mỗi tài khoản; phiên quản trị 12 giờ tuyệt đối, không trượt.
 */
@Injectable()
export class SessionService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(ENV) private readonly env: Env,
    private readonly clock: Clock,
  ) {}

  async create(userId: string, client: SessionClient, exec: Executor = this.db): Promise<CreatedSession> {
    const now = this.clock.now();
    const token = newToken();
    const admin = client === 'admin';
    const absoluteMs = admin ? this.env.ADMIN_SESSION_HOURS * HOUR : this.env.SESSION_ABSOLUTE_DAYS * DAY;
    const idleMs = admin ? absoluteMs : this.env.SESSION_IDLE_DAYS * DAY;
    await exec.insert(sessions).values({
      userId,
      tokenHash: sha256(token),
      client,
      createdAt: now,
      lastSeenAt: now,
      idleExpiresAt: new Date(now.getTime() + idleMs),
      absoluteExpiresAt: new Date(now.getTime() + absoluteMs),
    });
    if (!admin) await this.trim(userId, now, exec);
    // Cookie sống tới hạn tuyệt đối; hạn không dùng (trượt) do máy chủ kiểm mỗi yêu cầu, vì cookie chỉ đặt một lần lúc đăng nhập
    return { token, maxAgeMs: absoluteMs };
  }

  /** Vượt số phiên tối đa thì thu hồi các phiên dùng lâu nhất. */
  private async trim(userId: string, now: Date, exec: Executor): Promise<void> {
    const extra = await exec
      .select({ id: sessions.id })
      .from(sessions)
      .where(
        and(
          eq(sessions.userId, userId),
          inArray(sessions.client, ['web', 'android']),
          isNull(sessions.revokedAt),
          gt(sessions.idleExpiresAt, now),
          gt(sessions.absoluteExpiresAt, now),
        ),
      )
      .orderBy(desc(sessions.lastSeenAt), desc(sessions.createdAt))
      .offset(this.env.SESSION_MAX_PER_USER);
    if (extra.length === 0) return;
    await exec
      .update(sessions)
      .set({ revokedAt: now })
      .where(
        inArray(
          sessions.id,
          extra.map((row) => row.id),
        ),
      );
  }

  /**
   * Tra phiên theo mã: còn hạn, chưa thu hồi, đúng loại máy khách. Phiên người chơi được gia hạn trượt khi lần ghi trước
   * đã quá một giờ.
   */
  async resolve(
    token: string,
    clients: readonly SessionClient[],
  ): Promise<{ user: AuthUser; session: ActiveSession } | null> {
    const now = this.clock.now();
    const [row] = await this.db
      .select({ session: sessions, user: { id: users.id, email: users.email, role: users.role } })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(eq(sessions.tokenHash, sha256(token)))
      .limit(1);
    if (!row) return null;
    const { session } = row;
    const client = session.client as SessionClient;
    if (!clients.includes(client) || session.revokedAt) return null;
    if (session.idleExpiresAt <= now || session.absoluteExpiresAt <= now) return null;
    if (client !== 'admin' && now.getTime() - session.lastSeenAt.getTime() >= SLIDE_EVERY_MS) {
      const idle = new Date(now.getTime() + this.env.SESSION_IDLE_DAYS * DAY);
      await this.db
        .update(sessions)
        .set({ lastSeenAt: now, idleExpiresAt: idle < session.absoluteExpiresAt ? idle : session.absoluteExpiresAt })
        .where(eq(sessions.id, session.id));
    }
    return {
      user: { id: row.user.id, email: row.user.email, role: row.user.role as AuthUser['role'] },
      session: { id: session.id, client, createdAt: session.createdAt },
    };
  }

  async revoke(sessionId: string): Promise<void> {
    await this.db
      .update(sessions)
      .set({ revokedAt: this.clock.now() })
      .where(and(eq(sessions.id, sessionId), isNull(sessions.revokedAt)));
  }

  /** Thu hồi mọi phiên của tài khoản (hoặc chỉ một loại máy khách, vd. `admin` khi bỏ quyền quản trị). */
  async revokeAll(userId: string, client?: SessionClient, exec: Executor = this.db): Promise<void> {
    await exec
      .update(sessions)
      .set({ revokedAt: this.clock.now() })
      .where(
        and(eq(sessions.userId, userId), isNull(sessions.revokedAt), client ? eq(sessions.client, client) : sql`true`),
      );
  }
}
