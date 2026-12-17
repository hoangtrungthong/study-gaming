import { describe, expect, it } from 'vitest';
import { PACKS_E2E_MODE, packsDefines } from './buildFlags';

const jwk = { kty: 'EC', crv: 'P-256', x: 'X', y: 'Y' };
const raw = JSON.stringify({ keyId: 'e2e', jwk });

describe('packsDefines', () => {
  it('không đặt khoá thử: rỗng (app chỉ tin PACK_KEYS)', () => {
    expect(packsDefines({}, 'production')).toEqual({ __PACKS_TEST_KEYS__: '{}' });
  });

  it('bản E2E (mode e2e-packs): nhận khoá thử', () => {
    expect(packsDefines({ PACKS_E2E: '1', PACKS_E2E_JWK: raw }, PACKS_E2E_MODE)).toEqual({
      __PACKS_TEST_KEYS__: JSON.stringify({ e2e: jwk }),
    });
  });

  it('thiếu cờ PACKS_E2E, bản web thật, bản app hay bản cửa hàng mang khoá thử thì build lỗi', () => {
    expect(() => packsDefines({ PACKS_E2E_JWK: raw }, PACKS_E2E_MODE)).toThrow(/PACKS_E2E=1/);
    expect(() => packsDefines({ PACKS_E2E: '1', PACKS_E2E_JWK: raw }, 'production')).toThrow(/Chỉ bản E2E/);
    expect(() => packsDefines({ PACKS_E2E: '1', PACKS_E2E_JWK: raw }, 'capacitor')).toThrow(/Chỉ bản E2E/);
    expect(() => packsDefines({ PACKS_E2E: '1', PACKS_E2E_JWK: raw, STORE_BUILD: 'true' }, PACKS_E2E_MODE)).toThrow(
      /Chỉ bản E2E/,
    );
  });
});
