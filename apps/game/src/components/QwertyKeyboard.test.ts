import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import QwertyKeyboard from './QwertyKeyboard.vue';
import { BACKSPACE, keyFromCode, keyFromEvent } from './qwerty';
import { MOTION } from '../theme/tokens';

let wrapper: VueWrapper | undefined;

function render(props: InstanceType<typeof QwertyKeyboard>['$props'] = {}) {
  wrapper = mount(QwertyKeyboard, { props, attachTo: document.body });
  return wrapper;
}

/** Nhấn một phím thật trên `window` (hoặc trên `target`). */
function keydown(code: string, init: KeyboardEventInit = {}, target: EventTarget = window) {
  const event = new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  document.body.innerHTML = '';
  vi.useRealTimers();
});

describe('keyFromCode / keyFromEvent', () => {
  it('đọc vị trí phím: KeyA…KeyZ ra chữ thường, Backspace ra phím xoá, phím khác bỏ', () => {
    expect(keyFromCode('KeyA')).toBe('a');
    expect(keyFromCode('KeyZ')).toBe('z');
    expect(keyFromCode('Backspace')).toBe(BACKSPACE);
    for (const code of ['Digit1', 'Space', 'Enter', 'ShiftLeft', 'Key', 'KeyAB', 'keya', '']) {
      expect(keyFromCode(code), code).toBeNull();
    }
  });

  it('bỏ phím có Ctrl / Alt / Meta và phím lặp khi giữ', () => {
    const ev = (init: KeyboardEventInit) => new KeyboardEvent('keydown', { code: 'KeyF', ...init });
    expect(keyFromEvent(ev({}))).toBe('f');
    // Bộ gõ Telex đang bật: `key` là chữ khác nhưng vị trí phím vẫn là F
    expect(keyFromEvent(ev({ key: 'ê' }))).toBe('f');
    for (const init of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }, { repeat: true }]) {
      expect(keyFromEvent(ev(init)), JSON.stringify(init)).toBeNull();
    }
  });

  it('nhường phím khi đang gõ vào ô nhập thật; ô chỉ đọc (Mưa Chữ của Mầm) thì vẫn nhận', () => {
    const input = document.createElement('input');
    const readonly = document.createElement('input');
    readonly.readOnly = true;
    const area = document.createElement('textarea');
    const editable = document.createElement('div');
    editable.contentEditable = 'true';
    Object.defineProperty(editable, 'isContentEditable', { value: true });
    const plain = document.createElement('div');
    document.body.append(input, readonly, area, editable, plain);
    const at = (target: EventTarget) => {
      let got: string | null | undefined;
      target.addEventListener('keydown', (e) => (got = keyFromEvent(e as KeyboardEvent)), { once: true });
      keydown('KeyJ', {}, target);
      return got;
    };
    expect(at(input)).toBeNull();
    expect(at(area)).toBeNull();
    expect(at(editable)).toBeNull();
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    const select = document.createElement('select');
    const readonlyArea = document.createElement('textarea');
    readonlyArea.readOnly = true;
    document.body.append(checkbox, select, readonlyArea);
    expect(at(select)).toBeNull();
    expect(at(checkbox)).toBe('j');
    expect(at(readonlyArea)).toBe('j');
    expect(at(readonly)).toBe('j');
    expect(at(plain)).toBe('j');
    expect(at(window)).toBe('j');
  });
});

