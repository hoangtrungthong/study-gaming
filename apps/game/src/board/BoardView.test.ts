import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { phrases } from '@study/content';
import type { BoardMove } from './geometry';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const { default: BoardView } = await import('./BoardView.vue');

const CHESS_START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const XIANGQI_START = 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1';
/** Tốt Trắng ở e7 sắp phong cấp; Đen có Xe ở d8 để thử ăn + phong. */
const PROMO = '3rk3/4P3/8/8/8/8/8/4K3 w - - 0 1';

const OPENING: BoardMove[] = [
  { from: 'e2', to: 'e4' },
  { from: 'e2', to: 'e3' },
  { from: 'g1', to: 'f3' },
  { from: 'd2', to: 'd4' },
];
const PROMO_MOVES: BoardMove[] = (['q', 'r', 'b', 'n'] as const).flatMap((p) => [
  { from: 'e7', to: 'd8', promotion: p },
]);

type Props = InstanceType<typeof BoardView>['$props'];
const wrappers: VueWrapper[] = [];

function mountBoard(props: Partial<Props> = {}) {
  const w = mount(BoardView, {
    props: { variant: 'chess', fen: CHESS_START, moves: OPENING, ...props } as Props,
    attachTo: document.body,
  });
  wrappers.push(w);
  return w;
}

const sq = (w: VueWrapper, s: string) => w.get(`[data-testid="board-sq-${s}"]`);
const label = (w: VueWrapper, s: string) => sq(w, s).attributes('aria-label');
const said = () => audio.mock!.said;

const pointer = (type: string, x: number, y: number) =>
  Object.assign(new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true }), { pointerId: 1 });

/** Chạm (bấm rồi nhả tại chỗ), như ngón tay. */
async function tap(w: VueWrapper, s: string) {
  sq(w, s).element.dispatchEvent(pointer('pointerdown', 0, 0));
  window.dispatchEvent(pointer('pointerup', 0, 0));
  await flushPromises();
}

async function key(w: VueWrapper, k: string) {
  await w.get('[role="grid"]').trigger('keydown', { key: k });
  await flushPromises();
}

beforeEach(() => {
  said().length = 0;
  audio.mock!.speaker.say.mockClear();
  audio.mock!.speaker.stop.mockClear();
});
afterEach(() => {
  while (wrappers.length) wrappers.pop()!.unmount();
  delete (document as { elementFromPoint?: unknown }).elementFromPoint;
});

