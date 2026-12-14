import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import {
  BAKERY_GREETING,
  BAKERY_THANKS,
  COUNTER_READINGS,
  decks,
  phrases,
  showDraftRegions,
  type LearnItem,
  type Level,
} from '@study/content';
import { defaultSettings, settings } from '../../settings';
import { hints, START_HINTS } from '../hints';
import type { LevelResult } from '../result';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../../test/audioMock').createAudioMock>,
}));
vi.mock('../../audio', async () => {
  const { createAudioMock } = await import('../../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const { default: BakeryView } = await import('./BakeryView.vue');

const level: Level = { id: 'ja-r9-l2', game: 'bakery' };
const ja = decks.ja;
const kana = (i: LearnItem) => i.reading ?? i.term;

beforeEach(() => {
  Object.assign(settings, defaultSettings());
  hints.value = START_HINTS;
  audio.mock!.said.length = 0;
  audio.mock!.speaker.say.mockClear();
  audio.mock!.speaker.stop.mockClear();
  // Thực đơn còn draft: chỉ chơi được ở bản xem trước
  showDraftRegions(true);
});
afterEach(() => showDraftRegions(false));

const said = () => audio.mock!.said;
const lastSaid = () => said().at(-1)!;
const mountView = () => mount(BakeryView, { props: { deck: ja, level } });

/** Đơn của khách hiện tại, đọc từ câu khách gần nhất (giọng Nhật): món, số, thẻ số đếm. */
function currentOrder(): { food: LearnItem; count: number; counter: LearnItem }[] {
  const lines = [...said()]
    .reverse()
    .find((turn) => turn.some((s) => s.lang === 'ja' && s.text.endsWith('ください。')))!
    .filter((s) => s.lang === 'ja' && s.text.endsWith('ください。'));
  return lines.map((s) => {
    const [, food, counter] = /^(.+)を (.+) ください。$/.exec(s.text)!;
    const f = ja.items.find((i) => kana(i) === food)!;
    const c = ja.items.find((i) => kana(i) === counter)!;
    const count = (COUNTER_READINGS as readonly string[]).indexOf(counter!) + 1;
    return { food: f, count, counter: c };
  });
}

async function put(w: VueWrapper, id: string, times = 1) {
  for (let i = 0; i < times; i++) await w.get(`[data-testid="bakery-food-${id}"]`).trigger('click');
}

async function solve(w: VueWrapper) {
  for (const line of currentOrder()) await put(w, line.food.id, line.count);
  await w.get('[data-testid="bakery-serve"]').trigger('click');
  await w.get('[data-testid="bakery-next"]').trigger('click');
  await flushPromises();
}

describe('BakeryView', () => {
  it('chào, hướng dẫn, đọc câu khách kèm phụ đề; khay trống thì nhắc; chạm bánh thì đọc tên và đặt lên khay', async () => {
    const w = mountView();
    expect(w.get('h2').text()).toBe('Tiệm Bánh Ông Haru');
    const [line] = currentOrder();
    expect(said()[0]).toEqual([
      BAKERY_GREETING,
      { lang: 'vi', text: phrases.bakeryIntro },
      { lang: 'vi', text: phrases.bakeryHowTo },
      { lang: 'ja', text: `${kana(line!.food)}を ${kana(line!.counter)} ください。` },
      { lang: 'vi', text: expect.stringMatching(/^Cho tôi /), translation: true },
    ]);
    // Khách 1: có phụ đề Nhật + Việt
    const bubble = w.get('[data-testid="bakery-bubble"]');
    expect(bubble.get('[lang="ja"]').text()).toBe(`${kana(line!.food)}を ${kana(line!.counter)} ください。`);
    expect(bubble.text()).toContain('Cho tôi');
    expect(w.find('[data-testid="bakery-peek"]').exists()).toBe(false);
    // Chồi: 4 món trên kệ, có tên tiếng Nhật
    expect(w.findAll('[data-testid^="bakery-food-"]')).toHaveLength(4);
    expect(w.findAll('.food .term')).toHaveLength(4);
    expect(w.text()).toContain('1/5');
    expect(w.text()).toContain('Khay còn trống');

    await w.get('[data-testid="bakery-serve"]').trigger('click');
    expect(lastSaid()).toEqual([{ lang: 'vi', text: phrases.bakeryEmptyTray }]);

    await put(w, line!.food.id);
    expect(lastSaid()).toEqual([{ lang: 'ja', text: kana(line!.food) }]);
    const row = w.get(`[data-testid="bakery-tray-${line!.food.id}"]`);
    expect(row.get('.pile').attributes('aria-label')).toBe(`1 ${line!.food.meaningVi}`);
    await w.get(`[data-testid="bakery-remove-${line!.food.id}"]`).trigger('click');
    expect(w.find(`[data-testid="bakery-tray-${line!.food.id}"]`).exists()).toBe(false);

    await w.get('[data-testid="bakery-replay"]').trigger('click');
    expect(lastSaid()).toHaveLength(2);
    expect(lastSaid()[0]!.lang).toBe('ja');
  });

  it('sai món thì lắc khay, nhắc và đọc lại câu khách; sai số thì Tomo đọc số khách muốn; đúng thì khen, sang khách sau', async () => {
    const w = mountView();
    const [line] = currentOrder();
    const other = w
      .findAll('[data-testid^="bakery-food-"]')
      .map((b) => b.attributes('data-testid')!.slice('bakery-food-'.length))
      .find((id) => id !== line!.food.id)!;
    await put(w, other);
    await w.get('[data-testid="bakery-serve"]').trigger('click');
    expect(w.get('[data-testid="bakery-tray"]').classes()).toContain('fb-shake');
    expect(lastSaid()).toEqual([
      { lang: 'vi', text: phrases.bakeryWrongFood },
      { lang: 'ja', text: `${kana(line!.food)}を ${kana(line!.counter)} ください。` },
    ]);
    await w.get(`[data-testid="bakery-remove-${other}"]`).trigger('click');

    // Sai số: giao số khác số khách gọi
    await put(w, line!.food.id, line!.count === 1 ? 2 : 1);
    await w.get('[data-testid="bakery-serve"]').trigger('click');
    expect(lastSaid()).toEqual([
      { lang: 'vi', text: phrases.bakeryWrongCount },
      { lang: 'ja', text: kana(line!.counter) },
      { lang: 'vi', text: line!.counter.meaningVi, translation: true },
    ]);
    while (w.find(`[data-testid="bakery-tray-${line!.food.id}"]`).exists())
      await w.get(`[data-testid="bakery-remove-${line!.food.id}"]`).trigger('click');
    await put(w, line!.food.id, line!.count);
    await w.get('[data-testid="bakery-serve"]').trigger('click');
    expect(w.get('[data-testid="bakery-tray"]').classes()).toContain('fb-bounce');
    expect(lastSaid()).toEqual([{ lang: 'vi', text: phrases.correct }]);
    expect(w.find('[data-testid="bakery-serve"]').exists()).toBe(false);
    expect(w.get(`[data-testid="bakery-food-${line!.food.id}"]`).attributes('disabled')).toBeDefined();
    expect(w.get(`[data-testid="bakery-remove-${line!.food.id}"]`).attributes('disabled')).toBeDefined();
    expect(w.get('[data-testid="bakery-next"]').text()).toBe('Khách tiếp theo →');

    audio.mock!.speaker.stop.mockClear();
    await w.get('[data-testid="bakery-next"]').trigger('click');
    await flushPromises();
    expect(w.text()).toContain('2/5');
    expect(w.text()).toContain('Khay còn trống');
    // Khách 2 vẫn có phụ đề: câu khách kèm dòng dịch
    expect(lastSaid()).toHaveLength(2);
    expect(w.find('[data-testid="bakery-peek"]').exists()).toBe(false);
  });

  it('từ khách 3 phụ đề ẩn, chạm giữ (hoặc giữ phím) thì hiện và đọc dòng dịch, thả ra thì ẩn', async () => {
    const w = mountView();
    await solve(w);
    await solve(w);
    expect(w.text()).toContain('3/5');
    // Chỉ đọc câu Nhật, không dòng dịch
    expect(lastSaid()).toHaveLength(1);
    const bubble = () => w.get('[data-testid="bakery-bubble"]');
    const shown = () => bubble().find('[lang="ja"]').exists();
    expect(shown()).toBe(false);
    const peek = w.get('[data-testid="bakery-peek"]');
    expect(peek.attributes('aria-label')).toBe('Giữ để xem phụ đề');

    await peek.trigger('pointerdown');
    expect(shown()).toBe(true);
    expect(bubble().text()).toContain('Cho tôi');
    expect(lastSaid()).toEqual([{ lang: 'vi', text: expect.stringMatching(/^Cho tôi /), translation: true }]);
    // Giữ tiếp (sự kiện lặp) thì không đọc lại
    const turns = said().length;
    await peek.trigger('pointerdown');
    expect(said()).toHaveLength(turns);
    await peek.trigger('pointerup');
    expect(shown()).toBe(false);

    for (const leave of ['pointerleave', 'pointercancel', 'blur', 'keyup'] as const) {
      await peek.trigger('pointerdown');
      expect(shown()).toBe(true);
      await peek.trigger(leave);
      expect(shown()).toBe(false);
    }
    await peek.trigger('keydown', { key: ' ' });
    expect(shown()).toBe(true);
    await peek.trigger('keyup', { key: ' ' });
    await peek.trigger('keydown', { key: 'Enter' });
    expect(shown()).toBe(true);
    await peek.trigger('keyup', { key: 'Enter' });
    expect(shown()).toBe(false);

    // Đang giữ mà dùng Đèn Pin (nút gỡ, không nhận thả tay): khách sau vẫn bắt đầu không phụ đề
    await peek.trigger('pointerdown');
    await w.get('[data-testid="bakery-hint"]').trigger('click');
    expect(w.find('[data-testid="bakery-peek"]').exists()).toBe(false);
    await solve(w);
    expect(shown()).toBe(false);

    // Tắt tiếng Việt: phụ đề chỉ còn câu Nhật
    settings.showVietnamese = false;
    await w.get('[data-testid="bakery-peek"]').trigger('pointerdown');
    expect(shown()).toBe(true);
    expect(bubble().text()).not.toContain('Cho tôi');
  });

  it('Đèn Pin: chỉ món của đơn, hiện phụ đề, đọc câu khách kèm dịch; tối đa 2 sao; hết Đèn Pin thì Tomo báo hết', async () => {
    const w = mountView();
    await solve(w);
    await solve(w);
    const [line] = currentOrder();
    await w.get('[data-testid="bakery-hint"]').trigger('click');
    expect(hints.value).toBe(START_HINTS - 1);
    expect(lastSaid()[0]).toEqual({ lang: 'vi', text: phrases.hint });
    expect(lastSaid()).toHaveLength(3);
    expect(w.get(`[data-testid="bakery-food-${line!.food.id}"]`).classes()).toContain('hint');
    expect(w.findAll('.food.hint')).toHaveLength(1);
    expect(w.get('[data-testid="bakery-bubble"]').find('[lang="ja"]').exists()).toBe(true);
    expect(w.find('[data-testid="bakery-peek"]').exists()).toBe(false);
    expect(w.get('[data-testid="bakery-hint"]').attributes('disabled')).toBeDefined();
    await solve(w);

    hints.value = 0;
    await flushPromises();
    const before = said().length;
    await w.get('[data-testid="bakery-hint"]').trigger('click');
    expect(said().slice(before)).toEqual([[{ lang: 'vi', text: phrases.noHints }]]);
    expect(w.findAll('.food.hint')).toHaveLength(0);

    await solve(w);
    await solve(w);
    const result = w.emitted('finish')![0]![0] as LevelResult;
    expect(result).toMatchObject({ levelId: level.id, game: 'bakery', usedHint: true, stars: 2 });
    expect(result.hinted).toEqual([line!.food.id, line!.counter.id]);
  });

  it('bán hết khách thì phát kết quả, Ông Haru cảm ơn sau khi khung kết quả gắn; chơi lại được', async () => {
    const w = mountView();
    for (let i = 0; i < 4; i++) await solve(w);
    for (const line of currentOrder()) await put(w, line.food.id, line.count);
    await w.get('[data-testid="bakery-serve"]').trigger('click');
    expect(w.get('[data-testid="bakery-next"]').text()).toBe('Xong →');
    await w.get('[data-testid="bakery-next"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="result"]').exists()).toBe(true);
    expect(w.text()).toContain('Bạn bán bánh cho 5 khách, sai 0 lần.');
    const result = w.emitted('finish')![0]![0] as LevelResult;
    expect(result).toMatchObject({
      levelId: level.id,
      game: 'bakery',
      stars: 3,
      wrong: [],
      usedHint: false,
      hinted: [],
    });
    expect(result.firstTry.length).toBeGreaterThan(0);
    expect(lastSaid()).toEqual([BAKERY_THANKS, { lang: 'vi', text: phrases.bakeryThanks }]);

    await w.get('[data-testid="result"] .primary').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="result"]').exists()).toBe(false);
    expect(w.text()).toContain('1/5');
    expect(lastSaid()[0]).toEqual(BAKERY_GREETING);
    // Nút "Về đảo" của khung kết quả
    for (let i = 0; i < 5; i++) await solve(w);
    await w.get('[data-testid="result"] .actions button:not(.primary)').trigger('click');
    expect(w.emitted('exit')).toHaveLength(1);
  });

  it('Mầm: 3 món, chỉ hình, ô to; Cây: 6 món, mỗi khách gọi 2 món', () => {
    settings.ageGroup = 'mam';
    const w = mountView();
    expect(w.classes()).toEqual(expect.arrayContaining(['age-mam', 'little']));
    expect(w.findAll('[data-testid^="bakery-food-"]')).toHaveLength(3);
    expect(w.find('.food .term').exists()).toBe(false);
    expect(w.text()).toContain('1/4');
    w.unmount();

    settings.ageGroup = 'cay';
    const c = mountView();
    expect(c.classes()).not.toContain('little');
    expect(c.findAll('[data-testid^="bakery-food-"]')).toHaveLength(6);
    expect(currentOrder()).toHaveLength(2);
    expect(c.get('[data-testid="bakery-bubble"]').findAll('.line')).toHaveLength(2);
  });

  it('thực đơn còn draft ngoài bản xem trước: báo tiệm chưa mở, không đọc, không Đèn Pin; nút quay về phát exit', async () => {
    showDraftRegions(false);
    const w = mountView();
    expect(w.get('[data-testid="bakery-empty"]').text()).toContain('chưa mở cửa');
    expect(w.find('[data-testid="bakery-hint"]').exists()).toBe(false);
    expect(w.find('[data-testid="bakery-replay"]').exists()).toBe(false);
    expect(said()).toEqual([]);
    await w.get('.back').trigger('click');
    expect(w.emitted('exit')).toHaveLength(1);
  });

  it('gỡ màn thì dừng đọc', () => {
    const w = mountView();
    audio.mock!.speaker.stop.mockClear();
    w.unmount();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
  });
});
