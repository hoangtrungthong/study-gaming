import { Inject, Injectable } from '@nestjs/common';
import { DB } from '../common/tokens.js';
import type { Database, Executor } from '../db/db.js';
import { auditLogs } from '../db/schema.js';

export interface AuditEntry {
  /** `user:<id>`, `admin:<id>`, `system:cli`… — không bao giờ chứa email. */
  actor: string;
  action: string;
  targetType: string;
  targetId: string;
  before?: unknown;
  after?: unknown;
  reason?: string;
}

/** Ghi `audit_logs` (bảng dùng chung với mvp-purchases, CC-18). Truyền `tx` để ghi trong cùng giao dịch với thao tác. */
@Injectable()
export class AuditService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async write(entry: AuditEntry, exec: Executor = this.db): Promise<void> {
    await exec.insert(auditLogs).values({
      actor: entry.actor,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId,
      before: entry.before ?? null,
      after: entry.after ?? null,
      reason: entry.reason ?? null,
    });
  }
}
