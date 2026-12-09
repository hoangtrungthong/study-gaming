import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import * as schema from './schema.js';

export type Database = NodePgDatabase<typeof schema>;
/** Giao dịch drizzle; hàm nhận `Database | Tx` để chạy được cả trong lẫn ngoài giao dịch. */
export type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];
export type Executor = Database | Tx;

export interface DbHandle {
  db: Database;
  pool: pg.Pool;
}

/** Mở pool PostgreSQL + drizzle. */
export function openDb(url: string, max = 10): DbHandle {
  const pool = new pg.Pool({ connectionString: url, max });
  return { db: drizzle(pool, { schema }), pool };
}

/** Thư mục migration: `apps/server/migrations` (cùng độ sâu từ `src/db` và `dist/db`). */
export const MIGRATIONS_DIR = fileURLToPath(new URL('../../migrations', import.meta.url));

/**
 * Áp mọi migration chưa chạy (chỉ tiến), rồi cấp quyền cho người dùng app (`roles.sql`). Chạy bằng người dùng chủ sở hữu.
 * Chạy lại không lỗi: migration đã áp được drizzle ghi nhớ, `roles.sql` viết để chạy lại được.
 */
export async function runMigrations(url: string): Promise<void> {
  const { db, pool } = openDb(url, 1);
  try {
    await migrate(db, { migrationsFolder: MIGRATIONS_DIR });
    const roles = await readFile(`${MIGRATIONS_DIR}/roles.sql`, 'utf8');
    for (const statement of roles.split('--> statement-breakpoint')) await pool.query(statement);
  } finally {
    await pool.end();
  }
}