describe('BoardView — vẽ', () => {
  it('cờ vua: lưới 8 × 8 ô, đủ quân theo FEN, a8 ở góc trên trái khi Trắng ở dưới', () => {
    const w = mountBoard();
    const grid = w.get('[role="grid"]');
    expect(grid.attributes('aria-label')).toBe('Bàn cờ vua');
    expect(w.findAll('[role="row"]')).toHaveLength(8);
    const cells = w.findAll('[role="gridcell"]');
    expect(cells).toHaveLength(64);
    expect(cells[0]!.attributes('data-square')).toBe('a8');
    expect(cells[63]!.attributes('data-square')).toBe('h1');
    expect(w.findAll('[data-testid^="board-piece-"]')).toHaveLength(32);
    expect(w.get('[data-testid="board-piece-d1"]').text()).toBe('♛︎');
    expect(w.get('[data-testid="board-piece-d1"]').classes()).toContain('white');
    expect(w.get('[data-testid="board-piece-d8"]').classes()).toContain('black');
    expect(sq(w, 'a1').classes()).toContain('dark');
    expect(sq(w, 'h1').classes()).toContain('light');
    expect(label(w, 'e1')).toBe('e1, Vua trắng');
    expect(label(w, 'e4')).toBe('e4, trống');
    expect(w.find('[data-testid="board-lines"]').exists()).toBe(false);
  });

  it('lật bàn: Đen ở dưới thì h1 ở góc trên trái (CH-Q36)', () => {
    const w = mountBoard({ orientation: 'b' });
    const cells = w.findAll('[role="gridcell"]');
    expect(cells[0]!.attributes('data-square')).toBe('h1');
    expect(cells[63]!.attributes('data-square')).toBe('a8');
  });

  it('cờ tướng: 9 × 10 giao điểm có đường kẻ, sông 楚河 漢界, Đỏ viền một vòng, Đen viền hai vòng', () => {
    const w = mountBoard({ variant: 'xiangqi', fen: XIANGQI_START, moves: [] });
    expect(w.get('[role="grid"]').attributes('aria-label')).toBe('Bàn cờ tướng');
    expect(w.findAll('[role="gridcell"]')).toHaveLength(90);
    expect(w.findAll('[role="gridcell"]')[0]!.attributes('data-square')).toBe('a9');
    const lines = w.get('[data-testid="board-lines"]');
    // 10 đường ngang, 2 đường dọc mép + 7 × 2 nửa đường dọc (đứt ở sông), 4 đường chéo cung
    expect(lines.findAll('line')).toHaveLength(10 + 2 + 14 + 4);
    expect(lines.findAll('text').map((t) => t.text())).toEqual(['楚河', '漢界']);
    const red = w.get('[data-testid="board-piece-e0"]');
    expect(red.text()).toBe('帥');
    expect(red.findAll('circle')).toHaveLength(1);
    const black = w.get('[data-testid="board-piece-b7"]');
    expect(black.text()).toBe('砲');
    expect(black.findAll('circle')).toHaveLength(2);
    expect(label(w, 'b2')).toBe('hàng 3 cột 2, Pháo đỏ');
    expect(sq(w, 'e4').classes()).toContain('point');
  });

  it('bàn nhỏ: size × size ô lớn (ô ≥ 80 px khi đủ chỗ)', () => {
    const w = mountBoard({ fen: '4/1R2/4/4', size: 4, moves: [] });
    expect(w.get('[role="grid"]').attributes('aria-label')).toBe('Bàn cờ nhỏ 4 × 4');
    expect(w.findAll('[role="gridcell"]')).toHaveLength(16);
    expect(w.get('[data-testid="board"]').attributes('style')).toContain('--cell: 100px');
    expect(label(w, 'b3')).toBe('b3, Xe trắng');
  });

  it('cỡ ô theo khổ màn, đổi khi xoay / đổi cỡ cửa sổ; gỡ thì bỏ nghe resize', async () => {
    const spy = vi.spyOn(window, 'removeEventListener');
    const w = mountBoard();
    // jsdom 1024 × 768, chừa 220 px: (768 − 220) / 8 = 68
    expect(w.get('[data-testid="board"]').attributes('style')).toContain('--cell: 68px');
    expect(w.get('[data-testid="board"]').attributes('style')).toContain('--board-light: var(--sand)');
    const [width, height] = [window.innerWidth, window.innerHeight];
    Object.assign(window, { innerWidth: 390, innerHeight: 844 });
    window.dispatchEvent(new Event('resize'));
    await flushPromises();
    expect(w.get('[data-testid="board"]').attributes('style')).toContain('--cell: 46px');
    Object.assign(window, { innerWidth: width, innerHeight: height });
    wrappers.pop()!.unmount();
    expect(spy).toHaveBeenCalledWith('resize', expect.any(Function));
    spy.mockRestore();
  });

  it('nước vừa đi viền nét đứt, ô bị chiếu răng cưa, ô bài học có góc tô — hình riêng, không chỉ màu', () => {
    const w = mountBoard({ lastMove: { from: 'e2', to: 'e4' }, checkSquare: 'e8', highlights: ['d4'] });
    expect(sq(w, 'e2').find('.last-mark').exists()).toBe(true);
    expect(sq(w, 'e4').find('.last-mark').exists()).toBe(true);
    expect(sq(w, 'e8').find('.burst').exists()).toBe(true);
    expect(sq(w, 'e8').classes()).toContain('check');
    expect(sq(w, 'd4').find('.hl-mark').exists()).toBe(true);
    expect(label(w, 'e8')).toBe('e8, Vua đen, đang bị chiếu');
    expect(label(w, 'e4')).toBe('e4, trống, nước vừa đi');
    expect(label(w, 'd4')).toBe('d4, trống, ô cần chú ý');
  });
});

