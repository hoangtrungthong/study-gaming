import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { phrases, viSegment } from '@study/content';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const { default: GameHoldDialog } = await import('./GameHoldDialog.vue');

const wrappers: VueWrapper[] = [];
afterEach(() => {
  wrappers.splice(0).forEach((w) => w.unmount());
  audio.mock!.speaker.say.mockClear();
});

function open(kind: 'quit' | 'resume') {
  const w = mount(GameHoldDialog, { props: { kind }, attachTo: document.body });
  wrappers.push(w);
  return w;
}

describe('GameHoldDialog', () => {
  it('"Thoát ván này?": Tomo đọc to, focus nút Ở lại; Ở lại / Esc / Thoát phát đúng sự kiện', async () => {
    const w = open('quit');
    expect(w.get('h2').text()).toBe(phrases.quitAsk);
    expect(audio.mock!.speaker.say).toHaveBeenCalledWith([viSegment(phrases.quitAsk)]);
    expect(document.activeElement).toBe(w.get('[data-testid="hold-stay"]').element);
    expect(w.get('[data-testid="hold-stay"]').text()).toBe(phrases.buttonStay);
    await w.get('[data-testid="hold-stay"]').trigger('click');
    await w.get('[data-testid="game-hold-quit"]').trigger('keydown', { key: 'Escape' });
    await w.get('[data-testid="hold-quit"]').trigger('click');
    expect(w.emitted('stay')).toHaveLength(2);
    expect(w.emitted('quit')).toHaveLength(1);
  });

  it('"Chơi tiếp": chỉ một nút, không tự đọc lúc mở (app có thể đang ẩn)', async () => {
    const w = open('resume');
    expect(w.get('h2').text()).toBe(phrases.resumeAsk);
    expect(w.find('[data-testid="hold-quit"]').exists()).toBe(false);
    expect(audio.mock!.speaker.say).not.toHaveBeenCalled();
    await w.get('[data-testid="hold-stay"]').trigger('click');
    expect(w.get('[data-testid="hold-stay"]').text()).toBe(phrases.buttonResume);
    expect(w.emitted('stay')).toHaveLength(1);
  });
});
