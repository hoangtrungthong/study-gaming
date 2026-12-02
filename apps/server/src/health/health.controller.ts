import { readFile } from 'node:fs/promises';
import { Controller, Get, Inject, Res } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { sql } from 'drizzle-orm';
import type { Env } from '../config/env.js';
import { Clock, HOUR } from '../common/clock.js';
import { DB, ENV } from '../common/tokens.js';
import type { Database } from '../db/db.js';

/** Bản sao lưu cũ hơn chừng này thì `backup.stale` (CC-23). */
export const BACKUP_MAX_AGE_MS = 36 * HOUR;

export interface Health {
  ok: boolean;
  db: 'up' | 'down';
  backup: { lastSuccessAt: string | null; stale?: boolean };
}

/**
 * `GET /api/health` (Yêu cầu 1.3): không cần đăng nhập, không lộ phiên bản thư viện. Mã trạng thái chỉ theo app + DB
 * (200 / 503); tình trạng sao lưu báo riêng ở trường `backup` (chốt 2026-12-01: sao lưu cũ không làm health đỏ).
 */
@Controller('health')
@SkipThrottle()
export class HealthController {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(ENV) private readonly env: Env,
    private readonly clock: Clock,
  ) {}

  @Get()
  async health(@Res({ passthrough: true }) res: Response): Promise<Health> {
    const db = await this.db.execute(sql`select 1`).then(
      () => 'up' as const,
      () => 'down' as const,
    );
    const backup = await this.backup();
    const ok = db === 'up';
    res.status(ok ? 200 : 503);
    return { ok, db, backup };
  }

  /** Đọc `status.json` của container sao lưu (chỉ khi có `BACKUP_STATUS_FILE`, tức máy chủ thật). */
  private async backup(): Promise<Health['backup']> {
    const file = this.env.BACKUP_STATUS_FILE;
    if (!file) return { lastSuccessAt: null };
    let status: { last_success_at?: unknown } | null = null;
    try {
      status = JSON.parse(await readFile(file, 'utf8')) as { last_success_at?: unknown } | null;
    } catch {
      // Chưa có bản sao lưu nào, hoặc file hỏng: coi như cũ
    }
    const at = typeof status?.last_success_at === 'string' ? status.last_success_at : null;
    const time = at ? Date.parse(at) : NaN;
    const stale = Number.isNaN(time) || this.clock.now().getTime() - time > BACKUP_MAX_AGE_MS;
    return { lastSuccessAt: at, stale };
  }
}
