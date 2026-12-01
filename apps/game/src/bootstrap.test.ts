import { afterEach, describe, expect, it, vi } from 'vitest';
import { bootstrap, type BootDeps } from './bootstrap';

function deps(native: boolean, init: () => Promise<void> = async () => {}) {
  const order: string[] = [];
  const d: BootDeps = {
    native,
    initProgress: async () => {
      order.push('init');
      await init();
    },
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
    expect(order).toEqual(['init', 'mount', 'pwa']);
    expect(d.setupNative).not.toHaveBeenCalled();
  });

  it('bản app: không đăng ký service worker (không có banner "Đã có bản mới"), nối plugin sau khi dựng app', async () => {
    const { d, order } = deps(true);
    await bootstrap(d);
    expect(order).toEqual(['init', 'mount', 'native']);
    expect(d.setupPwa).not.toHaveBeenCalled();
  });

  it('không mở được kho tiến độ vẫn dựng app', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { d, order } = deps(false, async () => {
      throw new Error('IndexedDB bị chặn');
    });
    await bootstrap(d);
    expect(order).toEqual(['init', 'mount', 'pwa']);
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
