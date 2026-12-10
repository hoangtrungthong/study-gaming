/**
 * Chế độ xem trước bản nháp (chủ sản phẩm chơi thử vùng `draft` trước khi duyệt, docs/content-authoring.md mục 10): hằng
 * `define` cho `vite.config.ts`, thay thẳng để Rollup bỏ hẳn mã xem trước khi tắt. Chỉ bật khi build / chạy dev với
 * `VITE_SHOW_DRAFTS=1`; không đặt = tắt, bản phát hành như cũ. Bản cửa hàng (mode `capacitor` hoặc `STORE_BUILD=true`) không
 * bao giờ được mang vùng chưa duyệt: build lỗi.
 */
export function draftDefines(env: Record<string, string | undefined>, mode: string): Record<'__SHOW_DRAFTS__', string> {
  // Vitest (mode `test`) luôn tắt: cờ trong `apps/game/.env.local` không được đổi kết quả unit test
  const on = env.VITE_SHOW_DRAFTS === '1' && mode !== 'test' && !env.VITEST;
  if (on && (mode === 'capacitor' || env.STORE_BUILD === 'true')) {
    throw new Error(
      'VITE_SHOW_DRAFTS=1 chỉ dùng cho pnpm dev / bản xem thử trên web, không build bản cửa hàng với cờ này.',
    );
  }
  return { __SHOW_DRAFTS__: JSON.stringify(on) };
}

/** Thư mục build của bản xem trước: luôn khác `dist`, để bản phát hành không bao giờ bị thay bằng bản có vùng chưa duyệt. */
export const DRAFTS_OUT_DIR = 'dist-drafts';

/** Phần `build` của `vite.config.ts`: bật cờ xem trước thì build ra `DRAFTS_OUT_DIR` thay cho `dist`. */
export function draftBuild(env: Record<string, string | undefined>): { outDir?: string } {
  return env.VITE_SHOW_DRAFTS === '1' ? { outDir: DRAFTS_OUT_DIR } : {};
}
