/**
 * Lớp truy cập SQLite tối thiểu cho tiến độ học. Driver hiện có:
 *   - sqljs.ts: sql.js (WASM) — trình duyệt (file lưu IndexedDB, xem index.ts) và unit test (bộ nhớ).
 * Android dùng @capacitor-community/sqlite, thêm ở spec mvp-android.
 * Mọi hàm đều async vì driver gốc của máy đi qua cầu Capacitor.
 */
export type SqlValue = string | number | null;
export type Row = Record<string, SqlValue>;

export interface RunResult {
  /** Số dòng bị đổi */
  changes: number;
  /** rowid của dòng vừa thêm */
  lastId: number;
}

export interface Db {
  /** SELECT → mọi dòng */
  all<T = Row>(sql: string, params?: SqlValue[]): Promise<T[]>;
  /** SELECT → dòng đầu hoặc null */
  get<T = Row>(sql: string, params?: SqlValue[]): Promise<T | null>;
  /** INSERT / UPDATE / DELETE / DDL, một câu */
  run(sql: string, params?: SqlValue[]): Promise<RunResult>;
  /**
   * Được cả hoặc không gì: lỗi thì hoàn tác. Gọi lồng nhau thì nhập vào giao dịch ngoài (mỗi tab chỉ một người chơi,
   * các hành động chạy lần lượt).
   */
  transaction<T>(fn: () => Promise<T>): Promise<T>;
  /** Giải phóng DB (sql.js giữ cả file trong bộ nhớ WASM, GC không tự thu); gọi xong thì không dùng DB này nữa. */
  close(): void;
}
