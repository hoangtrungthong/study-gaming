import { describe, expect, it } from 'vitest';
import { draftBuild, draftDefines, DRAFTS_OUT_DIR } from './buildFlags';

describe('draftDefines (vite.config.ts)', () => {
  it('mặc định tắt; chỉ VITE_SHOW_DRAFTS=1 mới bật', () => {
    expect(draftDefines({}, 'production')).toEqual({ __SHOW_DRAFTS__: 'false' });
    expect(draftDefines({ VITE_SHOW_DRAFTS: 'true' }, 'production')).toEqual({ __SHOW_DRAFTS__: 'false' });
    expect(draftDefines({ VITE_SHOW_DRAFTS: '1' }, 'development')).toEqual({ __SHOW_DRAFTS__: 'true' });
    // Unit test không bao giờ chạy ở chế độ xem trước, dù `.env.local` có cờ
    expect(draftDefines({ VITE_SHOW_DRAFTS: '1' }, 'test')).toEqual({ __SHOW_DRAFTS__: 'false' });
    expect(draftDefines({ VITE_SHOW_DRAFTS: '1', VITEST: 'true' }, 'production')).toEqual({ __SHOW_DRAFTS__: 'false' });
  });

  it('bản cửa hàng không build được với cờ xem trước', () => {
    expect(() => draftDefines({ VITE_SHOW_DRAFTS: '1' }, 'capacitor')).toThrow(/VITE_SHOW_DRAFTS/);
    expect(() => draftDefines({ VITE_SHOW_DRAFTS: '1', STORE_BUILD: 'true' }, 'production')).toThrow(
      /VITE_SHOW_DRAFTS/,
    );
    expect(draftDefines({ STORE_BUILD: 'true' }, 'capacitor')).toEqual({ __SHOW_DRAFTS__: 'false' });
  });

  it('bật cờ thì build ra dist-drafts, không bao giờ ghi đè dist của bản phát hành', () => {
    expect(draftBuild({ VITE_SHOW_DRAFTS: '1' })).toEqual({ outDir: DRAFTS_OUT_DIR });
    expect(DRAFTS_OUT_DIR).not.toBe('dist');
    expect(draftBuild({})).toEqual({});
    expect(draftBuild({ VITE_SHOW_DRAFTS: 'true' })).toEqual({});
  });
});
