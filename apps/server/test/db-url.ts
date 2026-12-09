import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Địa chỉ DB thử (`tomo_test`) cho test API: lấy từ `DATABASE_URL_TEST`, không có thì đọc `.env` ở gốc repo. Không có DB thì
 * dừng với lời hướng dẫn (không bỏ qua test).
 */
export function testDbUrl(): string {
  const envFile = fileURLToPath(new URL('../../../.env', import.meta.url));
  if (!process.env.DATABASE_URL_TEST && existsSync(envFile)) process.loadEnvFile(envFile);
  const url = process.env.DATABASE_URL_TEST;
  if (!url) {
    throw new Error(
      'Test API cần PostgreSQL: chép .env.example thành .env, chạy `docker compose up -d db` (docs/deploy.md mục 2).',
    );
  }
  return url;
}
