import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { decks, phrases, type Level, type LevelProgress } from '@study/content';
import { useDatabase } from '../../db';
import { setClock } from '../../progress/clock';
import { defaultSettings, settings } from '../../settings';
import { memoryDb, memoryStorage } from '../../test/progress';
import type { LevelResult } from '../result';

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

const store = await import('../../progress/store');
const { holdGame } = await import('../pause');
const { default: TypingSpeedView } = await import('./TypingSpeedView.vue');

const vi_ = (text: string) => ({ lang: 'vi', text });
const said = () => audio.mock!.said;
let t = 0;

const wrappers: VueWrapper[] = [];
function mountSpeed(): VueWrapper {
  const level: Level = { id: 'typing-speed', game: 'typing' };
  const w = mount(TypingSpeedView, { props: { deck: decks.ja, level }, attachTo: document.body });
  wrappers.push(w);
  return w;
}

async function withProfile(done: string[], typingBest?: { wpm: number; accuracy: number; at: string }) {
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
  await store.createProfile({ ageGroup: 'cay', avatar: 'cat' });
  const levels = Object.fromEntries(
    done.map((id): [string, LevelProgress] => [id, { bestStars: 3, firstDoneAt: '2026-12-01T00:00:00.000Z' }]),
  );
  await store.updateActiveDoc((doc) => ({ ...doc, levels, ...(typingBest ? { typingBest } : {}) }));
}

/** Bài 1–12: hàng cơ sở và hàng trên (vùng đã duyệt có từ chỉ gồm các phím này; hàng cơ sở riêng thì chưa có từ nào). */
const TOP_ROWS = Array.from({ length: 12 }, (_, i) => `typing-l${i + 1}`);

const key = (w: VueWrapper, k: string) => w.get(`[data-testid="qkey-${k}"]`);
const word = (w: VueWrapper) => w.get('[data-testid="typing-speed-word"]').attributes('data-word')!;
const target = (w: VueWrapper) => w.get('.char.now').text();

/** Gõ `count` phím đúng, mỗi phím cách `step` ms trên đồng hồ giả. */
async function typeRight(w: VueWrapper, count: number, step: number) {
  for (let i = 0; i < count; i++) {
    await key(w, target(w)).trigger('click');
    t += step;
  }
  await flushPromises();
}

/** Cho đồng hồ giả chạy `ms` và nhịp kiểm tra giờ chạy theo. */
async function pass(ms: number) {
  t += ms;
  vi.advanceTimersByTime(250);
  await flushPromises();
}

beforeEach(() => {
  Object.assign(settings, defaultSettings(), { ageGroup: 'cay' });
  said().length = 0;
  audio.mock!.speaker.stop.mockClear();
  sfx.playSfx.mockClear();
  t = Date.parse('2026-12-12T03:00:00.000Z');
  setClock(() => new Date(t));
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
});

