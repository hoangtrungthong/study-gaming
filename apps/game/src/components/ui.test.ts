import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});
vi.mock('../audio/sfx', () => ({ playSfx: vi.fn() }));

const { default: UiButton } = await import('./UiButton.vue');
const { default: UiCard } = await import('./UiCard.vue');
const { default: AnswerTile } = await import('./AnswerTile.vue');
const { default: TomoBubble } = await import('./TomoBubble.vue');
const { default: ResultPanel } = await import('./ResultPanel.vue');
const { default: GameHud } = await import('./GameHud.vue');

/**
 * Thẻ gốc của component con nhận cả thuộc tính scoped của cha, nên selector trơn của cha (vd. `.right`) cũng trúng nó nếu
 * thẻ gốc con có lớp trùng tên. jsdom không tính CSS scoped nên kiểm trên mã nguồn: tách style scoped của file `.vue`
 * (đường dẫn tính từ `src/`) thành từng phần ghép (compound) của selector, vd. `.answer-tile.right`.
 */
function scopedCompounds(file: string): string[] {
  const source = readFileSync(`${import.meta.dirname}/../${file}`, 'utf8');
  const css = source.slice(source.indexOf('<style scoped>') + '<style scoped>'.length, source.lastIndexOf('</style>'));
  return cssCompounds(css);
}

