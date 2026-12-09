import { defineConfig } from 'drizzle-kit';

// `pnpm --filter @study/server db:generate`: sinh migration SQL từ lược đồ. Sửa thêm tay (citext, COMMENT ON) rồi commit.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './migrations',
});
