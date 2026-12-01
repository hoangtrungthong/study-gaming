import { describe, expect, it, vi } from 'vitest';
import { hideSplashAfterPaint } from './splash';

describe('hideSplashAfterPaint', () => {
  it('ẩn splash đúng một lần, sau hai khung hình', async () => {
    const frames: (() => void)[] = [];
    const splash = { hide: vi.fn(async () => {}) };
    const done = hideSplashAfterPaint(splash, (cb) => frames.push(cb));
    expect(splash.hide).not.toHaveBeenCalled();
    frames.shift()!();
    await Promise.resolve();
    expect(splash.hide).not.toHaveBeenCalled();
    frames.shift()!();
    await done;
    expect(splash.hide).toHaveBeenCalledOnce();
  });

  it('mặc định chờ requestAnimationFrame; ẩn lỗi thì không ném lỗi', async () => {
    const splash = { hide: vi.fn().mockRejectedValue(new Error('không có splash')) };
    await expect(hideSplashAfterPaint(splash)).resolves.toBeUndefined();
    expect(splash.hide).toHaveBeenCalledOnce();
  });
});
