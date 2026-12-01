import { describe, expect, it, vi } from 'vitest';
import type { SQLiteDBConnection } from '@capacitor-community/sqlite';
import { openCapacitorSqlite, type SqliteConnections } from './capacitor';
import { migrate, schemaVersion, SCHEMA_VERSION } from './schema';
import { openSqlJs } from './sqljs';
import type { SqlValue } from './types';

/**
 * Plugin giả: mỗi lời gọi qua cầu Capacitor chuyển sang sql.js trong bộ nhớ, để kiểm driver chạy đúng SQL thật (cả giao
 * dịch) mà không cần máy Android.
 */
async function fakePlugin(options: { consistent?: boolean; exists?: boolean } = {}) {
  const sql = await openSqlJs();
  const calls: string[] = [];
  const conn = {
    open: vi.fn(async () => {}),
    query: vi.fn(async (statement: string, values: SqlValue[] = []) => ({ values: await sql.all(statement, values) })),
    run: vi.fn(async (statement: string, values: SqlValue[] = [], transaction?: boolean) => {
      calls.push(`run:${String(transaction)}`);
      const r = await sql.run(statement, values);
      return { changes: { changes: r.changes, lastId: r.lastId } };
    }),
    beginTransaction: vi.fn(async () => {
      await sql.run('BEGIN');
      return {};
    }),
    commitTransaction: vi.fn(async () => {
      await sql.run('COMMIT');
      return {};
    }),
    rollbackTransaction: vi.fn(async () => {
      await sql.run('ROLLBACK');
      return {};
    }),
  };
  const sqlite = {
    checkConnectionsConsistency: vi.fn(async () => ({ result: options.consistent ?? true })),
    isConnection: vi.fn(async () => ({ result: options.exists ?? false })),
    retrieveConnection: vi.fn(async () => conn as unknown as SQLiteDBConnection),
    createConnection: vi.fn(async () => conn as unknown as SQLiteDBConnection),
    closeConnection: vi.fn(async () => {}),
  };
  return { sqlite: sqlite as unknown as SqliteConnections & typeof sqlite, conn, calls };
}

describe('openCapacitorSqlite', () => {
  it('lần đầu tạo kết nối không mã hoá rồi mở DB', async () => {
    const { sqlite, conn } = await fakePlugin();
    await openCapacitorSqlite('tomo', sqlite);
    expect(sqlite.createConnection).toHaveBeenCalledWith('tomo', false, 'no-encryption', 1, false);
    expect(sqlite.retrieveConnection).not.toHaveBeenCalled();
    expect(conn.open).toHaveBeenCalled();
  });

  it('kết nối còn giữ ở phía máy (WebView tải lại) thì dùng lại', async () => {
    const { sqlite } = await fakePlugin({ exists: true });
    await openCapacitorSqlite('tomo', sqlite);
    expect(sqlite.retrieveConnection).toHaveBeenCalledWith('tomo', false);
    expect(sqlite.createConnection).not.toHaveBeenCalled();
  });

  it('kết nối hai phía lệch nhau thì tạo mới', async () => {
    const { sqlite } = await fakePlugin({ exists: true, consistent: false });
    await openCapacitorSqlite('tomo', sqlite);
    expect(sqlite.createConnection).toHaveBeenCalled();
  });

  it('chạy migrate, đọc / ghi như lớp Db; câu ghi không tự bọc giao dịch', async () => {
    const { sqlite, calls } = await fakePlugin();
    const db = await openCapacitorSqlite('tomo', sqlite);
    await migrate(db);
    expect(await schemaVersion(db)).toBe(SCHEMA_VERSION);
    const r = await db.run('INSERT INTO progress_corrupt (profile_id, raw, saved_at) VALUES (?, ?, ?)', [
      'p',
      'x',
      't',
    ]);
    expect(r).toEqual({ changes: 1, lastId: 1 });
    expect(await db.get('SELECT raw FROM progress_corrupt')).toEqual({ raw: 'x' });
    expect(await db.get('SELECT raw FROM progress_corrupt WHERE profile_id = ?', ['khác'])).toBeNull();
    expect(new Set(calls)).toEqual(new Set(['run:false']));
  });

  it('kết quả thiếu trường (plugin không trả) thì coi là rỗng / 0', async () => {
    const { sqlite, conn } = await fakePlugin();
    const db = await openCapacitorSqlite('tomo', sqlite);
    conn.query.mockResolvedValueOnce({} as never);
    expect(await db.all('SELECT 1')).toEqual([]);
    conn.run.mockResolvedValueOnce({} as never);
    expect(await db.run('SELECT 1')).toEqual({ changes: 0, lastId: 0 });
  });

  it('giao dịch: lỗi thì hoàn tác cả khối; giao dịch lồng nhập vào giao dịch ngoài', async () => {
    const { sqlite, conn } = await fakePlugin();
    const db = await openCapacitorSqlite('tomo', sqlite);
    await db.run('CREATE TABLE t (v TEXT)');
    await expect(
      db.transaction(async () => {
        await db.run('INSERT INTO t VALUES (?)', ['a']);
        throw new Error('hỏng');
      }),
    ).rejects.toThrow('hỏng');
    expect(await db.all('SELECT v FROM t')).toEqual([]);
    expect(conn.rollbackTransaction).toHaveBeenCalledOnce();

    const result = await db.transaction(async () => {
      await db.run('INSERT INTO t VALUES (?)', ['b']);
      return db.transaction(async () => {
        await db.run('INSERT INTO t VALUES (?)', ['c']);
        return 'xong';
      });
    });
    expect(result).toBe('xong');
    expect(conn.beginTransaction).toHaveBeenCalledTimes(2);
    expect(conn.commitTransaction).toHaveBeenCalledOnce();
    expect(await db.all('SELECT v FROM t')).toEqual([{ v: 'b' }, { v: 'c' }]);
  });

  it('close đóng kết nối, lỗi khi đóng thì bỏ qua', async () => {
    const { sqlite } = await fakePlugin();
    const db = await openCapacitorSqlite('tomo', sqlite);
    sqlite.closeConnection.mockRejectedValueOnce(new Error('đã đóng'));
    db.close();
    await Promise.resolve();
    expect(sqlite.closeConnection).toHaveBeenCalledWith('tomo', false);
  });
});
