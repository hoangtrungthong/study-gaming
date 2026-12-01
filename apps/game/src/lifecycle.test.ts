import { describe, expect, it, vi } from 'vitest';
import { handleBack, notifyVisibility, onAppVisibility, setBackHandler, watchDocumentVisibility } from './lifecycle';

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('lifecycle', () => {
  it('báo ẩn / hiện cho mọi người nghe tới khi bỏ nghe', () => {
    const a = vi.fn();
    const stop = onAppVisibility(a);
    notifyVisibility(false);
    stop();
    notifyVisibility(true);
    expect(a.mock.calls).toEqual([[false]]);
  });

  it('visibilitychange của trang được chuyển thành sự kiện ẩn / hiện', () => {
    const seen = vi.fn();
    const stopListen = onAppVisibility(seen);
    const stopWatch = watchDocumentVisibility();
    setVisibility('hidden');
    setVisibility('visible');
    stopWatch();
    setVisibility('hidden');
    stopListen();
    setVisibility('visible');
    expect(seen.mock.calls).toEqual([[false], [true]]);
  });

  it('nút Back: chưa có màn nào gắn thì thoát; có thì theo kết quả của màn; gỡ đúng hàm của mình', () => {
    expect(handleBack()).toBe(false);
    const first = vi.fn(() => true);
    const removeFirst = setBackHandler(first);
    expect(handleBack()).toBe(true);
    const second = vi.fn(() => false);
    const removeSecond = setBackHandler(second);
    removeFirst();
    expect(handleBack()).toBe(false);
    expect(second).toHaveBeenCalledOnce();
    removeSecond();
    expect(handleBack()).toBe(false);
    expect(first).toHaveBeenCalledOnce();
  });
});
