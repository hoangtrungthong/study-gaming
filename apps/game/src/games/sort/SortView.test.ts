import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { decks, findLevel, phrases, TOPICS, type LearnItem, type Level, type Topic } from '@study/content';
import { defaultSettings, settings } from '../../settings';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../../test/audioMock').createAudioMock>,
}));
vi.mock('../../audio', async () => {
  const { createAudioMock } = await import('../../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const sfx = vi.hoisted(() => ({ playSfx: vi.fn() }));
vi.mock('../../audio/sfx', () => sfx);

const { default: SortView } = await import('./SortView.vue');
const { hints, START_HINTS } = await import('../hints');

// Chưa có màn `sort` trong dữ liệu vùng: dựng màn từ từ của it-r1-l2 (5 phần cứng, 2 dữ liệu, 1 lập trình).
const level: Level = { ...findLevel('it-r1-l2')!.level, id: 'it-r1-l2-sort', game: 'sort' };

beforeEach(() => {
  Object.assign(settings, defaultSettings());
  hints.value = START_HINTS;
  audio.mock!.said.length = 0;
  audio.mock!.speaker.stop.mockClear();
  sfx.playSfx.mockClear();
});
afterEach(() => {
  delete (document as { elementFromPoint?: unknown }).elementFromPoint;
});

const said = () => audio.mock!.said;
const lastSaid = () => said().at(-1)!;

type W = VueWrapper<InstanceType<typeof SortView>>;

function mountView(l: Level = level): W {
  return mount(SortView, { props: { deck: decks.it, level: l }, attachTo: document.body });
}

const itemOf = (id: string): LearnItem => decks.it.items.find((i) => i.id === id)!;
const cardIds = (w: W) =>
  w.findAll('[data-testid^="sort-card-"]').map((c) => c.attributes('data-testid')!.slice('sort-card-'.length));
const binIds = (w: W) =>
  w.findAll('[data-testid^="sort-bin-"]').map((b) => b.attributes('data-testid')!.slice('sort-bin-'.length) as Topic);
const card = (w: W, id: string) => w.get(`[data-testid="sort-card-${id}"]`);
const bin = (w: W, topic: Topic) => w.get(`[data-testid="sort-bin-${topic}"]`);
const wrongBinOf = (w: W, id: string) => binIds(w).find((b) => b !== itemOf(id).topic)!;

const pointer = (type: string, x: number, y: number) =>
  Object.assign(new MouseEvent(type, { clientX: x, clientY: y, bubbles: true }), { pointerId: 1 });

/** Kéo thẻ rồi thả lên phần tử `to` (`null` = thả ra ngoài). */
async function drag(w: W, id: string, to: Element | null) {
  card(w, id).element.dispatchEvent(pointer('pointerdown', 0, 0));
  window.dispatchEvent(pointer('pointermove', 50, 50));
  await flushPromises();
  document.elementFromPoint = () => to;
  window.dispatchEvent(pointer('pointerup', 50, 50));
  await flushPromises();
}

/** Chạm (bấm rồi nhả không kéo). */
async function tap(w: W, id: string) {
  card(w, id).element.dispatchEvent(pointer('pointerdown', 0, 0));
  window.dispatchEvent(pointer('pointerup', 0, 0));
  await flushPromises();
}

/** Xếp bằng bàn phím (click có detail = 0): chọn thẻ rồi chọn giỏ. */
async function placeByKeyboard(w: W, id: string, topic: Topic = itemOf(id).topic!) {
  await card(w, id).trigger('click');
  await bin(w, topic).trigger('click');
  await flushPromises();
}

async function solveAll(w: W) {
  for (const id of cardIds(w)) await placeByKeyboard(w, id);
}

describe('SortView (I5 Dọn Kho Của Byte)', () => {
  it('mở màn (Chồi): Tomo giới thiệu rồi đọc tên giỏ; 3 giỏ có hình + tên, 8 thẻ có hình, từ, nghĩa', () => {
    const w = mountView();
    const bins = binIds(w);
    expect([...bins].sort()).toEqual(['coding', 'data', 'hardware']);
    expect(said()[0]).toEqual([
      { lang: 'vi', text: phrases.sortIntro },
      ...bins.map((b) => ({ lang: 'vi', text: TOPICS[b] })),
    ]);
    expect(bin(w, 'hardware').attributes('aria-label')).toBe('Giỏ Phần cứng');
    expect(bin(w, 'hardware').text()).toContain('Phần cứng');
    expect(bin(w, 'hardware').find('[data-emoji="🖥️"]').exists()).toBe(true);
    expect([...cardIds(w)].sort()).toEqual([...level.items!].sort());
    const cpu = card(w, 'it-cpu');
    expect(cpu.find('[data-emoji="🧠"]').exists()).toBe(true);
    expect(cpu.get('.term').text()).toBe('CPU');
    expect(cpu.get('.meaning').text()).toBe(itemOf('it-cpu').meaningVi);
    expect(w.get('[data-testid="game-progress"]').attributes('aria-valuetext')).toBe('0/8');
    w.unmount();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
  });

  it('Mầm 2 giỏ; Cây chỉ có từ (không hình, không nghĩa); tắt tiếng Việt thì thẻ không có nghĩa', () => {
    settings.ageGroup = 'mam';
    const mam = mountView();
    expect(binIds(mam)).toHaveLength(2);
    expect(mam.classes()).toContain('little');
    mam.unmount();

    settings.ageGroup = 'cay';
    const cay = mountView();
    expect(binIds(cay)).toHaveLength(3);
    expect(cay.find('.card .emoji').exists()).toBe(false);
    expect(cay.find('.card .meaning').exists()).toBe(false);
    cay.unmount();

    settings.ageGroup = 'choi';
    settings.showVietnamese = false;
    const noVi = mountView();
    expect(noVi.find('.card .emoji').exists()).toBe(true);
    expect(noVi.find('.card .meaning').exists()).toBe(false);
    noVi.unmount();
  });

  it('chạm thẻ: chọn và nghe từ + nghĩa, chạm lại bỏ chọn; chạm giỏ khi chưa cầm thẻ: nghe tên giỏ', async () => {
    const w = mountView();
    await tap(w, 'it-cpu');
    expect(card(w, 'it-cpu').classes()).toContain('selected');
    expect(card(w, 'it-cpu').attributes('aria-pressed')).toBe('true');
    expect(lastSaid()).toEqual([
      { lang: 'en', text: 'CPU' },
      { lang: 'vi', text: itemOf('it-cpu').meaningVi, translation: true },
    ]);
    await tap(w, 'it-cpu');
    expect(card(w, 'it-cpu').classes()).not.toContain('selected');
    const n = said().length;
    await bin(w, 'data').trigger('click');
    expect(said()).toHaveLength(n + 1);
    expect(lastSaid()).toEqual([{ lang: 'vi', text: TOPICS.data }]);
    expect(cardIds(w)).toHaveLength(8);
    w.unmount();
  });

  it('chạm thẻ rồi chạm giỏ sai: thẻ rung ở lại khay, vẫn chọn, Tomo nhắc; giỏ đúng: thẻ vào giỏ, nghe từ + tên giỏ', async () => {
    const w = mountView();
    await tap(w, 'it-file');
    await bin(w, wrongBinOf(w, 'it-file')).trigger('click');
    await flushPromises();
    expect(sfx.playSfx).toHaveBeenLastCalledWith('wrong');
    expect(card(w, 'it-file').classes()).toContain('fb-shake');
    expect(card(w, 'it-file').classes()).toContain('selected');
    expect(lastSaid()).toEqual([
      { lang: 'vi', text: phrases.sortWrong },
      { lang: 'en', text: 'file' },
    ]);

    await bin(w, 'data').trigger('click');
    await flushPromises();
    expect(sfx.playSfx).toHaveBeenLastCalledWith('correct');
    expect(cardIds(w)).not.toContain('it-file');
    expect(bin(w, 'data').classes()).toContain('fb-bounce');
    expect(bin(w, 'data').findAll('.chip')).toHaveLength(1);
    expect(lastSaid()).toEqual([
      { lang: 'en', text: 'file' },
      { lang: 'vi', text: TOPICS.data },
    ]);
    expect(w.get('[data-testid="game-progress"]').attributes('aria-valuetext')).toBe('1/8');
    w.unmount();
  });

  it('kéo thẻ (Pointer Events): thẻ nổi đi theo tay; thả vào giỏ đúng thì vào giỏ; thả ra ngoài thì không gì', async () => {
    const w = mountView();
    card(w, 'it-cpu').element.dispatchEvent(pointer('pointerdown', 0, 0));
    window.dispatchEvent(pointer('pointermove', 40, 40));
    await flushPromises();
    expect(w.get('.floating').text()).toContain('CPU');
    document.elementFromPoint = () => null;
    window.dispatchEvent(pointer('pointerup', 40, 40));
    await flushPromises();
    expect(w.find('.floating').exists()).toBe(false);
    expect(cardIds(w)).toContain('it-cpu');

    // Thả lên phần tử không phải giỏ (khay): bỏ qua
    await drag(w, 'it-cpu', w.get('.tray').element);
    expect(cardIds(w)).toContain('it-cpu');

    await drag(w, 'it-cpu', bin(w, wrongBinOf(w, 'it-cpu')).element);
    expect(cardIds(w)).toContain('it-cpu');
    expect(lastSaid()[0]).toEqual({ lang: 'vi', text: phrases.sortWrong });

    // Thả lên phần tử con của giỏ (chữ tên giỏ) vẫn tính là giỏ
    await drag(w, 'it-cpu', bin(w, 'hardware').get('.bin-name').element);
    expect(cardIds(w)).not.toContain('it-cpu');
    expect(bin(w, 'hardware').findAll('.chip')).toHaveLength(1);
    w.unmount();
  });

  it('xếp hết (bàn phím): phát finish 3 sao, mọi thẻ vào firstTry; Chơi lại đọc lại hướng dẫn; Về đảo phát exit', async () => {
    const w = mountView();
    await solveAll(w);
    expect(w.emitted('finish')).toEqual([
      [{ levelId: level.id, game: 'sort', stars: 3, firstTry: expect.any(Array), wrong: [], usedHint: false }],
    ]);
    const result = w.emitted('finish')![0]![0] as { firstTry: string[] };
    expect([...result.firstTry].sort()).toEqual([...level.items!].sort());
    expect(lastSaid()).toEqual([{ lang: 'vi', text: phrases.roundWin }]);
    expect(w.get('[data-testid="result"]').text()).toContain('Bạn xếp xong 8 thẻ, sai 0 lần.');
    expect(w.find('[data-testid="sort-hint"]').exists()).toBe(false);
    expect(w.find('[data-testid="sort-replay"]').exists()).toBe(false);

    await w.get('[data-testid="result"] .primary').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="result"]').exists()).toBe(false);
    expect(lastSaid()[0]).toEqual({ lang: 'vi', text: phrases.sortIntro });
    expect(cardIds(w)).toHaveLength(8);

    await solveAll(w);
    await w.get('[data-testid="result"] button:not(.primary)').trigger('click');
    await flushPromises();
    expect(w.emitted('exit')).toHaveLength(1);
    await w.get('.back').trigger('click');
    expect(w.emitted('exit')).toHaveLength(2);
    w.unmount();
  });

  it('sai thì thẻ vào wrong, không vào firstTry, bớt sao', async () => {
    const w = mountView();
    const ids = cardIds(w);
    for (const id of ids.slice(0, 3)) await placeByKeyboard(w, id, wrongBinOf(w, id));
    await solveAll(w);
    const result = w.emitted('finish')![0]![0] as { stars: number; wrong: string[]; firstTry: string[] };
    expect(result.wrong).toEqual(ids.slice(0, 3));
    expect(result.firstTry).toHaveLength(5);
    expect(result.stars).toBe(1);
    expect(w.get('[data-testid="result"]').text()).toContain('sai 3 lần');
    w.unmount();
  });

  it('Nghe lại: đọc lại tên các giỏ', async () => {
    const w = mountView();
    await w.get('[data-testid="sort-replay"]').trigger('click');
    expect(lastSaid()).toEqual(binIds(w).map((b) => ({ lang: 'vi', text: TOPICS[b] })));
    w.unmount();
  });

  it('Đèn Pin: chọn thẻ đầu khay (hoặc thẻ đang cầm), sáng giỏ đúng, trừ kho; đổi thẻ thì tắt; thẻ vào hinted, tối đa 2 sao', async () => {
    const w = mountView();
    const first = cardIds(w)[0]!;
    const hint = w.get('[data-testid="sort-hint"]');
    await hint.trigger('click');
    expect(hints.value).toBe(START_HINTS - 1);
    expect(lastSaid()).toEqual([{ lang: 'vi', text: phrases.hint }]);
    expect(card(w, first).classes()).toContain('selected');
    expect(bin(w, itemOf(first).topic!).classes()).toContain('hint');
    expect(hint.attributes('disabled')).toBeDefined();

    // Đổi sang thẻ khác thì giỏ thôi sáng, dùng được Đèn Pin cho thẻ đang cầm
    const second = cardIds(w)[1]!;
    await card(w, second).trigger('click');
    expect(w.find('.answer-tile.hint').exists()).toBe(false);
    await hint.trigger('click');
    expect(hints.value).toBe(START_HINTS - 2);
    expect(card(w, second).classes()).toContain('selected');
    expect(bin(w, itemOf(second).topic!).classes()).toContain('hint');
    await bin(w, itemOf(second).topic!).trigger('click');
    await flushPromises();
    expect(w.find('.answer-tile.hint').exists()).toBe(false);

    await solveAll(w);
    const result = w.emitted('finish')![0]![0] as { stars: number; hinted: string[]; usedHint: boolean };
    expect(result.usedHint).toBe(true);
    expect([...result.hinted].sort()).toEqual([first, second].sort());
    expect(result.stars).toBe(2);
    w.unmount();
  });

  it('hết Đèn Pin: Tomo báo hết, không sáng giỏ, không chọn thẻ', async () => {
    hints.value = 0;
    const w = mountView();
    await w.get('[data-testid="sort-hint"]').trigger('click');
    expect(lastSaid()).toEqual([{ lang: 'vi', text: phrases.noHints }]);
    expect(w.find('.answer-tile.hint').exists()).toBe(false);
    expect(w.find('.card.selected').exists()).toBe(false);
    w.unmount();
  });

  it('màn không đủ 2 nhóm chủ đề: về lại ngay, không đọc, không ghi kết quả', () => {
    const w = mountView({ id: 'it-r1-l1-sort', game: 'sort', items: ['it-cpu', 'it-ram'] });
    expect(w.emitted('exit')).toHaveLength(1);
    expect(said()).toEqual([]);
    expect(w.emitted('finish')).toBeUndefined();
    w.unmount();
  });
});
