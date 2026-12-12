import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { TYPING_LESSONS, phrases } from '@study/content';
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

const { createProfile, disposeProgress, flushProgress, initProgress, progress, updateActiveDoc } =
  await import('../progress/store');
const { default: TypingHomeView } = await import('./TypingHomeView.vue');

const at = '2026-12-12T00:00:00.000Z';

async function withLessons(done: Record<string, 1 | 2 | 3>) {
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
  const levels = Object.fromEntries(
    Object.entries(done).map(([id, bestStars]) => [id, { bestStars, firstDoneAt: at }]),
  );
  await updateActiveDoc((doc) => ({ ...doc, introSeen: true, levels }));
}

const lesson = (w: ReturnType<typeof mount>, id: string) => w.get(`[data-testid="typing-lesson-${id}"]`);

beforeEach(() => {
  Object.assign(settings, defaultSettings());
  audio.mock!.said.length = 0;
  audio.mock!.speaker.stop.mockClear();
});

afterEach(async () => {
  await flushProgress();
  disposeProgress();
  useDatabase(null);
  vi.useRealTimers();
});

describe('TypingHomeView (phase-2 design §2.1)', () => {
  it('chưa có hồ sơ: Tomo chào, bài 1 mở, bài sau khoá; "Chơi" vào bài 1; nút quay lại', async () => {
    const w = mount(TypingHomeView);
    expect(audio.mock!.said[0]).toEqual([{ lang: 'vi', text: phrases.typingHello }]);
    expect(w.findAll('.lesson')).toHaveLength(TYPING_LESSONS.length);
    expect(lesson(w, 'typing-l1').attributes('data-state')).toBe('open');
    expect(lesson(w, 'typing-l1').attributes('aria-label')).toBe('Bài 1: phím F, J, bài kế tiếp');
    expect(lesson(w, 'typing-l6').attributes('aria-label')).toBe('Bài 6: gõ từ, khoá');
    expect(lesson(w, 'typing-l6').text()).toContain('Từ');
    expect(lesson(w, 'typing-l2').attributes('aria-disabled')).toBe('true');
    // Bài khoá chạm được: Tomo nói vì sao, không mở
    await lesson(w, 'typing-l2').trigger('click');
    expect(audio.mock!.said.at(-1)).toEqual([{ lang: 'vi', text: phrases.typingLocked }]);
    await w.get('[data-testid="typing-play"]').trigger('click');
    await w.get('[data-testid="typing-home-back"]').trigger('click');
    await w.get('[aria-label="Tomo chào bạn"]').trigger('click');
    expect(w.emitted('play')).toEqual([['typing-l1']]);
    expect(w.emitted('back')).toHaveLength(1);
    expect(audio.mock!.said.at(-1)).toEqual([{ lang: 'vi', text: phrases.typingHello }]);
    w.unmount();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
  });

  it('bài xong có sao và chơi lại được; "Chơi" vào bài mở đầu tiên chưa xong', async () => {
    await withLessons({ 'typing-l1': 3, 'typing-l2': 1 });
    const w = mount(TypingHomeView);
    expect(lesson(w, 'typing-l1').attributes('data-state')).toBe('done');
    expect(lesson(w, 'typing-l1').attributes('aria-label')).toBe('Bài 1: phím F, J, 3 sao');
    expect(lesson(w, 'typing-l1').findAll('.on')).toHaveLength(3);
    expect(lesson(w, 'typing-l3').attributes('data-state')).toBe('open');
    expect(lesson(w, 'typing-l4').attributes('data-state')).toBe('locked');
    await w.get('[data-testid="typing-play"]').trigger('click');
    await lesson(w, 'typing-l1').trigger('click');
    expect(w.emitted('play')).toEqual([['typing-l3'], ['typing-l1']]);
    w.unmount();
  });

  it('xong hết: "Chơi" gõ lại bài tổng hợp (bài cuối)', async () => {
    await withLessons(Object.fromEntries(TYPING_LESSONS.map((l) => [l.id, 2 as const])));
    const w = mount(TypingHomeView);
    await w.get('[data-testid="typing-play"]').trigger('click');
    expect(w.emitted('play')).toEqual([[TYPING_LESSONS.at(-1)!.id]]);
    w.unmount();
  });

  it('Mầm nghe tên nút / số bài rồi mới vào; bấm lại trong lúc đọc thì bỏ qua; rời màn khi đang đọc thì không vào', async () => {
    settings.ageGroup = 'mam';
    await withLessons({ 'typing-l1': 3 });
    const onPlay = vi.fn();
    const w = mount(TypingHomeView, { attrs: { onPlay } });
    await lesson(w, 'typing-l1').trigger('click');
    await flushPromises();
    expect(audio.mock!.said.at(-1)).toEqual([
      { lang: 'vi', text: phrases.typingLesson },
      { lang: 'vi', text: '1' },
    ]);
    expect(onPlay.mock.calls).toEqual([['typing-l1']]);

    vi.useFakeTimers();
    const hang = () => new Promise<void>(() => {});
    audio.mock!.speaker.say.mockImplementationOnce(hang);
    await w.get('[data-testid="typing-play"]').trigger('click');
    await w.get('[data-testid="typing-play"]').trigger('click');
    w.unmount();
    await vi.advanceTimersByTimeAsync(1500);
    expect(onPlay).toHaveBeenCalledTimes(1);
    expect(audio.mock!.speaker.say).toHaveBeenLastCalledWith([{ lang: 'vi', text: phrases.buttonPlay }]);
  });

  it('Mầm xong hết: nghe lời mời gõ lại bài tổng hợp', async () => {
    settings.ageGroup = 'mam';
    await withLessons(Object.fromEntries(TYPING_LESSONS.map((l) => [l.id, 3 as const])));
    const w = mount(TypingHomeView);
    await w.get('[data-testid="typing-play"]').trigger('click');
    await flushPromises();
    expect(audio.mock!.said.at(-1)).toEqual([{ lang: 'vi', text: phrases.typingAllDone }]);
    expect(w.emitted('play')).toEqual([['typing-l18']]);
    w.unmount();
  });
});

