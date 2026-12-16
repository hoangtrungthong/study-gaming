import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, count, eq, isNull, sql } from 'drizzle-orm';
import {
  keepNewSettings,
  mergeProgress,
  migrateProgress,
  unknownSettingKeys,
  type ProgressDoc,
  type SyncResponseV1,
} from '@study/content';
import { z } from 'zod';
import type { Env } from '../config/env.js';
import { AuditService } from '../audit/audit.service.js';
import { Clock, MINUTE } from '../common/clock.js';
import { AppError } from '../common/errors.js';
import { SlidingWindow } from '../common/rate.js';
import { DB, ENV } from '../common/tokens.js';
import type { Database, Tx } from '../db/db.js';
import { progressDocs, users } from '../db/schema.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Số thẻ ôn (`srs`) của một gói gửi lên; gói bản 1 hoặc `srs` không phải bản ghi thì 0 (migrateProgress tự bỏ). */
function srsCount(raw: unknown): number {
  const srs = (raw as { srs?: unknown } | null)?.srs;
  return srs !== null && typeof srs === 'object' && !Array.isArray(srs) ? Object.keys(srs).length : 0;
}

/**
 * Đồng bộ tiến độ (hợp đồng `SyncRequestV1` / `SyncResponseV1` của mvp-progress §5, design §6). Máy chủ không biết từng
 * trường của gói: mọi gói đi qua `migrateProgress` (theo giờ máy chủ `Clock`) và `mergeProgress` của `@study/content`.
 */
@Injectable()
export class SyncService {
  private readonly logger = new Logger(SyncService.name);
  private readonly rate: SlidingWindow;
  readonly envelope: z.ZodType<{ schema: 1; deviceId: string; docs: unknown[] }>;

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(ENV) private readonly env: Env,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {
    this.rate = new SlidingWindow(env.SYNC_PER_10_MIN, 10 * MINUTE);
    // Chỉ kiểm vỏ gói; từng gói kiểm bằng migrateProgress (không viết lược đồ thứ hai)
    this.envelope = z.object({
      schema: z.literal(1),
      deviceId: z.string().min(1).max(64),
      docs: z.array(z.unknown()).max(env.SYNC_MAX_DOCS),
    });
  }

  async sync(userId: string, body: { schema: 1; deviceId: string; docs: unknown[] }): Promise<SyncResponseV1> {
    const now = this.clock.now();
    const wait = this.rate.take(userId, now.getTime());
    if (wait > 0) {
      throw new AppError('sync_rate_limited', 'Đồng bộ nhiều quá. Chờ một lát.', 429, { retryAfterSeconds: wait });
    }
    for (const raw of body.docs) {
      // Số thẻ ôn kiểm riêng (review-srs, chốt 2026-12-02): chặn gói nhiều khoá nhỏ mà vẫn dưới trần byte
      if (
        Buffer.byteLength(JSON.stringify(raw)) > this.env.SYNC_MAX_DOC_BYTES ||
        srsCount(raw) > this.env.SYNC_MAX_SRS_CARDS
      ) {
        throw new AppError('doc_too_large', 'Một hồ sơ quá lớn để đồng bộ.', 413);
      }
    }
    // `uploadSchema`: `schema` gốc của gói gửi lên; app cũ không biết trường cài đặt mới (phase-2 P2-4, engagement §2)
    const docs: { doc: ProgressDoc; uploadSchema: number }[] = [];
    for (const raw of body.docs) {
      // Dấu sửa ở tương lai (máy chạy giờ trước) kẹp về giờ máy chủ trước khi gộp (chủ sản phẩm chốt 2026-12-15)
      const doc = migrateProgress(raw, now);
      const profileId = (raw as { profileId?: unknown } | null)?.profileId;
      const id = typeof profileId === 'string' ? profileId.slice(0, 64) : null;
      if (doc === 'newer') this.logger.warn({ profileId: id }, 'Gói của bản game mới hơn máy chủ');
      else if (doc === 'invalid' || !UUID.test(doc.profileId))
        this.logger.warn({ profileId: id }, 'Gói không đọc được');
      else docs.push({ doc, uploadSchema: (raw as { schema: number }).schema });
    }
    // Khoá dòng theo thứ tự cố định để hai yêu cầu song song không khoá chéo nhau
    docs.sort(({ doc: a }, { doc: b }) => (a.profileId < b.profileId ? -1 : a.profileId > b.profileId ? 1 : 0));
    return this.db.transaction(async (tx) => {
      await this.lockUser(tx, userId);
      // Một giờ cho cả yêu cầu: gói gửi lên, dòng đang lưu và gói trả về kẹp theo cùng một mốc
      for (const { doc, uploadSchema } of docs) await this.store(tx, userId, doc, uploadSchema, now);
      return this.snapshot(tx, userId, now);
    });
  }

  /**
   * Khoá dòng tài khoản trước mọi dòng hồ sơ: các lần đồng bộ song song của một tài khoản chạy lần lượt (giới hạn số hồ sơ
   * không bị vượt khi đếm song song) và xoá tài khoản / xoá hồ sơ cùng lúc không khoá chéo.
   */
  private async lockUser(tx: Tx, userId: string): Promise<void> {
    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('update');
  }

  private async lockRow(tx: Tx, userId: string, profileId: string) {
    const [row] = await tx
      .select()
      .from(progressDocs)
      .where(and(eq(progressDocs.userId, userId), eq(progressDocs.profileId, profileId)))
      .for('update');
    return row;
  }

