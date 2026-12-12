import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { decks, numberSegments, phrases, viSegment, type Level } from '@study/content';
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

const { default: BinaryView } = await import('./BinaryView.vue');

const free: Level = { id: 'it-binary-free', game: 'binary' };
const said = () => audio.mock!.said;

const wrappers: VueWrapper[] = [];
function mountView(): VueWrapper {
  const w = mount(BinaryView, { props: { deck: decks.it, level: free } });
  wrappers.push(w);
  return w;
}

const target = (w: VueWrapper) => Number(w.get('[data-testid="binary-target"]').text());
const bulbs = (w: VueWrapper) =>
  w
    .findAll('[data-testid^="binary-bulb-"]')
    .map((b) => Number(b.attributes('data-testid')!.slice('binary-bulb-'.length)));
const isOn = (w: VueWrapper, v: number) =>
  w.get(`[data-testid="binary-bulb-${v}"]`).attributes('aria-pressed') === 'true';

/** Bật đúng các bóng của số đang hỏi (bóng đang sai thì đổi). */
async function light(w: VueWrapper) {
  const t = target(w);
  for (const v of bulbs(w)) {
    if (((t & v) !== 0) !== isOn(w, v)) await w.get(`[data-testid="binary-bulb-${v}"]`).trigger('click');
  }
}

async function solveRound(w: VueWrapper) {
  await light(w);
  await w.get('[data-testid="binary-check"]').trigger('click');
  await w.get('[data-testid="binary-next"]').trigger('click');
  await flushPromises();
}

async function solveAll(w: VueWrapper) {
  for (let guard = 0; guard < 20 && !w.find('[data-testid="result"]').exists(); guard++) await solveRound(w);
}

beforeEach(() => {
  Object.assign(settings, defaultSettings());
  hints.value = START_HINTS;
  said().length = 0;
  audio.mock!.speaker.stop.mockClear();
});

afterEach(() => {
  while (wrappers.length) wrappers.pop()!.unmount();
});

