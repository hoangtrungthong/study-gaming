import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { cardSegments, decks, phrases, playableDeck, viSegment, wordOfDay, type SrsCard } from '@study/content';
import { useDatabase } from '../db';
import { memoryDb, memoryStorage } from '../test/progress';
import { setClock } from '../progress/clock';
import { settings } from '../settings';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const { activeDoc, createProfile, disposeProgress, flushProgress, initProgress, setLastSubject, updateActiveDoc } =
  await import('../progress/store');
const { default: WordOfDay } = await import('./WordOfDay.vue');

const TODAY = '2026-11-19';
const card: SrsCard = {
  due: TODAY,
  ivl: 1,
  ease: 250,
  lapses: 0,
  updatedAt: '2026-11-19T00:00:00.000Z',
  updatedBy: 'd',
};

async function start(withProfile = true) {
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
  if (withProfile) await createProfile({ ageGroup: 'choi', avatar: 'cat' });
}

const seen = (ids: string[]) =>
  updateActiveDoc((doc) => ({ ...doc, srs: Object.fromEntries(ids.map((id) => [id, card])) }));

beforeEach(() => {
  setClock(() => new Date(2026, 10, 19, 9, 0));
  audio.mock!.said.length = 0;
  settings.showVietnamese = true;
});

afterEach(async () => {
  await flushProgress();
  disposeProgress();
  setClock(null);
  useDatabase(null);
});

describe('WordOfDay', () => {
  it('từ đã gặp của đảo mở gần nhất; chạm thì Tomo đọc "Từ của ngày" rồi thẻ kiến thức', async () => {
    await start();
    const ids = playableDeck('ja')
      .items.slice(0, 5)
      .map((i) => i.id);
    await setLastSubject('ja');
    await seen(ids);
    const item = wordOfDay(activeDoc.value!, 'ja', TODAY)!;
    expect(ids).toContain(item.id);
    const w = mount(WordOfDay);
    expect(w.get('[data-testid="word-of-day-term"]').text()).toBe(item.term);
    expect(w.get('[data-testid="word-of-day-meaning"]').text()).toBe(item.meaningVi);
    expect(w.get('[data-testid="word-of-day"]').attributes('aria-label')).toBe(
      `Từ của ngày: ${item.term}, ${item.meaningVi}`,
    );
    await w.get('[data-testid="word-of-day"]').trigger('click');
    expect(audio.mock!.said.at(-1)).toEqual([viSegment(phrases.wordOfDayTitle), ...cardSegments(decks.ja, item)]);
  });

  it('chưa mở đảo nào: đảo đầu; tắt tiếng Việt thì không hiện nghĩa', async () => {
    await start();
    settings.showVietnamese = false;
    const w = mount(WordOfDay);
    expect(w.get('[data-testid="word-of-day-term"]').text()).toBe(wordOfDay(activeDoc.value!, 'en', TODAY)!.term);
    expect(w.find('[data-testid="word-of-day-meaning"]').exists()).toBe(false);
  });

  it('chưa có hồ sơ: không hiện', async () => {
    await start(false);
    expect(mount(WordOfDay).find('[data-testid="word-of-day"]').exists()).toBe(false);
  });
});