  private async store(tx: Tx, userId: string, doc: ProgressDoc, uploadSchema: number, now: Date): Promise<void> {
    let row = await this.lockRow(tx, userId, doc.profileId);
    if (!row) {
      const [live] = await tx
        .select({ n: count() })
        .from(progressDocs)
        .where(and(eq(progressDocs.userId, userId), isNull(progressDocs.deletedAt)));
      if (live!.n >= this.env.SYNC_MAX_PROFILES) {
        throw new AppError('too_many_profiles', 'Tài khoản đã có quá nhiều hồ sơ.', 422, {
          maxProfiles: this.env.SYNC_MAX_PROFILES,
        });
      }
      const json = JSON.stringify(doc);
      await tx
        .insert(progressDocs)
        .values({
          userId,
          profileId: doc.profileId,
          schema: doc.schema,
          doc,
          docBytes: Buffer.byteLength(json),
          updatedAt: now,
        })
        .onConflictDoNothing();
      // Yêu cầu song song vừa thêm cùng hồ sơ: dòng của nó thắng chỗ thêm, gộp tiếp vào dòng đó
      row = await this.lockRow(tx, userId, doc.profileId);
    }
    if (row!.deletedAt) return;
    // Dòng đang lưu mang dấu tương lai (ghi trước bản sửa dấu tương lai): coi như cũ hơn mọi bản gửi lên, không kẹp về bây giờ
    // (chủ sản phẩm chốt 2026-12-16)
    const stored = migrateProgress(row!.doc, now, 'missing');
    // Dòng mang gói của bản game mới hơn máy chủ này (vd. gói Hạt schema 3 sau khi hạ bản máy chủ): giữ nguyên, không ghi
    // đè bằng gói cũ hơn (alphabet design §3.4)
    if (stored === 'newer') {
      this.logger.warn({ profileId: doc.profileId }, 'Dòng của bản game mới hơn máy chủ, giữ nguyên');
      return;
    }
    // App cũ sửa cài đặt thì không được xoá trường cài đặt của gói 4 / gói 6 mà nó không biết (phase-2 P2-4, engagement §2)
    const legacy = unknownSettingKeys(uploadSchema).length > 0;
    const upload = legacy && typeof stored === 'object' ? keepNewSettings(doc, stored, uploadSchema) : doc;
    const merged = typeof stored === 'object' ? mergeProgress(stored, upload) : upload;
    const json = JSON.stringify(merged);
    if (json === JSON.stringify(row!.doc)) return;
    // Gói sau gộp cũng phải dưới trần (hai gói nhỏ có thể gộp thành gói quá lớn); lỗi thì cả giao dịch không ghi gì
    this.checkSize(json, merged);
    await tx
      .update(progressDocs)
      .set({ doc: merged, schema: merged.schema, docBytes: Buffer.byteLength(json), updatedAt: now })
      .where(and(eq(progressDocs.userId, userId), eq(progressDocs.profileId, doc.profileId)));
  }

  /** Gói quá trần byte (`SYNC_MAX_DOC_BYTES`) hoặc quá số thẻ ôn (`SYNC_MAX_SRS_CARDS`) → 413 `doc_too_large`. */
  private checkSize(json: string, doc: ProgressDoc): void {
    if (
      Buffer.byteLength(json) > this.env.SYNC_MAX_DOC_BYTES ||
      Object.keys(doc.srs).length > this.env.SYNC_MAX_SRS_CARDS
    ) {
      throw new AppError('doc_too_large', 'Một hồ sơ quá lớn để đồng bộ.', 413);
    }
  }

  /** Mọi hồ sơ chưa xoá của tài khoản (đã nâng lên schema mới nhất) và mã các hồ sơ đã xoá (CC-13). */
  private async snapshot(tx: Tx, userId: string, now: Date): Promise<SyncResponseV1> {
    const rows = await tx
      .select({ profileId: progressDocs.profileId, doc: progressDocs.doc, deletedAt: progressDocs.deletedAt })
      .from(progressDocs)
      .where(eq(progressDocs.userId, userId))
      .orderBy(progressDocs.profileId);
    const docs = rows
      .filter((row) => !row.deletedAt)
      .map((row) => migrateProgress(row.doc, now, 'missing'))
      .filter((doc): doc is ProgressDoc => typeof doc === 'object');
    const deletedProfileIds = rows.filter((row) => row.deletedAt).map((row) => row.profileId);
    // Giờ máy chủ: máy kẹp dấu sửa của gói trên máy theo giờ này (engagement design §2.1)
    return { schema: 1, docs, deletedProfileIds, serverNow: now.toISOString() };
  }

  /** Xoá hồ sơ đã đồng bộ (Yêu cầu 9): bỏ gói, giữ bản ghi xoá để gói gửi lên sau không làm hồ sơ sống lại. */
  async deleteProfile(userId: string, profileId: string): Promise<void> {
    if (!UUID.test(profileId))
      throw new AppError('validation_failed', 'Mã hồ sơ không hợp lệ.', 400, { fields: ['profileId'] });
    const now = this.clock.now();
    await this.db.transaction(async (tx) => {
      await this.lockUser(tx, userId);
      await tx
        .insert(progressDocs)
        .values({ userId, profileId, schema: 1, doc: null, docBytes: 0, updatedAt: now, deletedAt: now })
        .onConflictDoUpdate({
          target: [progressDocs.userId, progressDocs.profileId],
          set: { doc: null, docBytes: 0, updatedAt: now, deletedAt: sql`coalesce(${progressDocs.deletedAt}, ${now})` },
        });
      await this.audit.write(
        { actor: `user:${userId}`, action: 'sync.profile.delete', targetType: 'profile', targetId: profileId },
        tx,
      );
    });
  }
}
