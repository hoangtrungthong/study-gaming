import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import {
  MASTERED_IVL,
  cardSegments,
  decks,
  example2Of,
  showDraftRegions,
  type LearnItem,
  type SrsCard,
} from '@study/content';
import { useDatabase } from '../db';
import { memoryDb, memoryStorage } from '../test/progress';
import { settings } from '../settings';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const { createProfile, disposeProgress, flushProgress, initProgress, updateActiveDoc } =
  await import('../progress/store');
const { default: KnowledgeCard } = await import('./KnowledgeCard.vue');

const item = (subject: 'en' | 'ja', id: string): LearnItem => decks[subject].items.find((i) => i.id === id)!;
const card = (ivl: number): SrsCard => ({
  due: '2026-12-16',
  ivl,
  ease: 250,
  lapses: 0,
  updatedAt: '2026-12-16T00:00:00.000Z',
  updatedBy: 'd',
});

async function start(srs: Record<string, SrsCard>) {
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
  await updateActiveDoc((doc) => ({ ...doc, srs }));
}

beforeEach(() => {
  audio.mock!.said.length = 0;
  settings.showVietnamese = true;
  settings.autoRead = true;
});

afterEach(async () => {
  await flushProgress();
  disposeProgress();
  useDatabase(null);
  showDraftRegions(false);
});

describe('KnowledgeCard: câu ví dụ thứ hai (engagement Yêu cầu 2.4)', () => {
  it('từ đã thuộc, bản xem trước (file còn draft): hiện câu thứ hai và dịch, Tomo đọc sau câu thứ nhất', async () => {
    showDraftRegions(true);
    const mizu = item('ja', 'ja-mizu');
    await start({ [mizu.id]: card(MASTERED_IVL) });
    const ex = example2Of('ja', mizu)!;
    const w = mount(KnowledgeCard, { props: { deck: decks.ja, item: mizu } });
    const box = w.get('[data-testid="example2"]');
    expect(box.text()).toContain(ex.text);
    expect(box.text()).toContain(ex.textVi);
    expect(box.get('p').attributes('lang')).toBe('ja');
    expect(audio.mock!.said.at(-1)).toEqual(cardSegments(decks.ja, mizu, ex));
    expect(audio.mock!.said.at(-1)).toContainEqual({ lang: 'ja', text: ex.reading });
    w.unmount();
  });

  it('tắt tiếng Việt: chỉ còn câu, không có dòng dịch', async () => {
    showDraftRegions(true);
    const cat = item('en', 'en-cat');
    await start({ [cat.id]: card(60) });
    settings.showVietnamese = false;
    const w = mount(KnowledgeCard, { props: { deck: decks.en, item: cat } });
    expect(w.get('[data-testid="example2"]').findAll('p')).toHaveLength(1);
    w.unmount();
  });

  it('chưa thuộc (ivl < MASTERED_IVL): không hiện, không đọc', async () => {
    showDraftRegions(true);
    const cat = item('en', 'en-cat');
    await start({ [cat.id]: card(MASTERED_IVL - 1) });
    const w = mount(KnowledgeCard, { props: { deck: decks.en, item: cat } });
    expect(w.find('[data-testid="example2"]').exists()).toBe(false);
    expect(audio.mock!.said.at(-1)).toEqual(cardSegments(decks.en, cat));
    w.unmount();
  });

  it('thẻ ôn đổi khi thẻ đang mở (ghi kết quả màn): giữ câu như lúc mở; đổi sang từ khác thì lấy lại', async () => {
    showDraftRegions(true);
    const cat = item('en', 'en-cat');
    const dog = item('en', 'en-dog');
    await start({ [cat.id]: card(60), [dog.id]: card(1) });
    const w = mount(KnowledgeCard, { props: { deck: decks.en, item: cat } });
    expect(w.find('[data-testid="example2"]').exists()).toBe(true);
    await updateActiveDoc((doc) => ({ ...doc, srs: { [cat.id]: card(1), [dog.id]: card(60) } }));
    await w.vm.$nextTick();
    expect(w.find('[data-testid="example2"]').exists()).toBe(true);
    await w.setProps({ item: dog });
    expect(w.get('[data-testid="example2"]').text()).toContain(example2Of('en', dog)!.text);
    expect(audio.mock!.said.at(-1)).toEqual(cardSegments(decks.en, dog, example2Of('en', dog)));
    w.unmount();
  });

  it('bản thường: file câu còn draft thì không hiện dù đã thuộc', async () => {
    const cat = item('en', 'en-cat');
    await start({ [cat.id]: card(60) });
    const w = mount(KnowledgeCard, { props: { deck: decks.en, item: cat } });
    expect(w.find('[data-testid="example2"]').exists()).toBe(false);
    w.unmount();
  });
});