afterEach(async () => {
  while (wrappers.length) wrappers.pop()!.unmount();
  await store.flushProgress();
  store.disposeProgress();
  useDatabase(null);
  setClock(null);
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('TypingSpeedView (phase-2 design §2.5)', () => {
  it('từ chỉ gồm phím đã học; phím chưa học không bấm được; đọc hướng dẫn và từ; đồng hồ chạy từ phím đầu', async () => {
    await withProfile(TOP_ROWS);
    const w = mountSpeed();
    await flushPromises();
    const first = word(w);
    expect([...first].some((c) => 'zxcvbnm'.includes(c))).toBe(false);
    expect(key(w, 'z').attributes('disabled')).toBeDefined();
    expect(key(w, 'a').attributes('disabled')).toBeUndefined();
    // Phím cần gõ không sáng: thử thách là phần tự nhớ phím
    expect(w.findAll('[aria-current="true"]')).toHaveLength(0);
    const item = decks.en.items.find((i) => i.term === first)!;
    expect(said()[0]![0]).toEqual(vi_(phrases.typingSpeedIntro));
    expect(said()[0]![1]).toEqual({ lang: 'en', text: item.term });
    expect(w.get('[data-testid="game-progress"]').attributes('aria-valuetext')).toBe('1:00');
    expect(w.find('[data-testid="typing-speed-start"]').exists()).toBe(true);

    // Chưa bấm phím: đồng hồ đứng
    await pass(5000);
    expect(w.get('[data-testid="game-progress"]').attributes('aria-valuetext')).toBe('1:00');
    await typeRight(w, 1, 0);
    expect(w.find('[data-testid="typing-speed-start"]').exists()).toBe(false);
    // Đầu lượt từ / phút còn nhảy nhiều: chưa hiện số
    expect(w.get('[data-testid="typing-speed-wpm"]').text()).toBe('– từ / phút');
    await pass(15_000);
    expect(w.get('[data-testid="game-progress"]').attributes('aria-valuetext')).toBe('0:45');
    // Sai: không sang chữ khác, có tiếng sai
    const now = target(w);
    await key(w, now === 'a' ? 's' : 'a').trigger('click');
    expect(target(w)).toBe(now);
    expect(sfx.playSfx).toHaveBeenCalledWith('wrong');
    await w.get('[data-testid="typing-speed-replay"]').trigger('click');
    expect(said().at(-1)).toHaveLength(1);

    // App giữ trò ("Thoát ván này?", app bị ẩn): đồng hồ dừng, phím không tính, không hết giờ dưới lớp phủ
    holdGame(true);
    await flushPromises();
    await key(w, target(w)).trigger('click');
    expect(target(w)).toBe(now);
    await pass(120_000);
    expect(w.find('[data-testid="result"]').exists()).toBe(false);
    expect(w.get('[data-testid="game-progress"]').attributes('aria-valuetext')).toBe('0:45');
    holdGame(false);
    await flushPromises();
    await pass(5000);
    expect(w.get('[data-testid="game-progress"]').attributes('aria-valuetext')).toBe('0:40');
  });

  it('chỉ bấm sai cả lượt: không phải kỷ lục, không ghi; kỷ lục hỏng trong gói không hiện', async () => {
    await withProfile(TOP_ROWS, { wpm: 500, accuracy: 3, at: '2026-12-01T00:00:00.000Z' });
    const w = mountSpeed();
    await flushPromises();
    await key(w, target(w) === 'a' ? 's' : 'a').trigger('click');
    await pass(60_000);
    expect(w.get('[data-testid="result"]').text()).toContain('Bạn gõ 0 từ / phút, đúng 0%.');
    expect(w.find('[data-testid="typing-speed-record"]').exists()).toBe(false);
    expect(w.find('[data-testid="typing-speed-best"]').exists()).toBe(false);
    expect(said().at(-1)).not.toContainEqual(vi_(phrases.typingSpeedRecord));
    expect(store.activeDoc.value!.typingBest!.wpm).toBe(500);
  });

  it('hết 60 giây: từ / phút, độ chính xác, kỷ lục mới lưu vào gói; finish không sao; phím sau đó không tính', async () => {
    await withProfile(TOP_ROWS);
    const w = mountSpeed();
    await flushPromises();
    // 150 chữ đúng + 50 phím sai trong 60 giây: 30 từ / phút, đúng 75%
    for (let i = 0; i < 150; i++) {
      if (i % 3 === 0) await key(w, target(w) === 'a' ? 's' : 'a').trigger('click');
      await key(w, target(w)).trigger('click');
      t += 100;
    }
    await pass(15_000);
    expect(w.get('[data-testid="typing-speed-wpm"]').text()).toBe('60 từ / phút');
    await pass(60_000);
    const result = w.emitted('finish')![0]![0] as LevelResult;
    expect(result).toEqual({
      levelId: 'typing-speed',
      game: 'typing',
      stars: 0,
      firstTry: [],
      wrong: [],
      usedHint: false,
    });
    expect(store.activeDoc.value!.typingBest).toEqual({ wpm: 30, accuracy: 0.75, at: new Date(t).toISOString() });
    expect(w.get('[data-testid="result"]').text()).toContain('Bạn gõ 30 từ / phút, đúng 75%.');
    expect(w.find('[data-testid="result"] .stars').exists()).toBe(false);
    expect(w.find('[data-testid="typing-speed-record"]').exists()).toBe(true);
    expect(said().at(-1)).toEqual([
      vi_(phrases.typingSpeedTimeUp),
      vi_(phrases.typingSpeedIs),
      vi_('30'),
      vi_(phrases.typingSpeedWpm),
      vi_(phrases.typingSpeedAccuracy),
      vi_('75'),
      vi_(phrases.typingSpeedPercent),
      vi_(phrases.typingSpeedRecord),
    ]);
    expect(w.find('[data-testid="qwerty-keyboard"]').exists()).toBe(false);
    expect(w.emitted('finish')).toHaveLength(1);
  });

  it('không phá kỷ lục: hiện kỷ lục cũ; Chơi lại bắt đầu lượt mới; nút thoát; gỡ thì dừng đọc', async () => {
    await withProfile(TOP_ROWS, {
      wpm: 40,
      accuracy: 0.9,
      at: '2026-12-01T00:00:00.000Z',
    });
    const w = mountSpeed();
    await flushPromises();
    await typeRight(w, 25, 100);
    // Phím bấm đúng lúc hết giờ (trước nhịp kiểm tra): không tính, kết thúc ngay
    t += 60_000;
    await key(w, target(w)).trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="result"]').exists()).toBe(true);
    expect(w.get('[data-testid="result"]').text()).toContain('Bạn gõ 5 từ / phút, đúng 100%.');
    expect(w.get('[data-testid="typing-speed-best"]').text()).toBe('Kỷ lục: 40 từ / phút, đúng 90%');
    expect(said().at(-1)).not.toContainEqual(vi_(phrases.typingSpeedRecord));
    expect(store.activeDoc.value!.typingBest!.wpm).toBe(40);
    await pass(1000);
    expect(w.emitted('finish')).toHaveLength(1);

    said().length = 0;
    await w
      .get('[data-testid="result"]')
      .findAll('button')
      .find((b) => b.text() === 'Chơi lại')!
      .trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="result"]').exists()).toBe(false);
    expect(said()[0]![0]).toEqual(vi_(phrases.typingSpeedIntro));
    expect(w.get('[data-testid="game-progress"]').attributes('aria-valuetext')).toBe('1:00');
    expect(w.get('[data-testid="game-back"]').text()).toBe('← Luyện Gõ');
    await w.get('[data-testid="game-back"]').trigger('click');
    expect(w.emitted('exit')).toHaveLength(1);
    w.unmount();
    wrappers.pop();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
  });

  it('mới học vài phím, chưa có từ nào: gõ từng chữ và đọc tên chữ; chưa có hồ sơ thì dùng phím bài 1, không lưu', async () => {
    await withProfile(['typing-l1']);
    const w = mountSpeed();
    await flushPromises();
    expect(['f', 'j']).toContain(word(w));
    expect(said()[0]![1]).toEqual({ lang: 'en', text: word(w).toUpperCase() });
    await store.flushProgress();
    store.disposeProgress();

    const bare = mountSpeed();
    await flushPromises();
    expect(['f', 'j']).toContain(word(bare));
    await typeRight(bare, 5, 100);
    await pass(60_000);
    expect(bare.find('[data-testid="typing-speed-record"]').exists()).toBe(false);
    expect(bare.find('[data-testid="typing-speed-best"]').exists()).toBe(false);
  });
});
