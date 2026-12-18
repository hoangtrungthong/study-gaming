import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { decks, phrases, type Level } from '@study/content';
import { defaultSettings, settings } from '../../settings';
import { hints, START_HINTS } from '../hints';
import { FEEDBACK_MS } from '../feedback';
import type { LevelResult } from '../result';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../../test/audioMock').createAudioMock>,
}));
vi.mock('../../audio', async () => {
  const { createAudioMock } = await import('../../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const { default: TypingView } = await import('./TypingView.vue');

const vi_ = (text: string) => ({ lang: 'vi', text });
const en = (text: string) => ({ lang: 'en', text });
const said = () => audio.mock!.said;

const wrappers: VueWrapper[] = [];
function mountLesson(id: string): VueWrapper {
  const level: Level = { id, game: 'typing' };
  const w = mount(TypingView, { props: { deck: decks.ja, level }, attachTo: document.body });
  wrappers.push(w);
  return w;
}

const key = (w: VueWrapper, k: string) => w.get(`[data-testid="qkey-${k}"]`);
const lit = (w: VueWrapper) => w.findAll('[aria-current="true"]').map((b) => b.attributes('data-testid'));
/** Chữ đang chờ: bài phím đọc trên màn, bài từ là chữ đang gạch chân. */
const target = (w: VueWrapper) =>
  (w.find('[data-testid="typing-letter"]').exists()
    ? w.get('[data-testid="typing-letter"]').text()
    : w.get('.char.now').text()
  ).toLowerCase();

/** Gõ đúng mọi chữ còn lại tới hết bài. */
async function typeAll(w: VueWrapper) {
  for (let guard = 0; guard < 200 && !w.find('[data-testid="result"]').exists(); guard++) {
    await key(w, target(w)).trigger('click');
    await flushPromises();
  }
  // Hết vòng mà chưa có bảng kết quả thì báo ngay ở đây, không để lỗi lạ ở bước sau
  expect(w.find('[data-testid="result"]').exists()).toBe(true);
}

beforeEach(() => {
  Object.assign(settings, defaultSettings());
  hints.value = START_HINTS;
  said().length = 0;
  audio.mock!.speaker.stop.mockClear();
});

afterEach(() => {
  while (wrappers.length) wrappers.pop()!.unmount();
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('TypingView — bài phím (phase-2 design §2.4)', () => {
  it('lời đọc theo thứ tự: hướng dẫn, "Tìm phím" + tên chữ + ngón khi gặp phím mới; lần sau chỉ tên chữ', async () => {
    settings.ageGroup = 'choi';
    const w = mountLesson('typing-l1');
    await flushPromises();
    expect(said()[0]).toEqual([vi_(phrases.typingIntro), vi_(phrases.typingFindKey), en('F'), vi_('ngón trỏ trái')]);
    expect(w.get('[data-testid="typing-letter"]').text()).toBe('F');
    // Phím cần gõ luôn sáng; phím chưa học vẫn hiện nhưng không bấm được
    expect(lit(w)).toEqual(['qkey-f']);
    expect(key(w, 'a').attributes('disabled')).toBeDefined();
    expect(key(w, 'j').attributes('disabled')).toBeUndefined();

    await key(w, 'f').trigger('click');
    await flushPromises();
    expect(said().at(-1)).toEqual([vi_(phrases.typingFindKey), en('J'), vi_('ngón trỏ phải')]);
    await key(w, 'j').trigger('click');
    await flushPromises();
    expect(said().at(-1)).toHaveLength(1);
    expect(['F', 'J']).toContain(said().at(-1)![0]!.text);
    expect(w.get('[data-testid="game-progress"]').attributes('aria-valuemax')).toBe('20');
  });

  it('gõ sai: không sang chữ khác, phím đúng nhấp nháy, Tomo đọc lại chữ; xong bài phát finish không có thẻ ôn', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    settings.ageGroup = 'choi';
    const w = mountLesson('typing-l1');
    await flushPromises();
    await key(w, 'j').trigger('click');
    await flushPromises();
    expect(w.get('[data-testid="typing-letter"]').text()).toBe('F');
    expect(w.get('[data-testid="typing-keys"]').classes()).toContain('blink');
    expect(said().at(-1)).toEqual([vi_(phrases.typingFindKey), en('F')]);
    vi.advanceTimersByTime(FEEDBACK_MS);
    await flushPromises();
    expect(w.get('[data-testid="typing-keys"]').classes()).not.toContain('blink');
    vi.useRealTimers();

    await typeAll(w);
    const result = w.emitted('finish')![0]![0] as LevelResult;
    expect(result).toEqual({
      levelId: 'typing-l1',
      game: 'typing',
      stars: 2,
      firstTry: [],
      wrong: [],
      usedHint: false,
    });
    expect(said().at(-1)).toEqual([vi_(phrases.roundWin)]);
    expect(w.get('[data-testid="result"]').text()).toContain('Về Luyện Gõ');
    expect(w.find('[data-testid="qwerty-keyboard"]').exists()).toBe(false);
  });

  it('nhận phím thật theo vị trí phím; Mầm 12 lượt; Nghe lại đọc lại lượt đang gõ', async () => {
    settings.ageGroup = 'mam';
    const w = mountLesson('typing-l1');
    await flushPromises();
    expect(w.get('[data-testid="game-progress"]').attributes('aria-valuemax')).toBe('12');
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', key: 'f' }));
    await flushPromises();
    expect(w.get('[data-testid="typing-letter"]').text()).toBe('J');
    await w.get('[data-testid="typing-replay"]').trigger('click');
    expect(said().at(-1)).toEqual([vi_(phrases.typingFindKey), en('J'), vi_('ngón trỏ phải')]);
    // Bài phím: phím đã sáng nên không có Đèn Pin
    expect(w.find('[data-testid="typing-hint"]').exists()).toBe(false);
  });

  it('Chơi lại: bài mới, đọc lại hướng dẫn; nút thoát phát exit và dừng đọc khi gỡ', async () => {
    const w = mountLesson('typing-l1');
    await flushPromises();
    await typeAll(w);
    said().length = 0;
    await w
      .get('[data-testid="result"]')
      .findAll('button')
      .find((b) => b.text() === 'Chơi lại')!
      .trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="result"]').exists()).toBe(false);
    // Đúng một lời sau khi bấm (hướng dẫn + lượt đầu); đỏ thì in cả danh sách lời để biết lời nào chen vào
    expect(said().map((s) => s[0])).toEqual([vi_(phrases.typingIntro)]);
    expect(w.get('[data-testid="game-back"]').text()).toBe('← Luyện Gõ');
    await w.get('[data-testid="game-back"]').trigger('click');
    expect(w.emitted('exit')).toHaveLength(1);
    audio.mock!.speaker.stop.mockClear();
    w.unmount();
    wrappers.pop();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
  });

  it('mã bài lạ thì chơi bài 1 và ghi kết quả vào bài 1; bài từ chưa có từ nào (bài 6) chơi như bài phím ôn hàng cơ sở', async () => {
    const odd = mountLesson('typing-l99');
    await flushPromises();
    expect(odd.get('[data-testid="typing-letter"]').text()).toBe('F');
    await typeAll(odd);
    expect((odd.emitted('finish')![0]![0] as LevelResult).levelId).toBe('typing-l1');
    said().length = 0;
    const six = mountLesson('typing-l6');
    await flushPromises();
    expect(six.find('[data-testid="typing-word"]').exists()).toBe(false);
    expect(said()[0]![0]).toEqual(vi_(phrases.typingIntro));
    expect('asdfghjkl').toContain(six.get('[data-testid="typing-letter"]').text().toLowerCase());
  });
});

describe('TypingView — bài từ', () => {
  it('đọc từ và nghĩa; phím không sáng; gõ sai thì phím đúng sáng tới khi gõ đúng; xong 6 từ', async () => {
    settings.ageGroup = 'choi';
    const w = mountLesson('typing-l17');
    await flushPromises();
    const word = w.get('[data-testid="typing-word"]').attributes('data-word')!;
    const item = decks.en.items.find((i) => i.term === word)!;
    expect(said()[0]).toEqual([
      vi_(phrases.typingWordsIntro),
      en(item.term),
      { lang: 'vi', text: item.meaningVi, translation: true },
    ]);
    expect(w.text()).toContain(item.meaningVi);
    expect(lit(w)).toEqual([]);

    const first = target(w);
    const wrong = first === 'a' ? 's' : 'a';
    await key(w, wrong).trigger('click');
    await flushPromises();
    expect(lit(w)).toEqual([`qkey-${first}`]);
    expect(said().at(-1)).toEqual([vi_(phrases.typingFindKey), en(first.toUpperCase())]);
    await key(w, first).trigger('click');
    await flushPromises();
    expect(lit(w)).toEqual([]);
    expect(w.get('.char.done').text()).toBe(first);

    await typeAll(w);
    const result = w.emitted('finish')![0]![0] as LevelResult;
    expect(result.game).toBe('typing');
    expect(result.usedHint).toBe(false);
    expect(w.get('[data-testid="game-progress"]').attributes('aria-valuemax')).toBe('6');
  });

  it('Đèn Pin tô sáng phím của chữ đang chờ, tối đa 2 sao; hết Đèn Pin thì không sáng; ẩn tiếng Việt thì không hiện nghĩa', async () => {
    settings.showVietnamese = false;
    const w = mountLesson('typing-l17');
    await flushPromises();
    expect(w.find('.meaning').exists()).toBe(false);
    hints.value = 0;
    await w.get('[data-testid="typing-hint"]').trigger('click');
    await flushPromises();
    expect(lit(w)).toEqual([]);
    expect(said().at(-1)).toEqual([vi_(phrases.noHints)]);

    hints.value = 2;
    await w.get('[data-testid="typing-hint"]').trigger('click');
    await flushPromises();
    expect(lit(w)).toEqual([`qkey-${target(w)}`]);
    expect(w.get('[data-testid="typing-hint"]').attributes('disabled')).toBeDefined();
    await typeAll(w);
    const result = w.emitted('finish')![0]![0] as LevelResult;
    expect(result).toMatchObject({ stars: 2, usedHint: true });
  });
});

describe('TypingView — đồng hồ của Chồi (design §2.5, A-3)', () => {
  let t = 0;

  async function withProfile(age: 'mam' | 'choi' | 'cay', clockOn: boolean) {
    const store = await import('../../progress/store');
    const { memoryDb, memoryStorage } = await import('../../test/progress');
    let n = 0;
    await store.initProgress({
      db: await memoryDb(),
      flush: async () => {},
      onSaveError: () => () => {},
      storage: memoryStorage(),
      channel: null,
      openSavedFile: async () => null,
      persist: async () => {},
      newId: () => `id-${++n}`,
    });
    settings.ageGroup = age;
    await store.createProfile({ ageGroup: age, avatar: 'cat' });
    store.setTypingClock(clockOn);
    return store;
  }

  beforeEach(async () => {
    t = Date.parse('2026-12-12T03:00:00.000Z');
    const { setClock } = await import('../../progress/clock');
    setClock(() => new Date(t));
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  });

  afterEach(async () => {
    const store = await import('../../progress/store');
    const { setClock } = await import('../../progress/clock');
    const { useDatabase } = await import('../../db');
    await store.flushProgress();
    store.disposeProgress();
    useDatabase(null);
    setClock(null);
  });

  /** Gõ đúng hết bài, mỗi phím cách nhau `step` ms trên đồng hồ giả. */
  async function typeTimed(w: VueWrapper, step: number) {
    for (let guard = 0; guard < 200 && !w.find('[data-testid="result"]').exists(); guard++) {
      t += step;
      await key(w, target(w)).trigger('click');
      await flushPromises();
    }
  }

  it('bật đồng hồ: chạy từ phím đầu, xong bài ghi kỷ lục giờ và đọc thời gian; sao vẫn theo lỗi', async () => {
    const store = await withProfile('choi', true);
    const w = mountLesson('typing-l1');
    await flushPromises();
    expect(w.get('[data-testid="typing-clock"]').text()).toContain('0:00');
    expect(w.find('[data-testid="typing-clock-best"]').exists()).toBe(false);
    // Tomo đọc hướng dẫn: chưa bấm phím thì đồng hồ chưa chạy
    t += 5000;
    vi.advanceTimersByTime(250);
    await flushPromises();
    expect(w.get('[data-testid="typing-clock"]').text()).toContain('0:00');
    await key(w, target(w)).trigger('click');
    t += 2000;
    vi.advanceTimersByTime(250);
    await flushPromises();
    expect(w.get('[data-testid="typing-clock"]').text()).toContain('0:02');
    await typeTimed(w, 2000);
    // Phím đầu ở 0, 2 giây trước phím thứ hai, 19 phím sau mỗi phím 2 giây: 40 giây
    expect(w.get('[data-testid="typing-time"]').text()).toContain('0:40');
    expect(w.find('[data-testid="typing-time-record"]').exists()).toBe(true);
    expect(store.progress.typingClock.best).toEqual({ 'typing-l1': 40_000 });
    expect(said().at(-1)).toEqual([
      vi_(phrases.roundWin),
      vi_(phrases.typingTimeIs),
      vi_('40'),
      vi_(phrases.typingSeconds),
      vi_(phrases.typingTimeRecord),
    ]);
    expect((w.emitted('finish')![0]![0] as LevelResult).stars).toBe(3);

    // Chơi lại chậm hơn: không phải kỷ lục; kỷ lục cũ hiện trên đồng hồ
    await w
      .get('[data-testid="result"]')
      .findAll('button')
      .find((b) => b.text() === 'Chơi lại')!
      .trigger('click');
    await flushPromises();
    expect(w.get('[data-testid="typing-clock-best"]').text()).toContain('0:40');
    await typeTimed(w, 3000);
    expect(w.find('[data-testid="typing-time-record"]').exists()).toBe(false);
    expect(said().at(-1)).not.toContainEqual(vi_(phrases.typingTimeRecord));
    expect(store.progress.typingClock.best).toEqual({ 'typing-l1': 40_000 });
  });

  it('đồng hồ tắt, hoặc nhóm không phải Chồi: không hiện, không ghi kỷ lục giờ', async () => {
    for (const [age, on] of [
      ['choi', false],
      ['cay', true],
      ['mam', true],
    ] as const) {
      const store = await withProfile(age, on);
      const w = mountLesson('typing-l1');
      await flushPromises();
      expect(w.find('[data-testid="typing-clock"]').exists()).toBe(false);
      await typeTimed(w, 1000);
      expect(w.find('[data-testid="typing-time"]').exists()).toBe(false);
      expect(store.progress.typingClock.best).toEqual({});
      expect(said().at(-1)).toEqual([vi_(phrases.roundWin)]);
      await store.flushProgress();
      store.disposeProgress();
    }
  });
});
