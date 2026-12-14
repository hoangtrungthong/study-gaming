import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { assemblies, decks, phrases, showDraftRegions, type Level } from '@study/content';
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

const { default: AssembleView } = await import('./AssembleView.vue');
const { hints, START_HINTS } = await import('../hints');

// File hình máy còn draft và chưa có màn `assemble` trong dữ liệu vùng: dựng màn, bật xem trước bản nháp.
const desk = assemblies.it!.boards.find((b) => b.id === 'it-asm-desk')!;
const level: Level = { id: 'it-r1-asm', game: 'assemble', board: desk.id };
const itemOf = (id: string) => decks.it.items.find((i) => i.id === id)!;

beforeEach(() => {
  Object.assign(settings, defaultSettings(), { ageGroup: 'mam' });
  showDraftRegions(true);
  hints.value = START_HINTS;
  audio.mock!.said.length = 0;
  audio.mock!.speaker.stop.mockClear();
  sfx.playSfx.mockClear();
});
afterEach(() => {
  showDraftRegions(false);
  delete (document as { elementFromPoint?: unknown }).elementFromPoint;
});

const said = () => audio.mock!.said;
const lastSaid = () => said().at(-1)!;

type W = VueWrapper<InstanceType<typeof AssembleView>>;

function mountView(l: Level = level): W {
  return mount(AssembleView, { props: { deck: decks.it, level: l }, attachTo: document.body });
}

const slots = (w: W) => w.findAll('[data-testid^="assemble-slot-"]');
const emptySlots = (w: W) => slots(w).filter((s) => !s.classes('filled'));
const parts = (w: W) => w.findAll('[data-testid^="assemble-part-"]');
/** Id thẻ của ô (theo thứ tự ô trong file). */
const slotItem = (i: number) => desk.slots[i]!.itemId;
const slotIndex = (s: ReturnType<typeof slots>[number]) => Number(s.attributes('data-testid')!.split('-').pop());

const pointer = (type: string, x: number, y: number) =>
  Object.assign(new MouseEvent(type, { clientX: x, clientY: y, bubbles: true }), { pointerId: 1 });

/** Chạm (không kéo) một linh kiện: `useDrag` coi là chạm. */
async function tapPart(w: W, id: string) {
  w.get(`[data-testid="assemble-part-${id}"]`).element.dispatchEvent(pointer('pointerdown', 0, 0));
  window.dispatchEvent(pointer('pointerup', 0, 0));
  await flushPromises();
}

/** Kéo linh kiện thả lên phần tử `to`. */
async function drag(w: W, id: string, to: Element | null) {
  w.get(`[data-testid="assemble-part-${id}"]`).element.dispatchEvent(pointer('pointerdown', 0, 0));
  window.dispatchEvent(pointer('pointermove', 50, 50));
  document.elementFromPoint = () => to;
  window.dispatchEvent(pointer('pointerup', 50, 50));
  await flushPromises();
}

/** Lắp đúng mọi ô trống bằng bàn phím (click detail = 0 ở linh kiện, rồi ô). */
async function solveByKeyboard(w: W) {
  for (const s of emptySlots(w)) {
    await w.get(`[data-testid="assemble-part-${slotItem(slotIndex(s))}"]`).trigger('click', { detail: 0 });
    await s.trigger('click');
    await flushPromises();
  }
}

