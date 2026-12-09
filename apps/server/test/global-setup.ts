import { runMigrations } from '../src/db/db.js';
import { testDbUrl } from './db-url.js';

/** Áp migration lên DB thử một lần trước mọi file test API (chạy lại không lỗi). */
export default async function setup(): Promise<void> {
  await runMigrations(testDbUrl());
}
