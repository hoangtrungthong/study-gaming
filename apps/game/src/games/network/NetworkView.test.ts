import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { decks, networkFile, phrases, showDraftRegions, type Level } from '@study/content';
import ResultPanel from '../../components/ResultPanel.vue';
import { defaultSettings, settings } from '../../settings';
import { hints, START_HINTS } from '../hints';
import { gameInfo, gamesFor } from '../registry';
import type { LevelResult } from '../result';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../../test/audioMock').createAudioMock>,
}));
vi.mock('../../audio', async () => {
  const { createAudioMock } = await import('../../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const { default: NetworkView } = await import('./NetworkView.vue');

const map = networkFile.networks.find((n) => n.id === 'it-net-sample-1')!;
const level: Level = { id: 'it-r9-l1', game: 'network', network: map.id };
const item = (id: string) => decks.it.items.find((i) => i.id === map.nodes.find((n) => n.id === id)!.itemId)!;
const [, hop1, hop2, goalId] = map.path as [string, string, string, string];

beforeEach(() => {
  Object.assign(settings, defaultSettings());
  hints.value = START_HINTS;
  audio.mock!.said.length = 0;
  audio.mock!.speaker.stop.mockClear();
  showDraftRegions(true);
});
afterEach(() => {
  showDraftRegions(false);
  delete (document as { elementFromPoint?: unknown }).elementFromPoint;
});

const said = () => audio.mock!.said;
const lastSaid = () => said().at(-1)!;
const sel = (id: string) => `[data-testid="${id}"]`;
const node = (w: VueWrapper, id: string) => w.get(sel(`network-node-${id}`));
const nodeIds = (w: VueWrapper) =>
  w.findAll('[data-testid^="network-node-"]').map((b) => b.attributes('data-testid')!.slice('network-node-'.length));
const mountView = (lv: Level = level) => mount(NetworkView, { props: { deck: decks.it, level: lv } });

const pointer = (type: string, x: number, y: number) =>
  Object.assign(new MouseEvent(type, { clientX: x, clientY: y, bubbles: true }), { pointerId: 1 });

const goalSegments = () => [
  { lang: 'vi', text: phrases.networkGoal },
  { lang: 'en', text: item(goalId).term },
  { lang: 'vi', text: item(goalId).meaningVi, translation: true },
];

describe('NetworkView', () => {
  it('đọc hướng dẫn và đích; sai thì lắc + nhắc; đúng thì đọc nút; kéo thư hoặc chạm nút; tới đích thì phát kết quả', async () => {
    const w = mountView();
    expect(w.classes()).toContain('network');
    expect(w.get('h2').text()).toBe('Gửi Thư Qua Mạng');
    expect(said()[0]).toEqual([{ lang: 'vi', text: phrases.networkIntro }, ...goalSegments()]);
    // Chồi: mọi nút của đường + 2 nút nhiễu, ô có thuật ngữ và nghĩa
    const ids = nodeIds(w);
    expect(ids).toHaveLength(map.path.length + 2);
    expect(ids).toEqual(expect.arrayContaining(map.path));
    expect(w.findAll('.node .term')).toHaveLength(ids.length);
    expect(w.findAll('.node .vi')).toHaveLength(ids.length);
    expect(w.get(sel('network-goal')).text()).toContain(item(goalId).term);
    expect(w.findAll('[data-testid="network-trail"] li')).toHaveLength(1);
    expect(w.get(sel('game-progress')).attributes()).toMatchObject({ 'aria-valuenow': '1', 'aria-valuemax': '3' });

    const wrongId = ids.find((id) => !map.path.includes(id))!;
    await node(w, wrongId).trigger('click');
    expect(node(w, wrongId).classes()).toEqual(expect.arrayContaining(['out', 'fb-shake']));
    expect(node(w, wrongId).attributes('disabled')).toBeDefined();
    expect(lastSaid()).toEqual([{ lang: 'vi', text: phrases.networkWrong }]);

    await w.get(sel('network-replay')).trigger('click');
    expect(lastSaid()).toEqual(goalSegments());

    await node(w, hop1).trigger('click');
    expect(lastSaid()).toEqual([
      { lang: 'en', text: item(hop1).term },
      { lang: 'vi', text: item(hop1).explainVi, translation: true },
    ]);
    expect(node(w, hop1).classes()).toContain('done');
    expect(node(w, wrongId).classes()).not.toContain('out');
    expect(w.findAll('[data-testid="network-trail"] li')).toHaveLength(2);
    expect(node(w, hop1).find('.here').exists()).toBe(true);

    // Chạm lá thư (không kéo): nghe lại đích
    await w.get(sel('network-letter')).trigger('pointerdown', { clientX: 0, clientY: 0, pointerId: 1 });
    window.dispatchEvent(pointer('pointerup', 0, 0));
    await flushPromises();
    expect(lastSaid()).toEqual(goalSegments());
    // Bàn phím: Enter / Space trên lá thư cũng nghe lại đích
    said().length = 0;
    await w.get(sel('network-letter')).trigger('keydown', { key: 'Enter' });
    await w.get(sel('network-letter')).trigger('keydown', { key: ' ' });
    expect(said()).toEqual([goalSegments(), goalSegments()]);

    // Kéo lá thư thả lên nút kế tiếp
    await w.get(sel('network-letter')).trigger('pointerdown', { clientX: 0, clientY: 0, pointerId: 1 });
    window.dispatchEvent(pointer('pointermove', 80, 80));
    await flushPromises();
    expect(w.find('.floating').exists()).toBe(true);
    const target = node(w, hop2).element.querySelector('.emoji')!;
    document.elementFromPoint = () => target;
    window.dispatchEvent(pointer('pointerup', 80, 80));
    await flushPromises();
    expect(w.find('.floating').exists()).toBe(false);
    expect(lastSaid()[0]).toEqual({ lang: 'en', text: item(hop2).term });

    await node(w, goalId).trigger('click');
    await flushPromises();
    const result = w.emitted('finish')![0]![0] as LevelResult;
    expect(result).toEqual({
      levelId: 'it-r9-l1',
      game: 'network',
      stars: 2,
      firstTry: [item(hop2).id, item(goalId).id],
      wrong: [item(hop1).id],
      usedHint: false,
      hinted: [],
    });
    expect(w.get(sel('result')).text()).toContain('Thư đã tới nơi sau 3 chặng, sai 1 lần.');
    expect(lastSaid()).toEqual([
      { lang: 'vi', text: phrases.networkArrived },
      { lang: 'en', text: item(goalId).term },
    ]);
    expect(w.find(sel('network-hint')).exists()).toBe(false);
    expect(w.find(sel('network-replay')).exists()).toBe(false);

    w.findComponent(ResultPanel).vm.$emit('again');
    await flushPromises();
    expect(w.find(sel('result')).exists()).toBe(false);
    expect(w.findAll('[data-testid="network-trail"] li')).toHaveLength(1);
    expect(lastSaid()).toEqual([{ lang: 'vi', text: phrases.networkIntro }, ...goalSegments()]);

    w.unmount();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
  });

  it('Đèn Pin tô nút kế tiếp, trừ một Đèn Pin, đi nhờ Đèn Pin thì tối đa 2 sao; hết Đèn Pin thì Tomo báo', async () => {
    const w = mountView();
    await w.get(sel('network-hint')).trigger('click');
    expect(hints.value).toBe(START_HINTS - 1);
    expect(node(w, hop1).classes()).toContain('hint');
    expect(lastSaid()).toEqual([
      { lang: 'vi', text: phrases.hint },
      { lang: 'en', text: item(hop1).term },
      { lang: 'vi', text: item(hop1).meaningVi, translation: true },
    ]);
    expect(w.get(sel('network-hint')).attributes('disabled')).toBeDefined();
    await node(w, hop1).trigger('click');
    expect(w.get(sel('network-hint')).attributes('disabled')).toBeUndefined();
    await node(w, hop2).trigger('click');
    await node(w, goalId).trigger('click');
    await flushPromises();
    expect(w.emitted('finish')![0]![0]).toMatchObject({ stars: 2, usedHint: true, hinted: [item(hop1).id] });

    const again = mountView();
    hints.value = 0;
    await again.get(sel('network-hint')).trigger('click');
    expect(lastSaid()).toEqual([{ lang: 'vi', text: phrases.noHints }]);
    expect(again.find('.node.hint').exists()).toBe(false);
  });

  it('Mầm: ô chỉ hình + nghĩa, 1 nút nhiễu; tắt tiếng Việt thì chỉ còn hình', () => {
    settings.ageGroup = 'mam';
    const w = mountView();
    expect(w.classes()).toContain('little');
    expect(nodeIds(w)).toHaveLength(map.path.length + 1);
    expect(w.find('.node .term').exists()).toBe(false);
    expect(w.findAll('.node .vi').length).toBeGreaterThan(0);
    settings.showVietnamese = false;
    const quiet = mountView();
    expect(quiet.find('.node .vi').exists()).toBe(false);
    expect(node(quiet, hop1).attributes('aria-label')).toBe(`${item(hop1).term}: ${item(hop1).meaningVi}`);
  });

  it('chưa có bản đồ (file mẫu còn draft, hoặc màn thiếu network): báo trống, không đọc, không Đèn Pin', () => {
    showDraftRegions(false);
    for (const w of [mountView(), mountView({ id: 'x', game: 'network' })]) {
      expect(w.find(sel('network-empty')).exists()).toBe(true);
      expect(w.find(sel('network-hint')).exists()).toBe(false);
      expect(w.find(sel('game-progress')).exists()).toBe(false);
    }
    expect(said()).toEqual([]);
  });

  it('registry: có trò network, chưa có ở Chơi tự do của đảo nào (nội dung chờ tầng IT sau, B-4)', () => {
    expect(gameInfo('network').nameVi).toBe('Gửi Thư Qua Mạng');
    for (const s of ['en', 'ja', 'it'] as const) expect(gamesFor(s).map((g) => g.kind)).not.toContain('network');
  });
});
