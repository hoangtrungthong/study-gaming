import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import {
  BOARD_GAMES,
  TIERS,
  decks,
  emptyProgress,
  gameNamesVi,
  phrases,
  regions,
  showDraftRegions,
  type LevelProgress,
  type Subject,
} from '@study/content';
import { gameInfo, games } from '../games/registry';
import { defaultSettings, settings } from '../settings';
import { activeDoc, type GameDoc } from '../progress/store';
import { setClock } from '../progress/clock';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const { default: IslandView } = await import('./IslandView.vue');

const said = () => audio.mock!.said;
const lastText = () =>
  said()
    .at(-1)!
    .map((s) => s.text);

/** Gói tiến độ có các màn đã xong (`levelId → sao`). */
function docWith(done: Record<string, LevelProgress['bestStars']>): GameDoc {
  const doc = emptyProgress({
    profileId: 'p1',
    deviceId: 'd1',
    now: new Date('2026-11-19T00:00:00Z'),
    ageGroup: 'choi',
    avatar: 'cat',
    settings: defaultSettings(),
  });
  const levels: Record<string, LevelProgress> = {};
  for (const [id, bestStars] of Object.entries(done)) levels[id] = { bestStars, firstDoneAt: '2026-11-19T00:00:00Z' };
  return { ...doc, levels };
}

const allOf = (subject: Subject, stars: LevelProgress['bestStars'] = 3) =>
  Object.fromEntries(regions[subject].flatMap((r) => r.levels).map((l) => [l.id, stars]));

const r1Done = Object.fromEntries(regions.en[0]!.levels.map((l) => [l.id, 3 as const]));

const r1MissingL3 = Object.fromEntries(Object.entries(r1Done).filter(([id]) => id !== 'en-r1-l3'));

const mountMap = (props: Record<string, unknown> = {}) =>
  mount(IslandView, { props: { deck: decks.en, ...props }, attachTo: document.body });

const scrollIntoView = vi.fn();

beforeEach(() => {
  Object.assign(settings, defaultSettings());
  activeDoc.value = null;
  said().length = 0;
  audio.mock!.speaker.stop.mockClear();
  scrollIntoView.mockClear();
  Element.prototype.scrollIntoView = scrollIntoView;
});

// Gỡ mọi bản đồ sau mỗi test: bản đồ còn sống sẽ phản ứng với activeDoc của test sau (theo dõi lại "bạn ở đây").
enableAutoUnmount(afterEach);

afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('IslandView: bản đồ', () => {
  it('chưa có hồ sơ: biển tầng A1, hai vùng song ngữ, màn 1 là "bạn ở đây", màn sau khoá có 🔒 và nhãn', async () => {
    const w = mountMap();
    expect(w.text()).toContain(decks.en.titleVi);
    const tier = w.get('[data-testid="tier-A1"]');
    expect(tier.attributes('aria-label')).toBe('Tầng A1 · Khởi đầu');
    expect(tier.text()).toBe('A1 · Khởi đầu');

    expect(w.findAll('.region')).toHaveLength(2);
    const r1 = w.get('[data-testid="region-en-r1"]');
    expect(r1.text()).toContain('Bến Cảng ABC');
    expect(r1.get('.target').text()).toBe('ABC Harbor');
    expect(r1.get('.target').attributes('lang')).toBe('en');
    expect(r1.classes()).toContain('region-open');
    expect(w.get('[data-testid="region-en-r2"]').classes()).toContain('region-locked');

    const l1 = w.get('[data-testid="level-en-r1-l1"]');
    expect(l1.attributes('aria-label')).toBe('Màn 1, Bạn ở đây, chơi tiếp');
    expect(l1.classes()).toContain('next');
    expect(l1.text()).toContain(phrases.mapHere);
    const l2 = w.get('[data-testid="level-en-r1-l2"]');
    expect(l2.attributes('aria-label')).toBe('Màn 2, đang khoá');
    expect(l2.text()).toContain('🔒');

    await flushPromises();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.contexts[0]).toBe(l1.element);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center', inline: 'center', behavior: 'auto' });
  });

  it('chạm màn đang mở thì chơi; chạm màn khoá thì Tomo nhắc, không chơi; nút quay lại', async () => {
    const w = mountMap();
    await w.get('[data-testid="level-en-r1-l2"]').trigger('click');
    expect(lastText()).toEqual([phrases.mapLevelLocked]);
    expect(w.get('[data-testid="tomo-says"]').text()).toContain(phrases.mapLevelLocked);
    await w.get('[data-testid="level-en-r2-l1"]').trigger('click');
    expect(lastText()).toEqual([phrases.mapRegionLocked]);
    expect(w.emitted('play')).toBeUndefined();

    await w.get('[data-testid="level-en-r1-l1"]').trigger('click');
    expect(w.emitted('play')).toEqual([['en-r1-l1']]);
    await w.get('.back').trigger('click');
    expect(w.emitted('back')).toHaveLength(1);
  });

  it('có tiến độ: màn xong hiện sao, vùng xong "có màu", chơi tiếp ở vùng 2', async () => {
    activeDoc.value = docWith({ ...r1Done, 'en-r1-l2': 1, 'en-r2-l1': 2 });
    const w = mountMap();
    const r1 = w.get('[data-testid="region-en-r1"]');
    expect(r1.classes()).toContain('region-done');
    expect(r1.get('h4').text()).toContain('đã xong');
    expect(w.get('[data-testid="region-en-r2"]').classes()).toContain('region-open');

    const done = w.get('[data-testid="level-en-r2-l1"]');
    expect(done.attributes('aria-label')).toBe('Màn 1, 2 trên 3 sao');
    expect(done.findAll('.stars .on')).toHaveLength(2);
    expect(w.get('[data-testid="level-en-r1-l2"]').attributes('aria-label')).toBe('Màn 2, 1 trên 3 sao');
    expect(w.get('[data-testid="level-en-r2-l2"]').attributes('aria-label')).toBe('Màn 2, Bạn ở đây, chơi tiếp');

    await flushPromises();
    expect(scrollIntoView.mock.contexts[0]).toBe(w.get('[data-testid="level-en-r2-l2"]').element);
  });

  it('màn đã mở nhưng không phải "chơi tiếp" ghi "đang mở"', () => {
    // Màn cuối vùng 1 xong nên vùng 2 mở, nhưng màn 3 vùng 1 còn thiếu nên nó mới là "chơi tiếp".
    activeDoc.value = docWith(r1MissingL3);
    const w = mountMap();
    expect(w.get('[data-testid="level-en-r1-l3"]').attributes('aria-label')).toBe('Màn 3, Bạn ở đây, chơi tiếp');
    expect(w.get('[data-testid="level-en-r2-l1"]').attributes('aria-label')).toBe('Màn 1, đang mở');
  });

  it('focusLevelId: cuộn tới màn vừa chơi thay cho màn chơi tiếp; máy muốn chuyển động thì cuộn mượt', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    activeDoc.value = docWith(r1Done);
    const w = mountMap({ focusLevelId: 'en-r1-l4' });
    await flushPromises();
    expect(scrollIntoView.mock.contexts[0]).toBe(w.get('[data-testid="level-en-r1-l4"]').element);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center', inline: 'center', behavior: 'smooth' });
  });

  it('xong hết đảo: không có màn chơi tiếp, không cuộn, tầng ghi đã xong', async () => {
    activeDoc.value = docWith(allOf('en'));
    const w = mountMap();
    await flushPromises();
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(w.findAll('.level.next')).toHaveLength(0);
    expect(w.get('[data-testid="tier-A1"]').attributes('aria-label')).toBe('Tầng A1 · Khởi đầu, đã xong');
    expect(w.get('[data-testid="tier-A1"]').text()).toContain('✅');
  });

  it('đảo tiếng Nhật: tên vùng bằng tiếng Nhật có lang="ja"', () => {
    const w = mount(IslandView, { props: { deck: decks.ja } });
    expect(w.get('[data-testid="region-ja-r1"] .target').attributes('lang')).toBe('ja');
    expect(w.get('[data-testid="tier-N5"]').text()).toBe('N5 · Khởi đầu');
  });

  it('đảo IT: nút tầng chỉ có tên tiếng Việt (CC-25)', () => {
    const w = mount(IslandView, { props: { deck: decks.it } });
    const kids = w.get('[data-testid="tier-kids"]');
    expect(kids.text()).toBe('Trẻ em');
    expect(kids.attributes('aria-label')).toBe('Tầng Trẻ em');
  });

  it('nút 🔊 đọc tên vùng tiếng Việt, tên bằng ngôn ngữ đảo và trạng thái', async () => {
    const w = mountMap();
    await w.get('[data-testid="listen-en-r2"]').trigger('click');
    expect(said().at(-1)).toEqual([
      { lang: 'vi', text: regions.en[1]!.titleVi },
      { lang: 'en', text: 'Color Garden' },
      { lang: 'vi', text: phrases.mapLocked },
    ]);
  });
});

describe('IslandView: tầng là các khúc của đường đi (CC-23, UI-6)', () => {
  afterEach(() => {
    TIERS.en.splice(1);
  });

  it('không còn tab tầng: tầng khoá chỉ có biển tên có 🔒 + nhãn, chạm thì Tomo nhắc "Xong tầng … để mở"', async () => {
    TIERS.en.push('A2');
    const w = mountMap();
    expect(w.find('[aria-pressed]').exists()).toBe(false);
    const a2 = w.get('[data-testid="tier-A2"]');
    expect(a2.text()).toContain('🔒');
    expect(a2.attributes('aria-label')).toBe('Tầng A2 · Sơ cấp, đang khoá');
    // Tầng A1 và A2 cùng nằm trên một đường; vùng của A1 vẫn thấy
    expect(w.findAll('.tier')).toHaveLength(2);
    expect(w.findAll('.region')).toHaveLength(2);
    await a2.trigger('click');
    expect(lastText()).toEqual([phrases.mapTierLockedBefore, 'Khởi đầu', phrases.mapTierLockedAfter]);
  });

  it('chạm biển tầng đã mở thì nghe tên tầng', async () => {
    TIERS.en.push('A2');
    activeDoc.value = docWith(allOf('en'));
    const w = mountMap();
    expect(w.get('[data-testid="tier-A2"]').attributes('aria-label')).toBe('Tầng A2 · Sơ cấp');
    await w.get('[data-testid="tier-A2"]').trigger('click');
    expect(lastText()).toEqual([phrases.mapTier, 'Sơ cấp']);
  });

  it('Mầm: chạm biển tầng đọc tên tầng; tầng khoá đọc cả trạng thái', async () => {
    TIERS.en.push('A2');
    settings.ageGroup = 'mam';
    const w = mountMap();
    await w.get('[data-testid="tier-A1"]').trigger('click');
    expect(lastText()).toEqual([phrases.mapTier, 'Khởi đầu']);
    await w.get('[data-testid="tier-A2"]').trigger('click');
    expect(lastText()).toEqual([
      phrases.mapTier,
      'Sơ cấp',
      phrases.mapLocked,
      phrases.mapTierLockedBefore,
      'Khởi đầu',
      phrases.mapTierLockedAfter,
    ]);
  });
});

