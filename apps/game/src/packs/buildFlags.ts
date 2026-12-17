/** Mode build riêng của bản E2E gói nội dung (`vite build --mode e2e-packs`, `playwright.config.ts`). */
export const PACKS_E2E_MODE = 'e2e-packs';

/**
 * Khoá thử của E2E gói nội dung (engagement design §8.9): hằng `define` cho `vite.config.ts`. Chỉ khi có `PACKS_E2E=1`,
 * `PACKS_E2E_JWK` (`{ keyId, jwk }`, `playwright.config.ts` tạo cặp khoá thử mỗi lượt chạy) **và** mode `e2e-packs`; mọi bản
 * build khác (web thật, bản app mode `capacitor`, bản cửa hàng) mà có khoá thử thì build lỗi. Không đặt = `{}`: app chỉ tin
 * `PACK_KEYS`.
 */
export function packsDefines(
  env: Record<string, string | undefined>,
  mode: string,
): Record<'__PACKS_TEST_KEYS__', string> {
  const raw = env.PACKS_E2E_JWK;
  if (!raw) return { __PACKS_TEST_KEYS__: '{}' };
  if (env.PACKS_E2E !== '1') throw new Error('PACKS_E2E_JWK chỉ dùng cho E2E: cần PACKS_E2E=1 (playwright.config.ts).');
  if (mode !== PACKS_E2E_MODE || env.STORE_BUILD === 'true')
    throw new Error(
      `Chỉ bản E2E (vite build --mode ${PACKS_E2E_MODE}) được mang khoá thử (PACKS_E2E_JWK); bản web thật, bản app, bản cửa hàng thì không.`,
    );
  const { keyId, jwk } = JSON.parse(raw) as { keyId: string; jwk: unknown };
  return { __PACKS_TEST_KEYS__: JSON.stringify({ [keyId]: jwk }) };
}
