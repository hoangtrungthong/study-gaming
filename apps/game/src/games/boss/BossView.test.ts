import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { decks, phrases, type Level } from '@study/content';
import { defaultSettings, settings } from '../../settings';
import { hintLimit, hints, hintsShown, START_HINTS } from '../hints';
import type { LevelResult } from '../result';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../../test/audioMock').createAudioMock>,
}));
vi.mock('../../audio', async () => {
  const { createAudioMock } = await import('../../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

// Màn của từng đợt thay bằng màn giả: test luật trận, không chơi lại từng trò (mỗi trò có test `wave` riêng).
vi.mock('../registry', async () => {
  const { defineComponent, h } = await import('vue');
  const Stub = defineComponent({
    props: { deck: Object, level: Object, wave: Object },
    emits: ['finish', 'lose', 'exit'],
    setup(props, { emit }) {
      const result = (): LevelResult => ({
        game: (props.level as Level).game,
        stars: 3,
        firstTry: ['a'],
        wrong: (props.level as Level).game === 'rain' ? ['b'] : [],
        usedHint: false,
      });
      return () =>
        h('div', { 'data-testid': 'wave-view', 'data-game': (props.level as Level).game }, [
          h('pre', { 'data-testid': 'wave-props' }, JSON.stringify(props.wave)),
          h('button', { 'data-testid': 'wave-win', onClick: () => emit('finish', result()) }),
          h('button', { 'data-testid': 'wave-lose', onClick: () => emit('lose') }),
          h('button', { 'data-testid': 'wave-exit', onClick: () => emit('exit') }),
        ]);
    },
  });
  return { gameInfo: (kind: string) => ({ kind, nameVi: `Trò ${kind}`, icon: '🎲', view: Stub }) };
});

const { default: BossView } = await import('./BossView.vue');

const level: Level = { id: 'en-r1-l7', game: 'boss', kind: 'boss' };

beforeEach(() => {
  Object.assign(settings, defaultSettings());
  hints.value = START_HINTS;
  audio.mock!.said.length = 0;
});
afterEach(() => {
  hintLimit.value = null;
});

const said = () => audio.mock!.said;
const lastSaid = () => said().at(-1)!;
const mountView = (lv: Level = level) =>
  mount(BossView, { props: { deck: decks.en, level: lv }, attachTo: document.body });

async function click(w: VueWrapper, id: string) {
  await w.get(`[data-testid="${id}"]`).trigger('click');
  await flushPromises();
}

/** Thắng hết các đợt trước đợt mưa (Chồi: 3 đợt). */
async function toRain(w: VueWrapper, start = true) {
  if (start) await click(w, 'boss-start');
  while (w.get('[data-testid="wave-view"]').attributes('data-game') !== 'rain') {
    await click(w, 'wave-win');
    await click(w, 'boss-next');
  }
}

describe('BossView', () => {
  it('Bóng Quên xuất hiện: đọc lời mở, hiện các đợt và giới hạn 3 Đèn Pin; Bắt đầu thì vào đợt 1', async () => {
    settings.ageGroup = 'choi';
    const w = mountView();
    expect(said()[0]).toEqual([{ lang: 'vi', text: phrases.bossIntro }]);
    expect(w.get('h2').text()).toBe('Màn Trùm');
    const plan = w.findAll('.plan li');
    expect(plan).toHaveLength(4);
    expect(plan.at(-1)!.text()).toContain('Trò rain');
    expect(w.text()).toContain('tối đa 3 Đèn Pin');
    expect(hintLimit.value).toBe(3);
    expect(hintsShown.value).toBe(3);

    await click(w, 'boss-start');
    expect(w.get('[data-testid="boss-strip"]').text()).toContain('Đợt 1/4');
    // Đợt trò: ít lượt hơn theo tuổi, Bóng Quên che hình (B-2)
    expect(JSON.parse(w.get('[data-testid="wave-props"]').text())).toEqual({ rounds: 5, noPictures: true });
    w.unmount();
    expect(hintLimit.value).toBeNull();
  });

  it('xong một đợt: bảng giữa đợt đọc lời Bóng Quên nhỏ đi; trước đợt mưa thì báo mưa; đợt mưa theo giây', async () => {
    settings.ageGroup = 'choi';
    const w = mountView();
    await click(w, 'boss-start');
    await click(w, 'wave-win');
    expect(w.find('[data-testid="wave-view"]').exists()).toBe(false);
    expect(lastSaid()).toEqual([{ lang: 'vi', text: phrases.bossWaveDone }]);
    expect(document.activeElement).toBe(w.get('[data-testid="boss-panel"]').element);
    expect(w.get('[data-testid="game-progress"]').attributes('aria-valuetext')).toBe('Đợt 1/4');
    await click(w, 'boss-next');
    expect(w.get('[data-testid="boss-strip"]').text()).toContain('Đợt 2/4');
    await click(w, 'wave-win');
    await click(w, 'boss-next');
    await click(w, 'wave-win');
    expect(lastSaid()).toEqual([{ lang: 'vi', text: phrases.bossRain }]);
    await click(w, 'boss-next');
    expect(w.get('[data-testid="wave-view"]').attributes('data-game')).toBe('rain');
    expect(JSON.parse(w.get('[data-testid="wave-props"]').text())).toEqual({ seconds: 60 });
    w.unmount();
  });

  it('thua đợt mưa: không ghi kết quả, chơi lại ngay đợt mưa (gắn lại từ đầu), không về đợt 1', async () => {
    settings.ageGroup = 'cay';
    const w = mountView();
    await toRain(w);
    const before = w.get('[data-testid="wave-view"]').element;
    await click(w, 'wave-lose');
    expect(w.emitted('finish')).toBeUndefined();
    expect(lastSaid()).toEqual([{ lang: 'vi', text: phrases.bossLose }]);
    expect(w.get('[data-testid="boss-panel"]').attributes('aria-label')).toBe('Thua đợt mưa');
    await click(w, 'boss-retry');
    const again = w.get('[data-testid="wave-view"]');
    expect(again.attributes('data-game')).toBe('rain');
    expect(again.element).not.toBe(before);
    expect(w.get('[data-testid="boss-strip"]').text()).toContain('Đợt 4/4');
    await click(w, 'wave-win');
    expect(w.emitted('finish')).toHaveLength(1);
    w.unmount();
  });

  it('thắng: phát kết quả trận (mã màn trùm, sao theo tổng lỗi), đọc lời thắng; Chơi lại là trận mới đủ 3 Đèn Pin', async () => {
    settings.ageGroup = 'mam';
    const w = mountView();
    await toRain(w);
    hintLimit.value = 1;
    await click(w, 'wave-win');
    const result = (w.emitted('finish') as [LevelResult][])[0]![0];
    expect(result).toEqual({
      levelId: 'en-r1-l7',
      game: 'boss',
      stars: 2,
      firstTry: ['a'],
      wrong: ['b'],
      usedHint: false,
    });
    expect(lastSaid()).toEqual([{ lang: 'vi', text: phrases.bossWin }]);
    expect(w.get('[data-testid="result"]').text()).toContain('qua 3 đợt, sai 1 lần');

    const again = w.findAll('[data-testid="result"] button').find((b) => b.text() === 'Chơi lại')!;
    await again.trigger('click');
    await flushPromises();
    expect(hintLimit.value).toBe(3);
    expect(w.find('[data-testid="boss-start"]').exists()).toBe(true);
    expect(lastSaid()).toEqual([{ lang: 'vi', text: phrases.bossIntro }]);
    w.unmount();
  });

  it('thoát ở đợt, ở bảng thua: về đảo', async () => {
    settings.ageGroup = 'mam';
    const w = mountView();
    await click(w, 'boss-start');
    await click(w, 'wave-exit');
    await toRain(w, false);
    await click(w, 'wave-lose');
    await click(w, 'boss-exit');
    expect(w.emitted('exit')).toHaveLength(2);
    w.unmount();
  });

  it('Hạt (không có màn trùm) hoặc vùng không có: báo không có đợt, chỉ có nút về đảo', async () => {
    settings.ageGroup = 'hat';
    const w = mountView();
    expect(said()[0]).toEqual([{ lang: 'vi', text: phrases.bossEmpty }]);
    expect(w.find('[data-testid="game-progress"]').exists()).toBe(false);
    await click(w, 'boss-exit');
    expect(w.emitted('exit')).toHaveLength(1);
    w.unmount();

    settings.ageGroup = 'cay';
    const lost = mountView({ id: 'en-r999-l7', game: 'boss', kind: 'boss' });
    expect(lost.find('[data-testid="boss-start"]').exists()).toBe(false);
    lost.unmount();
  });
});