describe('BoardView — chạm', () => {
  it('chạm quân của mình: chọn, ô trống đi được có chấm; chạm ô đó thì phát move', async () => {
    const w = mountBoard();
    await tap(w, 'e2');
    expect(sq(w, 'e2').classes()).toContain('selected');
    expect(sq(w, 'e2').attributes('aria-selected')).toBe('true');
    expect(sq(w, 'e2').find('.sel-mark').exists()).toBe(true);
    expect(sq(w, 'e4').find('.dot').exists()).toBe(true);
    expect(sq(w, 'e3').find('.dot').exists()).toBe(true);
    expect(sq(w, 'd4').find('.dot').exists()).toBe(false);
    expect(label(w, 'e4')).toBe('e4, trống, đi tới được');
    await tap(w, 'e4');
    expect(w.emitted('move')).toEqual([[{ from: 'e2', to: 'e4' }]]);
    expect(sq(w, 'e2').classes()).not.toContain('selected');
    expect(w.emitted('tap')).toEqual([['e2'], ['e4']]);
  });

  it('ô có quân bị ăn hiện vòng (khác chấm)', async () => {
    const w = mountBoard({ fen: '4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', moves: [{ from: 'e4', to: 'd5' }] });
    await tap(w, 'e4');
    expect(sq(w, 'd5').find('.ring-mark').exists()).toBe(true);
    expect(sq(w, 'd5').find('.dot').exists()).toBe(false);
    expect(label(w, 'd5')).toBe('d5, Tốt đen, ăn được');
  });

  it('chạm ô không đi được: bỏ chọn, không phát move (CH-Q15: không tính sai)', async () => {
    const w = mountBoard();
    await tap(w, 'e2');
    await tap(w, 'e5');
    expect(w.emitted('move')).toBeUndefined();
    expect(w.find('.selected').exists()).toBe(false);
    // Chạm quân đối phương khi chưa chọn gì: không chọn
    await tap(w, 'e7');
    expect(w.find('.selected').exists()).toBe(false);
  });

  it('chạm quân khác của mình thì đổi chọn; chạm lại quân đang chọn thì bỏ chọn', async () => {
    const w = mountBoard();
    await tap(w, 'e2');
    await tap(w, 'g1');
    expect(sq(w, 'g1').classes()).toContain('selected');
    expect(sq(w, 'f3').find('.dot').exists()).toBe(true);
    expect(sq(w, 'e4').find('.dot').exists()).toBe(false);
    await tap(w, 'g1');
    expect(w.find('.selected').exists()).toBe(false);
  });

  it('player khác orientation: chỉ quân của player chọn được', async () => {
    const w = mountBoard({ player: 'b', moves: [{ from: 'g8', to: 'f6' }] });
    await tap(w, 'e2');
    expect(w.find('.selected').exists()).toBe(false);
    await tap(w, 'g8');
    await tap(w, 'f6');
    expect(w.emitted('move')).toEqual([[{ from: 'g8', to: 'f6' }]]);
  });

  it('interactive = false: chạm vẫn phát tap nhưng không chọn, không đi', async () => {
    const w = mountBoard({ interactive: false });
    await tap(w, 'e2');
    expect(w.emitted('tap')).toEqual([['e2']]);
    expect(w.find('.selected').exists()).toBe(false);
    expect(w.get('[role="grid"]').attributes('aria-disabled')).toBe('true');
    await key(w, 'Enter');
    expect(w.emitted('move')).toBeUndefined();
  });

  it('thế cờ mới thì bỏ chọn', async () => {
    const w = mountBoard();
    await tap(w, 'e2');
    await w.setProps({ fen: '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1' });
    expect(w.find('.selected').exists()).toBe(false);
  });
});

