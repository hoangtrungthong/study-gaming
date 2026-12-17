import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { alphabet, decks, emptyCounters, letterById, letterSegments, phrases, showDraftRegions } from '@study/content';
import { useDatabase } from '../db';
import { defaultSettings, settings } from '../settings';
import { memoryDb, memoryStorage } from '../test/progress';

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
const { default: AlphabetHomeView } = await import('./AlphabetHomeView.vue');
const { resetGoalCheered } = await import('../components/GoalRing.vue');
const { setClock } = await import('../progress/clock');
const { usePackInstaller } = await import('../packs/manager');

const vi_ = (text: string) => ({ lang: 'vi', text });

async function start(done: string[] = []) {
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
  await createProfile({ ageGroup: 'hat', avatar: 'fox', nickname: 'Bin' });
  const levels = Object.fromEntries(done.map((id) => [id, { bestStars: 3 as const, firstDoneAt: 'x' }]));
  await updateActiveDoc((doc) => ({ ...doc, introSeen: true, levels }));
}

beforeEach(() => {
  Object.assign(settings, defaultSettings());
  audio.mock!.said.length = 0;
  audio.mock!.speaker.stop.mockClear();
  showDraftRegions(true);
  resetGoalCheered();
});
afterEach(async () => {
  showDraftRegions(false);
  setClock(null);
  await flushProgress();
  disposeProgress();
  useDatabase(null);
});

