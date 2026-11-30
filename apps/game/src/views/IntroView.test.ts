import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { phrases, type SpeechSegment } from '@study/content';
import { useDatabase } from '../db';
import { activeDoc, createProfile, disposeProgress, flushProgress, initProgress } from '../progress/store';
import { memoryDb } from '../test/progress';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const { default: IntroView } = await import('./IntroView.vue');

/** Giữ lượt đọc đang chạy: test tự gọi `onSegment` và tự kết thúc lượt đọc. */
function holdSpeech() {
  const held = { onSegment: (_i: number) => {}, finish: () => {} };
  audio.mock!.speaker.say.mockImplementationOnce(
    (_segments: SpeechSegment[], onSegment?: (i: number) => void) =>
      new Promise<void>((resolve) => {
        held.onSegment = (i) => onSegment?.(i);
        held.finish = resolve;
      }),
  );
  return held;
}

async function startStore(withProfile = true) {
  let n = 0;
  await initProgress({
    db: await memoryDb(),
    flush: async () => {},
    onSaveError: () => () => {},
    storage: null,
    channel: null,
    openSavedFile: async () => null,
    persist: async () => {},
    newId: () => `id-${++n}`,
  });
  if (withProfile) await createProfile({ ageGroup: 'mam', avatar: 'cat' });
}

beforeEach(() => {
  audio.mock!.said.length = 0;
  audio.mock!.speaker.stop.mockClear();
});

afterEach(async () => {
  await flushProgress();
  disposeProgress();
  useDatabase(null);
  document.body.innerHTML = '';
});

describe('IntroView', () => {
  it('Tomo đọc lời mở đầu theo thứ tự, có câu chào ba thứ tiếng; xem hết thì ghi đã xem và hiện nút Bắt đầu', async () => {
    await startStore();
    expect(activeDoc.value!.introSeen).toBe(false);
    const w = mount(IntroView, { attachTo: document.body });
    await flushPromises();
    expect(audio.mock!.said[0]).toEqual([
      { lang: 'vi', text: phrases.introIslands },
      { lang: 'vi', text: phrases.introStorm },
      { lang: 'vi', text: phrases.introBeach },
      { lang: 'en', text: 'Hello?' },
      { lang: 'ja', text: 'こんにちは?' },
      { lang: 'vi', text: phrases.introGreeting },
      { lang: 'vi', text: phrases.introJourney },
    ]);
    expect(activeDoc.value!.introSeen).toBe(true);
    expect(w.get('[data-testid="intro-frame"]').attributes('data-frame')).toBe('3');
    expect(w.get('[data-testid="intro-subtitle"]').text()).toBe(phrases.introJourney);
    expect(document.activeElement).toBe(w.get('[data-testid="intro-start"]').element);
    expect(w.find('[data-testid="intro-skip"]').exists()).toBe(true);

    await w.get('[data-testid="intro-replay"]').trigger('click');
    await flushPromises();
    expect(audio.mock!.said).toHaveLength(2);

    await w.get('[data-testid="intro-start"]').trigger('click');
    expect(w.emitted('done')).toHaveLength(1);
  });

  it('khung hình và phụ đề đổi theo câu đang đọc; chữ ngoại ngữ có lang', async () => {
    await startStore();
    const held = holdSpeech();
    const w = mount(IntroView);
    await flushPromises();
    held.onSegment(0);
    await w.vm.$nextTick();
    expect(w.get('[data-testid="intro-frame"]').attributes('data-frame')).toBe('0');
    expect(w.get('[data-testid="intro-subtitle"]').attributes('lang')).toBe('vi');
    held.onSegment(4);
    await w.vm.$nextTick();
    expect(w.get('[data-testid="intro-frame"]').attributes('data-frame')).toBe('2');
    expect(w.get('[data-testid="intro-subtitle"]').attributes('lang')).toBe('ja');
    expect(w.get('[data-testid="intro-subtitle"]').text()).toBe('こんにちは?');
    expect(w.find('[data-testid="intro-start"]').exists()).toBe(false);
    held.finish();
    await flushPromises();
    expect(w.find('[data-testid="intro-start"]').exists()).toBe(true);
  });

  it('Đọc xong giọng báo đoạn -1: giữ khung và phụ đề cuối, không lỗi', async () => {
    await startStore();
    const held = holdSpeech();
    const w = mount(IntroView);
    await flushPromises();
    held.onSegment(6);
    await w.vm.$nextTick();
    held.onSegment(-1);
    held.finish();
    await flushPromises();
    expect(w.get('[data-testid="intro-frame"]').attributes('data-frame')).toBe('3');
    expect(w.get('[data-testid="intro-subtitle"]').text()).toBe(phrases.introJourney);
    expect(w.find('[data-testid="intro-start"]').exists()).toBe(true);
  });

  it('Bỏ qua giữa chừng: dừng đọc, ghi đã xem, phát done; lượt đọc kết thúc sau đó không hiện nút Bắt đầu', async () => {
    await startStore();
    const held = holdSpeech();
    const w = mount(IntroView);
    await w.get('[data-testid="intro-skip"]').trigger('click');
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
    expect(activeDoc.value!.introSeen).toBe(true);
    expect(w.emitted('done')).toHaveLength(1);
    held.finish();
    await flushPromises();
    expect(w.find('[data-testid="intro-start"]').exists()).toBe(false);
  });

  it('xem lại khi đã xem thì không ghi lại; chưa có hồ sơ thì vẫn chạy; gỡ màn thì dừng đọc', async () => {
    await startStore();
    mount(IntroView).unmount();
    await flushPromises();
    // Gỡ màn khi đang đọc thì chưa coi là xem hết
    expect(activeDoc.value!.introSeen).toBe(false);
    mount(IntroView);
    await flushPromises();
    const seen = activeDoc.value;
    expect(seen!.introSeen).toBe(true);
    const again = mount(IntroView);
    await flushPromises();
    await again.get('[data-testid="intro-skip"]').trigger('click');
    expect(activeDoc.value).toBe(seen);

    await flushProgress();
    disposeProgress();
    await startStore(false);
    const held = holdSpeech();
    const w = mount(IntroView);
    w.unmount();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
    held.finish();
    await flushPromises();
    expect(activeDoc.value).toBeNull();
  });
});
