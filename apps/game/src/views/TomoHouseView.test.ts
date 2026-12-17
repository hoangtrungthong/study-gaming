import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { decorFile, phrases } from '@study/content';
import { useDatabase } from '../db';
import { defaultSettings, settings } from '../settings';
import { memoryDb, memoryStorage } from '../test/progress';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const {
  activeDoc,
  createProfile,
  disposeProgress,
  flushProgress,
  initProgress,
  placeActiveDecor,
  progress,
  updateActiveDoc,
} = await import('../progress/store');
const { default: TomoHouseView } = await import('./TomoHouseView.vue');

const at = '2026-12-14T00:00:00.000Z';
const regionDone = (...regionIds: string[]) =>
  Object.fromEntries(
    regionIds.flatMap((r) => [1, 2, 3, 4, 5, 6].map((n) => [`${r}-l${n}`, { bestStars: 3 as const, firstDoneAt: at }])),
  );

/** Hồ sơ của nhóm đang đặt trong `settings`, đã xong các vùng `regionIds`. */
async function withProfile(...regionIds: string[]) {
  let n = 0;
  await initProgress({
    db: await memoryDb(),
    flush: async () => {},
    onSaveError: () => () => {},
    storage: memoryStorage(),
    channel: null,
    openSavedFile: async () => null,
    persist: async () => {},
    newId: () => `id-${++n}`,
  });
  await createProfile({ ageGroup: settings.ageGroup, avatar: 'cat' });
  await updateActiveDoc((doc) => ({ ...doc, introSeen: true, levels: regionDone(...regionIds) }));
}

const vi_ = (text: string) => ({ lang: 'vi', text });
const slot = (w: ReturnType<typeof mount>, id: string) => w.get(`[data-testid="house-slot-${id}"]`);
const item = (w: ReturnType<typeof mount>, id: string) => w.get(`[data-testid="house-item-${id}"]`);

beforeEach(() => {
  Object.assign(settings, defaultSettings());
  audio.mock!.said.length = 0;
  audio.mock!.speaker.stop.mockClear();
});

afterEach(async () => {
  await flushProgress();
  disposeProgress();
  useDatabase(null);
});
// Đăng ký sau nên chạy trước afterEach ở trên: mọi thẻ được gỡ trước khi kho tiến độ đóng (cả thẻ của ca quên `unmount`)
enableAutoUnmount(afterEach);

