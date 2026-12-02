import { defineConfig } from 'vitest/config';

// DI của NestJS cần decorator kiểu cũ + metadata kiểu tham số: bộ dịch oxc của Vite 8 phát được cả hai (không cần SWC).
const oxc = { decorator: { legacy: true, emitDecoratorMetadata: true } };
// Đọc nguồn TS của @study/content (không cần build), như game.
const resolve = { conditions: ['source', 'module', 'node', 'development|production'] };

export default defineConfig({
  oxc,
  resolve,
  ssr: { resolve },
  test: {
    coverage: {
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts'],
      reporter: ['text', 'clover', 'html'],
    },
    projects: [
      {
        oxc,
        resolve,
        ssr: { resolve },
        test: { name: 'unit', environment: 'node', include: ['src/**/*.test.ts'] },
      },
      {
        oxc,
        resolve,
        ssr: { resolve },
        test: {
          name: 'e2e',
          environment: 'node',
          include: ['test/**/*.e2e.test.ts'],
          // Một DB thử dùng chung (`tomo_test`, truncate trước mỗi test): chạy lần lượt từng file.
          fileParallelism: false,
          globalSetup: ['test/global-setup.ts'],
          testTimeout: 20_000,
          hookTimeout: 30_000,
        },
      },
    ],
  },
});
