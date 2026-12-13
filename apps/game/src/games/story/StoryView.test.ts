import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import {
  decks,
  phrases,
  showDraftRegions,
  storyFile,
  storyChoiceSegments,
  storyNodeSegments,
  storyTitleSegments,
  type Level,
  type StoryNode,
} from '@study/content';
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

const { default: StoryView } = await import('./StoryView.vue');

// Chưa vùng nào có màn Truyện (file truyện còn draft, P2-Q14): test dựng màn trỏ tới truyện đầu, bật xem trước bản nháp
const story = storyFile.stories[0]!;
const level: Level = { id: 'en-r3-l9', game: 'story', story: story.id };

beforeEach(() => {
  Object.assign(settings, defaultSettings());
  settings.ageGroup = 'choi';
  hints.value = START_HINTS;
  showDraftRegions(true);
  audio.mock!.said.length = 0;
  audio.mock!.speaker.say.mockClear();
  audio.mock!.speaker.stop.mockClear();
});
afterEach(() => showDraftRegions(false));

const said = () => audio.mock!.said;
const lastSaid = () => said().at(-1)!;
const vi_ = (text: string) => ({ lang: 'vi', text });

function mountView(l: Level = level) {
  return mount(StoryView, { props: { deck: decks.en, level: l } });
}

/** Đoạn đang hiện, nhận theo câu tiếng Anh. */
function current(w: VueWrapper): StoryNode {
  const text = w.get('[data-testid="story-text"]').text();
  return story.nodes.find((n) => n.text === text)!;
}

/** Ô của lựa chọn đúng / sai ở chỗ rẽ đang hiện (Chồi: ô có câu tiếng Anh). */
function tile(w: VueWrapper, correct: boolean) {
  const choice = current(w).choices!.find((c) => c.correct === correct)!;
  return w.findAll('[data-testid^="story-choice-"]').find((t) => t.text() === choice.text)!;
}

async function pickRight(w: VueWrapper) {
  await tile(w, true).trigger('click');
  await w.get('[data-testid="story-next"]').trigger('click');
  await flushPromises();
}