describe('TomoHouseView (phase-2 design §7.2)', () => {
  it('chưa có đồ: Tomo chào; đủ ô; chạm ô thì đọc tên ô và lời "chưa có đồ"; đồ chưa có mờ, chạm thì nói cách nhận', async () => {
    await withProfile();
    const w = mount(TomoHouseView);
    expect(audio.mock!.said[0]).toEqual([vi_(phrases.houseHello)]);
    expect(w.findAll('.slot')).toHaveLength(decorFile.slots.length);
    expect(slot(w, 'wall-left').attributes('aria-label')).toBe('Tường trái: trống');
    expect(w.find('[data-testid="house-tray"]').exists()).toBe(false);

    await slot(w, 'wall-left').trigger('click');
    expect(slot(w, 'wall-left').attributes('aria-pressed')).toBe('true');
    expect(audio.mock!.said.at(-1)).toEqual([vi_('Tường trái'), vi_(phrases.houseSlotEmpty)]);
    // Chỉ đồ của vùng người chơi thấy: vùng draft (en-r4) không hiện
    expect(w.find('[data-testid="house-item-en-r4-boss"]').exists()).toBe(false);
    expect(item(w, 'en-r1-region').attributes('data-state')).toBe('locked');
    // Đồ khoá vẫn chạm được (Tomo nói cách nhận): không `aria-disabled`, trạng thái nằm trong tên như trò khoá ở Chơi tự do
    expect(item(w, 'en-r1-region').attributes('aria-disabled')).toBeUndefined();
    expect(item(w, 'en-r1-region').attributes('aria-label')).toBe('Mỏ neo, chưa có');
    expect(item(w, 'en-r1-region').classes()).toContain('locked');
    expect(item(w, 'en-r1-region').find('.lock').exists()).toBe(true);
    await item(w, 'en-r1-region').trigger('click');
    expect(audio.mock!.said.at(-1)).toEqual([
      vi_(phrases.houseLockedRegion),
      vi_('Bến Cảng ABC'),
      vi_(phrases.houseLockedTail),
    ]);

    await w.get('[aria-label="Tomo chào bạn"]').trigger('click');
    expect(audio.mock!.said.at(-1)).toEqual([vi_(phrases.houseHello)]);
    await w.get('[data-testid="house-back"]').trigger('click');
    expect(w.emitted('back')).toHaveLength(1);
    w.unmount();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
  });

  it('Chồi: đồ đã có đứng đầu dải, chạm để bày (đọc tên), "Cất đi" để cất; đồ trùm / đồ thưởng nói cách nhận', async () => {
    await withProfile('en-r1');
    const w = mount(TomoHouseView);
    await slot(w, 'wall-left').trigger('click');
    // Ô có đồ đã có: chỉ đọc tên ô
    expect(audio.mock!.said.at(-1)).toEqual([vi_('Tường trái')]);
    expect(w.findAll('.item')[0]!.attributes('data-testid')).toBe('house-item-en-r1-region');
    expect(item(w, 'en-r1-region').attributes('data-state')).toBe('owned');
    expect(item(w, 'en-r1-region').text()).toContain('Mỏ neo');
    expect(w.find('[data-testid="house-put-away"]').exists()).toBe(false);

    await item(w, 'en-r1-region').trigger('click');
    expect(activeDoc.value!.decor!.room['wall-left']).toBe('en-r1-region');
    expect(audio.mock!.said.at(-1)).toEqual([vi_('Mỏ neo')]);
    expect(slot(w, 'wall-left').attributes('aria-label')).toBe('Tường trái: Mỏ neo');
    expect(slot(w, 'wall-left').find('img').attributes('data-emoji')).toBe('⚓');
    expect(item(w, 'en-r1-region').classes()).toContain('placed');

    await w.get('[data-testid="house-put-away"]').trigger('click');
    expect(activeDoc.value!.decor!.room['wall-left']).toBeUndefined();
    expect(audio.mock!.said.at(-1)).toEqual([vi_(phrases.housePutAway)]);
    expect(slot(w, 'wall-left').attributes('aria-label')).toBe('Tường trái: trống');

    await slot(w, 'shelf').trigger('click');
    await item(w, 'en-r1-boss').trigger('click');
    expect(audio.mock!.said.at(-1)).toEqual([
      vi_(phrases.houseLockedBoss),
      vi_('Bến Cảng ABC'),
      vi_(phrases.houseLockedTail),
    ]);
    await slot(w, 'table').trigger('click');
    await item(w, 'en-r1-bonus').trigger('click');
    expect(audio.mock!.said.at(-1)).toEqual([vi_(phrases.houseLockedBonus), vi_('Bến Cảng ABC')]);
    expect(activeDoc.value!.decor!.room.table).toBeUndefined();
    w.unmount();
  });

  it('kho chưa nạp xong: phòng chỉ có khung (không "trống", không chạm, không dải đồ); nạp xong thì ô đang có đồ đọc đúng tên', async () => {
    const w = mount(TomoHouseView, { props: { focusSlot: 'wall-left' } });
    const room = w.get('[data-testid="house-room"]');
    expect(room.attributes('aria-busy')).toBe('true');
    expect(w.get('[data-testid="house-loading"]').text()).toBe('Đang mở phòng…');
    expect(room.findAll('.slot.loading')).toHaveLength(decorFile.slots.length);
    expect(room.findAll('.slot.loading').every((s) => s.attributes('aria-hidden') === 'true')).toBe(true);
    expect(room.findAll('button')).toHaveLength(0);
    expect(room.find('[aria-label]').exists()).toBe(false);
    expect(room.text()).not.toContain('trống');
    expect(room.text()).not.toContain('＋');
    // Ô chọn sẵn từ "Bày ngay": chưa hiện dải đồ (chưa biết đồ nào đã có)
    expect(w.find('[data-testid="house-tray"]').exists()).toBe(false);

    await withProfile('en-r1');
    placeActiveDecor('wall-left', 'en-r1-region');
    await flushPromises();
    expect(room.attributes('aria-busy')).toBeUndefined();
    expect(w.find('[data-testid="house-loading"]').exists()).toBe(false);
    expect(slot(w, 'wall-left').attributes('aria-label')).toBe('Tường trái: Mỏ neo');
    expect(item(w, 'en-r1-region').attributes('data-state')).toBe('owned');
    w.unmount();
  });

  it('không mở được kho (storeOff): không chờ mãi, phòng trống thật và chạm được', async () => {
    progress.storeOff = true;
    const w = mount(TomoHouseView);
    expect(w.get('[data-testid="house-room"]').attributes('aria-busy')).toBeUndefined();
    expect(slot(w, 'wall-left').attributes('aria-label')).toBe('Tường trái: trống');
    await slot(w, 'wall-left').trigger('click');
    expect(w.find('[data-testid="house-tray"]').exists()).toBe(true);
    w.unmount();
  });

  it('đồ đã có của vùng đang ẩn (draft) vẫn hiện; ô chọn sẵn khi mở từ "Bày ngay", ô lạ thì không chọn', async () => {
    await withProfile('en-r3');
    const w = mount(TomoHouseView, { props: { focusSlot: 'wall-right' } });
    expect(audio.mock!.said[0]).toEqual([vi_(phrases.houseHello), vi_('Tường phải')]);
    expect(w.get('[data-testid="house-tray"]').attributes('aria-label')).toBe('Đồ cho Tường phải');
    expect(item(w, 'en-r3-region').attributes('data-state')).toBe('owned');
    w.unmount();

    const other = mount(TomoHouseView, { props: { focusSlot: 'roof' } });
    expect(other.find('[data-testid="house-tray"]').exists()).toBe(false);
    other.unmount();
  });

  it('đồ của tuần (learning-loop 9.2, LL-W3): chưa có thì hiện khoá, chạm thì Tomo nói cách nhận; nhận ở rương tuần thì bày được', async () => {
    await withProfile();
    const none = mount(TomoHouseView, { props: { focusSlot: 'ceiling' } });
    expect(item(none, 'week-1').attributes('data-state')).toBe('locked');
    expect(item(none, 'week-1').attributes('aria-label')).toBe('Đèn trăng, chưa có');
    await item(none, 'week-1').trigger('click');
    expect(audio.mock!.said.at(-1)).toEqual([vi_(phrases.houseLockedWeek)]);
    expect(activeDoc.value!.decor?.room ?? {}).not.toHaveProperty('ceiling');
    none.unmount();
    await updateActiveDoc((doc) => ({ ...doc, claims: { 'week:2026-12-14': { at, hints: 3, decor: ['week-1'] } } }));
    const w = mount(TomoHouseView, { props: { focusSlot: 'ceiling' } });
    expect(item(w, 'week-1').attributes('data-state')).toBe('owned');
    await item(w, 'week-1').trigger('click');
    expect(activeDoc.value!.decor?.room).toMatchObject({ ceiling: 'week-1' });
  });

  it('Mầm: đồ của tuần chưa có cũng hiện khoá, cùng một câu nói cách nhận', async () => {
    settings.ageGroup = 'mam';
    await withProfile();
    const w = mount(TomoHouseView, { props: { focusSlot: 'shelf' } });
    await item(w, 'week-2').trigger('click');
    expect(audio.mock!.said.at(-1)).toEqual([vi_(phrases.houseLockedWeek)]);
  });

  it('Mầm: chỉ hình và giọng (không chữ tên); đồ thưởng nói "Xong vùng"; nghe "Quay lại" rồi mới rời', async () => {
    settings.ageGroup = 'mam';
    await withProfile();
    const w = mount(TomoHouseView);
    expect(w.find('.slot-name').exists()).toBe(false);
    await slot(w, 'table').trigger('click');
    expect(w.find('.item .name').exists()).toBe(false);
    await item(w, 'en-r1-bonus').trigger('click');
    expect(audio.mock!.said.at(-1)).toEqual([
      vi_(phrases.houseLockedRegion),
      vi_('Bến Cảng ABC'),
      vi_(phrases.houseLockedTail),
    ]);

    await w.get('[data-testid="house-back"]').trigger('click');
    await flushPromises();
    expect(audio.mock!.said.at(-1)).toEqual([vi_(phrases.buttonBack)]);
    expect(w.emitted('back')).toHaveLength(1);
    w.unmount();
  });

  it('Mầm bấm lại trong lúc đọc tên nút thì bỏ qua; rời màn khi đang đọc thì không phát "back"', async () => {
    settings.ageGroup = 'mam';
    const onBack = vi.fn();
    const w = mount(TomoHouseView, { attrs: { onBack } });
    vi.useFakeTimers();
    try {
      audio.mock!.speaker.say.mockImplementationOnce(() => new Promise<void>(() => {}));
      const calls = audio.mock!.speaker.say.mock.calls.length;
      await w.get('[data-testid="house-back"]').trigger('click');
      await w.get('[data-testid="house-back"]').trigger('click');
      expect(audio.mock!.speaker.say.mock.calls.length).toBe(calls + 1);
      w.unmount();
      await vi.advanceTimersByTimeAsync(1500);
      expect(onBack).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('vùng chạm theo nhóm tuổi (UI-7): ô và đồ tối thiểu `--touch` cả hai chiều (Mầm 80 px, tokens.test.ts)', () => {
    const source = readFileSync(`${import.meta.dirname}/TomoHouseView.vue`, 'utf8');
    const css = source.slice(source.indexOf('<style scoped>'));
    for (const selector of ['.slot', '.item']) {
      const start = css.indexOf(`\n${selector} {`);
      expect(start, selector).toBeGreaterThan(0);
      const rule = css.slice(start, css.indexOf('}', start));
      expect(rule, selector).toContain('min-height: var(--touch);');
      expect(rule, selector).toContain('min-width: var(--touch);');
    }
  });
});
