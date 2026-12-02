import { describe, expect, it } from 'vitest';
import { adsDefines } from './buildFlags';

describe('adsDefines (tầng 1, vite.config.ts)', () => {
  it('mặc định tắt; ADS_ENABLED=true thì bật', () => {
    expect(adsDefines({})).toEqual({ __ADS_ENABLED__: 'false', __ADS_FAKE__: 'false' });
    expect(adsDefines({ ADS_ENABLED: 'true' })).toEqual({ __ADS_ENABLED__: 'true', __ADS_FAKE__: 'false' });
  });

  it('nhà cung cấp giả chỉ build được khi có cờ E2E riêng', () => {
    expect(() => adsDefines({ ADS_ENABLED: 'true', ADS_PROVIDER: 'fake' })).toThrow(/ADS_E2E=1/);
    expect(adsDefines({ ADS_ENABLED: 'true', ADS_PROVIDER: 'fake', ADS_E2E: '1' })).toEqual({
      __ADS_ENABLED__: 'true',
      __ADS_FAKE__: 'true',
    });
  });
});
