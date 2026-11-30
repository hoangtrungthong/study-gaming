import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { phrases } from '@study/content';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const { default: ParentGate } = await import('./ParentGate.vue');

/** Rng trả lần lượt các số cho trước (lặp lại số cuối). */
const queue =
  (...values: number[]) =>
  () =>
    values.length > 1 ? values.shift()! : values[0]!;

beforeEach(() => {
  audio.mock!.said.length = 0;
  audio.mock!.speaker.stop.mockClear();
});

afterEach(() => {
  document.body.innerHTML = '';
});

describe('ParentGate', () => {
  it('đọc "Nhờ bố mẹ giúp nhé", hiện phép cộng hai số hai chữ số, focus vào ô trả lời', () => {
    const w = mount(ParentGate, { props: { rng: queue(0.1, 0, 0.99) }, attachTo: document.body });
    expect(audio.mock!.said[0]).toEqual([{ lang: 'vi', text: phrases.gateAsk }]);
    expect(w.get('[data-testid="gate-question"]').text()).toBe('11 + 49 = ?');
    expect(document.activeElement).toBe(w.get('[data-testid="gate-answer"]').element);
    expect(w.get('[role="dialog"]').attributes('aria-modal')).toBe('true');
    w.unmount();
  });

  it('ask=false: không đọc "Nhờ bố mẹ giúp nhé" để lời Tomo đang đọc không bị cắt', () => {
    const w = mount(ParentGate, { props: { ask: false }, attachTo: document.body });
    expect(audio.mock!.said).toEqual([]);
    expect(w.find('[data-testid="gate-question"]').exists()).toBe(true);
    w.unmount();
  });

  it('trả lời sai thì Tomo nhắc, đổi phép tính khác (phép nhân), xoá ô; trả lời đúng thì cho qua', async () => {
    const w = mount(ParentGate, { props: { rng: queue(0.1, 0, 0, 0.9, 0.99, 0) }, attachTo: document.body });
    expect(w.get('[data-testid="gate-question"]').text()).toBe('11 + 11 = ?');
    await w.get('[data-testid="gate-answer"]').setValue('21');
    await w.get('form').trigger('submit');
    expect(w.emitted('pass')).toBeUndefined();
    expect(w.get('[data-testid="gate-wrong"]').text()).toBe(phrases.gateWrong);
    expect(audio.mock!.said.at(-1)).toEqual([{ lang: 'vi', text: phrases.gateWrong }]);
    expect(w.get('[data-testid="gate-question"]').text()).toBe('19 × 3 = ?');
    expect((w.get('[data-testid="gate-answer"]').element as HTMLInputElement).value).toBe('');

    await w.get('[data-testid="gate-answer"]').setValue(' 57 ');
    await w.get('form').trigger('submit');
    expect(w.emitted('pass')).toHaveLength(1);
    w.unmount();
  });

  it('nút Thôi và phím Esc đều huỷ', async () => {
    const w = mount(ParentGate, { props: { rng: queue(0.2) } });
    await w.get('[data-testid="gate-cancel"]').trigger('click');
    await w.get('[data-testid="parent-gate"]').trigger('keydown', { key: 'Escape' });
    expect(w.emitted('cancel')).toHaveLength(2);
  });

  it('đóng cổng thì dừng đọc và trả focus về nút đã mở cổng', () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const w = mount(ParentGate, { attachTo: document.body });
    expect(document.activeElement).not.toBe(opener);
    w.unmount();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
    expect(document.activeElement).toBe(opener);
  });

  it('focus đã ở ngoài cổng thì không kéo focus về', () => {
    const opener = document.createElement('button');
    const other = document.createElement('button');
    document.body.append(opener, other);
    opener.focus();
    const w = mount(ParentGate, { attachTo: document.body });
    other.focus();
    w.unmount();
    expect(document.activeElement).toBe(other);
  });

  it('mặc định dùng Math.random: phép tính có hai số và đáp án đúng thì qua', async () => {
    const w = mount(ParentGate);
    const text = w.get('[data-testid="gate-question"]').text();
    const [, a, op, b] = /^(\d+) ([+×]) (\d+) = \?$/.exec(text)!;
    expect(Number(a)).toBeGreaterThanOrEqual(11);
    const answer = op === '+' ? Number(a) + Number(b) : Number(a) * Number(b);
    await w.get('[data-testid="gate-answer"]').setValue(String(answer));
    await w.get('form').trigger('submit');
    expect(w.emitted('pass')).toHaveLength(1);
  });
});