describe('IslandView: đường đi (UI-6)', () => {
  const stopIds = (w: ReturnType<typeof mountMap>, region: string) =>
    w
      .get(`[data-testid="region-${region}"]`)
      .findAll('.stop')
      .map((li) => li.find('button').attributes('data-testid'));

  it('lượt ôn là một điểm đứng ngay trước "bạn ở đây"; điểm lệch trái / phải; đường đã đi tô đậm', () => {
    activeDoc.value = docWith({ 'en-r1-l1': 3, 'en-r1-l2': 2 });
    const w = mountMap();
    expect(stopIds(w, 'en-r1').slice(0, 4)).toEqual([
      'level-en-r1-l1',
      'level-en-r1-l2',
      'island-review',
      'level-en-r1-l3',
    ]);
    expect(w.findAll('[data-testid="island-review"]')).toHaveLength(1);
    const stops = w.get('[data-testid="region-en-r1"]').findAll('.stop');
    expect(stops[1]!.attributes('style')).toContain('padding-left: 33%');
    const trail = w.get('[data-testid="region-en-r1"] .trail');
    expect(trail.attributes('viewBox')).toBe('0 0 100 7');
    expect(trail.get('.trail-todo').attributes('d')).toMatch(/^M 50 0.5 C/);
    // Đã qua: màn 1, 2 và lượt ôn; nét đậm nối tới "bạn ở đây" (điểm thứ 4)
    expect(trail.get('.trail-done').attributes('d')).toMatch(/ 3.5$/);
    expect(w.get('[data-testid="region-en-r2"] .trail-done').attributes('d')).toBe('');
  });

  it('xong hết đảo: lượt ôn ở cuối đường', () => {
    activeDoc.value = docWith(allOf('en'));
    const w = mountMap();
    expect(stopIds(w, 'en-r2').at(-1)).toBe('island-review');
  });
});

describe('IslandView: nút về "bạn ở đây"', () => {
  type Callback = (entries: Partial<IntersectionObserverEntry>[]) => void;
  let fire: Callback;
  const observe = vi.fn();
  const disconnect = vi.fn();

  beforeEach(() => {
    observe.mockClear();
    disconnect.mockClear();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: Callback) {
          fire = cb;
        }
        observe = observe;
        disconnect = disconnect;
      },
    );
  });

  const jump = (w: ReturnType<typeof mountMap>) => w.find('[data-testid="map-here"]');

  it('điểm "bạn ở đây" ra khỏi màn thì hiện nút có mũi tên đúng hướng; bấm thì cuộn về và đưa focus tới đó', async () => {
    const w = mountMap();
    await flushPromises();
    const here = w.get('[data-testid="level-en-r1-l1"]');
    expect(observe).toHaveBeenCalledWith(here.element);
    expect(jump(w).exists()).toBe(false);

    fire([{ isIntersecting: false, boundingClientRect: { top: -300 } as DOMRectReadOnly }]);
    await flushPromises();
    expect(jump(w).text()).toBe(`⬆ ${phrases.buttonMapHere}`);
    fire([{ isIntersecting: false, boundingClientRect: { top: 2000 } as DOMRectReadOnly }]);
    await flushPromises();
    expect(jump(w).text()).toBe(`⬇ ${phrases.buttonMapHere}`);

    scrollIntoView.mockClear();
    await jump(w).trigger('click');
    expect(scrollIntoView.mock.contexts[0]).toBe(here.element);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center', inline: 'center', behavior: 'auto' });
    expect(document.activeElement).toBe(here.element);
    // Chồi không nghe tên nút
    expect(said()).toHaveLength(0);

    fire([{ isIntersecting: true, boundingClientRect: { top: 100 } as DOMRectReadOnly }]);
    await flushPromises();
    expect(jump(w).exists()).toBe(false);
    w.unmount();
    expect(disconnect).toHaveBeenCalled();
  });

  it('Mầm nghe tên nút; mở Chơi tự do rồi quay lại thì theo dõi lại điểm mới dựng', async () => {
    settings.ageGroup = 'mam';
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.useFakeTimers();
    const w = mountMap();
    await flushPromises();
    // Cuộn mượt lúc mở: chưa theo dõi ngay, để nút không nháy lên giữa lúc cuộn
    expect(observe).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(700);
    expect(observe).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
    fire([{ isIntersecting: false, boundingClientRect: { top: -300 } as DOMRectReadOnly }]);
    await flushPromises();
    await jump(w).trigger('click');
    expect(lastText()).toEqual([phrases.buttonMapHere]);
    expect(scrollIntoView).toHaveBeenLastCalledWith({ block: 'center', inline: 'center', behavior: 'smooth' });

    await w.get('[data-testid="free-play"]').trigger('click');
    expect(jump(w).exists()).toBe(false);
    await w.get('[data-testid="free-play"]').trigger('click');
    await flushPromises();
    expect(observe).toHaveBeenCalledTimes(2);
    expect(observe).toHaveBeenLastCalledWith(w.get('[data-testid="level-en-r1-l1"]').element);
    expect(jump(w).exists()).toBe(false);
  });

  it('rời bản đồ trước khi cuộn mượt xong thì không theo dõi', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.useFakeTimers();
    const w = mountMap();
    await flushPromises();
    w.unmount();
    await vi.advanceTimersByTimeAsync(700);
    expect(observe).not.toHaveBeenCalled();
  });

  it('tiến độ đổi khi đang mở bản đồ: theo dõi điểm "bạn ở đây" mới; hết màn chơi tiếp thì nút tắt', async () => {
    const w = mountMap();
    await flushPromises();
    fire([{ isIntersecting: false, boundingClientRect: { top: -300 } as DOMRectReadOnly }]);
    await flushPromises();
    expect(jump(w).exists()).toBe(true);
    activeDoc.value = docWith({ 'en-r1-l1': 3 });
    await flushPromises();
    expect(observe).toHaveBeenLastCalledWith(w.get('[data-testid="level-en-r1-l2"]').element);
    expect(jump(w).exists()).toBe(false);
    fire([{ isIntersecting: false, boundingClientRect: { top: -300 } as DOMRectReadOnly }]);
    activeDoc.value = docWith(allOf('en'));
    await flushPromises();
    expect(jump(w).exists()).toBe(false);
    // Đang mở Chơi tự do thì không theo dõi (bản đồ không có trên trang)
    await w.get('[data-testid="free-play"]').trigger('click');
    const calls = observe.mock.calls.length;
    activeDoc.value = docWith({ 'en-r1-l1': 3 });
    await flushPromises();
    expect(observe.mock.calls.length).toBe(calls);
  });

  it('xong hết đảo: không có "bạn ở đây" nên không theo dõi', async () => {
    activeDoc.value = docWith(allOf('en'));
    mountMap();
    await flushPromises();
    expect(observe).not.toHaveBeenCalled();
  });
});