describe('AssembleView (I4 Phòng Lắp Máy)', () => {
  it('mở màn (Mầm): Tomo giới thiệu và đọc tên máy; 3 ô trống có hình mờ, khay 3 linh kiện có emoji', async () => {
    const w = mountView();
    expect(said()[0]).toEqual([
      { lang: 'vi', text: phrases.assembleIntro },
      { lang: 'vi', text: desk.titleVi },
    ]);
    expect(w.get('.title').text()).toBe(desk.titleVi);
    expect(slots(w)).toHaveLength(desk.slots.length);
    expect(emptySlots(w)).toHaveLength(3);
    for (const s of emptySlots(w)) {
      expect(s.find('.ghost').exists()).toBe(true);
      expect(s.attributes('aria-label')).toBe(`Chỗ trống: ${itemOf(slotItem(slotIndex(s))).meaningVi}`);
    }
    expect(parts(w)).toHaveLength(3);
    expect(parts(w).every((p) => p.find('.emoji').exists())).toBe(true);
    // Nghe lại: đọc lại lời giới thiệu
    said().length = 0;
    await w.get('[data-testid="assemble-replay"]').trigger('click');
    expect(said()[0]![0]).toEqual({ lang: 'vi', text: phrases.assembleIntro });
    w.unmount();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
  });

  it('hình máy không xem được (file draft khi không xem trước) hoặc mã sai: về lại, không đọc gì', () => {
    showDraftRegions(false);
    const w = mountView();
    expect(w.emitted('exit')).toHaveLength(1);
    expect(said()).toEqual([]);
    showDraftRegions(true);
    expect(mountView({ ...level, board: 'khong-co' }).emitted('exit')).toHaveLength(1);
  });

  it('chạm linh kiện: chọn và nghe tên + nghĩa; chạm lại thì bỏ chọn; chạm ô trống khi chưa chọn chỉ nghe nghĩa', async () => {
    const w = mountView();
    const [s] = emptySlots(w);
    const id = slotItem(slotIndex(s!));
    await tapPart(w, id);
    expect(w.get(`[data-testid="assemble-part-${id}"]`).attributes('aria-pressed')).toBe('true');
    expect(lastSaid()).toEqual([
      { lang: 'en', text: itemOf(id).term },
      { lang: 'vi', text: itemOf(id).meaningVi, translation: true },
    ]);
    said().length = 0;
    await tapPart(w, id);
    expect(w.get(`[data-testid="assemble-part-${id}"]`).attributes('aria-pressed')).toBe('false');
    expect(said()).toEqual([]);
    // Chuột / ngón tay bấm linh kiện cũng sinh `click` (detail = 1): đã xử lý ở useDrag, không chọn hai lần
    await w.get(`[data-testid="assemble-part-${id}"]`).trigger('click', { detail: 1 });
    expect(w.get(`[data-testid="assemble-part-${id}"]`).attributes('aria-pressed')).toBe('false');

    await s!.trigger('click');
    expect(lastSaid()).toEqual([{ lang: 'vi', text: itemOf(id).meaningVi, translation: true }]);
    // Ô lắp sẵn: nghe tên + nghĩa
    const preset = slots(w).find((x) => x.classes('preset'))!;
    await preset.trigger('click');
    expect(lastSaid()[0]).toEqual({ lang: 'en', text: itemOf(slotItem(slotIndex(preset))).term });
    w.unmount();
  });

  it('kéo sai chỗ: lắc đỏ, Tomo nhắc, linh kiện về khay; kéo đúng: ô được lắp, đọc tên + giải thích', async () => {
    const w = mountView();
    const [a, b] = emptySlots(w);
    const id = slotItem(slotIndex(a!));
    await drag(w, id, b!.element);
    expect(lastSaid()).toEqual([{ lang: 'vi', text: phrases.assembleWrong }]);
    expect(sfx.playSfx).toHaveBeenCalledWith('wrong');
    expect(w.get(`[data-testid="assemble-part-${id}"]`).classes()).toContain('wrong');
    expect(b!.classes('filled')).toBe(false);

    // Thả ra ngoài ô: không có gì
    said().length = 0;
    await drag(w, id, null);
    await drag(w, id, w.get('.tray').element);
    expect(said()).toEqual([]);

    await drag(w, id, a!.element);
    expect(a!.classes('filled')).toBe(true);
    expect(a!.text()).toContain(itemOf(id).term);
    expect(parts(w).map((p) => p.attributes('data-testid'))).not.toContain(`assemble-part-${id}`);
    expect(lastSaid()).toEqual([
      { lang: 'en', text: itemOf(id).term },
      { lang: 'vi', text: itemOf(id).explainVi ?? itemOf(id).meaningVi, translation: true },
    ]);
    expect(sfx.playSfx).toHaveBeenCalledWith('correct');
    expect(w.get('[data-testid="game-progress"]').attributes('aria-valuenow')).toBe('1');
    w.unmount();
  });

  it('lắp xong (bàn phím): phát finish 2 sao khi sai 1 lần, khen sau lời giải thích; Chơi lại bắt đầu màn mới, Về đảo phát exit', async () => {
    const w = mountView();
    const [a, b] = emptySlots(w);
    // Sai một lần bằng chạm linh kiện rồi chạm ô (click detail = 1 ở ô)
    await tapPart(w, slotItem(slotIndex(a!)));
    await b!.trigger('click', { detail: 1 });
    await solveByKeyboard(w);
    const result = w.emitted('finish')![0]![0] as { firstTry: string[]; wrong: string[] };
    expect(result).toMatchObject({ levelId: level.id, game: 'assemble', stars: 2, usedHint: false, hinted: [] });
    expect(result.wrong).toEqual([slotItem(slotIndex(a!))]);
    expect(result.firstTry).toHaveLength(2);
    expect(lastSaid().at(-1)).toEqual({ lang: 'vi', text: phrases.roundWin });
    expect(lastSaid()).toHaveLength(3);
    expect(w.get('[data-testid="result"]').text()).toContain('Bạn lắp xong 3 linh kiện, sai 1 lần.');
    expect(w.find('[data-testid="assemble-hint"]').exists()).toBe(false);

    await w.get('[data-testid="result"] .primary').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="result"]').exists()).toBe(false);
    expect(emptySlots(w)).toHaveLength(3);
    expect(lastSaid()[0]).toEqual({ lang: 'vi', text: phrases.assembleIntro });

    await solveByKeyboard(w);
    expect(w.emitted('finish')).toHaveLength(2);
    await w.get('[data-testid="result"] button:not(.primary)').trigger('click');
    expect(w.emitted('exit')).toHaveLength(1);
    await w.get('.back').trigger('click');
    expect(w.emitted('exit')).toHaveLength(2);
    w.unmount();
  });

  it('Đèn Pin lắp hộ một ô (tối đa 2 sao, hinted); dùng hết thì xong màn', async () => {
    const w = mountView();
    for (let i = 0; i < 3; i++) {
      await w.get('[data-testid="assemble-hint"]').trigger('click');
      await flushPromises();
    }
    expect(hints.value).toBe(START_HINTS - 3);
    const result = w.emitted('finish')![0]![0] as { hinted: string[]; stars: number; usedHint: boolean };
    expect(result.hinted).toHaveLength(3);
    expect(result.stars).toBe(2);
    expect(result.usedHint).toBe(true);
    expect(lastSaid()).toEqual([{ lang: 'vi', text: phrases.roundWin }]);
    w.unmount();
  });

  it('hết Đèn Pin: Tomo báo, không lắp hộ', async () => {
    hints.value = 0;
    const w = mountView();
    await w.get('[data-testid="assemble-hint"]').trigger('click');
    expect(lastSaid()).toEqual([{ lang: 'vi', text: phrases.noHints }]);
    expect(emptySlots(w)).toHaveLength(3);
    w.unmount();
  });

  it('Chồi: 5 ô trống ghi nghĩa tiếng Việt, khay thêm 1 linh kiện nhiễu; ẩn tiếng Việt thì ô dùng hình mờ', () => {
    settings.ageGroup = 'choi';
    const w = mountView();
    expect(emptySlots(w)).toHaveLength(5);
    for (const s of emptySlots(w)) expect(s.get('.clue').text()).toBe(itemOf(slotItem(slotIndex(s))).meaningVi);
    expect(parts(w)).toHaveLength(6);
    w.unmount();
    settings.showVietnamese = false;
    const hidden = mountView();
    expect(hidden.find('.clue').exists()).toBe(false);
    expect(emptySlots(hidden)[0]!.find('.ghost').exists()).toBe(true);
    hidden.unmount();
  });

  it('Cây: lắp hết 6 ô, linh kiện chỉ có chữ, 2 linh kiện nhiễu; kéo hiện bóng linh kiện theo tay', async () => {
    settings.ageGroup = 'cay';
    const w = mountView();
    expect(emptySlots(w)).toHaveLength(6);
    expect(parts(w)).toHaveLength(8);
    expect(parts(w).some((p) => p.find('.emoji').exists())).toBe(false);
    const id = parts(w)[0]!.attributes('data-testid')!.replace('assemble-part-', '');
    w.get(`[data-testid="assemble-part-${id}"]`).element.dispatchEvent(pointer('pointerdown', 0, 0));
    window.dispatchEvent(pointer('pointermove', 40, 40));
    await flushPromises();
    expect(w.get('.floating').text()).toBe(itemOf(id).term);
    window.dispatchEvent(new Event('pointercancel'));
    await flushPromises();
    expect(w.find('.floating').exists()).toBe(false);
    w.unmount();
  });
});
