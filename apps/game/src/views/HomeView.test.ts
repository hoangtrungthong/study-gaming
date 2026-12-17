import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import {
  alphabet,
  decks,
  decorFile,
  emptyCounters,
  gameNamesVi,
  phrases,
  regions,
  regionsOf,
  showDraftRegions,
  tiersOf,
  type Subject,
} from '@study/content';
import { useDatabase } from '../db';
import { defaultSettings, settings } from '../settings';
import { memoryDb, memoryStorage } from '../test/progress';
import { setClock } from '../progress/clock';
import { avatarOf } from '../components/avatars';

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
const { default: HomeView } = await import('./HomeView.vue');
const { default: MissionCard, resetMissionPraise } = await import('../components/MissionCard.vue');
const { resetStreakAnnounced } = await import('../components/StreakBadge.vue');
const { resetGoalCheered } = await import('../components/GoalRing.vue');
const { default: ThemeWeekCard } = await import('../components/ThemeWeekCard.vue');
const { usePackInstaller } = await import('../packs/manager');
type Installer = import('../packs/installer').PackInstaller;

const DAY = '2026-11-19';
const total = (s: Subject) =>
  tiersOf(s)
    .flatMap((t) => regionsOf(s, t))
    .reduce((sum, r) => sum + r.levels.length, 0) * 3;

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
}

enableAutoUnmount(afterEach);

beforeEach(() => {
  setClock(() => new Date(2026, 10, 19, 9, 0));
  Object.assign(settings, defaultSettings());
  audio.mock!.said.length = 0;
  audio.mock!.speaker.stop.mockClear();
  resetMissionPraise();
  resetStreakAnnounced();
  resetGoalCheered();
  localStorage.clear();
});

afterEach(async () => {
  await flushProgress();
  disposeProgress();
  setClock(null);
  useDatabase(null);
});

describe('HomeView: Đèn Năng Lượng (engagement Yêu cầu 4)', () => {
  it('Cây có đèn cạnh vòng Hạt Sáng; hết đèn thì có lời nhắc ôn; Chồi không có', async () => {
    await start();
    await createProfile({ ageGroup: 'cay', avatar: 'fox', nickname: 'An' });
    settings.ageGroup = 'cay';
    const w = mount(HomeView);
    expect(w.get('.tools [data-testid="energy-lamps"]').attributes('data-lamps')).toBe('5');
    expect(w.find('[data-testid="home-energy-empty"]').exists()).toBe(false);
    const at = new Date(2026, 10, 19, 9, 0).toISOString();
    await updateActiveDoc((doc) => ({ ...doc, energy: { lamps: 0, at, updatedAt: at, updatedBy: 'd' } }));
    expect(w.get('[data-testid="home-energy-empty"]').text()).toContain(phrases.energyEmpty);
    // Bố mẹ tắt đèn: không còn đèn, không còn lời nhắc
    settings.energyOn = false;
    await flushPromises();
    expect(w.find('[data-testid="home-energy-empty"]').exists()).toBe(false);
    expect(w.find('[data-testid="energy-lamps"]').exists()).toBe(false);
    delete settings.energyOn;
    w.unmount();
    settings.ageGroup = 'choi';
    const choi = mount(HomeView);
    expect(choi.find('[data-testid="energy-lamps"]').exists()).toBe(false);
    expect(choi.find('[data-testid="home-energy-empty"]').exists()).toBe(false);
    choi.unmount();
  });
});

