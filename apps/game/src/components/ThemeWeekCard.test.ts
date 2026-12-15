import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { TOPICS, phrases, playableDeck, themeWeek, viSegment, type SrsCard } from '@study/content';
import { useDatabase } from '../db';
import { memoryDb, memoryStorage } from '../test/progress';
import { setClock } from '../progress/clock';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const { activeDoc, createProfile, disposeProgress, flushProgress, initProgress, updateActiveDoc } =
  await import('../progress/store');
const { default: ThemeWeekCard } = await import('./ThemeWeekCard.vue');

const card: SrsCard = {
  due: '2026-11-19',
  ivl: 1,
  ease: 250,
  lapses: 0,
  updatedAt: '2026-11-19T00:00:00.000Z',
  updatedBy: 'd',
};
const animals = playableDeck('en')
  .items.filter((i) => i.topic === 'animal')
  .map((i) => i.id);

async function start() {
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
  await createProfile({ ageGroup: 'choi', avatar: 'cat' });
}

beforeEach(() => {
  setClock(() => new Date(2026, 10, 19, 9, 0));
  audio.mock!.said.length = 0;
});

afterEach(async () => {
  await flushProgress();
  disposeProgress();
  setClock(null);
  useDatabase(null);
});

describe('ThemeWeekCard', () => {
  it('chưa đủ từ đã gặp: không hiện', async () => {
    await start();
    expect(mount(ThemeWeekCard).find('[data-testid="theme-week"]').exists()).toBe(false);
  });

  it('đủ từ: hiện chủ đề, chạm thì phát lượt của tuần; xong rồi thì Tomo nhắc tuần sau', async () => {
    await start();
    await updateActiveDoc((doc) => ({ ...doc, srs: Object.fromEntries(animals.map((id) => [id, card])) }));
    const theme = themeWeek(activeDoc.value!, 'en', '2026-11-19')!;
    const w = mount(ThemeWeekCard);
    expect(w.get('[data-testid="theme-week-topic"]').text()).toBe(TOPICS.animal);
    expect(w.get('[data-testid="theme-week"]').attributes('aria-label')).toBe(`Thử thách tuần: ${TOPICS.animal}`);
    await w.get('[data-testid="theme-week"]').trigger('click');
    expect(w.emitted('play')).toEqual([['en', theme.level]]);

    await updateActiveDoc((doc) => ({
      ...doc,
      levels: { ...doc.levels, [theme.level.id]: { bestStars: 3, firstDoneAt: '2026-11-19T02:00:00.000Z' } },
    }));
    await w.vm.$nextTick();
    expect(w.get('[data-testid="theme-week"]').classes()).toContain('done');
    expect(w.get('[data-testid="theme-week"]').attributes('aria-label')).toBe(
      `Thử thách tuần: ${TOPICS.animal}, đã xong`,
    );
    await w.get('[data-testid="theme-week"]').trigger('click');
    expect(w.emitted('play')).toHaveLength(1);
    expect(audio.mock!.said.at(-1)).toEqual([viSegment(phrases.themeWeekDone)]);
  });
});