describe('BinaryView (I2, phase-2 design §4.2)', () => {
  it('đọc hướng dẫn rồi số cần tạo; Chồi bắt đầu 4 bóng lớn trước, có tổng, không đọc tổng khi bật đèn', async () => {
    settings.ageGroup = 'choi';
    const w = mountView();
    expect(w.get('h2').text()).toBe('Đèn Nhị Phân');
    const t = target(w);
    expect(said()[0]).toEqual([viSegment(phrases.binaryIntro), viSegment(phrases.binaryMake), ...numberSegments(t)]);
    expect(bulbs(w)).toEqual([8, 4, 2, 1]);
    expect(w.get('[data-testid="game-progress"]').attributes('aria-valuemax')).toBe('6');
    expect(w.get('[data-testid="binary-sum"]').text()).toBe('Đang có: 0');

    await w.get('[data-testid="binary-bulb-8"]').trigger('click');
    await w.get('[data-testid="binary-bulb-2"]').trigger('click');
    expect(isOn(w, 8) && isOn(w, 2) && !isOn(w, 4)).toBe(true);
    expect(w.get('[data-testid="binary-sum"]').text()).toBe('Đang có: 10');
    expect(w.findAll('.bit').map((b) => b.text())).toEqual(['1', '0', '1', '0']);
    expect(said()).toHaveLength(1);

    await w.get('[data-testid="binary-replay"]').trigger('click');
    expect(said().at(-1)).toEqual([viSegment(phrases.binaryMake), ...numberSegments(t)]);
  });

  it('"Xong" sai: lắc, Tomo nhắc cộng lại và đọc lại số, bóng giữ nguyên; đúng: khen, hiện số nhị phân, Tiếp sang lượt sau', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const w = mountView();
    const t = target(w);
    // Bật đúng rồi đổi bóng 1: luôn lệch số đang hỏi đúng một bóng
    await light(w);
    await w.get('[data-testid="binary-bulb-1"]').trigger('click');
    await w.get('[data-testid="binary-check"]').trigger('click');
    expect(w.get('[data-testid="binary-lamps"]').classes()).toContain('fb-shake');
    expect(said().at(-1)).toEqual([
      viSegment(phrases.binaryNotYet),
      viSegment(phrases.binaryMake),
      ...numberSegments(t),
    ]);
    expect(w.find('[data-testid="binary-next"]').exists()).toBe(false);
    vi.useRealTimers();

    await light(w);
    await w.get('[data-testid="binary-check"]').trigger('click');
    const digits = t.toString(2).padStart(4, '0');
    expect(said().at(-1)).toEqual([
      viSegment(phrases.correct),
      ...numberSegments(t),
      viSegment(phrases.binaryAnswer),
      ...[...digits].map((d) => viSegment(d)),
    ]);
    expect(w.get('[data-testid="binary-lamps"]').classes()).toContain('fb-bounce');
    expect(w.get('[data-testid="binary-answer"]').text()).toBe(
      `${t} viết bằng số nhị phân là ${t.toString(2).padStart(4, '0')}`,
    );
    expect(w.find('[data-testid="binary-sum"]').exists()).toBe(false);
    expect(w.get('[data-testid="binary-bulb-1"]').attributes('disabled')).toBeDefined();
    expect(w.find('[data-testid="binary-hint"]').attributes('disabled')).toBeDefined();

    await w.get('[data-testid="binary-next"]').trigger('click');
    await flushPromises();
    expect(w.text()).toContain('2/6');
    expect(bulbs(w).every((v) => !isOn(w, v))).toBe(true);
    expect(said().at(-1)).toEqual([viSegment(phrases.binaryMake), ...numberSegments(target(w))]);
  });

  it('xong mọi lượt: phát finish (không thẻ ôn, mã Chơi tự do), bảng kết quả, khen; Chơi lại đọc lại hướng dẫn', async () => {
    const w = mountView();
    await solveAll(w);
    const result = w.emitted('finish')![0]![0] as LevelResult;
    expect(result).toEqual({
      levelId: 'it-binary-free',
      game: 'binary',
      stars: 3,
      firstTry: [],
      wrong: [],
      usedHint: false,
    });
    expect(said().at(-1)).toEqual([viSegment(phrases.roundWin)]);
    expect(w.get('[data-testid="result"]').text()).toContain('Bạn bật đèn đúng 6 số, sai 0 lần.');

    said().length = 0;
    await w
      .get('[data-testid="result"]')
      .findAll('button')
      .find((b) => b.text() === 'Chơi lại')!
      .trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="result"]').exists()).toBe(false);
    expect(w.text()).toContain('1/6');
    expect(said()[0]![0]).toEqual(viSegment(phrases.binaryIntro));
  });

  it('Mầm: 3 bóng, 5 lượt, Tomo đọc tổng mới sau mỗi lần bật / tắt', async () => {
    settings.ageGroup = 'mam';
    const w = mountView();
    expect(w.classes()).toContain('little');
    expect(bulbs(w)).toEqual([4, 2, 1]);
    expect(w.get('[data-testid="game-progress"]').attributes('aria-valuemax')).toBe('5');
    await w.get('[data-testid="binary-bulb-4"]').trigger('click');
    expect(said().at(-1)).toEqual(numberSegments(4));
    await w.get('[data-testid="binary-bulb-1"]').trigger('click');
    expect(said().at(-1)).toEqual(numberSegments(5));
    await w.get('[data-testid="binary-bulb-4"]').trigger('click');
    expect(said().at(-1)).toEqual(numberSegments(1));

    // Đèn Pin: trẻ nhỏ nghe cả tổng mới
    await w.get('[data-testid="binary-bulb-1"]').trigger('click');
    await w.get('[data-testid="binary-hint"]').trigger('click');
    const t = target(w);
    const biggest = bulbs(w).find((v) => (t & v) !== 0)!;
    expect(said().at(-1)).toEqual([viSegment(phrases.hint), ...numberSegments(biggest)]);
  });

  it('Cây: 8 bóng, không hiện tổng (tự cộng)', () => {
    settings.ageGroup = 'cay';
    const w = mountView();
    expect(bulbs(w)).toEqual([128, 64, 32, 16, 8, 4, 2, 1]);
    expect(w.find('[data-testid="binary-sum"]').exists()).toBe(false);
  });

  it('Đèn Pin bật sẵn bóng lớn nhất cần sáng, tối đa 2 sao; hết Đèn Pin thì Tomo báo, không đổi bóng', async () => {
    const w = mountView();
    hints.value = 0;
    await w.get('[data-testid="binary-hint"]').trigger('click');
    expect(said().at(-1)).toEqual([viSegment(phrases.noHints)]);
    expect(bulbs(w).every((v) => !isOn(w, v))).toBe(true);

    hints.value = 2;
    const t = target(w);
    const biggest = bulbs(w).find((v) => (t & v) !== 0)!;
    await w.get('[data-testid="binary-hint"]').trigger('click');
    expect(said().at(-1)).toEqual([viSegment(phrases.hint)]);
    expect(hints.value).toBe(1);
    expect(isOn(w, biggest)).toBe(true);
    expect(bulbs(w).filter((v) => isOn(w, v))).toEqual([biggest]);

    await solveAll(w);
    expect(w.emitted('finish')![0]![0]).toMatchObject({ stars: 2, usedHint: true });
  });

  it('nút thoát phát exit; gỡ màn thì dừng đọc', async () => {
    const w = mountView();
    await w.get('[data-testid="game-back"]').trigger('click');
    expect(w.emitted('exit')).toHaveLength(1);
    w.unmount();
    wrappers.pop();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
  });
});