describe('IslandView: nhóm Mầm', () => {
  beforeEach(() => {
    settings.ageGroup = 'mam';
  });

  it('chạm màn mở: đọc tên + trạng thái rồi mới chơi; chạm hai lần chỉ mở một lần', async () => {
    const w = mountMap();
    const l1 = w.get('[data-testid="level-en-r1-l1"]');
    void l1.trigger('click');
    void l1.trigger('click');
    await flushPromises();
    expect(said()).toHaveLength(1);
    expect(lastText()).toEqual([phrases.mapLevel, '1', phrases.mapNext]);
    expect(w.emitted('play')).toEqual([['en-r1-l1']]);
  });

  it('chạm màn xong đọc số sao; chạm màn khoá đọc tên, trạng thái và lời nhắc', async () => {
    activeDoc.value = docWith({ 'en-r1-l1': 2 });
    const w = mountMap();
    await w.get('[data-testid="level-en-r1-l1"]').trigger('click');
    await flushPromises();
    expect(lastText()).toEqual([phrases.mapLevel, '1', '2', phrases.mapStarsOf3]);
    await w.get('[data-testid="level-en-r1-l3"]').trigger('click');
    expect(lastText()).toEqual([phrases.mapLevel, '3', phrases.mapLocked, phrases.mapLevelLocked]);
    expect(w.emitted('play')).toEqual([['en-r1-l1']]);
  });

  it('màn mở nhưng không phải chơi tiếp thì đọc "đang mở"', async () => {
    activeDoc.value = docWith(r1MissingL3);
    const w = mountMap();
    await w.get('[data-testid="level-en-r2-l1"]').trigger('click');
    await flushPromises();
    expect(lastText()).toEqual([phrases.mapLevel, '1', phrases.mapOpen]);
  });

  it('giọng không đọc xong thì sau 4 giây vẫn mở trò', async () => {
    vi.useFakeTimers();
    audio.mock!.speaker.say.mockImplementationOnce(() => new Promise<void>(() => {}));
    const w = mountMap();
    await w.get('[data-testid="level-en-r1-l1"]').trigger('click');
    expect(w.emitted('play')).toBeUndefined();
    await vi.advanceTimersByTimeAsync(4000);
    expect(w.emitted('play')).toEqual([['en-r1-l1']]);
  });

  it('đang đọc tên màn mà bấm màn khoá: lần bấm sau thắng, không mở trò', async () => {
    vi.useFakeTimers();
    audio.mock!.speaker.say.mockImplementationOnce(async () => {
      audio.mock!.speaker.turn++;
      await new Promise<void>(() => {});
    });
    const w = mountMap();
    await w.get('[data-testid="level-en-r1-l1"]').trigger('click');
    await w.get('[data-testid="level-en-r1-l3"]').trigger('click');
    await vi.advanceTimersByTimeAsync(4000);
    expect(w.emitted('play')).toBeUndefined();
    expect(lastText()).toEqual([phrases.mapLevel, '3', phrases.mapLocked, phrases.mapLevelLocked]);
  });

  it('rời màn khi đang đọc thì không mở trò, dừng giọng', async () => {
    const w = mountMap();
    await w.get('[data-testid="level-en-r1-l1"]').trigger('click');
    w.unmount();
    await flushPromises();
    expect(w.emitted('play')).toBeUndefined();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
  });
});