describe('BoardView — kéo thả', () => {
  it('kéo quân tới ô đi được thì phát move; lúc kéo hiện quân nổi và ô đi được', async () => {
    const w = mountBoard();
    sq(w, 'g1').element.dispatchEvent(pointer('pointerdown', 0, 0));
    window.dispatchEvent(pointer('pointermove', 40, 40));
    await flushPromises();
    expect(w.find('.floating').exists()).toBe(true);
    expect(w.get('.floating').text()).toBe('♞︎');
    expect(sq(w, 'g1').classes()).toContain('lifted');
    expect(sq(w, 'f3').find('.dot').exists()).toBe(true);
    document.elementFromPoint = () => sq(w, 'f3').element;
    window.dispatchEvent(pointer('pointerup', 40, 40));
    await flushPromises();
    expect(w.emitted('move')).toEqual([[{ from: 'g1', to: 'f3' }]]);
    expect(w.find('.floating').exists()).toBe(false);
  });

  it('thả ngoài ô đi được thì quân về chỗ, vẫn đang chọn', async () => {
    const w = mountBoard();
    sq(w, 'g1').element.dispatchEvent(pointer('pointerdown', 0, 0));
    window.dispatchEvent(pointer('pointermove', 40, 40));
    document.elementFromPoint = () => sq(w, 'g4').element;
    window.dispatchEvent(pointer('pointerup', 40, 40));
    await flushPromises();
    expect(w.emitted('move')).toBeUndefined();
    expect(sq(w, 'g1').classes()).toContain('selected');
  });

  it('cờ tướng: quân nổi lúc kéo vẫn là đĩa có chữ', async () => {
    const w = mountBoard({ variant: 'xiangqi', fen: XIANGQI_START, moves: [{ from: 'b2', to: 'e2' }] });
    sq(w, 'b2').element.dispatchEvent(pointer('pointerdown', 0, 0));
    window.dispatchEvent(pointer('pointermove', 40, 40));
    await flushPromises();
    expect(w.get('.floating').text()).toBe('炮');
    expect(w.get('.floating').findAll('circle')).toHaveLength(1);
    window.dispatchEvent(pointer('pointercancel', 40, 40));
    await flushPromises();
    // Quân Đen nổi có viền đôi
    const b = mountBoard({ variant: 'xiangqi', fen: XIANGQI_START, orientation: 'w', player: 'b' });
    sq(b, 'b7').element.dispatchEvent(pointer('pointerdown', 0, 0));
    window.dispatchEvent(pointer('pointermove', 40, 40));
    await flushPromises();
    expect(b.get('.floating').findAll('circle')).toHaveLength(2);
    window.dispatchEvent(pointer('pointercancel', 40, 40));
  });

  it('ngón thứ hai chạm đi một nước trong lúc kéo: thả ngón đầu không đi thêm nước nữa', async () => {
    const w = mountBoard();
    sq(w, 'g1').element.dispatchEvent(pointer('pointerdown', 0, 0));
    window.dispatchEvent(pointer('pointermove', 40, 40));
    await flushPromises();
    // Ô f3 đang sáng (quân Mã được chọn khi kéo); ngón thứ hai chạm f3
    sq(w, 'f3').element.dispatchEvent(pointer('pointerdown', 0, 0));
    document.elementFromPoint = () => sq(w, 'f3').element;
    window.dispatchEvent(pointer('pointerup', 40, 40));
    await flushPromises();
    expect(w.emitted('move')).toEqual([[{ from: 'g1', to: 'f3' }]]);
  });

  it('interactive = false: không kéo được', async () => {
    const w = mountBoard({ interactive: false });
    sq(w, 'g1').element.dispatchEvent(pointer('pointerdown', 0, 0));
    window.dispatchEvent(pointer('pointermove', 40, 40));
    await flushPromises();
    expect(w.find('.floating').exists()).toBe(false);
  });
});

