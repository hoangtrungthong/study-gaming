import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { phrases } from '@study/content';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const { default: ParentHoldButton, HOLD_MS, HOLD_TICK_MS } = await import('./ParentHoldButton.vue');

const wrappers: VueWrapper[] = [];
function mountButton(): VueWrapper {
  const w = mount(ParentHoldButton, { attachTo: document.body });
  wrappers.push(w);
  return w;
}
const el = (w: VueWrapper) => w.get('[data-testid="parent-hold"]').element as HTMLButtonElement;
const ring = (w: VueWrapper) => Number(w.get('[data-testid="parent-hold-ring"]').attributes('stroke-dashoffset'));
const said = () => audio.mock!.said.map((run) => run.map((s) => s.text));

/** jsdom không có PointerEvent: dựng sự kiện chuột mang tên pointer và gắn `isPrimary`. */
async function pointer(w: VueWrapper, type: string, opts: { button?: number; primary?: boolean } = {}) {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, button: opts.button ?? 0 });
  Object.defineProperty(e, 'isPrimary', { value: opts.primary ?? true });
  el(w).dispatchEvent(e);
  await w.vm.$nextTick();
}

async function tick(w: VueWrapper, ms: number) {
  vi.advanceTimersByTime(ms);
  await w.vm.$nextTick();
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  audio.mock!.said.length = 0;
});

afterEach(() => {
  wrappers.splice(0).forEach((w) => w.unmount());
  vi.useRealTimers();
});

describe('ParentHoldButton (UI-8)', () => {
  it('giữ đủ 2 giây thì phát held, vòng tiến độ đầy dần, nút nhận focus; thả tay sau đó không nhắc', async () => {
    expect(HOLD_MS).toBe(2000);
    const w = mountButton();
    expect(el(w).textContent).toContain('Dành cho bố mẹ');
    expect(ring(w)).toBe(100);
    await pointer(w, 'pointerdown');
    expect(document.activeElement).toBe(el(w));
    // Bấm lần nữa khi đang giữ không đếm lại từ đầu
    await pointer(w, 'pointerdown');
    await tick(w, HOLD_MS / 2);
    expect(ring(w)).toBe(50);
    expect(el(w).classList).toContain('holding');
    await tick(w, HOLD_MS / 2 - HOLD_TICK_MS);
    expect(w.emitted('held')).toBeUndefined();
    await tick(w, HOLD_TICK_MS);
    expect(w.emitted('held')).toHaveLength(1);
    expect(ring(w)).toBe(100);
    expect(el(w).classList).not.toContain('holding');
    await pointer(w, 'pointerup');
    await tick(w, HOLD_MS * 2);
    expect(w.emitted('held')).toHaveLength(1);
    expect(said()).toEqual([]);
  });

  it('chuột phải hay ngón tay thứ hai không tính là giữ', async () => {
    const w = mountButton();
    await pointer(w, 'pointerdown', { button: 2 });
    await pointer(w, 'pointerdown', { primary: false });
    await tick(w, HOLD_MS * 2);
    expect(w.emitted('held')).toBeUndefined();
    expect(ring(w)).toBe(100);
  });

  it('thả tay hay rời nút trước 2 giây thì Tomo nhắc; hệ điều hành huỷ (cuộn) hay mất focus thì bỏ lặng lẽ', async () => {
    const w = mountButton();
    await pointer(w, 'pointerleave');
    expect(said()).toEqual([]);
    for (const end of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) {
      await pointer(w, 'pointerdown');
      await tick(w, HOLD_MS - HOLD_TICK_MS);
      if (end === 'blur') el(w).blur();
      else await pointer(w, end);
      await tick(w, HOLD_MS);
      expect(w.emitted('held'), end).toBeUndefined();
      expect(ring(w)).toBe(100);
    }
    expect(said()).toEqual([[phrases.parentHold], [phrases.parentHold]]);
  });

  it('bàn phím: giữ Space / Enter đủ 2 giây rồi nhả mới mở (phím lặp không lọt vào cổng); nhả sớm thì nhắc', async () => {
    const w = mountButton();
    const button = w.get('[data-testid="parent-hold"]');
    await button.trigger('keydown', { key: ' ' });
    await tick(w, HOLD_MS / 2);
    await button.trigger('keydown', { key: ' ', repeat: true });
    await button.trigger('keyup', { key: ' ' });
    expect(said()).toEqual([[phrases.parentHold]]);
    await button.trigger('keydown', { key: 'Enter' });
    await tick(w, HOLD_MS * 2);
    // Đủ giờ nhưng phím còn giữ: vòng đầy, chưa mở
    expect(w.emitted('held')).toBeUndefined();
    expect(ring(w)).toBe(0);
    await button.trigger('keyup', { key: 'Enter' });
    expect(w.emitted('held')).toHaveLength(1);
    expect(said()).toHaveLength(1);
  });

  it('trình đọc màn hình (click không kèm con trỏ / phím) mở cổng luôn; click của chuột thì không', async () => {
    const w = mountButton();
    el(w).dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(w.emitted('held')).toBeUndefined();
    el(w).dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    expect(w.emitted('held')).toHaveLength(1);
    // Đang giữ thì click không mở thêm
    await pointer(w, 'pointerdown');
    el(w).dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    expect(w.emitted('held')).toHaveLength(1);
  });

  it('gỡ nút khi đang giữ thì dừng đếm, không phát held', async () => {
    const w = mount(ParentHoldButton);
    await w.get('[data-testid="parent-hold"]').trigger('keydown', { key: ' ' });
    w.unmount();
    vi.advanceTimersByTime(HOLD_MS * 2);
    expect(w.emitted('held')).toBeUndefined();
    // Gỡ khi không giữ cũng không lỗi
    mount(ParentHoldButton).unmount();
  });
});