describe('IslandView: nhóm "ABC" của Mầm (alphabet AB-Q9 (a))', () => {
  beforeEach(() => {
    settings.ageGroup = 'mam';
    showDraftRegions(true);
  });
  afterEach(() => showDraftRegions(false));

  const regionIds = (w: ReturnType<typeof mountMap>) => w.findAll('.region').map((r) => r.attributes('data-testid'));

  it('khúc "Chữ cái" đứng trước Bến Cảng ABC; Mầm chưa chơi màn từ thì "bạn ở đây" là màn chữ cái đầu, en-r1-l1 vẫn mở', async () => {
    const w = mountMap();
    expect(regionIds(w).slice(0, 2)).toEqual(['region-abc', 'region-en-r1']);
    const group = w.get('[data-testid="region-abc"]');
    expect(group.get('h4').text()).toContain(phrases.mapAbc);
    expect(group.get('.target').text()).toBe('ABC');

    const abc1 = w.get('[data-testid="level-en-r1-abc1"]');
    expect(abc1.classes()).toContain('next');
    expect(abc1.attributes('aria-label')).toBe(`${phrases.mapLevel} 1, ${phrases.mapHere}, ${phrases.mapNext}`);
    expect(abc1.get('.badge').text()).toBe(gameInfo('trace').icon);
    expect(w.get('[data-testid="level-en-r1-abc2"]').get('.badge').text()).toBe(gameInfo('find').icon);
    const l1 = w.get('[data-testid="level-en-r1-l1"]');
    expect(l1.classes()).not.toContain('next');
    expect(l1.attributes('aria-label')).toBe(`${phrases.mapLevel} 1, ${phrases.mapOpen}`);

    await flushPromises();
    expect(scrollIntoView.mock.contexts[0]).toBe(abc1.element);

    await abc1.trigger('click');
    await flushPromises();
    expect(lastText()).toEqual([phrases.mapLevel, '1', phrases.mapNext]);
    expect(w.emitted('play')).toEqual([['en-r1-abc1']]);
  });

  it('đã chơi màn từ thì "bạn ở đây" vẫn ở màn từ; màn chữ cái xong hiện sao', () => {
    activeDoc.value = docWith({ 'en-r1-l1': 3, 'en-r1-abc1': 2 });
    const w = mountMap();
    expect(w.get('[data-testid="level-en-r1-l2"]').classes()).toContain('next');
    expect(w.get('[data-testid="level-en-r1-abc2"]').classes()).not.toContain('next');
    expect(w.get('[data-testid="level-en-r1-abc1"]').attributes('aria-label')).toBe(
      `${phrases.mapLevel} 1, 2 ${phrases.mapStarsOf3}`,
    );
  });

  it('nút 🔊 của khúc "Chữ cái" đọc tên tiếng Việt và trạng thái', async () => {
    const w = mountMap();
    await w.get('[data-testid="listen-abc"]').trigger('click');
    expect(said().at(-1)).toEqual([
      { lang: 'vi', text: phrases.mapAbc },
      { lang: 'vi', text: phrases.mapOpen },
    ]);
  });

  it('Chồi / Cây không thấy; Mầm ở bản thường (file chữ cái còn draft) cũng không thấy', async () => {
    for (const age of ['choi', 'cay'] as const) {
      settings.ageGroup = age;
      const w = mountMap();
      expect(w.find('[data-testid="region-abc"]').exists()).toBe(false);
      expect(w.get('[data-testid="level-en-r1-l1"]').classes()).toContain('next');
      // Chờ cuộn lúc mở xong rồi mới gỡ (gỡ sớm thì bản đồ không còn để cuộn)
      await flushPromises();
      w.unmount();
    }
    settings.ageGroup = 'mam';
    showDraftRegions(false);
    const w = mountMap();
    expect(w.find('[data-testid="region-abc"]').exists()).toBe(false);
    expect(w.get('[data-testid="level-en-r1-l1"]').classes()).toContain('next');
  });

  it('Hạt ở bản thường (góc chữ cái chưa bật) vẫn có "bạn ở đây" của bản đồ thường, không có nhóm "ABC"', async () => {
    settings.ageGroup = 'hat';
    showDraftRegions(false);
    for (const deck of [decks.en, decks.ja]) {
      const w = mountMap({ deck });
      expect(w.find('[data-testid="region-abc"]').exists()).toBe(false);
      expect(w.findAll('.level.next')).toHaveLength(1);
      await flushPromises();
      w.unmount();
    }
  });

  it('đảo không có file chữ cái (tiếng Nhật): bản đồ như cũ', () => {
    const w = mountMap({ deck: decks.ja });
    expect(w.find('[data-testid="region-abc"]').exists()).toBe(false);
  });
});

describe('IslandView: Chơi tự do (CC-22, CC-24)', () => {
  it('mở danh sách trò: trò có nội dung thì chơi, trò chưa mở thì khoá và Tomo nhắc', async () => {
    const w = mountMap();
    const toggle = w.get('[data-testid="free-play"]');
    expect(toggle.attributes('aria-expanded')).toBe('false');
    await toggle.trigger('click');
    expect(toggle.attributes('aria-expanded')).toBe('true');
    expect(lastText()).toEqual([phrases.mapFreePlay]);
    expect(w.find('.map').exists()).toBe(false);

    const match = w.get('[data-testid="play-match"]');
    expect(match.attributes('aria-label')).toBe('Ghép Đôi');
    await match.trigger('click');
    await w.get('[data-testid="play-rain"]').trigger('click');
    expect(w.emitted('freePlay')).toEqual([['match'], ['rain']]);

    const sentence = w.get('[data-testid="play-sentence"]');
    expect(sentence.classes()).toContain('locked');
    expect(sentence.attributes('aria-label')).toBe('Xếp Câu, đang khoá');
    expect(sentence.text()).toContain('🔒');
    await sentence.trigger('click');
    expect(lastText()).toEqual([phrases.mapGameLocked]);
    expect(w.emitted('freePlay')).toHaveLength(2);
    expect(w.find('[data-testid="play-kana"]').exists()).toBe(false);

    await toggle.trigger('click');
    expect(w.find('.map').exists()).toBe(true);
    expect(said()).toHaveLength(2);
  });

  it('mở màn Xếp Câu thì Xếp Câu chơi được; Mầm chạm trò khoá thì nghe cả tên trò', async () => {
    activeDoc.value = docWith(Object.fromEntries(regions.en[0]!.levels.slice(0, 4).map((l) => [l.id, 3 as const])));
    const w = mountMap();
    await w.get('[data-testid="free-play"]').trigger('click');
    expect(w.get('[data-testid="play-sentence"]').classes()).not.toContain('locked');

    settings.ageGroup = 'mam';
    const it = mount(IslandView, { props: { deck: decks.it } });
    await it.get('[data-testid="free-play"]').trigger('click');
    await it.get('[data-testid="play-maze"]').trigger('click');
    expect(lastText()).toEqual(['Đưa Bit Về Nhà', phrases.mapLocked, phrases.mapGameLocked]);
  });
});