describe('QwertyKeyboard', () => {
  it('ba hàng Q…P / A…L / Z…M, chữ hoa trên phím, nhãn tiếng Việt cho nhóm; gờ dưới F và J', () => {
    const w = render();
    const group = w.get('[data-testid="qwerty-keyboard"]');
    expect(group.attributes('role')).toBe('group');
    expect(group.attributes('aria-label')).toBe('Bàn phím QWERTY');
    const rows = w.findAll('.row').map((r) =>
      r
        .findAll('button')
        .map((b) => b.text())
        .join(''),
    );
    expect(rows).toEqual(['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM']);
    expect(w.get('[data-testid="qkey-f"]').attributes('aria-label')).toBe('F');
    expect(w.findAll('.bump').map((b) => b.text())).toEqual(['F', 'J']);
    expect(w.find('[data-testid="qkey-back"]').exists()).toBe(false);
    expect(w.find('[data-testid="qwerty-hands"]').exists()).toBe(false);
    expect(w.findAll('[aria-current]')).toHaveLength(0);
  });

  it('chạm phím trên màn phát press với chữ thường và cho phím nảy một nhịp', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const w = render();
    await w.get('[data-testid="qkey-g"]').trigger('click');
    expect(w.emitted('press')).toEqual([['g']]);
    expect(w.get('[data-testid="qkey-g"]').classes()).toContain('pressed');
    await w.get('[data-testid="qkey-h"]').trigger('click');
    expect(w.get('[data-testid="qkey-g"]').classes()).not.toContain('pressed');
    vi.advanceTimersByTime(MOTION.appear);
    await w.vm.$nextTick();
    expect(w.findAll('.pressed')).toHaveLength(0);
  });

  it('phím thật theo event.code phát press và chặn hành vi mặc định; bỏ Ctrl / Alt / lặp', async () => {
    const w = render();
    const ev = keydown('KeyF', { key: 'ê' });
    expect(ev.defaultPrevented).toBe(true);
    keydown('KeyJ', { ctrlKey: true });
    keydown('KeyJ', { altKey: true });
    keydown('KeyJ', { repeat: true });
    expect(keydown('Digit1').defaultPrevented).toBe(false);
    keydown('KeyJ');
    expect(w.emitted('press')).toEqual([['f'], ['j']]);
    await w.vm.$nextTick();
    expect(w.get('[data-testid="qkey-j"]').classes()).toContain('pressed');
  });

  it('phím sáng có aria-current; phím chưa học hiện nhưng không bấm được, cả bằng phím thật', async () => {
    const w = render({ highlight: 'k', disabled: ['q', 'w'] });
    const k = w.get('[data-testid="qkey-k"]');
    expect(k.attributes('aria-current')).toBe('true');
    expect(k.classes()).toContain('lit');
    const q = w.get('[data-testid="qkey-q"]');
    expect(q.attributes('disabled')).toBeDefined();
    await q.trigger('click');
    expect(keydown('KeyQ').defaultPrevented).toBe(false);
    expect(w.emitted('press')).toBeUndefined();
    await w.setProps({ highlight: null });
    expect(w.findAll('[aria-current]')).toHaveLength(0);
  });

  it('⌫ chỉ khi bật: chạm hoặc phím Backspace thật phát backspace', async () => {
    const off = render();
    expect(keydown('Backspace').defaultPrevented).toBe(false);
    expect(off.emitted('backspace')).toBeUndefined();
    off.unmount();
    const w = render({ backspace: true });
    const back = w.get('[data-testid="qkey-back"]');
    expect(back.attributes('aria-label')).toBe('Xoá chữ cuối');
    expect(w.findAll('.row')[2]!.find('[data-testid="qkey-back"]').exists()).toBe(true);
    await back.trigger('click');
    expect(keydown('Backspace').defaultPrevented).toBe(true);
    expect(w.emitted('backspace')).toHaveLength(2);
    expect(w.emitted('press')).toBeUndefined();
    await w.vm.$nextTick();
    expect(back.classes()).toContain('pressed');
  });

  it('dạy ngón: phím tô màu ngón, nhãn có tên ngón, hai bàn tay với ngón của phím sáng nổi lên', async () => {
    const w = render({ fingers: true, highlight: 'f' });
    expect(w.get('[data-testid="qkey-f"]').classes()).toContain('finger-L2');
    expect(w.get('[data-testid="qkey-p"]').classes()).toContain('finger-R5');
    expect(w.get('[data-testid="qkey-f"]').attributes('aria-label')).toBe('F, ngón trỏ trái');
    const hands = w.get('[data-testid="qwerty-hands"]');
    expect(hands.attributes('aria-hidden')).toBe('true');
    expect(hands.findAll('.digit')).toHaveLength(10);
    expect(hands.findAll('.thumb')).toHaveLength(2);
    expect(w.findAll('.digit.active').map((d) => d.attributes('data-testid'))).toEqual(['finger-L2']);
    await w.setProps({ highlight: 'o' });
    expect(w.findAll('.digit.active').map((d) => d.attributes('data-testid'))).toEqual(['finger-R4']);
    await w.setProps({ highlight: null });
    expect(w.findAll('.digit.active')).toHaveLength(0);
  });

  it('phím là nút thật nên bàn phím Tab tới được', () => {
    const w = render();
    const g = w.get('[data-testid="qkey-g"]').element as HTMLButtonElement;
    expect(g.tagName).toBe('BUTTON');
    expect(g.type).toBe('button');
    g.focus();
    expect(document.activeElement).toBe(g);
  });

  it('màn bị lớp khoá phủ (inert) thì bỏ phím thật', () => {
    const host = document.createElement('div');
    document.body.append(host);
    wrapper = mount(QwertyKeyboard, { attachTo: host });
    host.setAttribute('inert', '');
    expect(keydown('KeyF').defaultPrevented).toBe(false);
    expect(wrapper.emitted('press')).toBeUndefined();
    host.removeAttribute('inert');
    keydown('KeyF');
    expect(wrapper.emitted('press')).toEqual([['f']]);
  });

  it('bấm chuột không lấy focus của phím, nên Space / Enter sau đó không bấm lại phím cũ', () => {
    const w = render({ backspace: true });
    for (const id of ['qkey-s', 'qkey-back']) {
      const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
      w.get(`[data-testid="${id}"]`).element.dispatchEvent(down);
      expect(down.defaultPrevented, id).toBe(true);
    }
  });

  it('gỡ thành phần thì thôi nghe phím thật', () => {
    const w = render();
    w.unmount();
    wrapper = undefined;
    expect(keydown('KeyF').defaultPrevented).toBe(false);
    expect(w.emitted('press')).toBeUndefined();
  });
});
