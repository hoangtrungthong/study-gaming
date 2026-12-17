import { afterEach, describe, expect, it, vi } from 'vitest';
import { bootstrap, type BootDeps } from './bootstrap';

function deps(
  native: boolean,
  init: () => Promise<void> = async () => {},
  packs: () => Promise<void> = async () => {},
) {
  const order: string[] = [];
  const d: BootDeps = {
    native,
    loadPacks: async () => {
      order.push('packs');
      await packs();
    },
    initProgress: async () => {
      order.push('init');
      await init();
    },
    startupFailed: vi.fn(() => order.push('startup-failed')),
    mount: () => order.push('mount'),
    setupPwa: vi.fn(() => order.push('pwa')),
    setupNative: vi.fn(async () => {
      order.push('native');
    }),
  };
  return { d, order };
}

afterEach(() => vi.restoreAllMocks());

describe('bootstrap', () => {
  it('bản web: mở kho, dựng app rồi đăng ký service worker; không nối plugin của app', async () => {
    const { d, order } = deps(false);
    await bootstrap(d);
    expect(order).toEqual(['packs', 'init', 'mount', 'pwa']);
    expect(d.setupNative).not.toHaveBeenCalled();
  });

  it('bản app: không đăng ký service worker (không có banner "Đã có bản mới"), nối plugin sau khi dựng app', async () => {
    const { d, order } = deps(true);
    await bootstrap(d);
    expect(order).toEqual(['packs', 'init', 'mount', 'native']);
    expect(d.setupPwa).not.toHaveBeenCalled();
  });

  it('gộp gói nội dung lỗi vẫn mở kho và dựng app bằng dữ liệu đóng gói (engagement design §8.7)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { d, order } = deps(false, undefined, async () => {
      throw new Error('gói hỏng');
    });
    await bootstrap(d);
    expect(order).toEqual(['packs', 'init', 'mount', 'pwa']);
    expect(warn).toHaveBeenCalledWith('[packs] Không gộp được gói nội dung.', expect.any(Error));
  });

  it('không mở được kho tiến độ vẫn dựng app; báo khởi động lỗi để giữ cờ quay lui gói', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { d, order } = deps(false, async () => {
      throw new Error('IndexedDB bị chặn');
    });
    await bootstrap(d);
    expect(order).toEqual(['packs', 'init', 'startup-failed', 'mount', 'pwa']);
    expect(warn).toHaveBeenCalledOnce();
  });

  it('bản app: nối plugin lỗi thì báo cảnh báo, không làm hỏng khởi động', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { d } = deps(true);
    d.setupNative = vi.fn(async () => {
      throw new Error('plugin lỗi');
    });
    await expect(bootstrap(d)).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledOnce();
  });
});