describe('BoardView — phong cấp (CH-Q38)', () => {
  it('đi Tốt tới hàng cuối: hiện bảng 4 quân lớn, Tomo đọc câu hỏi + tên 4 quân; chọn thì đọc tên rồi mới đi', async () => {
    const w = mountBoard({ fen: PROMO, moves: PROMO_MOVES });
    await tap(w, 'e7');
    await tap(w, 'd8');
    expect(w.emitted('move')).toBeUndefined();
    const picker = w.get('[data-testid="board-promotion"]');
    expect(picker.findAll('button.choice')).toHaveLength(4);
    expect(picker.findAll('button.choice').map((b) => b.attributes('aria-label'))).toEqual([
      'Hậu',
      'Xe',
      'Tượng',
      'Mã',
    ]);
    expect(picker.get('[data-testid="board-promote-q"]').classes()).toContain('white');
    expect(said().at(-1)).toEqual([
      { lang: 'vi', text: phrases.boardPromote },
      { lang: 'vi', text: 'Hậu' },
      { lang: 'vi', text: 'Xe' },
      { lang: 'vi', text: 'Tượng' },
      { lang: 'vi', text: 'Mã' },
    ]);
    await w.get('[data-testid="board-promote-n"]').trigger('click');
    expect(said().at(-1)).toEqual([{ lang: 'vi', text: 'Mã' }]);
    expect(w.emitted('move')).toEqual([[{ from: 'e7', to: 'd8', promotion: 'n' }]]);
    expect(w.find('[data-testid="board-promotion"]').exists()).toBe(false);
  });

  it('trò truyền lời đọc tên quân (theo cài đặt "Tên quân") thì đọc lời đó', async () => {
    const names = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' };
    const w = mountBoard({
      fen: PROMO,
      moves: PROMO_MOVES,
      pieceSpeech: (p) => [{ lang: 'en', text: names[p] }],
    });
    await tap(w, 'e7');
    await tap(w, 'd8');
    expect(said().at(-1)!.slice(1)).toEqual(Object.values(names).map((text) => ({ lang: 'en', text })));
    await w.get('[data-testid="board-promote-q"]').trigger('click');
    expect(said().at(-1)).toEqual([{ lang: 'en', text: 'Queen' }]);
  });

  it('bàn phím: bảng nhận tiêu điểm, mũi tên đổi quân, Enter chọn', async () => {
    const w = mountBoard({ fen: PROMO, moves: PROMO_MOVES });
    await tap(w, 'e7');
    await tap(w, 'd8');
    await flushPromises();
    expect(document.activeElement).toBe(w.get('[data-testid="board-promote-q"]').element);
    const picker = w.get('[data-testid="board-promotion"]');
    const group = picker.get('.choices');
    await group.trigger('keydown', { key: 'ArrowRight' });
    await flushPromises();
    expect(document.activeElement).toBe(w.get('[data-testid="board-promote-r"]').element);
    expect(w.get('[data-testid="board-promote-r"]').attributes('tabindex')).toBe('0');
    await group.trigger('keydown', { key: 'ArrowDown' });
    await flushPromises();
    expect(document.activeElement).toBe(w.get('[data-testid="board-promote-n"]').element);
    await group.trigger('keydown', { key: 'x' });
    await group.trigger('keydown', { key: 'Enter' });
    await flushPromises();
    expect(w.emitted('move')).toEqual([[{ from: 'e7', to: 'd8', promotion: 'n' }]]);
    // Chọn xong thì tiêu điểm về ô vừa đi, không rơi ra ngoài bàn
    expect(document.activeElement).toBe(sq(w, 'd8').element);
  });

  it('Esc hoặc nút "Thôi": đóng bảng, Tốt về chỗ, không đi; khi bảng mở thì chạm bàn / phím bàn không có tác dụng', async () => {
    const w = mountBoard({ fen: PROMO, moves: PROMO_MOVES });
    await tap(w, 'e7');
    await tap(w, 'd8');
    await tap(w, 'e1');
    await key(w, 'ArrowUp');
    expect(w.emitted('tap')).toEqual([['e7'], ['d8']]);
    await w.get('[data-testid="board-promotion"] .choices').trigger('keydown', { key: 'Escape' });
    expect(w.find('[data-testid="board-promotion"]').exists()).toBe(false);
    expect(w.find('.selected').exists()).toBe(false);
    await tap(w, 'e7');
    await tap(w, 'd8');
    await w.get('[data-testid="board-promote-cancel"]').trigger('click');
    expect(w.find('[data-testid="board-promotion"]').exists()).toBe(false);
    // Enter / Esc ở nút "Thôi" là huỷ, không chọn quân
    for (const k of ['Enter', 'Escape']) {
      await tap(w, 'e7');
      await tap(w, 'd8');
      const cancel = w.get('[data-testid="board-promote-cancel"]');
      await cancel.trigger('keydown', { key: k });
      if (k === 'Enter') await cancel.trigger('click');
      expect(w.find('[data-testid="board-promotion"]').exists()).toBe(false);
    }
    expect(w.emitted('move')).toBeUndefined();
  });

  it('chỉ hiện quân có trong nước hợp lệ', async () => {
    const w = mountBoard({ fen: PROMO, moves: PROMO_MOVES.filter((m) => m.promotion !== 'b') });
    await tap(w, 'e7');
    await tap(w, 'd8');
    expect(w.findAll('button.choice').map((b) => b.attributes('data-testid'))).toEqual([
      'board-promote-q',
      'board-promote-r',
      'board-promote-n',
    ]);
    expect(said().at(-1)).toHaveLength(4);
  });

  it('khi bảng mở thì không kéo được và thả cũng không đi', async () => {
    const w = mountBoard({ fen: PROMO, moves: [...PROMO_MOVES, { from: 'e1', to: 'e2' }] });
    // Bắt đầu kéo Vua trước, rồi mở bảng bằng chạm; thả Vua lên ô đi được không có tác dụng
    await tap(w, 'e7');
    await tap(w, 'd8');
    sq(w, 'e1').element.dispatchEvent(pointer('pointerdown', 0, 0));
    window.dispatchEvent(pointer('pointermove', 40, 40));
    window.dispatchEvent(pointer('pointerup', 40, 40));
    await flushPromises();
    expect(w.find('.floating').exists()).toBe(false);
    expect(w.emitted('move')).toBeUndefined();
  });

  it('thả lên ô phong cấp cũng mở bảng; thế mới thì đóng bảng', async () => {
    const w = mountBoard({ fen: PROMO, moves: PROMO_MOVES });
    sq(w, 'e7').element.dispatchEvent(pointer('pointerdown', 0, 0));
    window.dispatchEvent(pointer('pointermove', 40, 40));
    document.elementFromPoint = () => sq(w, 'd8').element;
    window.dispatchEvent(pointer('pointerup', 40, 40));
    await flushPromises();
    expect(w.find('[data-testid="board-promotion"]').exists()).toBe(true);
    await w.setProps({ fen: CHESS_START });
    expect(w.find('[data-testid="board-promotion"]').exists()).toBe(false);
  });

  it('bé cầm Đen: bảng vẽ quân Đen; gỡ bàn sau khi đã đọc thì dừng đọc', async () => {
    const w = mountBoard({
      fen: '4k3/8/8/8/8/8/4p3/K7 b - - 0 1',
      orientation: 'b',
      moves: (['q', 'r', 'b', 'n'] as const).map((p) => ({ from: 'e2', to: 'e1', promotion: p })),
    });
    await tap(w, 'e2');
    await tap(w, 'e1');
    expect(w.get('[data-testid="board-promote-q"]').classes()).toContain('black');
    wrappers.pop()!.unmount();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
  });

  it('chưa đọc gì, hoặc trò đã đọc câu khác sau bàn, thì gỡ bàn không dừng lời của trò', async () => {
    mountBoard();
    wrappers.pop()!.unmount();
    expect(audio.mock!.speaker.stop).not.toHaveBeenCalled();
    const w = mountBoard({ fen: PROMO, moves: PROMO_MOVES });
    await tap(w, 'e7');
    await tap(w, 'd8');
    void audio.mock!.speaker.say([{ lang: 'vi', text: 'Đúng rồi!' }]);
    wrappers.pop()!.unmount();
    expect(audio.mock!.speaker.stop).not.toHaveBeenCalled();
  });
});