describe('StoryView', () => {
  it('mở truyện: Tomo dặn, đọc tên truyện, đoạn đầu, dòng dịch và câu hỏi; hiện chữ có lang', () => {
    const w = mountView();
    const first = story.nodes[0]!;
    expect(w.get('h2').text()).toBe('Truyện Nghe Chọn Nhánh');
    expect(said()[0]).toEqual([vi_(phrases.storyIntro), ...storyTitleSegments(story), ...storyNodeSegments(first)]);
    expect(w.get('[data-testid="story-title"]').text()).toBe(story.title);
    expect(w.get('[data-testid="story-text"]').attributes('lang')).toBe('en');
    expect(w.get('[data-testid="story-text"]').text()).toBe(first.text);
    expect(w.get('[data-testid="story-vi"]').text()).toBe(first.textVi);
    expect(w.get('[data-testid="story-ask"] .say').text()).toBe(first.askVi);
    expect(w.get('[data-testid="story-page"]').attributes('aria-label')).toBe(story.titleVi);
    expect(w.get('[role="group"]').attributes('aria-label')).toBe('Lựa chọn');
    // Chồi chọn bằng câu tiếng Anh
    const tiles = w.findAll('[data-testid^="story-choice-"]');
    expect(tiles.map((t) => t.text()).sort()).toEqual(first.choices!.map((c) => c.text).sort());
    expect(tiles[0]!.get('.choice-text').attributes('lang')).toBe('en');
    expect(tiles[0]!.attributes('aria-label')).toBeUndefined();
    expect(w.text()).toContain(`1/${story.nodes.length - 1}`);
  });

  it('ẩn tiếng Việt thì không hiện dòng dịch', () => {
    settings.showVietnamese = false;
    expect(mountView().find('[data-testid="story-vi"]').exists()).toBe(false);
  });

  it('Mầm chọn bằng hình: ô chỉ có hình, tên đọc là nghĩa tiếng Việt', () => {
    settings.ageGroup = 'mam';
    const w = mountView();
    expect(w.classes()).toEqual(expect.arrayContaining(['age-mam', 'little']));
    const tiles = w.findAll('[data-testid^="story-choice-"]');
    expect(tiles[0]!.find('.choice-text').exists()).toBe(false);
    const emojis = tiles.map((t) => t.get('[data-emoji]').attributes('data-emoji'));
    expect(emojis.sort()).toEqual(story.nodes[0]!.choices!.map((c) => c.emoji).sort());
    const labels = story.nodes[0]!.choices!.map((c) => c.textVi);
    expect(labels).toContain(tiles[0]!.attributes('aria-label')!.replace('Hình 1: ', ''));
  });

  it('chọn sai: ô mờ, Tomo nhắc rồi đọc lại đoạn và câu hỏi (quay về chỗ rẽ); chọn đúng: khen, đọc lựa chọn, nút Tiếp', async () => {
    const w = mountView();
    const first = story.nodes[0]!;
    const wrong = tile(w, false);
    await wrong.trigger('click');
    expect(wrong.classes()).toEqual(expect.arrayContaining(['out', 'fb-shake']));
    expect(wrong.attributes('disabled')).toBeDefined();
    expect(lastSaid()).toEqual([vi_(phrases.storyWrong), ...storyNodeSegments(first)]);
    expect(current(w).id).toBe(first.id);
    // Chỉ còn lựa chọn đúng: Đèn Pin tắt
    expect(w.get('[data-testid="story-hint"]').attributes('disabled')).toBeDefined();
    expect(w.find('[data-testid="story-next"]').exists()).toBe(false);

    await w.get('[data-testid="story-replay"]').trigger('click');
    expect(lastSaid()).toEqual(storyNodeSegments(first));

    const focused = vi.spyOn(HTMLElement.prototype, 'focus');
    const right = tile(w, true);
    await right.trigger('click');
    expect(right.classes()).toEqual(expect.arrayContaining(['right', 'fb-bounce']));
    const choice = first.choices!.find((c) => c.correct)!;
    expect(lastSaid()).toEqual([vi_(phrases.correct), ...storyChoiceSegments(choice)]);
    await flushPromises();
    expect(focused.mock.contexts.at(-1)).toBe(w.get('[data-testid="story-next"]').element);
    focused.mockRestore();
    expect(w.get('[data-testid="story-hint"]').attributes('disabled')).toBeDefined();

    const moved = vi.spyOn(HTMLElement.prototype, 'focus');
    await w.get('[data-testid="story-next"]').trigger('click');
    await flushPromises();
    // Nút Tiếp đã gỡ: focus sang ô lựa chọn đầu của chỗ rẽ mới
    expect(moved.mock.contexts.at(-1)).toBe(w.get('[data-testid="story-choice-0"]').element);
    moved.mockRestore();
    expect(current(w).id).toBe(story.nodes[1]!.id);
    expect(lastSaid()).toEqual(storyNodeSegments(story.nodes[1]!));
    expect(w.text()).toContain(`2/${story.nodes.length - 1}`);
    expect(w.findAll('.answer-tile.out')).toHaveLength(0);
  });

  it('tới đoạn kết: đọc đoạn kết + "Hết truyện", nút Xong phát kết quả, đọc lời khen, chơi lại được', async () => {
    const w = mountView();
    await tile(w, false).trigger('click');
    while (current(w).choices) await pickRight(w);
    const end = story.nodes.at(-1)!;
    expect(lastSaid()).toEqual([...storyNodeSegments(end), vi_(phrases.storyEnd)]);
    expect(w.find('[data-testid="story-ask"]').exists()).toBe(false);
    expect(w.get('[data-testid="story-hint"]').attributes('disabled')).toBeDefined();

    await w.get('[data-testid="story-finish"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="result"]').exists()).toBe(true);
    expect(w.text()).toContain('Bạn nghe hết truyện, chọn nhầm 1 lần.');
    const result = w.emitted('finish')![0]![0] as LevelResult;
    expect(result).toMatchObject({ levelId: level.id, game: 'story', stars: 2, usedHint: false });
    expect(result.wrong).toEqual([`${story.id}/n1`]);
    expect(result.firstTry).toEqual(story.nodes.slice(1, -1).map((n) => `${story.id}/${n.id}`));
    expect(result.hinted).toBeUndefined();
    expect(lastSaid()).toEqual([vi_(phrases.roundWin)]);
    expect(w.find('[data-testid="story-replay"]').exists()).toBe(false);

    await w.get('[data-testid="result"] .primary').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="result"]').exists()).toBe(false);
    expect(current(w).id).toBe(story.nodes[0]!.id);
    expect(w.text()).toContain(`1/${story.nodes.length - 1}`);
    expect(lastSaid()).toEqual([
      vi_(phrases.storyIntro),
      ...storyTitleSegments(story),
      ...storyNodeSegments(story.nodes[0]!),
    ]);
  });

  it('Đèn Pin chỉ lựa chọn đúng, tối đa 2 sao, ghi "nhờ Đèn Pin"', async () => {
    const w = mountView();
    await w.get('[data-testid="story-hint"]').trigger('click');
    expect(hints.value).toBe(START_HINTS - 1);
    expect(lastSaid()).toEqual([vi_(phrases.hint)]);
    expect(tile(w, true).classes()).toContain('hint');
    expect(tile(w, false).classes()).not.toContain('hint');
    expect(w.get('[data-testid="story-hint"]').attributes('disabled')).toBeDefined();
    while (current(w).choices) await pickRight(w);
    await w.get('[data-testid="story-finish"]').trigger('click');
    const result = w.emitted('finish')![0]![0] as LevelResult;
    expect(result).toMatchObject({ usedHint: true, stars: 2, wrong: [], hinted: [`${story.id}/n1`] });
  });

  it('hết Đèn Pin: Tomo báo hết, không chỉ lựa chọn nào', async () => {
    hints.value = 0;
    const w = mountView();
    await w.get('[data-testid="story-hint"]').trigger('click');
    expect(lastSaid()).toEqual([vi_(phrases.noHints)]);
    expect(w.findAll('.answer-tile.hint')).toHaveLength(0);
  });

  it('file truyện còn draft (bản thường) hoặc màn không có truyện: báo chưa có, không đọc; về đảo được', async () => {
    showDraftRegions(false);
    const w = mountView();
    expect(w.get('[data-testid="story-empty"] .say').text()).toBe('Màn này chưa có truyện.');
    expect(said()).toEqual([]);
    expect(w.find('[data-testid="story-hint"]').exists()).toBe(false);
    expect(w.find('[data-testid="story-replay"]').exists()).toBe(false);
    await w.get('[data-testid="game-back"]').trigger('click');
    expect(w.emitted('exit')).toHaveLength(1);
    showDraftRegions(true);
    expect(mountView({ id: 'x', game: 'story' }).find('[data-testid="story-empty"]').exists()).toBe(true);
  });

  it('gỡ màn thì ngừng đọc', () => {
    const w = mountView();
    w.unmount();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
  });
});