function cssCompounds(css: string): string[] {
  let text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  // Thân rule trong cùng thành dấu ngắt; còn lại là đầu at-rule (`@media … {`) và `}` đóng, cũng thành dấu ngắt.
  text = text
    .replace(/\{[^{}]*\}/g, '\n;\n')
    .replace(/@[^{;]*\{/g, '\n;\n')
    .replace(/\}/g, '\n;\n');
  return text
    .split(';')
    .flatMap((rule) => rule.split(','))
    .flatMap((sel) => sel.trim().split(/[\s>+~]+/))
    .filter(Boolean);
}

/** Phần ghép có lớp trùng lớp thẻ gốc con mà không kèm `guard` (lớp mà thẻ gốc con không bao giờ có). */
function leaks(compounds: string[], childRootClasses: Set<string>, guard?: string): string[] {
  return compounds.filter((compound) => {
    const classes = (compound.match(/\.[\w-]+/g) ?? []).map((c) => c.slice(1));
    return classes.some((c) => childRootClasses.has(c)) && !(guard && classes.includes(guard));
  });
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('UiButton', () => {
  it('mặc định là nút phụ type="button"; thuộc tính và sự kiện đi xuống thẻ button', async () => {
    const onClick = vi.fn();
    const w = mount(UiButton, { attrs: { 'data-testid': 'b', onClick }, slots: { default: 'Chơi' } });
    const btn = w.get('button');
    expect(btn.attributes('type')).toBe('button');
    expect(btn.attributes('data-testid')).toBe('b');
    expect(btn.classes()).toEqual(expect.arrayContaining(['ui-button', 'secondary']));
    expect(btn.classes()).not.toContain('big');
    expect(btn.text()).toBe('Chơi');
    await btn.trigger('click');
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('ba loại nút, cỡ to và type submit', () => {
    expect(mount(UiButton, { props: { variant: 'primary', big: true } }).classes()).toEqual(
      expect.arrayContaining(['primary', 'big']),
    );
    expect(mount(UiButton, { props: { variant: 'ghost' } }).classes()).toContain('ghost');
    expect(mount(UiButton, { props: { type: 'submit' } }).attributes('type')).toBe('submit');
  });

  it('nút tắt không phát click', async () => {
    const onClick = vi.fn();
    const w = mount(UiButton, { attrs: { disabled: true, onClick } });
    await w.trigger('click');
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('UiCard', () => {
  it('mặc định là section; raised thêm mép nổi; tag đổi thẻ gốc và nhận sự kiện', async () => {
    const plain = mount(UiCard, { slots: { default: '<p>nội dung</p>' }, attrs: { 'data-testid': 'c' } });
    expect(plain.element.tagName).toBe('SECTION');
    expect(plain.classes()).toContain('ui-card');
    expect(plain.classes()).not.toContain('raised');
    expect(plain.attributes('data-testid')).toBe('c');
    expect(plain.text()).toBe('nội dung');
    expect(mount(UiCard, { props: { raised: true } }).classes()).toContain('raised');
    const onSubmit = vi.fn((e: Event) => e.preventDefault());
    const form = mount(UiCard, { props: { tag: 'form' }, attrs: { onSubmit } });
    expect(form.element.tagName).toBe('FORM');
    await form.trigger('submit');
    expect(onSubmit).toHaveBeenCalledOnce();
  });
});

describe('AnswerTile', () => {
  it('ô bình thường: nút type="button", không dấu, không hiệu ứng', async () => {
    const onClick = vi.fn();
    const w = mount(AnswerTile, { slots: { default: '<span class="x">mèo</span>' }, attrs: { onClick } });
    expect(w.element.tagName).toBe('BUTTON');
    expect(w.attributes('type')).toBe('button');
    expect(w.find('.x').text()).toBe('mèo');
    expect(w.find('[data-feedback]').exists()).toBe(false);
    expect(w.classes()).toEqual(['answer-tile']);
    await w.trigger('click');
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('vừa chọn đúng thì nảy và hiện ✓; vừa chọn sai thì lắc và hiện ✗', () => {
    const right = mount(AnswerTile, { props: { feedback: 'right' } });
    expect(right.classes()).toContain('fb-bounce');
    expect(right.get('[data-feedback="right"]').text()).toBe('✓');
    const wrong = mount(AnswerTile, { props: { feedback: 'wrong', state: 'out' } });
    expect(wrong.classes()).toEqual(expect.arrayContaining(['fb-shake', 'out']));
    expect(wrong.get('[data-feedback="wrong"]').text()).toBe('✗');
  });

  it('đáp án đúng đã giải giữ ✓ không nảy; ô đã ghép, đang chọn, Đèn Pin không có dấu', () => {
    const solved = mount(AnswerTile, { props: { state: 'right' } });
    expect(solved.classes()).toContain('right');
    expect(solved.classes()).not.toContain('fb-bounce');
    expect(solved.find('[data-feedback="right"]').exists()).toBe(true);
    for (const state of ['done', 'selected', 'hint'] as const) {
      const w = mount(AnswerTile, { props: { state } });
      expect(w.classes(), state).toContain(state);
      expect(w.find('[data-feedback]').exists(), state).toBe(false);
    }
  });

  it('style trạng thái của ô không trúng lớp phủ ✓ / ✗ (FeedbackMark) nằm trong ô', () => {
    // Lớp phủ nằm trên nội dung ô (z-index 1): nếu `.right` trơn trúng nó thì nền xanh che mất chữ / hình trong ô.
    const roots = (['right', 'wrong'] as const).map((feedback) =>
      mount(AnswerTile, { props: { feedback } }).get('[data-feedback]'),
    );
    const markClasses = new Set(roots.flatMap((r) => r.classes()));
    expect(markClasses).toEqual(new Set(['fb', 'right', 'wrong']));
    expect(markClasses.has('answer-tile')).toBe(false);
    const compounds = scopedCompounds('components/AnswerTile.vue');
    expect(compounds).toContain('.answer-tile.right');
    expect(leaks(compounds, markClasses, 'answer-tile')).toEqual([]);
  });
});

describe('Style scoped không lan xuống thẻ gốc component con', () => {
  it('Mưa Chữ: style ô điểm không trúng thanh trên (GameHud)', () => {
    const rootClasses = new Set(
      mount(GameHud, { props: { title: 'Mưa Chữ' } })
        .get('[data-testid="game-hud"]')
        .classes(),
    );
    expect(rootClasses.has('hud')).toBe(true);
    expect(leaks(scopedCompounds('games/rain/RainView.vue'), rootClasses)).toEqual([]);
  });

  it('bộ đọc selector thấy cả selector nằm trong @media và bắt được chỗ lan', () => {
    const css =
      '.a .right, .x:hover { color: red } @media (min-width: 1px) { .tile.right { color: red } .right { x: y } }';
    const compounds = cssCompounds(css);
    expect(compounds).toEqual(['.a', '.right', '.x:hover', '.tile.right', '.right']);
    expect(leaks(compounds, new Set(['right']), 'tile')).toEqual(['.right', '.right']);
  });
});

describe('TomoBubble', () => {
  it('Tomo (chỉ là hình) cạnh lời trong bong bóng; thuộc tính đi xuống thẻ gốc', () => {
    const w = mount(TomoBubble, { props: { text: 'Chào bạn' }, attrs: { role: 'status', 'data-testid': 't' } });
    expect(w.element.tagName).toBe('P');
    expect(w.attributes('role')).toBe('status');
    expect(w.get('.face').attributes('aria-hidden')).toBe('true');
    expect(w.get('.say').text()).toBe('Chào bạn');
  });

  it('lời có nút bên trong dùng slot và thẻ div', () => {
    const w = mount(TomoBubble, { props: { tag: 'div' }, slots: { default: 'Lưu tiến độ <button>Mở</button>' } });
    expect(w.element.tagName).toBe('DIV');
    expect(w.get('.say button').text()).toBe('Mở');
    expect(w.get('.say').text()).toContain('Lưu tiến độ');
  });
});

describe('ResultPanel là lớp phủ', () => {
  it('phủ lên màn trò như một hộp thoại có nhãn', () => {
    const w = mount(ResultPanel, { props: { stars: 2, message: 'Giỏi' } });
    expect(w.find('[data-testid="result-overlay"]').exists()).toBe(true);
    const dialog = w.get('[data-testid="result"]');
    expect(dialog.attributes('role')).toBe('dialog');
    expect(dialog.attributes('aria-modal')).toBe('true');
    expect(dialog.attributes('aria-label')).toBe('Kết quả');
  });

  it('giữ Tab / Shift+Tab trong lớp phủ: từ nút cuối về nút đầu và ngược lại', async () => {
    const w = mount(ResultPanel, { props: { stars: 2, message: 'Giỏi' }, attachTo: document.body });
    const dialog = w.get('[data-testid="result"]');
    const buttons = w.findAll('button');
    const first = buttons[0]!.element as HTMLElement;
    const last = buttons.at(-1)!.element as HTMLElement;
    // Focus ở khung (mới hiện) + Shift+Tab: về nút cuối
    expect(document.activeElement).toBe(dialog.element);
    await dialog.trigger('keydown', { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
    // Nút cuối + Tab: về nút đầu
    await dialog.trigger('keydown', { key: 'Tab' });
    expect(document.activeElement).toBe(first);
    // Nút đầu + Shift+Tab: về nút cuối
    await dialog.trigger('keydown', { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
    // Ở giữa thì để trình duyệt tự đi
    first.focus();
    await dialog.trigger('keydown', { key: 'Tab' });
    expect(document.activeElement).toBe(first);
    // Chạm vùng tối rồi Tab (focus đã rơi ra ngoài): vẫn về trong lớp phủ
    const overlay = w.get('[data-testid="result-overlay"]');
    first.blur();
    await overlay.trigger('keydown', { key: 'Tab' });
    expect(document.activeElement).toBe(first);
    first.blur();
    await overlay.trigger('keydown', { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
    w.unmount();
  });

  it('chạm vùng tối không làm mất focus; chạm trong khung thì bình thường', () => {
    const w = mount(ResultPanel, { props: { stars: 2, message: 'Giỏi' } });
    const onOverlay = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    w.get('[data-testid="result-overlay"]').element.dispatchEvent(onOverlay);
    expect(onOverlay.defaultPrevented).toBe(true);
    const inPanel = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    w.get('.msg').element.dispatchEvent(inPanel);
    expect(inPanel.defaultPrevented).toBe(false);
  });

  it('không có gì để focus thì Tab giữ focus ở khung', async () => {
    const w = mount(ResultPanel, {
      props: { stars: 2, message: 'Giỏi' },
      attachTo: document.body,
      global: { stubs: { UiButton: { template: '<span><slot /></span>' } } },
    });
    const dialog = w.get('[data-testid="result"]');
    (document.activeElement as HTMLElement).blur();
    await dialog.trigger('keydown', { key: 'Tab' });
    expect(document.activeElement).toBe(dialog.element);
    w.unmount();
  });
});