describe('HomeView', () => {
  it('chưa có hồ sơ: liệt kê 3 đảo với 0 sao, mở đảo, mở cài đặt, Tomo chào; không có chip, nhiệm vụ, chuỗi', async () => {
    const w = mount(HomeView);
    expect(w.findAll('.island')).toHaveLength(3);
    expect(w.text()).toContain(decks.ja.titleVi);
    expect(w.get('[data-testid="island-stars-en"]').text()).toBe(`★ 0 / ${total('en')}`);
    expect(w.find('[data-testid="switch-profile"]').exists()).toBe(false);
    expect(w.find('[data-testid="mission"]').exists()).toBe(false);
    expect(w.find('[data-testid="streak"]').exists()).toBe(false);
    await w.get('[data-testid="island-it"]').trigger('click');
    await w.get('[data-testid="open-settings"]').trigger('click');
    await w.get('.tomo').trigger('click');
    expect(w.emitted('open')).toEqual([['it']]);
    expect(w.emitted('settings')).toHaveLength(1);
    expect(audio.mock!.said).toEqual([[{ lang: 'vi', text: phrases.welcome }]]);
    w.unmount();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
  });

  it('có hồ sơ: chip hồ sơ, tổng sao mỗi đảo, chuỗi, nhiệm vụ; chuyển tiếp các sự kiện chơi', async () => {
    await start();
    await createProfile({ ageGroup: 'choi', avatar: 'fox', nickname: 'Bin' });
    const [l1, l2] = regions.ja[0]!.levels;
    await updateActiveDoc((doc) => ({
      ...doc,
      levels: { [l1!.id]: { bestStars: 3, firstDoneAt: '' }, [l2!.id]: { bestStars: 2, firstDoneAt: '' } },
    }));
    const w = mount(HomeView);
    await flushProgress();

    const chip = w.get('[data-testid="switch-profile"]');
    expect(chip.text()).toContain('🦊');
    expect(chip.text()).toContain('Bin');
    await chip.trigger('click');
    expect(w.emitted('switchProfile')).toHaveLength(1);

    expect(w.get('[data-testid="island-stars-ja"]').text()).toBe(`★ 5 / ${total('ja')}`);
    expect(w.get('[data-testid="island-ja"]').attributes('aria-label')).toBe(
      `${decks.ja.titleVi}, 5 trên ${total('ja')} sao`,
    );
    expect(w.find('[data-testid="streak"]').exists()).toBe(true);

    const mission = activeDoc.value!.missions[DAY]!;
    await w.get('[data-testid="mission-play"]').trigger('click');
    expect(w.emitted('playLevel')).toEqual([[(mission.tasks[0] as { levelId: string }).levelId]]);
    await updateActiveDoc((doc) => ({
      ...doc,
      missions: {
        [DAY]: {
          ...mission,
          done: mission.tasks
            .slice(0, 3)
            .map((t) => t.id)
            .sort(),
        },
      },
    }));
    await w.get('[data-testid="mission-play"]').trigger('click');
    expect(w.emitted('playReview')).toEqual([[(mission.tasks[3] as { itemIds: string[] }).itemIds, DAY]]);
    // Chồi, chuỗi chưa có gì để báo: mở trang chủ không đọc gì
    expect(audio.mock!.said).toEqual([]);
  });

  it('khi mở: lời báo chuỗi và lời tặng quà của rương (thay lời khen nhiệm vụ) đọc một lượt; không biệt danh thì chip hiện tên hình', async () => {
    await start();
    await createProfile({ ageGroup: 'choi', avatar: 'dog' });
    await updateActiveDoc((doc) => ({
      ...doc,
      activeDays: ['2026-11-16', '2026-11-17'],
      missions: {
        [DAY]: { createdAt: '', tasks: [{ id: 'level:x', kind: 'level', levelId: 'x' }], done: ['level:x'] },
      },
    }));
    const w = mount(HomeView);
    expect(w.get('[data-testid="switch-profile"]').text()).toContain(avatarOf('dog').label);
    // Việc cuối xong (màn đã gỡ tính là xong): thẻ nhiệm vụ nhận rương lúc gắn, trang chủ mở rương (learning-loop §5.4)
    await w.vm.$nextTick();
    expect(w.get('[data-testid="chest-hints"]').text()).toBe('🔦 +1 Đèn Pin');
    expect(audio.mock!.said).toEqual([
      [
        { lang: 'vi', text: phrases.streakTicketSaved },
        { lang: 'vi', text: phrases.chestOpen },
        { lang: 'vi', text: '1' },
        { lang: 'vi', text: phrases.chestHints },
      ],
    ]);
    await w.get('[data-testid="chest-close"]').trigger('click');
    expect(w.find('[data-testid="chest"]').exists()).toBe(false);
  });

  it('"Bày ngay" của rương tuần có đồ: báo `house` kèm ô của đồ (learning-loop LL-W5)', async () => {
    await start();
    await createProfile({ ageGroup: 'choi', avatar: 'dog' });
    // 2026-11-19 thứ Năm, tuần 2026-11-16
    await updateActiveDoc((doc) => ({
      ...doc,
      claims: { 'week:2026-11-16': { at: '2026-11-19T02:00:00.000Z', hints: 3, decor: ['week-1'] } },
    }));
    const w = mount(HomeView);
    await w.vm.$nextTick();
    await w.get('[data-testid="chest-place"]').trigger('click');
    expect(w.emitted('house')).toEqual([[decorFile.items.find((i) => i.id === 'week-1')!.slot]]);
  });

  it('gói nội dung vừa bật (CP-Q12): Tomo báo vùng mới một lần; trang chủ hiện thì chạy lượt kiểm tự động', async () => {
    const fake = {
      check: vi.fn(async () => 'checked'),
      takeAnnouncement: vi.fn(() => ['ja']),
    };
    usePackInstaller(fake as unknown as Installer);
    try {
      mount(HomeView);
      expect(fake.check).toHaveBeenCalledWith(false);
      expect(audio.mock!.said.at(-1)).toEqual([
        { lang: 'vi', text: phrases.newContent },
        { lang: 'vi', text: decks.ja.titleVi },
        { lang: 'vi', text: phrases.newContentEnd },
      ]);
    } finally {
      usePackInstaller(null);
    }
  });

  it('vòng Hạt Sáng (engagement 1.5): Chồi có số + tuần, Mầm có số; vừa đạt mục tiêu thì lời chúc đọc cùng lượt', async () => {
    await start();
    await createProfile({ ageGroup: 'choi', avatar: 'dog' });
    await updateActiveDoc((doc) => ({
      ...doc,
      activeDays: ['2026-11-16', '2026-11-17'],
      byDevice: { a: { ...emptyCounters(), xp: { [DAY]: 30 } } },
    }));
    mount(HomeView).unmount();
    expect(audio.mock!.said).toEqual([[{ lang: 'vi', text: phrases.streakTicketSaved }]]);
    // Chơi thêm (vd. về từ một màn) rồi trang chủ hiện lại: vừa đạt nên Tomo chúc
    await updateActiveDoc((doc) => ({ ...doc, byDevice: { a: { ...emptyCounters(), xp: { [DAY]: 44 } } } }));
    const w = mount(HomeView);
    expect(w.get('[data-testid="goal-today"]').text()).toBe('44');
    expect(w.get('[data-testid="goal-week"]').text()).toBe('Tuần: 44');
    // Từ của ngày (engagement 2.1): Chồi / Cây
    expect(w.find('[data-testid="word-of-day"]').exists()).toBe(true);
    // Thử thách tuần (2.3): chưa đủ từ đã gặp thì chưa hiện; thẻ phát lượt thì trang chủ chuyển tiếp
    expect(w.find('[data-testid="theme-week"]').exists()).toBe(false);
    w.findComponent(ThemeWeekCard).vm.$emit('play', 'en', { id: 'theme-2026-11-16', game: 'match', items: [] });
    expect(w.emitted('theme')).toEqual([['en', { id: 'theme-2026-11-16', game: 'match', items: [] }]]);
    expect(audio.mock!.said.at(-1)).toEqual([{ lang: 'vi', text: phrases.goalReached }]);
    w.unmount();
    settings.ageGroup = 'mam';
    const little = mount(HomeView);
    expect(little.get('[data-testid="goal-today"]').text()).toBe('44');
    expect(little.find('[data-testid="goal-week"]').exists()).toBe(false);
    expect(little.find('[data-testid="word-of-day"]').exists()).toBe(false);
    little.unmount();
    // Hạt ở trang chủ thường (khi góc chữ cái chưa có): chỉ vòng, không số
    settings.ageGroup = 'hat';
    const hat = mount(HomeView);
    expect(hat.get('[data-testid="goal-ring"]').attributes('aria-label')).toBe('Vòng Hạt Sáng đã đầy');
    expect(hat.find('[data-testid="goal-today"]').exists()).toBe(false);
  });

  it('Mầm có trang chủ riêng (UI-7, UI-9): Tomo + nút Chơi lớn, ba đảo chỉ hình và sao, không tiêu đề hiện, không chuỗi ngày', async () => {
    await start();
    await createProfile({ ageGroup: 'mam', avatar: 'fox', nickname: 'Bin' });
    settings.ageGroup = 'mam';
    settings.autoRead = false;
    // Có chuyện để báo về chuỗi (vé nghỉ vừa giữ chuỗi): Mầm vẫn không nghe, chuỗi chỉ ở phần của bố mẹ
    await updateActiveDoc((doc) => ({ ...doc, activeDays: ['2026-11-16', '2026-11-17'] }));
    const w = mount(HomeView);
    await flushProgress();
    expect(w.classes()).toContain('home-mam');
    expect(w.get('h1').classes()).toContain('sr-only');
    expect(w.find('.lead').exists()).toBe(false);
    expect(w.find('[data-testid="streak"]').exists()).toBe(false);
    expect(w.get('[data-testid="mission"]').classes()).toContain('mission-big');
    expect(w.find('[data-testid="mission-toggle"]').exists()).toBe(false);
    expect(w.get('.stage').find('[data-testid="mission-play"]').exists()).toBe(true);
    expect(w.findAll('.island .name')).toHaveLength(0);
    expect(w.get('[data-testid="island-stars-en"]').text()).toBe('★ 0');
    expect(w.get('[data-testid="island-en"]').attributes('aria-label')).toBe(
      `${decks.en.titleVi}, 0 trên ${total('en')} sao`,
    );
    const chip = w.get('[data-testid="switch-profile"]');
    expect(chip.text()).toBe('🦊');
    expect(chip.attributes('aria-label')).toContain('Bin');
    expect(audio.mock!.said).toEqual([]);
    await w.get('[data-testid="mission-play"]').trigger('click');
    await flushPromises();
    expect(w.emitted('playLevel')).toHaveLength(1);
    // Thẻ nhiệm vụ lớn chuyển tiếp lượt ôn như trang chủ thường
    w.findComponent(MissionCard).vm.$emit('playReview', ['en-a'], DAY);
    expect(w.emitted('playReview')).toEqual([[['en-a'], DAY]]);
  });

  it('Mầm: đảo, Đổi hồ sơ, Cài đặt đọc tên rồi mới chuyển; bấm hai lần chỉ chuyển một lần', async () => {
    await start();
    await createProfile({ ageGroup: 'mam', avatar: 'fox', nickname: 'Bin' });
    settings.ageGroup = 'mam';
    settings.autoRead = false;
    const w = mount(HomeView);
    await flushProgress();
    audio.mock!.said.length = 0;
    const island = w.get('[data-testid="island-en"]');
    void island.trigger('click');
    await island.trigger('click');
    await flushPromises();
    expect(w.emitted('open')).toEqual([['en']]);
    await w.get('[data-testid="switch-profile"]').trigger('click');
    await flushPromises();
    await w.get('[data-testid="open-settings"]').trigger('click');
    await flushPromises();
    expect(w.emitted('switchProfile')).toHaveLength(1);
    expect(w.emitted('settings')).toHaveLength(1);
    expect(audio.mock!.said.map((s) => s.map((seg) => seg.text))).toEqual([
      [decks.en.titleVi],
      [phrases.buttonSwitchProfile],
      [phrases.buttonSettings],
    ]);
  });

  it('Mầm: đang đọc tên đảo mà bấm nút biết nói khác thì lần bấm sau thắng, không mở đảo', async () => {
    settings.ageGroup = 'mam';
    const w = mount(HomeView);
    vi.useFakeTimers();
    try {
      audio.mock!.speaker.say.mockImplementationOnce(async () => {
        audio.mock!.speaker.turn++;
        await new Promise<void>(() => {});
      });
      await w.get('[data-testid="island-en"]').trigger('click');
      await w.get('[aria-label="Tomo chào bạn"]').trigger('click');
      await vi.advanceTimersByTimeAsync(1500);
      expect(w.emitted('open')).toBeUndefined();
      expect(audio.mock!.said.at(-1)).toEqual([{ lang: 'vi', text: phrases.welcome }]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('Mầm: giọng không đọc xong thì sau 1,5 giây vẫn chuyển; rời trang khi đang đọc thì không chuyển', async () => {
    settings.ageGroup = 'mam';
    const onOpen = vi.fn();
    const w = mount(HomeView, { attrs: { onOpen } });
    vi.useFakeTimers();
    const hang = () => new Promise<void>(() => {});
    audio.mock!.speaker.say.mockImplementationOnce(hang).mockImplementationOnce(hang);
    await w.get('[data-testid="open-settings"]').trigger('click');
    expect(w.emitted('settings')).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1500);
    expect(w.emitted('settings')).toHaveLength(1);
    await w.get('[data-testid="island-ja"]').trigger('click');
    w.unmount();
    await vi.advanceTimersByTimeAsync(1500);
    expect(onOpen).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('nút Luyện Gõ (phase-2 design §2.1): Chồi mở ngay; Mầm nghe tên rồi mới mở; Hạt không thấy (AB-2)', async () => {
    const w = mount(HomeView);
    expect(w.get('[data-testid="open-typing"]').text()).toContain(gameNamesVi.typing);
    await w.get('[data-testid="open-typing"]').trigger('click');
    expect(w.emitted('typing')).toHaveLength(1);
    w.unmount();

    settings.ageGroup = 'mam';
    const little = mount(HomeView);
    await little.get('[data-testid="open-typing"]').trigger('click');
    await flushPromises();
    expect(audio.mock!.said.at(-1)).toEqual([{ lang: 'vi', text: gameNamesVi.typing }]);
    expect(little.emitted('typing')).toHaveLength(1);
    little.unmount();

    settings.ageGroup = 'hat';
    const hat = mount(HomeView);
    expect(hat.find('[data-testid="open-typing"]').exists()).toBe(false);
    hat.unmount();
  });

  it('nút Nhà của Tomo (phase-2 design §7.2): Chồi mở ngay; Mầm nghe tên rồi mới mở; Hạt không thấy (P2-Q24)', async () => {
    const w = mount(HomeView);
    expect(w.get('[data-testid="open-house"]').text()).toContain(phrases.houseName);
    await w.get('[data-testid="open-house"]').trigger('click');
    expect(w.emitted('house')).toHaveLength(1);
    w.unmount();

    settings.ageGroup = 'mam';
    const little = mount(HomeView);
    await little.get('[data-testid="open-house"]').trigger('click');
    await flushPromises();
    expect(audio.mock!.said.at(-1)).toEqual([{ lang: 'vi', text: phrases.houseName }]);
    expect(little.emitted('house')).toHaveLength(1);
    little.unmount();

    settings.ageGroup = 'hat';
    const hat = mount(HomeView);
    expect(hat.find('[data-testid="open-house"]').exists()).toBe(false);
    hat.unmount();
  });

  it('nút Bảng tuần (engagement design §7): mọi nhóm tuổi có hồ sơ; Mầm / Hạt nghe tên rồi mới mở; chưa có hồ sơ thì không', async () => {
    expect(mount(HomeView).find('[data-testid="open-week-board"]').exists()).toBe(false);
    settings.ageGroup = 'hat';
    expect(mount(HomeView).find('.entries').exists()).toBe(false);
    settings.ageGroup = 'choi';
    await start();
    await createProfile({ ageGroup: 'choi', avatar: 'fox', nickname: 'An' });
    const w = mount(HomeView);
    expect(w.get('[data-testid="open-week-board"]').text()).toContain(phrases.weekBoardName);
    await w.get('[data-testid="open-week-board"]').trigger('click');
    expect(w.emitted('weekBoard')).toHaveLength(1);
    w.unmount();

    for (const age of ['mam', 'hat'] as const) {
      settings.ageGroup = age;
      const little = mount(HomeView);
      await little.get('[data-testid="open-week-board"]').trigger('click');
      await flushPromises();
      expect(audio.mock!.said.at(-1)).toEqual([{ lang: 'vi', text: phrases.weekBoardName }]);
      expect(little.emitted('weekBoard')).toHaveLength(1);
      little.unmount();
    }
  });

  it('tổng sao đảo cộng màn chữ cái chỉ với Mầm (alphabet AB-Q9 (a)); file chữ cái còn draft thì không cộng', async () => {
    await start();
    await createProfile({ ageGroup: 'mam', avatar: 'fox', nickname: 'Bin' });
    await updateActiveDoc((doc) => ({
      ...doc,
      levels: { 'en-r1-abc1': { bestStars: 3, firstDoneAt: '' }, 'en-r1-l1': { bestStars: 2, firstDoneAt: '' } },
    }));
    const label = (w: ReturnType<typeof mount>) => w.get('[data-testid="island-en"]').attributes('aria-label');
    const abcTotal = alphabet.levels.length * 3;
    try {
      settings.ageGroup = 'mam';
      // Bản thường (file chữ cái `draft`): như cũ, sao màn chữ cái không tính
      const hidden = mount(HomeView);
      expect(hidden.get('[data-testid="island-stars-en"]').text()).toBe('★ 2');
      expect(label(hidden)).toBe(`${decks.en.titleVi}, 2 trên ${total('en')} sao`);
      hidden.unmount();

      showDraftRegions(true);
      const mam = mount(HomeView);
      expect(mam.get('[data-testid="island-stars-en"]').text()).toBe('★ 5');
      expect(label(mam)).toBe(`${decks.en.titleVi}, 5 trên ${total('en') + abcTotal} sao`);
      mam.unmount();

      settings.ageGroup = 'choi';
      const choi = mount(HomeView);
      expect(choi.get('[data-testid="island-stars-en"]').text()).toBe(`★ 2 / ${total('en')}`);
      choi.unmount();
    } finally {
      showDraftRegions(false);
    }
  });
});