describe('IslandView: Mầm nghe tên nút (Yêu cầu 11.2)', () => {
  beforeEach(() => {
    settings.ageGroup = 'mam';
  });

  it('nút Bản đồ: đọc tên nút rồi mới quay lại; bấm hai lần chỉ quay lại một lần', async () => {
    const w = mountMap();
    const back = w.get('[data-testid="island-back"]');
    expect(back.text()).toBe('← Bản đồ');
    void back.trigger('click');
    await back.trigger('click');
    await flushPromises();
    expect(lastText()).toEqual([phrases.buttonMap]);
    expect(w.emitted('back')).toHaveLength(1);
  });

  it('giọng không đọc xong thì sau 1,5 giây vẫn quay lại', async () => {
    vi.useFakeTimers();
    audio.mock!.speaker.say.mockImplementationOnce(() => new Promise(() => {}));
    const w = mountMap();
    await w.get('[data-testid="island-back"]').trigger('click');
    expect(w.emitted('back')).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1500);
    expect(w.emitted('back')).toHaveLength(1);
    vi.useRealTimers();
  });

  it('Chơi tự do / Xem bản đồ đọc tên nút; trò chơi được đọc tên trò rồi mới chơi', async () => {
    const w = mountMap();
    const toggle = w.get('[data-testid="free-play"]');
    await toggle.trigger('click');
    expect(lastText()).toEqual([phrases.buttonFreePlay, phrases.mapFreePlay]);
    await w.get('[data-testid="play-match"]').trigger('click');
    await flushPromises();
    expect(lastText()).toEqual(['Ghép Đôi']);
    expect(w.emitted('freePlay')).toEqual([['match']]);
    await toggle.trigger('click');
    expect(lastText()).toEqual([phrases.buttonSeeMap]);
  });

  it('số màn và số sao đọc bằng đoạn số tạo sẵn', async () => {
    activeDoc.value = docWith({ 'en-r1-l1': 2 });
    const w = mountMap();
    await w.get('[data-testid="level-en-r1-l1"]').trigger('click');
    await flushPromises();
    expect(said()[0]!.map((s) => s.text)).toEqual([phrases.mapLevel, '1', '2', phrases.mapStarsOf3]);
  });
});

describe('IslandView: nút "Ôn" (SR-Q2, SR-Q3)', () => {
  const TODAY = '2026-11-19';
  const card = (due: string) => ({ due, ivl: 1, ease: 250, lapses: 0, updatedAt: 'x', updatedBy: 'y' });
  /** Hồ sơ có thẻ ôn (`itemId → ngày đến hạn`) và số thẻ đã ôn hôm nay. */
  function withCards(cards: Record<string, string>, reviewedToday = 0): GameDoc {
    const doc = docWith({});
    const review = { runs: 0, cards: { [TODAY]: reviewedToday } };
    const counters = { plays: {}, items: {}, minutes: {}, hintsUsed: 0, adHints: 0, review };
    const srs = Object.fromEntries(Object.entries(cards).map(([id, due]) => [id, card(due)]));
    return { ...doc, srs, byDevice: { d1: counters } };
  }
  const button = (w: ReturnType<typeof mountMap>) => w.get('[data-testid="island-review"]');

  beforeEach(() => setClock(() => new Date(2026, 10, 19, 9)));
  afterEach(() => setClock(null));

  it('hiện số thẻ đến hạn của đảo; chạm thì vào lượt ôn (Chồi vào ngay, không đọc)', async () => {
    activeDoc.value = withCards({
      'en-apple': TODAY,
      'en-cat': '2026-11-10',
      'en-dog': '2026-11-20',
      'ja-mizu': TODAY,
    });
    const w = mountMap();
    expect(button(w).attributes('data-state')).toBe('open');
    expect(button(w).attributes('aria-label')).toBe('Ôn tập, 2 từ đến hạn');
    expect(button(w).text()).toContain('🔁');
    expect(button(w).text()).toContain('2');
    await button(w).trigger('click');
    expect(w.emitted('review')).toHaveLength(1);
    expect(said()).toEqual([]);
  });

  it('không có thẻ đến hạn: khoá có 🔒 và nhãn, chạm thì Tomo nói lý do, không vào ôn', async () => {
    activeDoc.value = withCards({ 'en-apple': '2026-11-20' });
    const w = mountMap();
    expect(button(w).attributes('data-state')).toBe('none');
    expect(button(w).attributes('aria-label')).toBe('Ôn tập, chưa có từ cần ôn');
    expect(button(w).text()).toContain('🔒');
    await button(w).trigger('click');
    expect(w.emitted('review')).toBeUndefined();
    expect(lastText()).toEqual([phrases.reviewNone]);
    expect(w.get('[data-testid="tomo-says"]').text()).toContain(phrases.reviewNone);
  });

  it('hết trần ngày: "Đủ rồi", Tomo báo hôm nay ôn đủ; Mầm nghe cả tên nút', async () => {
    activeDoc.value = withCards({ 'en-apple': TODAY }, 24);
    const w = mountMap();
    expect(button(w).attributes('data-state')).toBe('full');
    expect(button(w).attributes('aria-label')).toBe('Ôn tập, hôm nay đã đủ');
    expect(button(w).text()).toContain('Đủ rồi');
    await button(w).trigger('click');
    expect(lastText()).toEqual([phrases.reviewDailyDone]);
    settings.ageGroup = 'mam';
    await flushPromises();
    // Trần Mầm là 10: 24 thẻ đã ôn vẫn là hết trần
    await button(w).trigger('click');
    expect(lastText()).toEqual([phrases.reviewButton, phrases.reviewDailyDone]);
    expect(w.emitted('review')).toBeUndefined();
  });

  it('Mầm: đọc tên nút, lời mời và số từ rồi mới vào lượt ôn', async () => {
    settings.ageGroup = 'mam';
    const seven = ['en-apple', 'en-cat', 'en-dog', 'en-fish', 'en-bird', 'en-red', 'en-blue'];
    activeDoc.value = withCards(Object.fromEntries(seven.map((id) => [id, TODAY])));
    const w = mountMap();
    expect(button(w).attributes('aria-label')).toBe('Ôn tập, 7 từ đến hạn');
    await button(w).trigger('click');
    await flushPromises();
    // Đọc số từ của lượt này (Mầm: 5 từ một phần), không phải 7 thẻ đến hạn
    expect(lastText()).toEqual([phrases.reviewButton, phrases.reviewIntro, phrases.reviewCount, '5']);
    expect(w.emitted('review')).toHaveLength(1);
  });

  it('chưa có hồ sơ: nút khoá, không có thẻ', () => {
    const w = mountMap();
    expect(button(w).attributes('data-state')).toBe('none');
  });
});