describe('TypingHomeView — tốc độ (phase-2 design §2.5, P2-Q8)', () => {
  it('Mầm và Cây không có công tắc đồng hồ; Mầm và Chồi không có Thử thách tốc độ', async () => {
    for (const age of ['mam', 'choi', 'cay'] as const) {
      settings.ageGroup = age;
      const w = mount(TypingHomeView);
      expect(w.find('[data-testid="typing-clock-switch"]').exists()).toBe(age === 'choi');
      expect(w.find('[data-testid="typing-speed"]').exists()).toBe(age === 'cay');
      w.unmount();
    }
  });

  it('Chồi: công tắc "Đếm giờ" mặc định tắt; bấm thì bật / tắt, Tomo nói, lưu theo hồ sơ', async () => {
    settings.ageGroup = 'choi';
    // Chưa có hồ sơ: không có chỗ lưu, bấm không đổi, Tomo không nói
    const bare = mount(TypingHomeView);
    audio.mock!.said.length = 0;
    await bare.get('[data-testid="typing-clock-switch"]').trigger('click');
    expect(audio.mock!.said).toEqual([]);
    bare.unmount();
    await withLessons({});
    const w = mount(TypingHomeView);
    const sw = () => w.get('[data-testid="typing-clock-switch"]');
    expect(sw().attributes('role')).toBe('switch');
    expect(sw().attributes('aria-checked')).toBe('false');
    expect(sw().text()).toContain('Tắt');
    await sw().trigger('click');
    expect(progress.typingClock.on).toBe(true);
    expect(sw().attributes('aria-checked')).toBe('true');
    expect(sw().text()).toContain('Bật');
    expect(audio.mock!.said.at(-1)).toEqual([{ lang: 'vi', text: phrases.typingClockOn }]);
    await sw().trigger('click');
    expect(progress.typingClock.on).toBe(false);
    expect(audio.mock!.said.at(-1)).toEqual([{ lang: 'vi', text: phrases.typingClockOff }]);
    w.unmount();
  });

  it('Cây: chưa xong bài nào thì Tomo nói vì sao, không mở; có bài xong thì mở; hiện kỷ lục', async () => {
    settings.ageGroup = 'cay';
    await withLessons({});
    const w = mount(TypingHomeView);
    expect(w.get('[data-testid="typing-speed-best"]').text()).toBe('Chưa có kỷ lục');
    // Kỷ lục hỏng (ngoài khoảng) coi như chưa có
    await updateActiveDoc((doc) => ({ ...doc, typingBest: { wpm: 999, accuracy: 0.5, at } }));
    await flushPromises();
    expect(w.get('[data-testid="typing-speed-best"]').text()).toBe('Chưa có kỷ lục');
    await w.get('[data-testid="typing-speed"]').trigger('click');
    expect(audio.mock!.said.at(-1)).toEqual([{ lang: 'vi', text: phrases.typingSpeedLocked }]);
    expect(w.emitted('speed')).toBeUndefined();
    await updateActiveDoc((doc) => ({
      ...doc,
      levels: { 'typing-l1': { bestStars: 3, firstDoneAt: at } },
      typingBest: { wpm: 32, accuracy: 0.955, at },
    }));
    await flushPromises();
    expect(w.get('[data-testid="typing-speed-best"]').text()).toBe('Kỷ lục: 32 từ / phút, đúng 96%');
    await w.get('[data-testid="typing-speed"]').trigger('click');
    expect(w.emitted('speed')).toHaveLength(1);
    w.unmount();
  });
});
