import { Inject, Injectable, Optional } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service.js';
import { Clock, MINUTE } from '../common/clock.js';
import { AppError } from '../common/errors.js';
import { ACCOUNT_DELETION_HOOKS, DB } from '../common/tokens.js';
import type { Database, Tx } from '../db/db.js';
import { emailOtps, users } from '../db/schema.js';
import { OtpService } from '../auth/otp.service.js';
import type { ActiveSession, AuthUser } from '../auth/session.service.js';

/**
 * Module khác dọn dữ liệu của mình khi xoá tài khoản, trong cùng giao dịch (vd. mvp-purchases đặt `user_id = null` cho
 * đơn hàng để giữ cho kế toán, CC-16). Đăng ký bằng provider `ACCOUNT_DELETION_HOOKS`.
 */
export interface AccountDeletionHook {
  onAccountDelete(tx: Tx, userId: string): Promise<void>;
}

/** Phiên phải được tạo trong khoảng này mới được xoá tài khoản (CC-16). */
export const REAUTH_WINDOW_MS = 15 * MINUTE;

@Injectable()
export class AccountService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly audit: AuditService,
    private readonly otp: OtpService,
    private readonly clock: Clock,
    @Optional() @Inject(ACCOUNT_DELETION_HOOKS) private readonly hooks: AccountDeletionHook[] = [],
  ) {}

  /**
   * Xoá ngay tài khoản và mọi dữ liệu gắn với nó (CC-16): `users` (cascade cách đăng nhập, phiên, gói tiến độ), thử thách OTP
   * của email đó; hook của module khác chạy trước; một dòng audit `account.delete` không chứa email.
   */
  async delete(user: AuthUser, session: ActiveSession): Promise<void> {
    if (this.clock.now().getTime() - session.createdAt.getTime() > REAUTH_WINDOW_MS) {
      throw new AppError('reauth_required', 'Hãy đăng nhập lại rồi xoá tài khoản.', 403);
    }
    await this.db.transaction(async (tx) => {
      for (const hook of this.hooks) await hook.onAccountDelete(tx, user.id);
      await this.audit.write(
        { actor: `user:${user.id}`, action: 'account.delete', targetType: 'user', targetId: user.id },
        tx,
      );
      await tx.delete(emailOtps).where(eq(emailOtps.emailHmac, this.otp.emailHmac(user.email)));
      await tx.delete(users).where(eq(users.id, user.id));
    });
  }
}