describe('IslandView: Thử vượt (engagement Yêu cầu 3)', () => {
  const r2 = regions.en[1]!;
  const skipped = (): GameDoc => ({ ...docWith({}), skips: { [r2.id]: { at: '2026-11-19T00:00:00Z', score: 11 } } });

  beforeEach(() => setClock(() => new Date(2026, 10, 19, 9)));
  afterEach(() => setClock(null));

  it('Chồi: nút ở vùng khoá đầu tiên; chạm thì Tomo đọc luật rồi mới mở bài', async () => {
    activeDoc.value = docWith({});
    settings.ageGroup = 'choi';
    const w = mountMap();
    const button = w.get(`[data-testid="skip-${r2.id}"]`);
    expect(button.text()).toContain(phrases.skipButton);
    expect(w.find(`[data-testid="skip-${regions.en[0]!.id}"]`).exists()).toBe(false);
    void button.trigger('click');
    void button.trigger('click');
    await flushPromises();
    expect(said()).toHaveLength(1);
    expect(lastText()).toEqual([phrases.skipIntro]);
    // Đã mở bài: bấm lại trước khi rời bản đồ không mở lần hai
    await button.trigger('click');
    await flushPromises();
    expect(w.emitted('skip')).toEqual([[r2.id]]);
  });

  it('Mầm, Hạt, chưa có hồ sơ, hôm nay đã thử: không có nút', () => {
    for (const age of ['mam', 'hat'] as const) {
      activeDoc.value = docWith({});
      settings.ageGroup = age;
      expect(mountMap().find(`[data-testid="skip-${r2.id}"]`).exists()).toBe(false);
    }
    settings.ageGroup = 'cay';
    activeDoc.value = null;
    expect(mountMap().find(`[data-testid="skip-${r2.id}"]`).exists()).toBe(false);
    const doc = docWith({});
    const counters = { plays: {}, items: {}, minutes: {}, hintsUsed: 0, adHints: 0, review: { runs: 0, cards: {} } };
    activeDoc.value = { ...doc, byDevice: { d1: { ...counters, skipTries: { '2026-11-19': [r2.id] } } } };
    expect(mountMap().find(`[data-testid="skip-${r2.id}"]`).exists()).toBe(false);
  });

  it('rời bản đồ khi Tomo đang đọc luật: không mở bài', async () => {
    activeDoc.value = docWith({});
    settings.ageGroup = 'cay';
    const w = mountMap();
    await flushPromises();
    void w.get(`[data-testid="skip-${r2.id}"]`).trigger('click');
    w.unmount();
    await flushPromises();
    expect(w.emitted('skip')).toBeUndefined();
  });

  it('vùng đã vượt: màn hiện "đã vượt", nhãn và lời đọc có trạng thái, chạm thì chơi; vùng đó hết nút', async () => {
    activeDoc.value = skipped();
    settings.ageGroup = 'choi';
    const w = mountMap();
    expect(w.find(`[data-testid="skip-${r2.id}"]`).exists()).toBe(false);
    const level = w.get(`[data-testid="level-${r2.levels[1]!.id}"]`);
    expect(level.classes()).toContain('level-skipped');
    expect(level.text()).toContain(phrases.mapSkipped);
    expect(level.attributes('aria-label')).toBe(`${phrases.mapLevel} 2, ${phrases.mapSkipped}`);
    await level.trigger('click');
    expect(w.emitted('play')).toEqual([[r2.levels[1]!.id]]);
  });

  it('hết màn mở: "Bạn ở đây" là màn đã vượt đầu tiên, nhãn vẫn nói "đã vượt"', () => {
    activeDoc.value = { ...skipped(), levels: docWith(r1Done).levels };
    settings.ageGroup = 'choi';
    const level = mountMap().get(`[data-testid="level-${r2.levels[0]!.id}"]`);
    expect(level.classes()).toContain('next');
    expect(level.attributes('aria-label')).toBe(
      `${phrases.mapLevel} 1, ${phrases.mapSkipped}, ${phrases.mapHere}, ${phrases.mapNext}`,
    );
  });

  it('Mầm chạm màn đã vượt là "Bạn ở đây": Tomo đọc cả "đã vượt"', async () => {
    activeDoc.value = { ...skipped(), levels: docWith(r1Done).levels };
    settings.ageGroup = 'mam';
    const w = mountMap();
    await w.get(`[data-testid="level-${r2.levels[0]!.id}"]`).trigger('click');
    await flushPromises();
    expect(said()[0]!.map((s) => s.text)).toEqual([phrases.mapLevel, '1', phrases.mapSkipped, phrases.mapNext]);
  });
});

