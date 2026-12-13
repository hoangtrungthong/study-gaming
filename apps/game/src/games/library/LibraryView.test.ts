import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { decks, findLevel, phrases, TOPICS, type LearnItem, type Level, type Topic } from '@study/content';
import { defaultSettings, settings } from '../../settings';
import { LIBRARY_CONFIG } from '../ageConfig';
import type { LevelResult } from '../result';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../../test/audioMock').createAudioMock>,
}));
vi.mock('../../audio', async () => {
  const { createAudioMock } = await import('../../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const sfx = vi.hoisted(() => ({ playSfx: vi.fn() }));
vi.mock('../../audio/sfx', () => sfx);

const { default: LibraryView } = await import('./LibraryView.vue');
const { hints, START_HINTS } = await import('../hints');

// Chưa có màn `library` trong dữ liệu vùng: mượn từ của màn Nghe Chọn đầu tiên (5 nhóm chủ đề).
const level: Level = { id: 'en-r1-l9', game: 'library', items: findLevel('en-r1-l2')!.level.items };

beforeEach(() => {
  Object.assign(settings, defaultSettings());
  hints.value = START_HINTS;
  audio.mock!.said.length = 0;
  audio.mock!.speaker.say.mockClear();
  audio.mock!.speaker.stop.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const said = () => audio.mock!.said;
const lastSaid = () => said().at(-1)!;
const texts = (run: { text: string }[]) => run.map((s) => s.text);

type W = VueWrapper<InstanceType<typeof LibraryView>>;

function mountView(lv: Level = level): W {
  return mount(LibraryView, { props: { deck: decks.en, level: lv } });
}

const itemOf = (id: string): LearnItem => decks.en.items.find((i) => i.id === id)!;
const topicOf = (w: W) => w.get('[data-testid="library-topic"]').attributes('data-topic') as Topic;
const books = (w: W) => w.findAll('[data-testid^="library-book-"]');
const idOf = (b: { attributes: (name: string) => string | undefined }) =>
  b.attributes('data-testid')!.slice('library-book-'.length);
const targets = (w: W) => books(w).filter((b) => itemOf(idOf(b)).topic === topicOf(w));
const others = (w: W) => books(w).filter((b) => itemOf(idOf(b)).topic !== topicOf(w));

async function solveRound(w: W) {
  for (const b of targets(w)) await b.trigger('click');
  await flushPromises();
}

describe('LibraryView', () => {
  it('đọc hướng dẫn rồi nhóm cần tìm; hiện tên nhóm, kệ có chỗ trống cho từng sách đúng', () => {
    const w = mountView();
    expect(w.get('h2').text()).toBe('Thư Viện Bay');
    const topic = topicOf(w);
    expect(texts(said()[0]!)).toEqual([phrases.libraryIntro, phrases.libraryFind, TOPICS[topic]]);
    expect(w.get('[data-testid="library-topic"]').text()).toContain(TOPICS[topic]);
    const config = LIBRARY_CONFIG[settings.ageGroup];
    expect(books(w)).toHaveLength(config.books);
    expect(w.findAll('.slot')).toHaveLength(targets(w).length);
    expect(w.findAll('.slot .empty')).toHaveLength(targets(w).length);
  });

  it('chạm nhầm: sách bị loại, Tomo nói sách thuộc nhóm khác, đọc từ đó rồi nhắc lại nhóm', async () => {
    const w = mountView();
    const wrong = others(w)[0]!;
    const item = itemOf(idOf(wrong));
    await wrong.trigger('click');
    expect(wrong.attributes('disabled')).toBeDefined();
    expect(wrong.classes()).toContain('out');
    expect(texts(lastSaid())).toEqual([
      phrases.libraryWrong,
      item.term,
      item.meaningVi,
      phrases.libraryFind,
      TOPICS[topicOf(w)],
    ]);
    expect(sfx.playSfx).toHaveBeenCalledWith('wrong');
  });

  it('chạm đúng: sách rời trời bay, vào kệ, đọc từ; đủ sách thì tự sang lượt sau và đọc nhóm mới', async () => {
    // Mầm: nhóm con vật (4 từ), mỗi lượt 2 sách đúng nên chạm cuốn đầu chưa xong lượt
    settings.ageGroup = 'mam';
    const w = mountView();
    const [first, ...rest] = targets(w);
    const item = itemOf(idOf(first!));
    await first!.trigger('click');
    expect(w.find(`[data-testid="library-book-${item.id}"]`).exists()).toBe(false);
    expect(w.get('[data-testid="library-shelf"]').text()).toContain(item.term);
    expect(texts(lastSaid())).toEqual([item.term, item.meaningVi]);
    for (const b of rest) await b.trigger('click');
    await flushPromises();
    expect(texts(lastSaid())).toEqual([phrases.libraryFind, TOPICS[topicOf(w)]]);
    expect(w.findAll('.slot.filled')).toHaveLength(0);
  });

  it('xong mọi lượt: phát finish với kết quả từng từ và đọc lời khen; chơi lại thì đọc lại hướng dẫn', async () => {
    const w = mountView();
    const wrong = idOf(others(w)[0]!);
    await others(w)[0]!.trigger('click');
    const rounds = LIBRARY_CONFIG[settings.ageGroup].rounds;
    for (let i = 0; i < rounds; i++) await solveRound(w);
    const result = w.emitted('finish')![0]![0] as LevelResult;
    expect(result).toMatchObject({ levelId: 'en-r1-l9', game: 'library', usedHint: false, wrong: [wrong] });
    expect(result.stars).toBe(2);
    expect(result.firstTry.length).toBeGreaterThan(0);
    expect(result.hinted).toBeUndefined();
    expect(texts(lastSaid())).toEqual([phrases.roundWin]);
    expect(w.get('[data-testid="result"]').text()).toContain('chạm nhầm 1 lần');

    await w.get('[data-testid="result"] .primary').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="result"]').exists()).toBe(false);
    expect(texts(lastSaid())[0]).toBe(phrases.libraryIntro);
  });

  it('Đèn Pin tô một sách đúng; tìm sách đó là "nhờ Đèn Pin", tối đa 2 sao', async () => {
    const w = mountView();
    await w.get('[data-testid="library-hint"]').trigger('click');
    expect(hints.value).toBe(START_HINTS - 1);
    const lit = w.get('.book.hint');
    const id = idOf(lit);
    expect(itemOf(id).topic).toBe(topicOf(w));
    expect(w.get('[data-testid="library-hint"]').attributes('disabled')).toBeDefined();
    const rounds = LIBRARY_CONFIG[settings.ageGroup].rounds;
    for (let i = 0; i < rounds; i++) await solveRound(w);
    const result = w.emitted('finish')![0]![0] as LevelResult;
    expect(result.usedHint).toBe(true);
    expect(result.hinted).toContain(id);
    expect(result.stars).toBe(2);
  });

  it('hết Đèn Pin thì không tô', async () => {
    hints.value = 0;
    const w = mountView();
    await w.get('[data-testid="library-hint"]').trigger('click');
    expect(w.find('.book.hint').exists()).toBe(false);
    expect(texts(lastSaid())).toEqual([phrases.noHints]);
  });

  it('Nghe lại đọc nhóm cần tìm; rời màn thì dừng đọc', async () => {
    const w = mountView();
    await w.get('[data-testid="library-replay"]').trigger('click');
    expect(texts(lastSaid())).toEqual([phrases.libraryFind, TOPICS[topicOf(w)]]);
    w.unmount();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
  });

  it('rời màn khi đang đọc từ cuối của lượt: không sang lượt sau', async () => {
    const w = mountView();
    let release!: () => void;
    const list = targets(w);
    for (const b of list.slice(0, -1)) await b.trigger('click');
    audio.mock!.speaker.say.mockImplementationOnce(() => new Promise<void>((r) => (release = r)));
    await list.at(-1)!.trigger('click');
    const count = said().length;
    w.unmount();
    release();
    await flushPromises();
    expect(said()).toHaveLength(count);
  });

  it('bàn phím: chạm đúng một cuốn thì focus sang cuốn còn chạm được, cả khi sang lượt mới', async () => {
    settings.ageGroup = 'mam';
    const w = mount(LibraryView, { props: { deck: decks.en, level }, attachTo: document.body });
    const [first, second] = targets(w);
    (first!.element as HTMLButtonElement).focus();
    await first!.trigger('click');
    await flushPromises();
    expect(document.activeElement?.classList.contains('book')).toBe(true);
    expect(document.activeElement).not.toBe(first!.element);
    (second!.element as HTMLButtonElement).focus();
    await second!.trigger('click');
    await flushPromises();
    // Lượt mới: focus vào một cuốn của lượt mới
    expect(w.get('.sky').element.contains(document.activeElement)).toBe(true);
    expect((document.activeElement as HTMLButtonElement).disabled).toBe(false);
    w.unmount();
  });

  it('Mầm: bìa chỉ có hình (có nhãn nghĩa), cả màn một nhóm; Cây: bìa chỉ có từ', async () => {
    settings.ageGroup = 'mam';
    const w = mountView();
    expect(w.classes()).toContain('little');
    const book = books(w)[0]!;
    expect(book.find('.term').exists()).toBe(false);
    expect(book.find('.emoji').exists()).toBe(true);
    const topic = topicOf(w);
    await solveRound(w);
    expect(topicOf(w)).toBe(topic);
    w.unmount();

    settings.ageGroup = 'cay';
    const c = mountView();
    // Nhóm con vật có 4 từ: 3 sách đúng + 4 sách nhiễu của nhóm khác (màn chỉ có 8 từ)
    expect(books(c).length).toBeGreaterThan(LIBRARY_CONFIG.mam.books);
    expect(books(c)[0]!.find('.emoji').exists()).toBe(false);
    expect(books(c)[0]!.get('.term').attributes('lang')).toBe('en');
  });

  it('sách bay: mỗi hàng tối đa 3 cuốn, cách đều nhau, hàng lẻ bay ngược; giảm chuyển động thì đứng yên', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    settings.ageGroup = 'cay';
    const w = mountView();
    const lanes = w.findAll('.lane');
    expect(lanes).toHaveLength(3);
    expect(lanes[1]!.classes()).toContain('back');
    const style = lanes[0]!.findAll('.flight')[1]!.attributes('style')!;
    expect(style).toContain(`animation-duration: ${LIBRARY_CONFIG.cay.crossSeconds}s`);
    expect(style).toContain('animation-delay: -2.67s');
    expect(w.get('[data-testid="library-sky"]').classes()).not.toContain('still');
    w.unmount();

    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const s = mountView();
    expect(s.get('[data-testid="library-sky"]').classes()).toContain('still');
    expect(s.get('.flight').attributes('style')).toBeUndefined();
  });

  it('từ của màn chưa đủ 2 nhóm chủ đề: về lại, không đọc, không ghi kết quả', () => {
    const w = mountView({ id: 'en-r1-l9', game: 'library', items: ['en-cat', 'en-dog', 'en-the'] });
    expect(w.emitted('exit')).toHaveLength(1);
    expect(w.emitted('finish')).toBeUndefined();
    expect(said()).toHaveLength(0);
    expect(books(w)).toHaveLength(0);
  });
});