describe('BoardView — bàn phím và trợ năng (design §6.3)', () => {
  it('roving tabindex: bắt đầu ở góc dưới trái; mũi tên đổi ô có tiêu điểm', async () => {
    const w = mountBoard();
    expect(w.findAll('[tabindex="0"]').map((c) => c.attributes('data-square'))).toEqual(['a1']);
    await key(w, 'ArrowUp');
    expect(document.activeElement).toBe(sq(w, 'a2').element);
    expect(sq(w, 'a2').attributes('tabindex')).toBe('0');
    expect(sq(w, 'a1').attributes('tabindex')).toBe('-1');
    await key(w, 'ArrowRight');
    expect(document.activeElement).toBe(sq(w, 'b2').element);
  });

  it('Enter chọn quân, Enter ở ô đi được thì đi; Esc bỏ chọn; phím khác bỏ qua', async () => {
    const w = mountBoard();
    (sq(w, 'e2').element as HTMLElement).focus();
    await flushPromises();
    await key(w, 'Enter');
    expect(sq(w, 'e2').classes()).toContain('selected');
    await key(w, 'Escape');
    expect(w.find('.selected').exists()).toBe(false);
    await key(w, ' ');
    await key(w, 'ArrowUp');
    await key(w, 'ArrowUp');
    await key(w, 'q');
    await key(w, 'Enter');
    expect(w.emitted('move')).toEqual([[{ from: 'e2', to: 'e4' }]]);
  });

  it('bàn lật: mũi tên lên vẫn là lên trên màn', async () => {
    const w = mountBoard({ orientation: 'b' });
    expect(w.findAll('[tabindex="0"]').map((c) => c.attributes('data-square'))).toEqual(['h8']);
    await key(w, 'ArrowUp');
    expect(document.activeElement).toBe(sq(w, 'h7').element);
  });

  it('sau mỗi nước vùng aria-live báo bằng lời: bé đi, máy đi, ăn quân, chiếu, phong cấp', async () => {
    const w = mountBoard();
    const live = () => w.get('[data-testid="board-live"]');
    expect(live().attributes('aria-live')).toBe('polite');
    expect(live().text()).toBe('');
    await w.setProps({
      fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
      lastMove: { from: 'e2', to: 'e4' },
    });
    expect(live().text()).toBe('Bạn đi Tốt tới e4');
    await w.setProps({
      fen: 'rnbqkb1r/pppppppp/5n2/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 1 2',
      lastMove: { from: 'g8', to: 'f6' },
    });
    expect(live().text()).toBe('Máy đi Mã tới f6');
    await w.setProps({
      fen: 'rnbqkb1r/pppppppp/8/8/4n3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3',
      lastMove: { from: 'f6', to: 'e4' },
      checkSquare: null,
    });
    expect(live().text()).toBe('Máy đi Mã tới e4, ăn Tốt');
    await w.setProps({ fen: PROMO, lastMove: { from: 'a5', to: 'd8' }, checkSquare: 'e1' });
    // Thế cũ không có quân ở ô đi (trò nhảy thế): vẫn báo quân ở ô tới
    expect(live().text()).toBe('Máy đi Xe tới d8, chiếu');
    await w.setProps({ fen: '3Qk3/8/8/8/8/8/8/4K3 b - - 0 1', lastMove: { from: 'e7', to: 'd8' }, checkSquare: 'e8' });
    expect(live().text()).toBe('Bạn đi Tốt tới d8, ăn Xe, phong Hậu, chiếu');
  });

  it('không báo khi nước vừa đi không đổi, bị xoá, hoặc ô tới trống', async () => {
    const w = mountBoard({ lastMove: { from: 'e2', to: 'e4' } });
    const live = () => w.get('[data-testid="board-live"]').text();
    await w.setProps({ fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1' });
    expect(live()).toBe('');
    await w.setProps({ lastMove: null });
    expect(live()).toBe('');
    await w.setProps({ lastMove: { from: 'a3', to: 'a4' } });
    expect(live()).toBe('');
  });

  it('bắt tốt qua đường: báo ăn Tốt dù ô tới trống', async () => {
    const w = mountBoard({ fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1' });
    await w.setProps({ fen: '4k3/8/3P4/8/8/8/8/4K3 b - - 0 1', lastMove: { from: 'e5', to: 'd6' } });
    expect(w.get('[data-testid="board-live"]').text()).toBe('Bạn đi Tốt tới d6, ăn Tốt');
  });

  it('đổi cỡ / loại bàn cùng lúc với nước mới: không báo, không lỗi; ô có tiêu điểm về góc dưới trái', async () => {
    const w = mountBoard({ orientation: 'b' });
    expect(w.findAll('[tabindex="0"]').map((c) => c.attributes('data-square'))).toEqual(['h8']);
    await tap(w, 'h7');
    await w.setProps({ size: 4, fen: '4/1R2/4/4', orientation: 'w', lastMove: { from: 'b1', to: 'b3' } });
    expect(w.get('[data-testid="board-live"]').text()).toBe('');
    expect(w.findAll('[tabindex="0"]').map((c) => c.attributes('data-square'))).toEqual(['a1']);
    await key(w, 'ArrowUp');
    expect(document.activeElement).toBe(sq(w, 'a2').element);
    await w.setProps({ variant: 'xiangqi', size: undefined, fen: XIANGQI_START, lastMove: { from: 'b0', to: 'b2' } });
    expect(w.findAll('[tabindex="0"]').map((c) => c.attributes('data-square'))).toEqual(['a0']);
  });

  it('chạm / bấm vào ô thì ô đó giữ tiêu điểm bàn phím', async () => {
    const w = mountBoard();
    await sq(w, 'c3').trigger('focus');
    expect(sq(w, 'c3').attributes('tabindex')).toBe('0');
  });
});
