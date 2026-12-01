import { afterEach, describe, expect, it, vi } from 'vitest';
import { onAppVisibility, setBackHandler } from '../lifecycle';
import { setupNative, type AppPluginLike } from './index';

function fakeApp() {
  const listeners = new Map<string, () => void>();
  const app = {
    addListener: vi.fn(async (event: string, listener: () => void) => {
      listeners.set(event, listener);
      return { remove: async () => {} };
    }),
    exitApp: vi.fn(async () => {}),
  };
  return { app: app as AppPluginLike & typeof app, fire: (event: string) => listeners.get(event)!() };
}

const cleanups: (() => void)[] = [];
afterEach(() => cleanups.splice(0).forEach((fn) => fn()));

describe('setupNative', () => {
  it('vào nền / ra nền báo ẩn / hiện cho game; ẩn splash sau khi gắn xong', async () => {
    const { app, fire } = fakeApp();
    const splash = { hide: vi.fn(async () => {}) };
    await setupNative({ app, splash });
    const seen = vi.fn();
    cleanups.push(onAppVisibility(seen));
    fire('pause');
    fire('resume');
    expect(seen.mock.calls).toEqual([[false], [true]]);
    expect(splash.hide).toHaveBeenCalledOnce();
  });

  it('nút Back: game xử lý thì ở lại, không thì thoát app', async () => {
    const { app, fire } = fakeApp();
    await setupNative({ app, splash: { hide: async () => {} } });
    let handled = true;
    cleanups.push(setBackHandler(() => handled));
    fire('backButton');
    expect(app.exitApp).not.toHaveBeenCalled();
    handled = false;
    fire('backButton');
    expect(app.exitApp).toHaveBeenCalledOnce();
  });

  it('nối plugin lỗi vẫn ẩn splash (không kẹt ở splash)', async () => {
    const { app } = fakeApp();
    app.addListener.mockRejectedValueOnce(new Error('không có plugin'));
    const splash = { hide: vi.fn(async () => {}) };
    await expect(setupNative({ app, splash })).rejects.toThrow('không có plugin');
    expect(splash.hide).toHaveBeenCalledOnce();
  });
});
