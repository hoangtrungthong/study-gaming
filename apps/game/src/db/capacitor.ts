import { CapacitorSQLite, SQLiteConnection, type SQLiteDBConnection } from '@capacitor-community/sqlite';
import type { Db, Row, RunResult, SqlValue } from './types';

/** Phần của `SQLiteConnection` driver dùng; test truyền bản giả. */
export type SqliteConnections = Pick<
  SQLiteConnection,
  'checkConnectionsConsistency' | 'isConnection' | 'retrieveConnection' | 'createConnection' | 'closeConnection'
>;

/**
 * SQLite gốc của máy qua @capacitor-community/sqlite (app Android): file DB nằm trong bộ nhớ riêng của app, chỉ mất khi gỡ
 * app hoặc xoá dữ liệu app. Mỗi câu ghi chốt ngay (không có bước lưu cả file như sql.js). Câu lệnh gửi với
 * `transaction = false`: giao dịch do `Db.transaction` mở tường minh, không thì plugin tự bọc từng câu một BEGIN/COMMIT.
 */
export async function openCapacitorSqlite(
  name: string,
  sqlite: SqliteConnections = new SQLiteConnection(CapacitorSQLite),
): Promise<Db> {
  const consistent = (await sqlite.checkConnectionsConsistency()).result;
  const exists = (await sqlite.isConnection(name, false)).result;
  const conn: SQLiteDBConnection =
    consistent && exists
      ? await sqlite.retrieveConnection(name, false)
      : await sqlite.createConnection(name, false, 'no-encryption', 1, false);
  await conn.open();
  let depth = 0;

  const db: Db = {
    async all<T = Row>(sql: string, params: SqlValue[] = []) {
      return ((await conn.query(sql, params)).values ?? []) as T[];
    },
    async get<T = Row>(sql: string, params: SqlValue[] = []) {
      return (await db.all<T>(sql, params))[0] ?? null;
    },
    async run(sql: string, params: SqlValue[] = []): Promise<RunResult> {
      const res = await conn.run(sql, params, false);
      return { changes: res.changes?.changes ?? 0, lastId: res.changes?.lastId ?? 0 };
    },
    async transaction<T>(fn: () => Promise<T>): Promise<T> {
      if (depth > 0) return fn();
      depth++;
      await conn.beginTransaction();
      try {
        const result = await fn();
        await conn.commitTransaction();
        depth--;
        return result;
      } catch (e) {
        depth--;
        await conn.rollbackTransaction();
        throw e;
      }
    },
    close() {
      void sqlite.closeConnection(name, false).catch(() => {});
    },
  };
  return db;
}