describe('IslandView: Đèn Năng Lượng (engagement Yêu cầu 4)', () => {
  const NOW = new Date(2026, 10, 19, 9);
  const TODAY = '2026-11-19';
  /** Hồ sơ Cây có `lamps` đèn lúc này, các màn đã xong `done`, thẻ ôn `cards` (mã từ → ngày đến hạn). */
  function cay(
    lamps: number,
    done: Record<string, LevelProgress['bestStars']> = {},
    cards: Record<string, string> = {},
  ) {
    const doc = docWith(done);
    const srs = Object.fromEntries(
      Object.entries(cards).map(([id, due]) => [
        id,
        { due, ivl: 1, ease: 250, lapses: 0, updatedAt: 'x', updatedBy: 'y' },
      ]),
    );
    const energy = { lamps, at: NOW.toISOString(), updatedAt: 'x', updatedBy: 'd1' };
    settings.ageGroup = 'cay';
    activeDoc.value = { ...doc, energy, srs };
  }

  beforeEach(() => setClock(() => NOW));
  afterEach(() => {
    setClock(null);
    delete settings.energyOn;
  });

  it('Cây có đèn ở hàng công cụ, không có lời nhắc khi còn đèn; Chồi và Cây đã tắt đèn thì không có đèn', () => {
    cay(3);
    const w = mountMap();
    expect(w.get('.tools [data-testid="energy-lamps"]').attributes('data-lamps')).toBe('3');
    expect(w.find('[data-testid="energy-empty"]').exists()).toBe(false);
    settings.energyOn = false;
    expect(mountMap().find('[data-testid="energy-lamps"]').exists()).toBe(false);
    delete settings.energyOn;
    settings.ageGroup = 'choi';
    expect(mountMap().find('[data-testid="energy-lamps"]').exists()).toBe(false);
  });

  it('hết đèn: lời nhắc ôn; màn chưa xong chạm thì Tomo nhắc, màn đã xong vẫn chơi lại', async () => {
    cay(0, { 'en-r1-l1': 3 });
    const w = mountMap();
    expect(w.get('[data-testid="energy-empty"]').text()).toContain(phrases.energyEmpty);
    await w.get('[data-testid="level-en-r1-l2"]').trigger('click');
    expect(lastText()).toEqual([phrases.energyEmptyTap]);
    expect(w.get('[data-testid="tomo-says"]').text()).toBe('');
    expect(w.emitted('play')).toBeUndefined();
    await w.get('[data-testid="level-en-r1-l1"]').trigger('click');
    expect(w.emitted('play')).toEqual([['en-r1-l1']]);
  });

  it('nút Ôn của lời nhắc: có từ đến hạn thì vào lượt ôn, không có thì Tomo nói lý do', async () => {
    cay(0, {}, { 'en-apple': TODAY });
    const w = mountMap();
    await w.get('[data-testid="energy-review"]').trigger('click');
    expect(w.emitted('review')).toHaveLength(1);
    cay(0, {}, { 'en-apple': '2026-11-25' });
    const none = mountMap();
    await none.get('[data-testid="energy-review"]').trigger('click');
    expect(lastText()).toEqual([phrases.reviewNone]);
    expect(none.emitted('review')).toBeUndefined();
  });

  it('nút Ôn của lời nhắc khi hôm nay đã ôn đủ: Tomo báo đã đủ', async () => {
    cay(0, {}, { 'en-apple': TODAY });
    const counters = {
      plays: {},
      items: {},
      minutes: {},
      hintsUsed: 0,
      adHints: 0,
      review: { runs: 0, cards: { [TODAY]: 99 } },
    };
    activeDoc.value = { ...activeDoc.value!, byDevice: { d1: counters } };
    const w = mountMap();
    await w.get('[data-testid="energy-review"]').trigger('click');
    expect(lastText()).toEqual([phrases.reviewDailyDone]);
  });
});

describe('tên trò trong registry khớp danh sách đọc tạo sẵn', () => {
  it('nameVi của mọi trò bằng gameNamesVi (collectSpeech)', () => {
    for (const g of games) expect(g.nameVi).toBe(gameNamesVi[g.kind]);
    // Trò cờ có tên đọc từ spec `chess` việc 1, vào registry ở việc 7: trò cờ chưa đăng ký thì chưa tính
    const pendingBoard = BOARD_GAMES.filter((kind) => !games.some((g) => g.kind === kind));
    expect(games).toHaveLength(Object.keys(gameNamesVi).length - pendingBoard.length);
  });
});
