import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { and, isNotNull, lt, or } from 'drizzle-orm';
import { Clock, DAY } from '../common/clock.js';
import { DB } from '../common/tokens.js';
import type { Database } from '../db/db.js';
import { emailOtps, progressDocs, sessions } from '../db/schema.js';

/** Thời gian giữ dữ liệu (CC-17). `audit_logs` (2 năm) dọn bằng lệnh `audit:prune` của chủ sở hữu CSDL (`cli`). */
export const RETENTION = { otpMs: DAY, sessionMs: 30 * DAY, tombstoneMs: 180 * DAY };

export interface Cleaned {
  otps: number;
  sessions: number;
  tombstones: number;
}

@Injectable()
export class MaintenanceService {
  private readonly logger = new Logger(MaintenanceService.name);

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly clock: Clock,
  ) {}

  /** Xoá thử thách OTP quá 24 giờ, phiên đã hết hạn / bị thu hồi quá 30 ngày, bản ghi hồ sơ đã xoá quá 180 ngày. */
  async cleanup(): Promise<Cleaned> {
    const now = this.clock.now().getTime();
    const before = (ms: number) => new Date(now - ms);
    const otps = await this.db.delete(emailOtps).where(lt(emailOtps.createdAt, before(RETENTION.otpMs)));
    const old = before(RETENTION.sessionMs);
    const gone = await this.db
      .delete(sessions)
      .where(or(lt(sessions.revokedAt, old), lt(sessions.idleExpiresAt, old), lt(sessions.absoluteExpiresAt, old)));
    const tombstones = await this.db
      .delete(progressDocs)
      .where(and(isNotNull(progressDocs.deletedAt), lt(progressDocs.deletedAt, before(RETENTION.tombstoneMs))));
    return { otps: otps.rowCount ?? 0, sessions: gone.rowCount ?? 0, tombstones: tombstones.rowCount ?? 0 };
  }

  /** Chạy mỗi ngày lúc 3 giờ sáng giờ Việt Nam. Lỗi chỉ ghi log, lần sau chạy lại. */
  @Cron('0 3 * * *', { name: 'cleanup', timeZone: 'Asia/Ho_Chi_Minh' })
  async daily(): Promise<void> {
    try {
      const cleaned = await this.cleanup();
      this.logger.log(cleaned, 'Đã dọn dữ liệu hết hạn');
    } catch (error) {
      this.logger.error((error as Error).message);
    }
  }
}
