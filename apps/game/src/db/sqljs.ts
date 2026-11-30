import initSqlJs, { type SqlJsStatic } from 'sql.js';
import type { Db, Row, RunResult, SqlValue } from './types';

let sqlJs: Promise<SqlJsStatic> | null = null;

/** sql.js cần file .wasm: Node tự tìm trong node_modules, trình duyệt tải từ URL tài nguyên đã đóng gói (precache) */
export const loadSqlJs = (wasmUrl?: string) =>
  (sqlJs ??= initSqlJs(wasmUrl ? { locateFile: () => wasmUrl } : undefined));

export interface SqlJsOptions {
  /** File DB đã lưu; không có thì tạo DB trống */
  data?: Uint8Array;
  wasmUrl?: string;
  /** Gọi sau mỗi lần ghi đã chốt (ngoài giao dịch), kèm hàm xuất cả file DB để lưu */
  onChange?: (exportFile: () => Uint8Array) => void;
}

/** SQLite trong bộ nhớ bằng sql.js. Test không truyền gì; trình duyệt truyền `onChange` để lưu file (index.ts). */
export async function openSqlJs(options: SqlJsOptions = {}): Promise<Db> {
  const SQL = await loadSqlJs(options.wasmUrl);
  const raw = new SQL.Database(options.data);
  let depth = 0;
  const exportFile = () => raw.export();
  const changed = () => {
    if (depth === 0) options.onChange?.(exportFile);
  };

  const db: Db = {
    async all<T = Row>(sql: string, params: SqlValue[] = []) {
      const stmt = raw.prepare(sql);
      try {
        stmt.bind(params);
        const rows: T[] = [];
        while (stmt.step()) rows.push(stmt.getAsObject() as T);
        return rows;
      } finally {
        stmt.free();
      }
    },
    async get<T = Row>(sql: string, params: SqlValue[] = []) {
      return (await db.all<T>(sql, params))[0] ?? null;
    },
    async run(sql: string, params: SqlValue[] = []): Promise<RunResult> {
      raw.run(sql, params);
      const changes = raw.getRowsModified();
      const lastId = Number(raw.exec('SELECT last_insert_rowid()')[0]?.values[0]?.[0] ?? 0);
      changed();
      return { changes, lastId };
    },
    async transaction<T>(fn: () => Promise<T>): Promise<T> {
      if (depth > 0) return fn();
      depth++;
      raw.run('BEGIN');
      try {
        const result = await fn();
        raw.run('COMMIT');
        depth--;
        changed();
        return result;
      } catch (e) {
        raw.run('ROLLBACK');
        depth--;
        throw e;
      }
    },
    close() {
      raw.close();
    },
  };

  return db;
}