describe('AlphabetHomeView (góc chữ cái, AB-Q1 (a))', () => {
  it('vòng Hạt Sáng chỉ có vòng, không số (EN-Q5); vừa đạt mục tiêu thì Tomo chúc khi về', async () => {
    setClock(() => new Date(2026, 10, 19, 9, 0));
    settings.ageGroup = 'hat';
    await start();
    mount(AlphabetHomeView).unmount();
    expect(audio.mock!.said).toEqual([]);
    await updateActiveDoc((doc) => ({ ...doc, byDevice: { a: { ...emptyCounters(), xp: { '2026-11-19': 40 } } } }));
    const w = mount(AlphabetHomeView);
    expect(w.get('[data-testid="goal-ring"]').attributes('aria-label')).toBe('Vòng Hạt Sáng đã đầy');
    expect(w.find('[data-testid="goal-today"]').exists()).toBe(false);
    expect(audio.mock!.said).toEqual([[vi_(phrases.goalReached)]]);
    w.unmount();
    mount(AlphabetHomeView);
    expect(audio.mock!.said).toHaveLength(1);
  });

  it('góc chữ cái là trang chủ của Hạt: chạy lượt kiểm gói tự động, Tomo báo vùng mới một lần (2026-12-17)', () => {
    const fake = { check: vi.fn(async () => 'checked'), takeAnnouncement: vi.fn(() => ['en']) };
    usePackInstaller(fake as unknown as import('../packs/installer').PackInstaller);
    try {
      mount(AlphabetHomeView);
      expect(fake.check).toHaveBeenCalledWith(false);
      expect(audio.mock!.said.at(-1)).toEqual([
        vi_(phrases.newContent),
        vi_(decks.en.titleVi),
        vi_(phrases.newContentEnd),
      ]);
    } finally {
      usePackInstaller(null);
    }
  });

  it('tiêu đề, hồ sơ, 26 chữ (chưa sáng); Tomo chào; "Chơi" đọc tên rồi mở màn chữ cái đầu', async () => {
    await start();
    const w = mount(AlphabetHomeView);
    expect(w.get('h1').text()).toBe('Góc chữ cái');
    expect(w.get('[data-testid="switch-profile"]').text()).toContain('Bin');
    expect(w.findAll('[data-testid^="abc-letter-"]')).toHaveLength(26);
    expect(w.get('[data-testid="abc-letter-A"]').attributes('data-learned')).toBe('false');
    await w.get('.tomo').trigger('click');
    expect(audio.mock!.said.at(-1)).toEqual([vi_(phrases.abcHello)]);
    await w.get('[data-testid="abc-play"]').trigger('click');
    await flushPromises();
    expect(audio.mock!.said.at(-1)).toEqual([vi_(phrases.abcPlay)]);
    expect(w.emitted('playLevel')).toEqual([['en-r1-abc1']]);
  });

  it('màn đã xong làm chữ sáng, "Chơi" vào màn tiếp; chạm chữ thì đọc "B … ball"', async () => {
    await start(['en-r1-abc1', 'en-r1-abc2']);
    const w = mount(AlphabetHomeView);
    expect(w.get('[data-testid="abc-letter-A"]').attributes('data-learned')).toBe('true');
    expect(w.get('[data-testid="abc-letter-B"]').attributes('data-learned')).toBe('true');
    expect(w.get('[data-testid="abc-letter-C"]').attributes('data-learned')).toBe('false');
    await w.get('[data-testid="abc-letter-B"]').trigger('click');
    expect(audio.mock!.said.at(-1)).toEqual(letterSegments(letterById('B')!));
    expect(w.get('[data-testid="abc-letter-B"]').classes()).toContain('pressed');
    await w.get('[data-testid="abc-play"]').trigger('click');
    await flushPromises();
    expect(w.emitted('playLevel')).toEqual([['en-r1-abc3']]);
  });

  it('xong hết màn (AB-Q6): Tomo báo, "Chơi" chơi lại một màn đã xong ngẫu nhiên', async () => {
    await start(alphabet.levels.map((l) => l.id));
    const w = mount(AlphabetHomeView, { props: { rng: () => 0.999 } });
    await w.get('[data-testid="abc-play"]').trigger('click');
    await flushPromises();
    expect(audio.mock!.said.at(-1)).toEqual([vi_(phrases.abcAllDone)]);
    expect(w.emitted('playLevel')).toEqual([[alphabet.levels.at(-1)!.id]]);
  });

  it('đổi hồ sơ, Cài đặt: đọc tên nút rồi mới phát; bấm lại trong lúc đọc thì bỏ qua; rời màn thì dừng đọc', async () => {
    await start();
    const w = mount(AlphabetHomeView);
    const click = w.get('[data-testid="open-settings"]').trigger('click');
    await w.get('[data-testid="open-settings"]').trigger('click');
    await click;
    await flushPromises();
    expect(w.emitted('settings')).toHaveLength(1);
    expect(audio.mock!.said.filter((s) => s[0]?.text === phrases.buttonSettings)).toHaveLength(1);
    await w.get('[data-testid="switch-profile"]').trigger('click');
    await flushPromises();
    expect(w.emitted('switchProfile')).toHaveLength(1);
    w.unmount();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
  });

  it('nút Bảng tuần (engagement design §7, chốt 2026-12-15): đọc tên rồi mới mở', async () => {
    await start();
    const w = mount(AlphabetHomeView);
    const board = w.get('[data-testid="open-week-board"]');
    expect(board.attributes('aria-label')).toBe(phrases.weekBoardName);
    await board.trigger('click');
    await flushPromises();
    expect(audio.mock!.said.at(-1)).toEqual([vi_(phrases.weekBoardName)]);
    expect(w.emitted('weekBoard')).toHaveLength(1);
  });

  it('chưa có màn chữ cái (file chưa duyệt, không xem trước) hoặc chưa có hồ sơ: nút "Chơi" khoá', async () => {
    await start();
    showDraftRegions(false);
    const w = mount(AlphabetHomeView);
    expect(w.get('[data-testid="abc-play"]').attributes('disabled')).toBeDefined();
    await w.get('[data-testid="abc-play"]').trigger('click');
    expect(w.emitted('playLevel')).toBeUndefined();
    disposeProgress();
    await flushPromises();
    expect(w.find('[data-testid="switch-profile"]').exists()).toBe(false);
  });
});
