import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    coverage: {
      // Báo cả file chưa có test nạp (và file chỉ có khai báo kiểu), để scripts/coverage-changed.mjs đo đủ.
      include: ['src/**/*.ts'],
      // `include` chỉ lấy src/ nên vendor/ (mã thư viện chép về) vốn không bị đo; ghi rõ để không ai nới `include` mà đo
      // nhầm. Mã chép về có test riêng: src/board/rules/xiangqiVendor.test.ts.
      exclude: ['src/**/*.test.ts', 'vendor/**'],
    },
  },
});
