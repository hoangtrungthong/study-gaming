import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/db.js';
import { startApp, type TestApp } from './app.js';
import { testDbUrl } from './db-url.js';

let t: TestApp | undefined;
afterEach(async () => {
  await t?.close();
  t = undefined;
});

describe('GET /api/health', () => {
  it('DB trả lời thì 200, không cần đăng nhập, không có thông tin phiên bản', async () => {
    t = await startApp();
    const res = await t.http.get('/api/health').expect(200);
    expect(res.body).toEqual({ ok: true, db: 'up', backup: { lastSuccessAt: null } });
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('DB không trả lời thì 503', async () => {
    t = await startApp({ DATABASE_URL: 'postgres://nobody:wrong@127.0.0.1:1/none' });
    const res = await t.http.get('/api/health').expect(503);
    expect(res.body).toMatchObject({ ok: false, db: 'down' });
  });

  it('đọc status.json của sao lưu; cũ hơn 36 giờ hoặc không đọc được thì báo `stale` nhưng vẫn 200 (health chỉ theo app + DB)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'tomo-backup-'));
    const file = join(dir, 'status.json');
    t = await startApp({ BACKUP_STATUS_FILE: file });
    writeFileSync(file, JSON.stringify({ last_success_at: '2026-11-19T20:00:00.000Z' }));
    expect((await t.http.get('/api/health').expect(200)).body.backup).toEqual({
      lastSuccessAt: '2026-11-19T20:00:00.000Z',
      stale: false,
    });
    t.clock.advance(48 * 3600_000);
    expect((await t.http.get('/api/health').expect(200)).body).toMatchObject({ ok: true, backup: { stale: true } });
    writeFileSync(file, 'không phải JSON');
    expect((await t.http.get('/api/health').expect(200)).body.backup).toEqual({ lastSuccessAt: null, stale: true });
  });
});

describe('migration', () => {
  it('áp lại lần nữa không lỗi (chỉ tiến, roles.sql chạy lại được)', async () => {
    await expect(runMigrations(testDbUrl())).resolves.toBeUndefined();
  });
});
