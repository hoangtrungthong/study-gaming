import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { phrases, type SpeechSegment } from '@study/content';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const { default: IslandEndView } = await import('./IslandEndView.vue');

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

const LINES = [
  phrases.islandEndRain,
  phrases.islandEndRainbow,
  phrases.islandEndCloudSorry,
  phrases.islandEndCloudAsk,
  phrases.islandEndTomoYes,
  phrases.islandEndCloudReview,
  phrases.islandEndThanks,
];

beforeEach(() => {
  audio.mock!.said.length = 0;
  audio.mock!.speaker.stop.mockClear();
});

afterEach(() => {
  document.body.innerHTML = '';
});

describe('IslandEndView', () => {
  it('Tomo đọc cả cảnh bằng tiếng Việt theo thứ tự; xong thì focus nút Về đảo, xem lại được', async () => {
    const w = mount(IslandEndView, { props: { subject: 'ja' }, attachTo: document.body });
    await flushPromises();
    expect(audio.mock!.said[0]).toEqual(LINES.map((text) => ({ lang: 'vi', text })));
    expect(w.get('h2').text()).toBe('Đảo Hoa Anh Đào: Bóng Quên làm bạn');
    expect(w.get('[data-testid="island-end-frame"]').attributes('data-frame')).toBe('3');
    expect(w.get('[data-testid="island-end-subtitle"]').text()).toContain(phrases.islandEndThanks);
    expect(document.activeElement).toBe(w.get('[data-testid="island-end-done"]').element);

    await w.get('[data-testid="island-end-replay"]').trigger('click');
    await flushPromises();
    expect(audio.mock!.said).toHaveLength(2);

    await w.get('[data-testid="island-end-done"]').trigger('click');
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
    expect(w.emitted('done')).toHaveLength(1);
  });

  it('khung và tên người nói đổi theo câu đang đọc; lời dẫn không có tên; -1 giữ câu cuối', async () => {
    const held = holdSpeech();
    const w = mount(IslandEndView, { props: { subject: 'en' } });
    await flushPromises();
    expect(w.get('[data-testid="island-end-frame"]').attributes('data-frame')).toBe('0');
    expect(w.find('[data-testid="island-end-who"]').exists()).toBe(false);
    expect(w.get('.scene').attributes('aria-label')).toBe('Bóng Quên tan thành mưa');
    held.onSegment(2);
    await w.vm.$nextTick();
    expect(w.get('[data-testid="island-end-frame"]').attributes('data-frame')).toBe('2');
    expect(w.get('[data-testid="island-end-who"]').text()).toBe('Bóng Quên');
    held.onSegment(4);
    await w.vm.$nextTick();
    expect(w.get('[data-testid="island-end-who"]').text()).toBe('Tomo');
    expect(w.find('[data-testid="island-end-done"]').exists()).toBe(false);
    held.onSegment(-1);
    held.finish();
    await flushPromises();
    expect(w.get('[data-testid="island-end-subtitle"]').text()).toContain(phrases.islandEndTomoYes);
    expect(w.find('[data-testid="island-end-done"]').exists()).toBe(true);
  });

  it('Bỏ qua giữa chừng: dừng đọc, phát done; lượt đọc kết thúc sau đó không hiện nút; gỡ màn thì dừng đọc', async () => {
    const held = holdSpeech();
    const w = mount(IslandEndView, { props: { subject: 'it' } });
    expect(w.get('h2').text()).toBe('Đảo Mạch Điện: Bóng Quên làm bạn');
    await w.get('[data-testid="island-end-skip"]').trigger('click');
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
    expect(w.emitted('done')).toHaveLength(1);
    held.finish();
    await flushPromises();
    expect(w.find('[data-testid="island-end-done"]').exists()).toBe(false);

    audio.mock!.speaker.stop.mockClear();
    mount(IslandEndView, { props: { subject: 'en' } }).unmount();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
  });
});
