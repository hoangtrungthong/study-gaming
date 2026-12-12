import { describe, expect, it, vi } from 'vitest';
import { SWIPE_MIN, swipeSide, useSwipe } from './swipe';

/** Sự kiện con trỏ giả (jsdom không có PointerEvent). */
function ev(clientX: number, opts: { id?: number; primary?: boolean; button?: number; capture?: () => void } = {}) {
  return {
    clientX,
    pointerId: opts.id ?? 1,
    isPrimary: opts.primary ?? true,
    button: opts.button ?? 0,
    currentTarget: opts.capture ? { setPointerCapture: opts.capture } : null,
  } as unknown as PointerEvent;
}

describe('swipeSide', () => {
  it('đủ xa sang phải là Đúng, sang trái là Sai, ngắn hơn ngưỡng là chưa chọn', () => {
    expect(swipeSide(SWIPE_MIN)).toBe(true);
    expect(swipeSide(-SWIPE_MIN)).toBe(false);
    expect(swipeSide(SWIPE_MIN - 1)).toBeNull();
    expect(swipeSide(-(SWIPE_MIN - 1))).toBeNull();
    expect(swipeSide(0)).toBeNull();
    expect(swipeSide(20, 10)).toBe(true);
  });
});

describe('useSwipe (Pointer Events)', () => {
  it('kéo đủ xa rồi thả thì báo hướng, thẻ đi theo tay rồi về chỗ; bắt con trỏ để kéo ra ngoài thẻ vẫn nhận', () => {
    const onSwipe = vi.fn();
    const s = useSwipe(onSwipe);
    const capture = vi.fn();
    s.down(ev(100, { capture }));
    expect(capture).toHaveBeenCalledWith(1);
    s.move(ev(150));
    expect(s.dx.value).toBe(50);
    s.move(ev(200));
    s.up(ev(200));
    expect(onSwipe).toHaveBeenCalledWith(true);
    expect(s.dx.value).toBe(0);

    s.down(ev(300));
    s.up(ev(300 - SWIPE_MIN));
    expect(onSwipe).toHaveBeenLastCalledWith(false);
  });

  it('kéo ngắn thì không chọn; huỷ (trình duyệt cuộn trang) thì về chỗ, không chọn', () => {
    const onSwipe = vi.fn();
    const s = useSwipe(onSwipe);
    s.down(ev(0));
    s.up(ev(10));
    s.down(ev(0));
    s.move(ev(200));
    s.cancel();
    expect(s.dx.value).toBe(0);
    s.up(ev(200));
    expect(onSwipe).not.toHaveBeenCalled();
  });

  it('bỏ qua ngón thứ hai, nút chuột phụ, con trỏ khác lúc đang vuốt', () => {
    const onSwipe = vi.fn();
    const s = useSwipe(onSwipe);
    s.down(ev(0, { primary: false }));
    s.down(ev(0, { button: 2 }));
    s.move(ev(200));
    expect(s.dx.value).toBe(0);

    s.down(ev(0, { id: 1 }));
    s.down(ev(500, { id: 2 }));
    s.move(ev(900, { id: 2 }));
    expect(s.dx.value).toBe(0);
    s.up(ev(900, { id: 2 }));
    expect(onSwipe).not.toHaveBeenCalled();
    s.up(ev(-100, { id: 1 }));
    expect(onSwipe).toHaveBeenCalledWith(false);
  });
});
