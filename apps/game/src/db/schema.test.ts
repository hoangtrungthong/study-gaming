import { describe, expect, it, vi } from 'vitest';
import { openSqlJs } from './sqljs';
import { SCHEMA_VERSION, migrate, schemaVersion } from './schema';
import type { Db } from './types';

const tables = async (db: Db) =>
  (await db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")).map(
    (r) => r.name,
  );

describe('migrate', () => {
  it('DB trống thì tạo đủ bảng và ghi phiên bản mới nhất', async () => {
    const db = await openSqlJs();
    expect(await schemaVersion(await withVersionTable(db))).toBe(0);
    await migrate(db);
    expect(await tables(db)).toEqual(['device_state', 'progress', 'progress_corrupt', 'schema_version']);
    expect(await schemaVersion(db)).toBe(SCHEMA_VERSION);
    expect(await db.all('SELECT version FROM schema_version')).toHaveLength(1);
  });

  it('chạy lại không đổi gì và không mất dữ liệu', async () => {
    const db = await openSqlJs();
    await migrate(db);
    await db.run("INSERT INTO progress VALUES ('p1', '{}', '2026-11-19T00:00:00Z')");
    await migrate(db);
    expect(await db.all('SELECT profile_id FROM progress')).toEqual([{ profile_id: 'p1' }]);
    expect(await db.all('SELECT version FROM schema_version')).toEqual([{ version: SCHEMA_VERSION }]);
  });

  it('DB đã ở bản mới nhất thì không ghi gì (không làm lớp DB tưởng có thay đổi cần lưu)', async () => {
    const onChange = vi.fn();
    const db = await openSqlJs({ onChange });
    await migrate(db);
    onChange.mockClear();
    await migrate(db);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('device_state chỉ có một dòng id = 1; progress_corrupt giữ nhiều bản của một hồ sơ', async () => {
    const db = await openSqlJs();
    await migrate(db);
    await db.run("INSERT INTO device_state VALUES (1, '{}')");
    await expect(db.run("INSERT INTO device_state VALUES (2, '{}')")).rejects.toThrow(/CHECK/);
    await db.run("INSERT INTO progress_corrupt VALUES ('p1', 'x', 't1')");
    await db.run("INSERT INTO progress_corrupt VALUES ('p1', 'y', 't2')");
    expect(await db.all('SELECT raw FROM progress_corrupt')).toHaveLength(2);
  });

  it('DB của bản game mới hơn thì để nguyên', async () => {
    const db = await openSqlJs();
    await withVersionTable(db);
    await db.run('INSERT INTO schema_version VALUES (?)', [SCHEMA_VERSION + 5]);
    await migrate(db);
    expect(await tables(db)).toEqual(['schema_version']);
    expect(await schemaVersion(db)).toBe(SCHEMA_VERSION + 5);
  });
});

async function withVersionTable(db: Db): Promise<Db> {
  await db.run('CREATE TABLE IF NOT EXISTS schema_version (version INTEGER NOT NULL)');
  return db;
}
