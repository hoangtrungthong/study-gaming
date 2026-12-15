import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { phrases } from '@study/content';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const { default: SkipResultView } = await import('./SkipResultView.vue');

const spoken = () => audio.mock!.said.at(-1)!.map((s) => s.text);

describe('SkipResultView (engagement Yêu cầu 3)', () => {
  it('đạt: hiện điểm / 12, Tomo đọc điểm và lời khen; nút Bản đồ phát done; rời màn thì dừng giọng', async () => {
    const w = mount(SkipResultView, { props: { score: 10 } });
    expect(w.classes()).toContain('passed');
    expect(w.get('[data-testid="skip-score"]').text()).toBe('10');
    expect(w.get('h1').text()).toContain('/ 12');
    expect(spoken()).toEqual([phrases.skipScoreBefore, '10', phrases.skipScoreAfter, phrases.skipPassed]);
    await w.get('[data-testid="skip-done"]').trigger('click');
    expect(w.emitted('done')).toHaveLength(1);
    audio.mock!.speaker.stop.mockClear();
    w.unmount();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
  });

  it('chưa đạt: lời động viên và hẹn mai thử lại', () => {
    const w = mount(SkipResultView, { props: { score: 9 } });
    expect(w.classes()).not.toContain('passed');
    expect(w.get('[data-testid="skip-verdict"]').text()).toBe(`${phrases.skipFailed} ${phrases.skipTomorrow}`);
    expect(spoken().slice(-2)).toEqual([phrases.skipFailed, phrases.skipTomorrow]);
  });
});
