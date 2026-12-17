import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import {
  dayKey,
  decks,
  decorFile,
  findLevel,
  phrases,
  regions,
  showDraftRegions,
  type GameKind,
  type LevelProgress,
} from '@study/content';
import { useDatabase } from './db';
import { defaultSettings, settings } from './settings';
import {
  activeDoc,
  createProfile,
  deleteProfile,
  disposeProgress,
  flushProgress,
  initProgress,
  progress,
  updateActiveDoc,
  type GameDoc,
} from './progress/store';
import { addPlayMinute, disposePlayTime } from './progress/playTime';
import { memoryDb } from './test/progress';
import { handleBack, notifyVisibility } from './lifecycle';
import { gameHeld } from './games/pause';
import { adActivity } from './ads/activity';
import type { NextStep } from './components/nextStep';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('./test/audioMock').createAudioMock>,
}));
vi.mock('./audio', async () => {
  const { createAudioMock } = await import('./test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});
vi.mock('./games/rain/RainScene', () => ({
  startRainScene: () => ({ scene: { burst: vi.fn() }, destroy: vi.fn() }),
}));

const { default: App } = await import('./App.vue');
const { default: HomeView } = await import('./views/HomeView.vue');
const { default: AlphabetHomeView } = await import('./views/AlphabetHomeView.vue');
const { default: TypingHomeView } = await import('./views/TypingHomeView.vue');
const { default: TomoHouseView } = await import('./views/TomoHouseView.vue');
const { default: DecorRewardView } = await import('./views/DecorRewardView.vue');
const { default: ParentGate } = await import('./components/ParentGate.vue');
const { default: ParentHoldButton } = await import('./components/ParentHoldButton.vue');
const { default: IslandView } = await import('./views/IslandView.vue');
const { default: SettingsView } = await import('./views/SettingsView.vue');
const { default: CreditsView } = await import('./views/CreditsView.vue');
const { default: ParentCornerView } = await import('./views/ParentCornerView.vue');
const { default: ProfileFormView } = await import('./views/ProfileFormView.vue');
const { default: ProfilePickerView } = await import('./views/ProfilePickerView.vue');
const { default: SkipResultView } = await import('./views/SkipResultView.vue');
const { default: WeekBoardView } = await import('./views/WeekBoardView.vue');
const { hintsOff } = await import('./games/hints');
const { setupPwa, updateReady } = await import('./pwa');
const { resetMissionPraise } = await import('./components/MissionCard.vue');
const { resetStreakAnnounced } = await import('./components/StreakBadge.vue');
const { account, openAccount } = await import('./account/session');
const { openAdFreeOffer } = await import('./billing/offer');
const { default: AccountView } = await import('./views/AccountView.vue');
const { default: BuyAdFree } = await import('./billing/BuyAdFree.vue');
const { playingLamps } = await import('./progress/energy');
const { adService } = await import('./ads/adService');
const { setClock } = await import('./progress/clock');
const { rewards } = await import('./ads/rewards');

interface AppVm {
  lastResult: { levelId?: string; stars: number; wrong: string[]; usedHint: boolean } | null;
  nextStep: NextStep | null;
  gameLevel: { id: string; game: GameKind; newWords?: string[]; items?: string[] };
  mode: 'level' | 'free' | 'review' | 'skip';
  countsForAds: boolean;
  playingDraft: boolean;
  energyNote: { kind: 'lost'; lost: number; left: number } | { kind: 'refilled' } | null;
}

const wrappers: VueWrapper[] = [];
function mountApp(): VueWrapper {
  const w = mount(App, { attachTo: document.body });
  wrappers.push(w);
  return w;
}
const vmOf = (w: VueWrapper) => w.vm as unknown as AppVm;
const gameView = (w: VueWrapper) => w.findComponent('.game-view') as VueWrapper;

async function settle() {
  await vi.dynamicImportSettled();
  await new Promise((resolve) => setTimeout(resolve));
  await flushPromises();
}

/** Mở phần của bố mẹ trong Cài đặt đang hiện (UI-8): nút giữ 2 giây phát `held`, rồi qua cổng phụ huynh của App. */
async function unlockParent(w: VueWrapper) {
  await flushPromises();
  w.getComponent(ParentHoldButton).vm.$emit('held');
  await flushPromises();
  w.getComponent(ParentGate).vm.$emit('pass');
  await flushPromises();
}

/** Trò đang hiện phát `finish` với kết quả cho trước. */
async function finish(w: VueWrapper, result: Record<string, unknown>) {
  gameView(w).vm.$emit('finish', result);
  await flushProgress();
  await flushPromises();
}

const result = (game: GameKind, extra: Record<string, unknown> = {}) => ({
  game,
  stars: 3,
  firstTry: [],
  wrong: [],
  usedHint: false,
  ...extra,
});

/** Hồ sơ đã xem cảnh mở đầu (vào thẳng trang chủ). */
async function profile(
  ageGroup: 'hat' | 'mam' | 'choi' | 'cay' = 'choi',
  done: Record<string, LevelProgress['bestStars']> = {},
) {
  const id = await createProfile({ ageGroup, avatar: 'cat' });
  const levels = Object.fromEntries(Object.entries(done).map(([k, bestStars]) => [k, { bestStars, firstDoneAt: 'x' }]));
  await updateActiveDoc((doc) => ({ ...doc, introSeen: true, levels }));
  return id;
}

let n = 0;
async function openStore() {
  await initProgress({
    db: await memoryDb(),
    flush: async () => {},
    onSaveError: () => () => {},
    storage: null,
    channel: null,
    openSavedFile: async () => null,
    persist: async () => {},
    newId: () => `id-${++n}`,
  });
}

beforeEach(async () => {
  Object.assign(settings, defaultSettings());
  audio.mock!.said.length = 0;
  resetMissionPraise();
  resetStreakAnnounced();
  await openStore();
});

afterEach(async () => {
  showDraftRegions(false);
  while (wrappers.length) wrappers.pop()!.unmount();
  disposePlayTime();
  await flushProgress();
  disposeProgress();
  useDatabase(null);
  document.body.innerHTML = '';
});

describe('App — mở app và hồ sơ', () => {
  it('chưa có hồ sơ: tạo hồ sơ (không có nút quay lại) → cảnh mở đầu → trang chủ; mở lại thì vào thẳng trang chủ', async () => {
    const w = mountApp();
    expect(audio.mock!.loadManifest).toHaveBeenCalled();
    expect(w.find('[data-testid="profile-back"]').exists()).toBe(false);
    await w.get('[data-testid="profile-age-choi"]').trigger('click');
    await w.get('[data-testid="profile-next"]').trigger('click');
    await w.get('[data-testid="profile-avatar-fox"]').trigger('click');
    await w.get('[data-testid="profile-next"]').trigger('click');
    await w.get('[data-testid="profile-next"]').trigger('click');
    await flushPromises();
    expect(progress.profiles).toHaveLength(1);
    expect(w.find('[data-testid="intro-frame"]').exists()).toBe(true);
    await w.get('[data-testid="intro-start"]').trigger('click');
    await flushPromises();
    expect(w.findComponent(HomeView).exists()).toBe(true);
    expect(document.activeElement?.textContent).toBe('Tomo và Quần đảo Tri Thức');

    w.unmount();
    wrappers.pop();
    expect(mountApp().findComponent(HomeView).exists()).toBe(true);
  });

  it('hồ sơ chưa xem cảnh mở đầu thì mở app vào cảnh mở đầu', async () => {
    await createProfile({ ageGroup: 'cay', avatar: 'fox' });
    const w = mountApp();
    expect(w.find('[data-testid="intro-frame"]').exists()).toBe(true);
  });

  it('không mở được kho tiến độ: vào thẳng trang chủ, vẫn chơi được (không lưu)', async () => {
    disposeProgress();
    const w = mountApp();
    expect(w.findComponent(HomeView).exists()).toBe(true);
    await w.get('[data-testid="island-it"]').trigger('click');
    await w.get('[data-testid="level-it-r1-l1"]').trigger('click');
    await settle();
    expect(vmOf(w).gameLevel.id).toBe('it-r1-l1');
    await w.get('.back').trigger('click');
    expect(w.findComponent(IslandView).exists()).toBe(true);
  });

  it('từ 2 hồ sơ chưa chọn: màn chọn hồ sơ trước; đổi hồ sơ từ trang chủ, thêm hồ sơ rồi huỷ', async () => {
    const first = await profile();
    await profile('cay');
    // Xoá hồ sơ đang chơi khi còn 2 hồ sơ: chưa chọn ai (CC-2).
    await deleteProfile(await profile());
    expect(progress.activeProfileId).toBeNull();
    const w = mountApp();
    expect(w.find('[data-testid="picker-back"]').exists()).toBe(false);
    await w.get(`[data-testid="profile-${first}"]`).trigger('click');
    await flushPromises();
    expect(progress.activeProfileId).toBe(first);
    expect(w.findComponent(HomeView).exists()).toBe(true);

    await w.get('[data-testid="switch-profile"]').trigger('click');
    expect(w.find('[data-testid="picker-back"]').exists()).toBe(true);
    await w.get('[data-testid="picker-back"]').trigger('click');
    expect(w.findComponent(HomeView).exists()).toBe(true);

    await w.get('[data-testid="switch-profile"]').trigger('click');
    await w.get('[data-testid="profile-add"]').trigger('click');
    expect(w.find('[data-testid="profile-age-mam"]').exists()).toBe(true);
    await w.get('[data-testid="profile-back"]').trigger('click');
    expect(w.find('[data-testid="picker-back"]').exists()).toBe(true);
  });
});

describe('App — Cài đặt', () => {
  it('hai lớp (UI-8): lớp bé mở thẳng; giữ nút rồi qua cổng mới hiện phần bố mẹ, "Thôi" vẫn khoá; về trang chủ thì khoá lại', async () => {
    await profile('mam');
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('settings');
    await settle();
    expect(w.findComponent(ParentGate).exists()).toBe(false);
    expect(w.find('[data-testid="settings-sfx"]').exists()).toBe(true);
    expect(w.find('[data-testid="accent-uk"]').exists()).toBe(true);
    expect(w.find('[data-testid="settings-parent"]').exists()).toBe(false);
    w.getComponent(ParentHoldButton).vm.$emit('held');
    await settle();
    // Cổng đọc "Nhờ bố mẹ giúp nhé" khi mở; màn bên dưới không bấm được
    expect(w.getComponent(ParentGate).props('ask')).toBe(true);
    expect(w.get('.screens').attributes('inert')).toBeDefined();
    w.getComponent(ParentGate).vm.$emit('cancel');
    await settle();
    expect(w.find('[data-testid="settings-parent"]').exists()).toBe(false);
    await unlockParent(w);
    expect(w.find('[data-testid="settings-parent"]').exists()).toBe(true);
    expect(w.find('[data-testid="settings-streak"]').exists()).toBe(true);
    // Về trang chủ của bé rồi mở lại: khoá lại
    await w.get('.back').trigger('click');
    w.getComponent(HomeView).vm.$emit('settings');
    await settle();
    expect(w.find('[data-testid="settings-parent"]').exists()).toBe(false);
    expect(w.findComponent(ParentHoldButton).exists()).toBe(true);
  });

  it('sửa hồ sơ và xem lại cảnh mở đầu rồi về Cài đặt', async () => {
    await profile();
    const w = mountApp();
    await w.get('[data-testid="open-settings"]').trigger('click');
    await unlockParent(w);
    await w.get('[data-testid="edit-profile"]').trigger('click');
    expect(w.find('[data-testid="profile-avatar-cat"]').exists()).toBe(true);
    await w.get('[data-testid="profile-back"]').trigger('click');
    expect(w.findComponent(SettingsView).exists()).toBe(true);
    await w.get('[data-testid="edit-profile"]').trigger('click');
    await w.get('[data-testid="profile-avatar-dog"]').trigger('click');
    await w.get('[data-testid="profile-next"]').trigger('click');
    await w.get('[data-testid="profile-next"]').trigger('click');
    await flushPromises();
    expect(activeDoc.value!.profile.avatar).toBe('dog');
    expect(w.findComponent(SettingsView).exists()).toBe(true);

    await w.get('[data-testid="replay-intro"]').trigger('click');
    await w.get('[data-testid="intro-skip"]').trigger('click');
    expect(w.findComponent(SettingsView).exists()).toBe(true);
    // Màn con của Cài đặt không khoá lại phần của bố mẹ
    expect(w.find('[data-testid="settings-parent"]').exists()).toBe(true);
    await w.get('.back').trigger('click');
    expect(w.findComponent(HomeView).exists()).toBe(true);
  });

  it('xoá hồ sơ: còn 0 → tạo hồ sơ; còn ≥ 2 → chọn hồ sơ; còn 1 → trang chủ', async () => {
    const w = mountApp();
    const deleteActive = async () => {
      await w.get('[data-testid="open-settings"]').trigger('click');
      await deleteProfile(progress.activeProfileId!);
      w.getComponent(SettingsView).vm.$emit('deleted');
      await flushPromises();
    };
    await profile();
    w.getComponent(ProfileFormView).vm.$emit('done', progress.activeProfileId);
    await flushPromises();
    await deleteActive();
    expect(w.find('[data-testid="profile-age-mam"]').exists()).toBe(true);
    expect(w.find('[data-testid="profile-back"]').exists()).toBe(false);

    const keep = await profile();
    await profile();
    await profile();
    w.getComponent(ProfileFormView).vm.$emit('done', progress.activeProfileId);
    await flushPromises();
    await deleteActive();
    expect(w.findComponent(ProfilePickerView).exists()).toBe(true);
    expect(w.find('[data-testid="picker-back"]').exists()).toBe(false);
    await w.get(`[data-testid="profile-${keep}"]`).trigger('click');
    await flushPromises();
    await deleteActive();
    expect(progress.profiles).toHaveLength(1);
    expect(w.findComponent(HomeView).exists()).toBe(true);
  });
});

describe('App — chơi màn và ghi tiến độ', () => {
  it('màn có từ mới: ghi sau Viết Lại Từ, rồi "Màn tiếp"; "Về đảo" cuộn tới màn vừa chơi', async () => {
    await profile();
    const w = mountApp();
    const vm = vmOf(w);
    await w.get('[data-testid="island-en"]').trigger('click');
    expect(progress.lastSubject).toBe('en');
    await w.get('[data-testid="level-en-r1-l1"]').trigger('click');
    await settle();
    expect(vm.gameLevel).toEqual(findLevel('en-r1-l1')!.level);
    expect(vm.mode).toBe('level');
    expect(vm.nextStep).toBeNull();

    const main = result('match', { firstTry: ['en-apple'], wrong: ['en-cat'], hinted: ['en-dog'] });
    await finish(w, main);
    // Chưa ghi: màn chỉ tính xong sau Viết Lại Từ (CK-6).
    expect(activeDoc.value!.levels['en-r1-l1']).toBeUndefined();
    expect(vm.nextStep?.label).toBe('Tiếp: Viết Lại Từ');
    // Vẫn màn đó: không hiện quảng cáo toàn màn hình (UI-12)
    expect(vm.nextStep?.interstitial).toBeUndefined();
    vm.nextStep!.go();
    await settle();
    expect(w.get('.game-view h2').text()).toBe('Viết Lại Từ');
    expect(document.activeElement).toBe(w.get('.game-view h2').element);
    const words = findLevel('en-r1-l1')!.level.newWords!;
    const met = words.filter((id) => ['en-apple', 'en-cat', 'en-dog'].includes(id));
    expect(vm.gameLevel.newWords).toEqual(met.length > 0 ? met : words);
    expect(vm.nextStep).toBeNull();

    await finish(w, result('write', { stars: 1, wrong: ['en-dog', 'en-cat'], usedHint: true }));
    // Dùng Đèn Pin ở Viết Lại Từ: cả màn tối đa 2 sao; ghi xong rồi mới có "Màn tiếp".
    expect(vm.lastResult).toEqual({
      ...main,
      levelId: 'en-r1-l1',
      stars: 2,
      wrong: ['en-cat', 'en-dog'],
      usedHint: true,
    });
    expect(activeDoc.value!.levels['en-r1-l1']!.bestStars).toBe(2);
    expect(activeDoc.value!.activeDays).toContain(dayKey(new Date()));
    expect(vm.nextStep?.label).toBe('Màn tiếp');
    // Sang màn mới: chỉ bước này được hiện quảng cáo toàn màn hình (UI-12, UI-14)
    expect(vm.nextStep?.interstitial).toBe(true);

    vm.nextStep!.go();
    await settle();
    expect(vm.gameLevel.id).toBe('en-r1-l2');
    expect(vm.lastResult).toBeNull();
    expect(document.activeElement).toBe(w.get('.game-view h2').element);
    await w.get('.back').trigger('click');
    expect(w.getComponent(IslandView).props('focusLevelId')).toBe('en-r1-l2');
  });

  it('màn không có từ mới: ghi ngay khi trò xong; màn cuối đã mở hết thì không có "Màn tiếp"', async () => {
    await profile('choi', { 'it-r1-l1': 3, 'it-r1-l2': 3 });
    const w = mountApp();
    const vm = vmOf(w);
    await w.get('[data-testid="island-it"]').trigger('click');
    await w.get('[data-testid="level-it-r1-l3"]').trigger('click');
    await settle();
    expect(vm.gameLevel.id).toBe('it-r1-l3');
    await finish(w, result('maze', { stars: 2 }));
    expect(activeDoc.value!.levels['it-r1-l3']!.bestStars).toBe(2);
    expect(vm.lastResult?.levelId).toBe('it-r1-l3');
    expect(vm.nextStep?.label).toBe('Màn tiếp');

    // Màn sau còn khoá: không có "Màn tiếp".
    await w.get('.back').trigger('click');
    w.getComponent(IslandView).vm.$emit('play', 'it-r2-l6');
    await settle();
    await finish(w, result('maze'));
    expect(vm.nextStep).toBeNull();
    // Mã màn không có: không đổi màn.
    gameView(w).vm.$emit('exit');
    await flushPromises();
    w.getComponent(IslandView).vm.$emit('play', 'khong-co');
    await flushPromises();
    expect(w.findComponent(IslandView).exists()).toBe(true);
  });

  it('rời màn trong lúc đang ghi: kết quả không gắn vào màn sau', async () => {
    await profile();
    const w = mountApp();
    const vm = vmOf(w);
    await w.get('[data-testid="island-it"]').trigger('click');
    await w.get('[data-testid="level-it-r1-l1"]').trigger('click');
    await settle();
    await finish(w, result('match'));
    vm.nextStep!.go();
    await settle();
    gameView(w).vm.$emit('finish', result('write'));
    gameView(w).vm.$emit('exit');
    await flushProgress();
    await flushPromises();
    expect(activeDoc.value!.levels['it-r1-l1']).toBeDefined();
    expect(vm.lastResult).toBeNull();
  });

  it('Thử thách tuần (engagement 2.3): trang chủ phát lượt `theme-<thứ Hai>` chơi như Chơi tự do, ghi một lần', async () => {
    await profile();
    const w = mountApp();
    const vm = vmOf(w);
    const level = { id: 'theme-2026-01-05', game: 'match' as const, items: ['en-apple', 'en-cat', 'en-dog', 'en-red'] };
    w.getComponent(HomeView).vm.$emit('theme', 'en', level);
    await settle();
    expect(vm.mode).toBe('free');
    expect(vm.gameLevel.id).toBe('theme-2026-01-05');
    await finish(w, result('match', { firstTry: ['en-apple'] }));
    expect(activeDoc.value!.levels['theme-2026-01-05']).toBeDefined();
    expect(vm.nextStep).toBeNull();
  });

  it('Thử vượt (engagement Yêu cầu 3): 3 phần không Đèn Pin, không quảng cáo; ghi một lần; đạt thì vùng mở; Back về đảo', async () => {
    await profile('choi');
    const w = mountApp();
    const vm = vmOf(w);
    await w.get('[data-testid="island-en"]').trigger('click');
    // Vùng lạ: không mở bài
    w.getComponent(IslandView).vm.$emit('skip', 'no-such-region');
    await settle();
    expect(w.findComponent(IslandView).exists()).toBe(true);

    w.getComponent(IslandView).vm.$emit('skip', 'en-r2');
    await settle();
    expect(vm.mode).toBe('skip');
    expect(vm.countsForAds).toBe(false);
    expect(hintsOff.value).toBe(true);
    const asked: string[] = [];
    for (const [i, game] of (['match', 'listen', 'truefalse'] as const).entries()) {
      expect(vm.gameLevel).toMatchObject({ id: `skip-en-r2-${i + 1}`, game });
      // 4 câu mỗi phần: Nghe Chọn, Đúng Sai nhận số câu cố định; Ghép Đôi 4 từ là 4 cặp
      if (game !== 'match') expect(w.text()).toContain('1/4');
      const items = vm.gameLevel.items!;
      expect(items).toHaveLength(4);
      asked.push(...items);
      await finish(w, result(game, { firstTry: items }));
      // "Chơi lại" một phần rồi làm sai: điểm vẫn theo lần đầu
      await finish(w, result(game, { wrong: items }));
      if (i < 2) {
        expect(vm.nextStep!.label).toContain('Tiếp: ');
        vm.nextStep!.go();
        await settle();
      }
    }
    expect(new Set(asked).size).toBe(12);
    const doc = activeDoc.value!;
    expect(doc.skips!['en-r2']!.score).toBe(12);
    expect(Object.keys(doc.levels)).toEqual([]);
    expect(doc.byDevice[progress.deviceId]!.xp).toBeUndefined();
    expect(doc.srs[asked[0]!]!.ivl).toBe(7);
    expect(vm.nextStep!.label).toBe(phrases.skipSeeResult);
    vm.nextStep!.go();
    await settle();
    const shown = w.getComponent(SkipResultView);
    expect(shown.get('[data-testid="skip-score"]').text()).toBe('12');
    expect(shown.get('[data-testid="skip-verdict"]').text()).toBe(phrases.skipPassed);
    expect(hintsOff.value).toBe(false);
    expect(handleBack()).toBe(true);
    await settle();
    expect(w.findComponent(IslandView).exists()).toBe(true);
    expect(w.get('[data-testid="level-en-r2-l1"]').classes()).toContain('level-skipped');
  });

  it('Thử vượt: lượt hôm nay tính từ lúc bắt đầu, rời giữa bài thì về đảo và hết nút (chốt 2026-12-15)', async () => {
    await profile('cay');
    const w = mountApp();
    await w.get('[data-testid="island-en"]').trigger('click');
    w.getComponent(IslandView).vm.$emit('skip', 'en-r2');
    await settle();
    expect(activeDoc.value!.byDevice[progress.deviceId]!.skipTries).toEqual({ [dayKey(new Date())]: ['en-r2'] });
    gameView(w).vm.$emit('exit');
    await settle();
    expect(w.findComponent(SkipResultView).exists()).toBe(false);
    expect(w.find('[data-testid="skip-en-r2"]').exists()).toBe(false);
    expect(hintsOff.value).toBe(false);
    // Sự kiện cũ tới sau khi đã hết lượt hôm nay: không mở bài
    w.getComponent(IslandView).vm.$emit('skip', 'en-r2');
    await settle();
    expect(w.findComponent(IslandView).exists()).toBe(true);
  });

  it('Thử vượt trượt: rời bảng cuối vẫn xem kết quả; "Bản đồ" về đảo, hôm nay hết nút', async () => {
    await profile('cay');
    const w = mountApp();
    const vm = vmOf(w);
    await w.get('[data-testid="island-en"]').trigger('click');
    w.getComponent(IslandView).vm.$emit('skip', 'en-r2');
    await settle();
    await finish(w, result('match', { firstTry: vm.gameLevel.items }));
    for (const game of ['listen', 'truefalse'] as const) {
      vm.nextStep!.go();
      await settle();
      await finish(w, result(game, { wrong: vm.gameLevel.items }));
    }
    expect(activeDoc.value!.skips).toBeUndefined();
    gameView(w).vm.$emit('exit');
    await settle();
    const shown = w.getComponent(SkipResultView);
    expect(shown.get('[data-testid="skip-score"]').text()).toBe('4');
    expect(shown.get('[data-testid="skip-verdict"]').text()).toBe(`${phrases.skipFailed} ${phrases.skipTomorrow}`);
    await shown.get('[data-testid="skip-done"]').trigger('click');
    await settle();
    expect(w.findComponent(IslandView).exists()).toBe(true);
    expect(w.find('[data-testid="skip-en-r2"]').exists()).toBe(false);
  });

  it('Chơi tự do: nội dung các màn đã mở, mã `-free`, không ghi sao màn nhưng tính ngày học', async () => {
    await profile();
    const w = mountApp();
    const vm = vmOf(w);
    await w.get('[data-testid="island-en"]').trigger('click');
    await w.get('[data-testid="free-play"]').trigger('click');
    await w.get('[data-testid="play-memory"]').trigger('click');
    await settle();
    expect(vm.mode).toBe('free');
    expect(vm.gameLevel.id).toBe('en-memory-free');
    await finish(w, result('memory', { firstTry: ['en-apple'] }));
    expect(Object.keys(activeDoc.value!.levels)).toEqual([]);
    expect(activeDoc.value!.activeDays).toContain(dayKey(new Date()));
    expect(vm.lastResult?.levelId).toBe('en-memory-free');
    expect(vm.nextStep).toBeNull();
    await w.get('.back').trigger('click');
    expect(w.getComponent(IslandView).props('focusLevelId')).toBeUndefined();

    // Trò khoá (CC-24) không có nội dung: không vào trò.
    w.getComponent(IslandView).vm.$emit('freePlay', 'kana');
    await flushPromises();
    expect(w.findComponent(IslandView).exists()).toBe(true);
  });

  it('Chơi tự do không nối Viết Lại Từ: ghi ngay khi trò xong, rời từ bảng kết quả không mất ngày học (CC-28)', async () => {
    await profile();
    const w = mountApp();
    const vm = vmOf(w);
    await w.get('[data-testid="island-en"]').trigger('click');
    w.getComponent(IslandView).vm.$emit('freePlay', 'match');
    await settle();
    // Nội dung Chơi tự do gộp cả từ mới của các màn Ghép Đôi đã mở.
    expect(vm.gameLevel.newWords?.length).toBeGreaterThan(0);
    await finish(w, result('match', { firstTry: ['en-apple'] }));
    expect(vm.nextStep).toBeNull();
    expect(vm.lastResult?.levelId).toBe('en-match-free');
    expect(activeDoc.value!.activeDays).toContain(dayKey(new Date()));
    expect(activeDoc.value!.byDevice[progress.deviceId]!.items['en-apple']).toBeDefined();
  });

  it('nhiệm vụ: lượt ôn 2 phần khác trò của đảo có các từ đó; ghi từng phần; task ôn xong ở phần 1', async () => {
    await profile();
    const w = mountApp();
    const vm = vmOf(w);
    w.getComponent(HomeView).vm.$emit('playLevel', 'ja-r1-l1');
    await settle();
    expect(vm.gameLevel.id).toBe('ja-r1-l1');
    expect(progress.lastSubject).toBe('ja');
    gameView(w).vm.$emit('exit');
    await flushPromises();
    await w.get('.back').trigger('click');
    await flushProgress();

    const day = dayKey(new Date());
    const ids = decks.it.items.slice(0, 2).map((i) => i.id);
    w.getComponent(HomeView).vm.$emit('playReview', ids, day);
    await settle();
    expect(vm.mode).toBe('review');
    expect(vm.gameLevel).toEqual({ id: `review-${day}-0-1`, game: 'listen', items: ids });
    expect(progress.lastSubject).toBe('it');
    // Bảng kết quả phần 1 không tính cho quảng cáo (SR-Q10); phần cuối thì có
    expect(vm.countsForAds).toBe(false);
    await finish(w, result('listen', { firstTry: ids }));
    expect(Object.keys(activeDoc.value!.levels)).toEqual([]);
    const counters = () => activeDoc.value!.byDevice[progress.deviceId]!;
    expect(counters().items[ids[0]!]!.seen).toBe(1);
    expect(counters().review).toEqual({ runs: 1, cards: { [day]: 2 } });
    expect(activeDoc.value!.missions[day]!.done).toContain(`review:${day}`);
    expect(activeDoc.value!.srs[ids[0]!]).toMatchObject({ ivl: 1 });
    expect(vm.nextStep?.label).toBe('Tiếp: Mưa Chữ');
    expect(vm.nextStep?.interstitial).toBeUndefined();

    // Sang phần 2: Tomo nói phần sau làm gì rồi mới mở trò nhớ lại, cùng các từ
    vm.nextStep!.go();
    await settle();
    expect(audio.mock!.said.some((s) => s[0]!.text === phrases.reviewNextPart)).toBe(true);
    expect(vm.gameLevel).toEqual({ id: `review-${day}-0-2`, game: 'rain', items: ids });
    expect(vm.countsForAds).toBe(true);
    await finish(w, result('rain', { firstTry: ids }));
    expect(counters().review.runs).toBe(1);
    expect(vm.nextStep).toBeNull();

    // Từ không thuộc bộ nào: không có gì để ôn, Tomo báo và ở lại trang chủ
    gameView(w).vm.$emit('exit');
    await flushPromises();
    await w.get('.back').trigger('click');
    w.getComponent(HomeView).vm.$emit('playReview', ['khong-co'], day);
    await settle();
    expect(w.findComponent(HomeView).exists()).toBe(true);
    expect(audio.mock!.said.at(-1)!.map((s) => s.text)).toEqual([phrases.reviewNone]);
  });

  it('nút "Tiếp" của lượt ôn: rời bảng kết quả trong lúc Tomo đang nói thì không mở phần 2', async () => {
    await profile();
    const w = mountApp();
    const vm = vmOf(w);
    const ids = decks.en.items.slice(0, 3).map((i) => i.id);
    w.getComponent(HomeView).vm.$emit('playReview', ids, dayKey(new Date()));
    await settle();
    await finish(w, result('listen', { firstTry: ids }));
    let speak!: () => void;
    audio.mock!.speaker.say.mockImplementationOnce(async () => {
      audio.mock!.speaker.turn++;
      await new Promise<void>((r) => (speak = r));
    });
    vm.nextStep!.go();
    gameView(w).vm.$emit('exit');
    await flushPromises();
    speak();
    await settle();
    expect(w.findComponent(IslandView).exists()).toBe(true);
    expect(w.find('.game-view').exists()).toBe(false);
  });

  it('nút "Ôn" trên bản đồ: thẻ đến hạn của đảo; Mầm 1 phần; ôn hết thẻ đến hạn thì Tomo khen một lần', async () => {
    await profile('mam');
    const day = dayKey(new Date());
    const ids = ['en-apple', 'en-cat'];
    const card = { due: day, ivl: 3, ease: 250, lapses: 0, updatedAt: 'x', updatedBy: 'y' };
    await updateActiveDoc((doc) => ({ ...doc, srs: Object.fromEntries(ids.map((id) => [id, card])) }));
    const w = mountApp();
    const vm = vmOf(w);
    await w.get('[data-testid="island-en"]').trigger('click');
    await flushPromises();
    w.getComponent(IslandView).vm.$emit('review');
    await settle();
    expect(vm.gameLevel).toEqual({ id: `review-${day}-0-1`, game: 'listen', items: ids });
    audio.mock!.speaker.speaking.value = true;
    await finish(w, result('listen', { firstTry: ids }));
    expect(vm.nextStep).toBeNull();
    expect(activeDoc.value!.srs['en-apple']).toMatchObject({ ivl: 7 });
    // Chờ lời kết quả của trò đọc xong mới khen
    expect(audio.mock!.said.some((s) => s[0]!.text === phrases.reviewAllDone)).toBe(false);
    audio.mock!.speaker.speaking.value = false;
    await flushPromises();
    expect(audio.mock!.said.at(-1)!.map((s) => s.text)).toEqual([phrases.reviewAllDone]);

    // Ôn tiếp (thẻ chọn sẵn) cũng không khen lần hai trong ngày
    audio.mock!.said.length = 0;
    await updateActiveDoc((doc) => ({ ...doc, srs: { ...doc.srs, 'en-dog': card, 'en-fish': card } }));
    gameView(w).vm.$emit('exit');
    await flushPromises();
    w.getComponent(IslandView).vm.$emit('review');
    await settle();
    expect(vm.gameLevel.game).toBe('match');
    await finish(w, result('match', { firstTry: ['en-dog', 'en-fish'] }));
    await flushPromises();
    expect(audio.mock!.said.some((s) => s[0]!.text === phrases.reviewAllDone)).toBe(false);
  });

  it('lượt ôn chưa làm hết thẻ đến hạn, hoặc rời màn trước khi kịp khen: không khen', async () => {
    await profile();
    const day = dayKey(new Date());
    const card = { due: day, ivl: 1, ease: 250, lapses: 0, updatedAt: 'x', updatedBy: 'y' };
    await updateActiveDoc((doc) => ({ ...doc, srs: { 'en-apple': card, 'ja-mizu': card } }));
    const w = mountApp();
    const vm = vmOf(w);
    await w.get('[data-testid="island-en"]').trigger('click');
    await flushPromises();
    w.getComponent(IslandView).vm.$emit('review');
    await settle();
    await finish(w, result('listen', { firstTry: ['en-apple'] }));
    vm.nextStep!.go();
    await settle();
    await finish(w, result('rain', { firstTry: ['en-apple'] }));
    // Còn thẻ đến hạn ở đảo Nhật
    expect(audio.mock!.said.some((s) => s[0]!.text === phrases.reviewAllDone)).toBe(false);

    const later = { ...card, due: '2999-01-01' };
    await updateActiveDoc((doc) => ({ ...doc, srs: { ...doc.srs, 'en-cat': card, 'en-dog': card, 'ja-mizu': later } }));
    gameView(w).vm.$emit('exit');
    await flushPromises();
    w.getComponent(IslandView).vm.$emit('review');
    await settle();
    expect(vm.gameLevel.game).toBe('match');
    await finish(w, result('match', { firstTry: ['en-cat', 'en-dog'] }));
    vm.nextStep!.go();
    await settle();
    audio.mock!.speaker.speaking.value = true;
    await finish(w, result('write', { firstTry: ['en-cat', 'en-dog'] }));
    gameView(w).vm.$emit('exit');
    await flushPromises();
    audio.mock!.speaker.speaking.value = false;
    await flushPromises();
    expect(audio.mock!.said.some((s) => s[0]!.text === phrases.reviewAllDone)).toBe(false);
  });
});

describe('App — Đèn Năng Lượng (engagement Yêu cầu 4)', () => {
  it('Cây: từ sai trừ đèn khi xong màn; hết đèn thì không mời "Màn tiếp", màn mới tạm khoá, màn đã xong chơi lại được; ôn phần 1 nạp đầy', async () => {
    await profile('cay');
    settings.ageGroup = 'cay';
    const at = new Date().toISOString();
    await updateActiveDoc((doc) => ({ ...doc, energy: { lamps: 2, at, updatedAt: at, updatedBy: 'd' } }));
    const w = mountApp();
    const vm = vmOf(w);
    await w.get('[data-testid="island-en"]').trigger('click');
    await w.get('[data-testid="level-en-r1-l1"]').trigger('click');
    await settle();
    expect(playingLamps.value).toBe(true);
    await finish(w, result('match', { wrong: ['en-cat'] }));
    // Chưa xong màn (còn Viết Lại Từ): chưa trừ
    expect(activeDoc.value!.energy!.lamps).toBe(2);
    vm.nextStep!.go();
    await settle();
    await finish(w, result('write', { wrong: ['en-dog'] }));
    expect(activeDoc.value!.energy!.lamps).toBe(0);
    expect(vm.energyNote).toEqual({ kind: 'lost', lost: 2, left: 0 });
    expect(vm.nextStep).toBeNull();

    gameView(w).vm.$emit('exit');
    await flushPromises();
    audio.mock!.said.length = 0;
    w.getComponent(IslandView).vm.$emit('play', 'en-r1-l2');
    await settle();
    expect(w.find('.game-view').exists()).toBe(false);
    expect(audio.mock!.said.at(-1)!.map((s) => s.text)).toEqual([phrases.energyEmptyTap]);
    w.getComponent(IslandView).vm.$emit('play', 'en-r1-l1');
    await settle();
    expect(vm.gameLevel.id).toBe('en-r1-l1');
    expect(vm.energyNote).toBeNull();
    // Chơi lại màn đã xong khi hết đèn: không trừ thêm, không báo; màn sau đã xong thì vẫn mời "Màn tiếp"
    await updateActiveDoc((doc) => ({
      ...doc,
      levels: { ...doc.levels, 'en-r1-l2': { bestStars: 1, firstDoneAt: 'x' } },
    }));
    await finish(w, result('match', { wrong: ['en-cat'] }));
    vm.nextStep!.go();
    await settle();
    await finish(w, result('write'));
    expect(vm.energyNote).toBeNull();
    expect(vm.nextStep?.label).toBe('Màn tiếp');
    gameView(w).vm.$emit('exit');
    await flushPromises();

    const ids = ['en-apple', 'en-cat'];
    const card = { due: dayKey(new Date()), ivl: 3, ease: 250, lapses: 0, updatedAt: 'x', updatedBy: 'y' };
    await updateActiveDoc((doc) => ({ ...doc, srs: Object.fromEntries(ids.map((id) => [id, card])) }));
    w.getComponent(IslandView).vm.$emit('review');
    await settle();
    expect(vm.mode).toBe('review');
    expect(playingLamps.value).toBe(false);
    await finish(w, result(vm.gameLevel.game, { firstTry: ids }));
    expect(activeDoc.value!.energy!.lamps).toBe(5);
    expect(vm.energyNote).toEqual({ kind: 'refilled' });
    // "Chơi lại" trong trò (không qua start): lời báo của lượt trước bỏ ngay khi trò xong
    gameView(w).vm.$emit('finish', result(vm.gameLevel.game));
    expect(vm.energyNote).toBeNull();
  });

  it('Cây hết đèn: nhiệm vụ hôm nay ở trang chủ mở màn chưa xong thì Tomo đọc câu ngắn, không vào màn', async () => {
    await profile('cay');
    settings.ageGroup = 'cay';
    const at = new Date().toISOString();
    await updateActiveDoc((doc) => ({ ...doc, energy: { lamps: 0, at, updatedAt: at, updatedBy: 'd' } }));
    const w = mountApp();
    audio.mock!.said.length = 0;
    w.getComponent(HomeView).vm.$emit('playLevel', 'en-r1-l1');
    await settle();
    expect(w.find('.game-view').exists()).toBe(false);
    expect(audio.mock!.said.at(-1)!.map((s) => s.text)).toEqual([phrases.energyEmptyTap]);
  });

  it('Chồi: không có đèn, không trừ, không báo', async () => {
    await profile('choi');
    const w = mountApp();
    const vm = vmOf(w);
    await w.get('[data-testid="island-en"]').trigger('click');
    await w.get('[data-testid="level-en-r1-l1"]').trigger('click');
    await settle();
    expect(playingLamps.value).toBe(false);
    await finish(w, result('match', { wrong: ['en-cat'] }));
    vm.nextStep!.go();
    await settle();
    await finish(w, result('write', { wrong: ['en-dog'] }));
    expect(activeDoc.value!.energy).toBeUndefined();
    expect(vm.energyNote).toBeNull();
  });
});

describe('App — thời gian chơi, nhắc lưu, báo lưu', () => {
  async function useMinutes(minutes: number) {
    for (let i = 0; i < minutes; i++) {
      await updateActiveDoc((doc: GameDoc) => addPlayMinute(doc, progress.deviceId, dayKey(new Date())));
    }
  }

  /** Trả lời đúng phép tính của cổng phụ huynh đang mở. */
  async function passGate(w: VueWrapper) {
    const [, a, op, b] = /^(\d+) ([+×]) (\d+) = \?$/.exec(w.get('[data-testid="gate-question"]').text())!;
    await w.get('[data-testid="gate-answer"]').setValue(String(op === '+' ? +a! + +b! : +a! * +b!));
    await w.get('[data-testid="parent-gate"] form').trigger('submit');
    await settle();
  }
  const lastSaid = () => audio.mock!.said.at(-1)?.map((s) => s.text);
  const screens = (w: VueWrapper) => w.get('.screens');

  it('Mầm hết giờ: vào trò thì Tomo đọc và hiện lời nghỉ trước, "Nhờ bố mẹ" mới mở cổng; qua cổng thì vào đúng màn đã chọn', async () => {
    await profile('mam');
    await useMinutes(20);
    const w = mountApp();
    await w.get('[data-testid="island-en"]').trigger('click');
    await flushPromises();
    w.getComponent(IslandView).vm.$emit('play', 'en-r1-l1');
    await settle();
    // Chưa vào trò: lớp nghỉ phủ lên đảo, đảo không bấm được.
    expect(w.findComponent(IslandView).exists()).toBe(true);
    expect(w.find('.game-view').exists()).toBe(false);
    expect(w.get('[data-testid="play-rest-text"]').text()).toBe(phrases.playRest);
    expect(lastSaid()).toEqual([phrases.playRest]);
    expect(screens(w).attributes('inert')).toBeDefined();
    expect(document.activeElement).toBe(w.get('[data-testid="rest-ask"]').element);
    expect(w.get('[data-testid="rest-leave"]').text()).toBe('Thôi');

    await w.get('[data-testid="rest-ask"]').trigger('click');
    await settle();
    expect(w.find('[data-testid="play-rest"]').exists()).toBe(false);
    expect(w.find('[data-testid="parent-gate"]').exists()).toBe(true);
    // Cổng không đọc "Nhờ bố mẹ giúp nhé" đè lên lời nghỉ.
    expect(lastSaid()).toEqual([phrases.playRest]);
    await passGate(w);
    expect(w.find('[data-testid="parent-gate"]').exists()).toBe(false);
    expect(screens(w).attributes('inert')).toBeUndefined();
    expect(vmOf(w).gameLevel.id).toBe('en-r1-l1');
    expect(document.activeElement).toBe(w.get('.game-view h2').element);
  });

  it('Mầm hết giờ mà chưa qua cổng: mọi trò khoá tới hết ngày, "Thôi" chỉ đóng lớp nghỉ / cổng (CC-27)', async () => {
    await profile('mam');
    await useMinutes(20);
    const w = mountApp();
    const day = dayKey(new Date());
    const ids = decks.en.items.slice(0, 2).map((i) => i.id);
    // Ôn tập từ trang chủ: lớp nghỉ, "Thôi" ở lại trang chủ.
    w.getComponent(HomeView).vm.$emit('playReview', ids, day);
    await settle();
    await w.get('[data-testid="rest-leave"]').trigger('click');
    await settle();
    expect(w.find('[data-testid="play-rest"]').exists()).toBe(false);
    expect(w.findComponent(HomeView).exists()).toBe(true);
    expect(screens(w).attributes('inert')).toBeUndefined();

    // Màn trên đảo: "Nhờ bố mẹ" rồi "Thôi" ở cổng: đóng hết, ở lại đảo.
    await w.get('[data-testid="island-en"]').trigger('click');
    await flushPromises();
    w.getComponent(IslandView).vm.$emit('play', 'en-r1-l1');
    await settle();
    await w.get('[data-testid="rest-ask"]').trigger('click');
    await w.get('[data-testid="gate-cancel"]').trigger('click');
    await settle();
    expect(w.find('[data-testid="parent-gate"]').exists()).toBe(false);
    expect(w.find('[data-testid="play-rest"]').exists()).toBe(false);
    expect(w.findComponent(IslandView).exists()).toBe(true);

    // Chơi tự do vẫn khoá; Esc ở lớp nghỉ cũng như "Thôi".
    w.getComponent(IslandView).vm.$emit('freePlay', 'match');
    await settle();
    expect(w.find('[data-testid="play-rest"]').exists()).toBe(true);
    await w.get('[data-testid="play-rest"]').trigger('keydown', { key: 'Escape' });
    expect(w.find('[data-testid="play-rest"]').exists()).toBe(false);
    expect(w.find('.game-view').exists()).toBe(false);
  });

  it('Mầm hết giờ giữa lượt: trò dừng dưới lớp nghỉ (vẫn gắn), qua cổng thì chơi tiếp đúng lượt đó', async () => {
    // Chỉ giả setInterval (đồng hồ đếm phút chơi); setTimeout thật cho phần tải màn trò.
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      await profile('mam', { 'it-r1-l1': 3 });
      await useMinutes(19);
      const w = mountApp();
      w.getComponent(HomeView).vm.$emit('playLevel', 'it-r1-l2');
      await settle();
      const game = w.get('.game-view').element;
      expect(w.find('[data-testid="play-rest"]').exists()).toBe(false);

      vi.advanceTimersByTime(60_000);
      await settle();
      expect(w.get('[data-testid="play-rest-text"]').text()).toBe(phrases.playRest);
      expect(lastSaid()).toEqual([phrases.playRest]);
      expect(w.get('.game-view').element).toBe(game);
      expect(screens(w).attributes('inert')).toBeDefined();
      expect(w.get('[data-testid="rest-leave"]').text()).toBe('← Về đảo');

      // "Thôi" ở cổng: về lớp nghỉ, trò vẫn dừng.
      await w.get('[data-testid="rest-ask"]').trigger('click');
      await w.get('[data-testid="gate-cancel"]').trigger('click');
      await settle();
      expect(w.find('[data-testid="play-rest"]').exists()).toBe(true);
      expect(document.activeElement).toBe(w.get('[data-testid="rest-ask"]').element);

      await w.get('[data-testid="rest-ask"]').trigger('click');
      await passGate(w);
      expect(w.get('.game-view').element).toBe(game);
      expect(screens(w).attributes('inert')).toBeUndefined();
      await finish(w, result('maze', { stars: 2 }));
      expect(activeDoc.value!.levels['it-r1-l2']!.bestStars).toBe(2);

      // Hết 20 phút thêm: lớp nghỉ lại; "← Về đảo" rời trò, đảo vẫn khoá.
      vi.advanceTimersByTime(20 * 60_000);
      await settle();
      await w.get('[data-testid="rest-leave"]').trigger('click');
      await settle();
      expect(w.find('[data-testid="play-rest"]').exists()).toBe(false);
      expect(w.getComponent(IslandView).props('focusLevelId')).toBe('it-r1-l2');
      w.getComponent(IslandView).vm.$emit('play', 'it-r1-l1');
      await settle();
      expect(w.find('[data-testid="play-rest"]').exists()).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('lớp phủ kết quả đang mở khi lớp nghỉ đóng: focus về lớp phủ, không về tiêu đề bị che', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      await profile('mam', { 'it-r1-l1': 3 });
      await useMinutes(19);
      const w = mountApp();
      w.getComponent(HomeView).vm.$emit('playLevel', 'it-r1-l2');
      await settle();
      vi.advanceTimersByTime(60_000);
      await settle();
      // Như ResultPanel đang hiện trong màn trò (lớp phủ có data-testid="result", nhận focus)
      const overlay = document.createElement('section');
      overlay.dataset.testid = 'result';
      overlay.tabIndex = -1;
      w.get('.game-view').element.append(overlay);
      await w.get('[data-testid="rest-ask"]').trigger('click');
      await passGate(w);
      expect(document.activeElement).toBe(overlay);
    } finally {
      vi.useRealTimers();
    }
  });

  it('Chồi tới giờ: chỉ nhắc nghỉ (Tomo đọc), không chặn', async () => {
    await profile('choi');
    await useMinutes(30);
    const w = mountApp();
    await w.get('[data-testid="island-en"]').trigger('click');
    await w.get('[data-testid="level-en-r1-l1"]').trigger('click');
    await settle();
    expect(w.find('[data-testid="parent-gate"]').exists()).toBe(false);
    expect(audio.mock!.said.flat().map((s) => s.text)).toContain(phrases.playRemind);
  });

  it('trên Safari, xong màn thứ 3 thì nhắc thêm vào màn hình chính một lần', async () => {
    const ua = vi
      .spyOn(navigator, 'userAgent', 'get')
      .mockReturnValue(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1',
      );
    await profile('choi', { 'it-r1-l1': 3, 'it-r1-l2': 3 });
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('playLevel', 'it-r1-l3');
    await settle();
    await finish(w, result('maze'));
    // Chưa che bảng kết quả: chỉ hiện khi bé rời bảng kết quả.
    expect(w.find('[data-testid="safari-prompt"]').exists()).toBe(false);
    (w.findComponent('.game-view') as VueWrapper).vm.$emit('exit');
    await settle();
    expect(w.find('[data-testid="safari-prompt"]').exists()).toBe(true);
    // Hộp nhắc giữ focus (App không kéo focus về tiêu đề đảo), đảo phía sau không bấm / focus được.
    expect(document.activeElement).toBe(w.get('[data-testid="safari-prompt"]').element);
    expect(w.get('.screens').attributes('inert')).toBeDefined();
    await w.get('[data-testid="safari-later"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="safari-prompt"]').exists()).toBe(false);
    expect(progress.safariSaveShown).toBe(true);
    // Đóng: focus về màn vừa chơi trên bản đồ.
    expect(w.get('.screens').attributes('inert')).toBeUndefined();
    expect(document.activeElement).toBe(w.get('[data-level-id="it-r1-l3"]').element);
    // Đã nhắc một lần: chơi lại, rời bảng kết quả cũng không nhắc nữa.
    await w.get('[data-testid="level-it-r1-l3"]').trigger('click');
    await settle();
    await finish(w, result('maze'));
    (w.findComponent('.game-view') as VueWrapper).vm.$emit('exit');
    await settle();
    expect(w.find('[data-testid="safari-prompt"]').exists()).toBe(false);
    ua.mockRestore();
  });

  it('trên Safari, nhắc sau lượt Chơi tự do: đóng hộp thì focus về tiêu đề đảo', async () => {
    const ua = vi
      .spyOn(navigator, 'userAgent', 'get')
      .mockReturnValue(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1',
      );
    await profile('choi', { 'it-r1-l1': 3, 'it-r1-l2': 3, 'it-r1-l3': 3 });
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('open', 'it');
    await settle();
    const kind = findLevel('it-r1-l1')!.level.game;
    w.getComponent(IslandView).vm.$emit('freePlay', kind);
    await settle();
    expect(vmOf(w).mode).toBe('free');
    await finish(w, result(kind));
    gameView(w).vm.$emit('exit');
    await settle();
    expect(document.activeElement).toBe(w.get('[data-testid="safari-prompt"]').element);
    await w.get('[data-testid="safari-later"]').trigger('click');
    await flushPromises();
    expect(document.activeElement).toBe(w.get('main h2').element);
    ua.mockRestore();
  });

  it('lượt cũ ghi xong muộn khi bé đã vào lại đúng màn đó: không gắn kết quả cũ vào lượt mới', async () => {
    disposeProgress();
    const flush = vi.fn(async () => {});
    await initProgress({
      db: await memoryDb(),
      flush,
      storage: null,
      channel: null,
      openSavedFile: async () => null,
      persist: async () => {},
      newId: () => `id-${++n}`,
    });
    await profile('choi', { 'it-r1-l1': 3, 'it-r1-l2': 3 });
    await flushProgress();
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('playLevel', 'it-r1-l3');
    await settle();
    let release!: () => void;
    flush.mockImplementationOnce(() => new Promise<void>((resolve) => (release = resolve)));
    gameView(w).vm.$emit('finish', result('maze'));
    await flushPromises();
    expect(flush).toHaveBeenCalled();
    gameView(w).vm.$emit('exit');
    await settle();
    w.getComponent(IslandView).vm.$emit('play', 'it-r1-l3');
    await settle();
    release();
    await flushProgress();
    await flushPromises();
    expect(vmOf(w).gameLevel.id).toBe('it-r1-l3');
    expect(vmOf(w).lastResult).toBeNull();
    expect(activeDoc.value!.levels['it-r1-l3']).toBeDefined();
  });

  it('không mở được kho tiến độ (main.ts bật storeOff trước khi dựng app): có dải báo "chưa lưu", không im lặng', async () => {
    progress.storeOff = true;
    const w = mountApp();
    await flushPromises();
    expect(w.get('[data-testid="save-notice"]').text()).toContain(phrases.saveOff);
  });

  it('báo lưu: hết chỗ, chưa lưu được, gói của bản mới hơn — hiện dải báo và Tomo đọc', async () => {
    const w = mountApp();
    expect(w.find('[data-testid="save-notice"]').exists()).toBe(false);
    const said = () => audio.mock!.said.flat().map((s) => s.text);
    progress.readOnly = true;
    await flushPromises();
    expect(w.get('[data-testid="save-notice"]').text()).toContain(phrases.saveReadOnly);
    progress.unsaved = true;
    await flushPromises();
    expect(w.get('[data-testid="save-notice"]').text()).toContain(phrases.saveRetry);
    progress.quotaError = true;
    await flushPromises();
    expect(w.get('[data-testid="save-notice"]').text()).toContain(phrases.saveQuota);
    expect(said()).toEqual(expect.arrayContaining([phrases.saveReadOnly, phrases.saveRetry, phrases.saveQuota]));
    Object.assign(progress, { readOnly: false, unsaved: false, quotaError: false });
    await flushPromises();
    expect(w.find('[data-testid="save-notice"]').exists()).toBe(false);
  });

  it('có bản mới thì hiện thông báo tải lại', async () => {
    const apply = vi.fn(async () => {});
    setupPwa(() => apply);
    const w = mountApp();
    expect(w.find('[data-testid="update-banner"]').exists()).toBe(false);
    updateReady.value = true;
    await w.vm.$nextTick();
    expect(w.get('[data-testid="update-banner"]').text()).toContain('bản mới');
    await w.get('[data-testid="update-banner"] button').trigger('click');
    await flushPromises();
    expect(apply).toHaveBeenCalledWith(true);
    expect(updateReady.value).toBe(false);
  });
});

describe('App — bỏ quảng cáo (mvp-purchases)', () => {
  it('Cài đặt → Bỏ quảng cáo → quay lại Cài đặt; openAdFreeOffer; nút Back của Android quay lại', async () => {
    await profile('cay');
    const { openAdFreeOffer } = await import('./billing/offer');
    const w = mountApp();
    await w.get('[data-testid="open-settings"]').trigger('click');
    await unlockParent(w);
    await w.get('[data-testid="settings-open-buy"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="buy-back"]').exists()).toBe(true);
    await w.get('[data-testid="buy-back"]').trigger('click');
    expect(w.findComponent(SettingsView).exists()).toBe(true);
    openAdFreeOffer();
    await flushPromises();
    expect(w.find('[data-testid="buy-back"]').exists()).toBe(true);
    // Mở lại khi đang ở màn mua: giữ màn quay về cũ
    openAdFreeOffer();
    await flushPromises();
    expect(handleBack()).toBe(true);
    await flushPromises();
    expect(w.findComponent(SettingsView).exists()).toBe(true);
    w.unmount();
  });
});

describe('App — tài khoản', () => {
  afterEach(() => {
    Object.assign(account, { status: 'guest', userId: null, emailMasked: null, syncError: null, deletedElsewhere: [] });
  });

  it('Cài đặt → Tài khoản → quay lại Cài đặt', async () => {
    await profile('cay');
    const w = mountApp();
    await w.get('[data-testid="open-settings"]').trigger('click');
    await unlockParent(w);
    await w.get('[data-testid="settings-open-account"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="account-choose"]').exists()).toBe(true);
    await w.get('[data-testid="account-back"]').trigger('click');
    expect(w.findComponent(SettingsView).exists()).toBe(true);
  });

  it('lời báo đồng bộ: Tomo đọc một lần, bấm mở Tài khoản; ẩn trên màn Tài khoản', async () => {
    await profile('cay');
    const w = mountApp();
    await flushPromises();
    for (const [change, text] of [
      [{ syncError: 'reauth' }, phrases.accountReauth],
      [{ syncError: 'newer' }, phrases.accountUpdateGame],
      [{ syncError: null, deletedElsewhere: ['p1'] }, phrases.accountDeletedElsewhere],
    ] as const) {
      Object.assign(account, change);
      await flushPromises();
      expect(w.get('[data-testid="sync-notice"]').text()).toContain(text);
      expect(audio.mock!.said.flat().map((s) => s.text)).toContain(text);
    }
    await w.get('[data-testid="sync-notice-open"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="sync-notice"]').exists()).toBe(false);
    expect(w.find('[data-testid="account-signed-in"], [data-testid="account-choose"]').exists()).toBe(true);
    await w.get('[data-testid="account-back"]').trigger('click');
    expect(w.findComponent(HomeView).exists()).toBe(true);
  });

  it('lời báo đồng bộ với hồ sơ Mầm: "Mở Tài khoản" qua cổng phụ huynh; huỷ thì ở lại, qua thì mở', async () => {
    await profile('mam');
    const w = mountApp();
    await settle();
    Object.assign(account, { status: 'signedIn', userId: 'u1', emailMasked: 'a***@gmail.com', syncError: 'reauth' });
    await flushPromises();
    await w.get('[data-testid="sync-notice-open"]').trigger('click');
    await flushPromises();
    expect(w.findComponent(ParentGate).exists()).toBe(true);
    w.getComponent(ParentGate).vm.$emit('cancel');
    await flushPromises();
    expect(w.findComponent(ParentGate).exists()).toBe(false);
    expect(w.findComponent(HomeView).exists()).toBe(true);
    await w.get('[data-testid="sync-notice-open"]').trigger('click');
    await flushPromises();
    w.getComponent(ParentGate).vm.$emit('pass');
    await flushPromises();
    expect(w.find('[data-testid="account-signed-in"]').exists()).toBe(true);
  });

  it('lời báo đồng bộ với hồ sơ Mầm chưa đăng nhập: màn Tài khoản tự mở bằng cổng, không chặn hai lần', async () => {
    await profile('mam');
    const w = mountApp();
    await settle();
    Object.assign(account, { deletedElsewhere: ['p1'] });
    await flushPromises();
    await w.get('[data-testid="sync-notice-open"]').trigger('click');
    await flushPromises();
    expect(w.findAllComponents(ParentGate)).toHaveLength(1);
    expect(w.findComponent(HomeView).exists()).toBe(false);
  });

  it('cổng phụ huynh đang mở thì đổi màn bằng đường khác: cổng đóng', async () => {
    await profile('mam');
    const w = mountApp();
    await settle();
    Object.assign(account, { status: 'signedIn', userId: 'u1', emailMasked: 'a***@gmail.com', syncError: 'reauth' });
    await flushPromises();
    await w.get('[data-testid="sync-notice-open"]').trigger('click');
    await flushPromises();
    expect(w.findComponent(ParentGate).exists()).toBe(true);
    w.getComponent(HomeView).vm.$emit('playLevel', 'en-r1-l1');
    await flushPromises();
    expect(w.findComponent(ParentGate).exists()).toBe(false);
  });

  it('đăng xuất rồi xoá dữ liệu trên máy: không còn hồ sơ thì về màn tạo hồ sơ', async () => {
    await profile('cay');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 204 })),
    );
    const w = mountApp();
    await flushPromises();
    Object.assign(account, { status: 'signedIn', userId: 'u1', emailMasked: 'a***@b.vn' });
    await w.get('[data-testid="open-settings"]').trigger('click');
    await unlockParent(w);
    await w.get('[data-testid="settings-open-account"]').trigger('click');
    await w.get('[data-testid="account-signout"]').trigger('click');
    await flushPromises();
    await w.get('[data-testid="account-clear-local"]').trigger('click');
    const [, a, op, b] = /^(\d+) ([+×]) (\d+) = \?$/.exec(w.get('[data-testid="gate-question"]').text())!;
    await w
      .get('[data-testid="gate-answer"]')
      .setValue(String(op === '+' ? Number(a) + Number(b) : Number(a) * Number(b)));
    await w.get('[data-testid="parent-gate"] form').trigger('submit');
    await flushProgress();
    await flushPromises();
    expect(progress.profiles).toEqual([]);
    expect(w.findComponent(ProfileFormView).exists()).toBe(true);
    vi.unstubAllGlobals();
  });

  it('hộp nhắc Safari: "Đăng nhập để giữ tiến độ" mở Tài khoản, xong về đảo', async () => {
    const ua = vi
      .spyOn(navigator, 'userAgent', 'get')
      .mockReturnValue(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1',
      );
    await profile('cay', { 'it-r1-l1': 3, 'it-r1-l2': 3 });
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('playLevel', 'it-r1-l3');
    await settle();
    await finish(w, result('maze'));
    (w.findComponent('.game-view') as VueWrapper).vm.$emit('exit');
    await settle();
    await w.get('[data-testid="safari-account"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="safari-prompt"]').exists()).toBe(false);
    expect(w.find('[data-testid="account-choose"]').exists()).toBe(true);
    await w.get('[data-testid="account-back"]').trigger('click');
    expect(w.findComponent(IslandView).exists()).toBe(true);
    ua.mockRestore();
  });
});

describe('App — nút Back của Android (CC-11) và app bị ẩn giữa ván', () => {
  const lastText = () => audio.mock!.said.at(-1)?.map((s) => s.text);

  async function playRain(w: VueWrapper) {
    w.getComponent(HomeView).vm.$emit('playLevel', 'en-r2-l2');
    await settle();
  }

  async function useMinutes(minutes: number) {
    for (let i = 0; i < minutes; i++) {
      await updateActiveDoc((doc: GameDoc) => addPlayMinute(doc, progress.deviceId, dayKey(new Date())));
    }
  }

  function setVisibility(state: DocumentVisibilityState) {
    Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }

  afterEach(() => setVisibility('visible'));

  it('màn Tài khoản: Back về màn đã mở nó (Cài đặt)', async () => {
    await profile('cay');
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('settings');
    await settle();
    await unlockParent(w);
    await w.get('[data-testid="settings-open-account"]').trigger('click');
    await settle();
    expect(w.find('[data-testid="account-choose"]').exists()).toBe(true);
    expect(handleBack()).toBe(true);
    await settle();
    expect(w.findComponent(SettingsView).exists()).toBe(true);
  });

  it('cảnh kết đảo (phase-2 P2-Q20): xong thì về đảo đó; Back như Bỏ qua; không quảng cáo riêng', async () => {
    await profile();
    const w = mountApp();
    const vm = w.vm as unknown as { openIslandEnd: (s: 'en' | 'ja' | 'it') => void };
    vm.openIslandEnd('ja');
    await settle();
    expect(w.find('[data-testid="island-end"]').exists()).toBe(true);
    expect(adActivity.base).toBe('home');
    await w.get('[data-testid="island-end-done"]').trigger('click');
    await settle();
    expect(w.getComponent(IslandView).props('deck')).toMatchObject({ subject: 'ja' });

    vm.openIslandEnd('it');
    await settle();
    expect(handleBack()).toBe(true);
    await settle();
    expect(w.find('[data-testid="island-end"]').exists()).toBe(false);
    expect(w.getComponent(IslandView).props('deck')).toMatchObject({ subject: 'it' });
  });

  it('trang chủ: thoát app; Đảo, Cài đặt: về trang chủ', async () => {
    await profile();
    const w = mountApp();
    expect(handleBack()).toBe(false);
    w.getComponent(HomeView).vm.$emit('open', 'en');
    await settle();
    expect(handleBack()).toBe(true);
    await settle();
    expect(w.findComponent(HomeView).exists()).toBe(true);
    w.getComponent(HomeView).vm.$emit('settings');
    await settle();
    expect(handleBack()).toBe(true);
    await settle();
    expect(w.findComponent(HomeView).exists()).toBe(true);
  });

  it('giữa ván: hỏi "Thoát ván này?" (trò đứng yên, Tomo đọc); Ở lại / Back đóng hộp; Thoát về đảo', async () => {
    await profile();
    const w = mountApp();
    await playRain(w);
    expect(handleBack()).toBe(true);
    await settle();
    expect(w.find('[data-testid="game-hold-quit"]').exists()).toBe(true);
    expect(lastText()).toEqual([phrases.quitAsk]);
    expect(gameHeld.value).toBe(true);
    expect(w.get('.screens').attributes('inert')).toBeDefined();

    await w.get('[data-testid="hold-stay"]').trigger('click');
    await settle();
    expect(w.find('[data-testid="game-hold-quit"]').exists()).toBe(false);
    expect(gameHeld.value).toBe(false);

    handleBack();
    await settle();
    handleBack(); // Back lần nữa đóng hộp thoại
    await settle();
    expect(w.find('[data-testid="game-hold-quit"]').exists()).toBe(false);
    expect(w.find('.game-view').exists()).toBe(true);

    handleBack();
    await settle();
    await w.get('[data-testid="hold-quit"]').trigger('click');
    await settle();
    expect(w.findComponent(IslandView).exists()).toBe(true);
    expect(gameHeld.value).toBe(false);
  });

  it('ván đã xong (bảng kết quả): Back về đảo', async () => {
    await profile('choi', { 'it-r1-l1': 3, 'it-r1-l2': 3 });
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('playLevel', 'it-r1-l3');
    await settle();
    await finish(w, result('maze'));
    expect(handleBack()).toBe(true);
    await settle();
    expect(w.getComponent(IslandView).props('focusLevelId')).toBe('it-r1-l3');
  });

  it('Back đóng cổng phụ huynh và lớp nghỉ như nút huỷ của chúng', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      await profile('mam', { 'it-r1-l1': 3 });
      await useMinutes(20);
      const w = mountApp();
      w.getComponent(HomeView).vm.$emit('playLevel', 'it-r1-l2');
      await settle();
      expect(w.find('[data-testid="play-rest"]').exists()).toBe(true);
      await w.get('[data-testid="rest-ask"]').trigger('click');
      await settle();
      handleBack(); // cổng, ngoài trò: đóng hẳn
      await settle();
      expect(w.find('[data-testid="parent-gate"]').exists()).toBe(false);
      expect(w.find('[data-testid="play-rest"]').exists()).toBe(false);
      w.getComponent(HomeView).vm.$emit('playLevel', 'it-r1-l2');
      await settle();
      expect(w.find('[data-testid="play-rest"]').exists()).toBe(true);
      handleBack(); // lớp nghỉ, ngoài trò: đóng
      await settle();
      expect(w.find('[data-testid="play-rest"]').exists()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('Back đóng hộp nhắc Safari', async () => {
    const ua = vi
      .spyOn(navigator, 'userAgent', 'get')
      .mockReturnValue(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1',
      );
    await profile('choi', { 'it-r1-l1': 3, 'it-r1-l2': 3 });
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('playLevel', 'it-r1-l3');
    await settle();
    await finish(w, result('maze'));
    gameView(w).vm.$emit('exit');
    await settle();
    expect(w.find('[data-testid="safari-prompt"]').exists()).toBe(true);
    handleBack();
    await settle();
    expect(w.find('[data-testid="safari-prompt"]').exists()).toBe(false);
    ua.mockRestore();
  });

  it('màn chọn / sửa hồ sơ, cảnh mở đầu xem lại: Back làm như nút quay lại của màn', async () => {
    await profile();
    await profile();
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('switchProfile');
    await settle();
    expect(w.findComponent(ProfilePickerView).exists()).toBe(true);
    expect(handleBack()).toBe(true);
    await settle();
    expect(w.findComponent(HomeView).exists()).toBe(true);

    w.getComponent(HomeView).vm.$emit('settings');
    await settle();
    w.getComponent(SettingsView).vm.$emit('editProfile');
    await settle();
    expect(w.findComponent(ProfileFormView).exists()).toBe(true);
    handleBack();
    await settle();
    expect(w.findComponent(SettingsView).exists()).toBe(true);

    w.getComponent(SettingsView).vm.$emit('intro');
    await settle();
    expect(w.find('[data-testid="intro-frame"]').exists()).toBe(true);
    handleBack();
    await settle();
    expect(w.findComponent(SettingsView).exists()).toBe(true);
  });

  it('bảng kết quả trò chính (chờ "Tiếp: Viết Lại Từ"): không còn giữa ván, Back về đảo', async () => {
    await profile();
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('playLevel', 'en-r1-l1');
    await settle();
    await finish(w, result('match', { firstTry: ['en-apple'] }));
    expect(vmOf(w).nextStep?.label).toBe('Tiếp: Viết Lại Từ');
    handleBack();
    await settle();
    expect(w.find('[data-testid="game-hold-quit"]').exists()).toBe(false);
    expect(w.findComponent(IslandView).exists()).toBe(true);
  });

  it('màn Nguồn dữ liệu (CS-Q17): mở từ Cài đặt, nút quay lại và Back đều về Cài đặt, không có quảng cáo', async () => {
    await profile();
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('settings');
    await settle();
    await unlockParent(w);
    await w.get('[data-testid="open-credits"]').trigger('click');
    await settle();
    expect(w.findComponent(CreditsView).exists()).toBe(true);
    expect(adActivity.base).toBe('settings');
    await w.get('[data-testid="credits-back"]').trigger('click');
    await settle();
    expect(w.findComponent(SettingsView).exists()).toBe(true);
    await w.get('[data-testid="open-credits"]').trigger('click');
    await settle();
    expect(handleBack()).toBe(true);
    await settle();
    expect(w.findComponent(SettingsView).exists()).toBe(true);
  });

  it('Góc phụ huynh (phase-2 §8.1): mở từ lớp sau cổng của Cài đặt, không quảng cáo; mua / Tài khoản quay về góc; quay lại và Back về Cài đặt vẫn mở', async () => {
    await profile('cay');
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('settings');
    await settle();
    await unlockParent(w);
    await w.get('[data-testid="open-parent-corner"]').trigger('click');
    await settle();
    expect(w.findComponent(ParentCornerView).exists()).toBe(true);
    expect(adActivity.base).toBe('parent');
    await w.get('[data-testid="parent-open-buy"]').trigger('click');
    await flushPromises();
    await w.get('[data-testid="buy-back"]').trigger('click');
    await settle();
    expect(w.findComponent(ParentCornerView).exists()).toBe(true);
    await w.get('[data-testid="parent-account"]').trigger('click');
    await flushPromises();
    await w.get('[data-testid="account-back"]').trigger('click');
    await settle();
    expect(w.findComponent(ParentCornerView).exists()).toBe(true);
    await w.get('[data-testid="parent-corner-back"]').trigger('click');
    await settle();
    // Đi trong khu Cài đặt: lớp của bố mẹ vẫn mở
    expect(w.find('[data-testid="settings-parent"]').exists()).toBe(true);
    await w.get('[data-testid="open-parent-corner"]').trigger('click');
    await settle();
    expect(handleBack()).toBe(true);
    await settle();
    expect(w.findComponent(SettingsView).exists()).toBe(true);
    expect(w.find('[data-testid="settings-parent"]').exists()).toBe(true);
  });

  it('màn của vùng draft (chưa duyệt) không mở được bằng mã màn', async () => {
    await profile();
    const w = mountApp();
    const draft = findLevel('it-r3-l1');
    expect(draft?.region.status).toBe('draft');
    w.getComponent(HomeView).vm.$emit('playLevel', 'it-r3-l1');
    await settle();
    expect(w.findComponent(HomeView).exists()).toBe(true);
  });

  it('bản xem trước bản nháp: màn đã duyệt không có dải "Bản nháp"', async () => {
    (globalThis as { __SHOW_DRAFTS__?: boolean }).__SHOW_DRAFTS__ = true;
    try {
      await profile();
      const w = mountApp();
      w.getComponent(HomeView).vm.$emit('playLevel', 'it-r1-l2');
      await settle();
      expect(vmOf(w).gameLevel.id).toBe('it-r1-l2');
      expect(vmOf(w).playingDraft).toBe(false);
    } finally {
      (globalThis as { __SHOW_DRAFTS__?: boolean }).__SHOW_DRAFTS__ = false;
    }
  });

  it('Back đóng cổng phụ huynh nằm trong màn Cài đặt trước khi rời màn', async () => {
    await profile();
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('settings');
    await settle();
    await unlockParent(w);
    await w.get('[data-testid="age-mam"]').trigger('click');
    await settle();
    expect(w.find('[data-testid="parent-gate"]').exists()).toBe(true);
    expect(handleBack()).toBe(true);
    await settle();
    expect(w.find('[data-testid="parent-gate"]').exists()).toBe(false);
    expect(w.findComponent(SettingsView).exists()).toBe(true);
  });

  it('đóng "Chơi tiếp": focus trở lại ô gõ Mưa Chữ để gõ ngay', async () => {
    await profile();
    const w = mountApp();
    await playRain(w);
    const input = w.get('[data-testid="rain-input"]').element as HTMLInputElement;
    input.focus();
    notifyVisibility(false);
    await settle();
    expect(document.activeElement).not.toBe(input);
    await w.get('[data-testid="hold-stay"]').trigger('click');
    await settle();
    expect(document.activeElement).toBe(input);
  });

  it('lần đầu mở app (tạo hồ sơ, không có nút quay lại): Back thoát app', async () => {
    mountApp();
    expect(handleBack()).toBe(false);
  });

  it('app / tab bị ẩn giữa Mưa Chữ: dừng đọc, trò đứng yên; hiện lại thì Tomo nhắc, bấm "Chơi tiếp" mới chơi', async () => {
    await profile();
    const w = mountApp();
    await playRain(w);
    audio.mock!.speaker.stop.mockClear();
    notifyVisibility(false);
    setVisibility('hidden'); // WebView báo thêm một lần: không sao
    await settle();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
    expect(w.find('[data-testid="game-hold-resume"]').exists()).toBe(true);
    expect(gameHeld.value).toBe(true);
    setVisibility('visible');
    await settle();
    expect(lastText()).toEqual([phrases.resumeAsk]);
    await w.get('[data-testid="hold-stay"]').trigger('click');
    await settle();
    expect(w.find('[data-testid="game-hold-resume"]').exists()).toBe(false);
    expect(gameHeld.value).toBe(false);
  });

  it('màn trùm mở từ mã màn 7; ẩn app giữa trận thì giữ trò như trò chạy theo thời gian (luôn có đợt Mưa Chữ)', async () => {
    const kept = regions.en;
    regions.en = kept.map((r, i) =>
      i === 0 ? { ...r, levels: [...r.levels, { id: `${r.id}-l7`, game: 'boss', kind: 'boss' }] } : r,
    );
    try {
      await profile();
      const w = mountApp();
      w.getComponent(HomeView).vm.$emit('playLevel', 'en-r1-l7');
      await settle();
      expect(vmOf(w).gameLevel.game).toBe('boss');
      expect(w.find('[data-testid="boss-start"]').exists()).toBe(true);
      notifyVisibility(false);
      await settle();
      expect(w.find('[data-testid="game-hold-resume"]').exists()).toBe(true);
    } finally {
      regions.en = kept;
    }
  });

  it('ẩn app ngoài trò chạy theo thời gian (trang chủ, trò bấm từng lượt): chỉ dừng đọc, không hiện "Chơi tiếp"', async () => {
    await profile('choi', { 'it-r1-l1': 3, 'it-r1-l2': 3 });
    const w = mountApp();
    notifyVisibility(false);
    notifyVisibility(true);
    await settle();
    expect(w.find('[data-testid="game-hold-resume"]').exists()).toBe(false);
    w.getComponent(HomeView).vm.$emit('playLevel', 'it-r1-l3');
    await settle();
    notifyVisibility(false);
    await settle();
    expect(w.find('[data-testid="game-hold-resume"]').exists()).toBe(false);
  });

  it('gỡ App thì thôi nghe nút Back', async () => {
    await profile();
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('open', 'en');
    await settle();
    wrappers.splice(wrappers.indexOf(w), 1);
    w.unmount();
    expect(handleBack()).toBe(false);
  });
});

describe('App — việc đổi món của nhiệm vụ (learning-loop design §4.5)', () => {
  const day = () => dayKey(new Date());
  async function withMission() {
    await updateActiveDoc((doc) => ({
      ...doc,
      missions: {
        [day()]: {
          createdAt: '',
          tasks: [
            { id: 'free:ja-match', kind: 'free', subject: 'ja', game: 'match' },
            { id: 'typing:typing-l1', kind: 'typing', levelId: 'typing-l1' },
          ],
          done: [],
        },
      },
    }));
  }

  it('"Chơi tự do" mở trò ở đảo ghi trong việc (không phải đảo đang xem), xong lượt thì xong việc', async () => {
    await profile();
    await withMission();
    const w = mountApp();
    const vm = vmOf(w);
    w.getComponent(HomeView).vm.$emit('playFree', 'ja', 'match');
    await settle();
    expect(vm.mode).toBe('free');
    expect(vm.gameLevel.id).toBe('ja-match-free');
    expect(progress.lastSubject).toBe('ja');
    await finish(w, result('match'));
    expect(activeDoc.value!.missions[day()]!.done).toEqual(['free:ja-match']);
    expect(Object.keys(activeDoc.value!.levels)).toEqual([]);
  });

  it('"Luyện gõ" mở bài của việc như góc Luyện Gõ, xong bài thì xong việc', async () => {
    await profile('cay');
    await withMission();
    const w = mountApp();
    const vm = vmOf(w);
    w.getComponent(HomeView).vm.$emit('playTyping', 'typing-l1');
    await settle();
    expect(vm.gameLevel).toEqual({ id: 'typing-l1', game: 'typing' });
    await finish(w, result('typing'));
    expect(activeDoc.value!.missions[day()]!.done).toEqual(['typing:typing-l1']);
  });

  it('trò bản này chưa có thì không mở; Hạt ở góc chữ cái không mở được việc ngoài chữ cái', async () => {
    showDraftRegions(true);
    await profile('mam');
    const w = mountApp();
    const home = w.getComponent(HomeView);
    home.vm.$emit('playFree', 'en', 'not-a-game' as GameKind);
    await settle();
    expect(w.find('.game-view').exists()).toBe(false);
    // Đổi sang Hạt (góc chữ cái bật): việc của nhiệm vụ cũ không mở trò ngoài chữ cái
    settings.ageGroup = 'hat';
    home.vm.$emit('playFree', 'en', 'match');
    home.vm.$emit('playTyping', 'typing-l1');
    home.vm.$emit('playLevel', 'en-r1-l1');
    await settle();
    expect(w.find('.game-view').exists()).toBe(false);
    expect(w.findComponent(AlphabetHomeView).exists()).toBe(true);
  });
});

describe('App — cảnh kết đảo sau màn trùm (phase-2 P2-Q20, việc 15.5)', () => {
  const SAFARI =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1';
  let kept: typeof regions.en;
  let keptDecor: typeof decorFile.items;

  // Dữ liệu thật chưa có màn `-l7` (việc 15.4): thêm màn trùm cho `en-r1` (vùng thường) và `en-r5` (vùng cuối); bật xem trước
  // để `en-r3…r6` (còn `draft`) chơi được.
  beforeEach(() => {
    kept = regions.en;
    keptDecor = decorFile.items;
    regions.en = kept.map((r) =>
      r.id === 'en-r1' || r.id === 'en-r5'
        ? { ...r, levels: [...r.levels, { id: `${r.id}-l7`, game: 'boss', kind: 'boss' }] }
        : r,
    );
    showDraftRegions(true);
  });
  afterEach(() => {
    regions.en = kept;
    decorFile.items = keptDecor;
  });

  /** Bỏ đồ thưởng màn trùm (`source: 'boss'`) khỏi dữ liệu đồ: thắng màn trùm không cho đồ, bảng kết quả có "Màn tiếp". */
  const noBossDecor = () => (decorFile.items = keptDecor.filter((i) => i.source !== 'boss'));

  /** Hồ sơ Chồi đã xong 6 màn thường của `en-r1…r5` (cộng `extra`). */
  async function doneToR5(extra: Record<string, LevelProgress['bestStars']> = {}) {
    const done: Record<string, LevelProgress['bestStars']> = {};
    for (let r = 1; r <= 5; r++) for (let l = 1; l <= 6; l++) done[`en-r${r}-l${l}`] = 3;
    await profile('choi', { ...done, ...extra });
  }

  /** Vào màn `levelId` (từ trang chủ hoặc bản đồ đảo) và thắng (trận trùm phát `finish` một lần ở cuối trận). */
  async function win(w: VueWrapper, levelId: string) {
    const island = w.findComponent(IslandView);
    if (island.exists()) island.vm.$emit('play', levelId);
    else w.getComponent(HomeView).vm.$emit('playLevel', levelId);
    await settle();
    expect(vmOf(w).gameLevel.id).toBe(levelId);
    await finish(w, result(findLevel(levelId)!.level.game, { stars: 2 }));
  }

  const sceneShown = (w: VueWrapper) => w.find('[data-testid="island-end"]').exists();
  const decorShown = (w: VueWrapper) =>
    w.findComponent(DecorRewardView).exists()
      ? (w.getComponent(DecorRewardView).props('items') as { id: string }[]).map((i) => i.id)
      : null;

  /** Bấm xong cảnh; lượt có đồ mới thì sang màn nhận đồ, "Để sau" về đảo. */
  async function sceneDone(w: VueWrapper) {
    await w.get('[data-testid="island-end-done"]').trigger('click');
    await settle();
    if (w.findComponent(DecorRewardView).exists()) {
      w.getComponent(DecorRewardView).vm.$emit('done');
      await settle();
    }
  }

  it('thắng lần đầu màn trùm vùng cuối, rời bằng "Về đảo": cảnh, rồi màn nhận đồ trùm, "Để sau" về đảo rồi mới nhắc Safari', async () => {
    const ua = vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(SAFARI);
    await doneToR5();
    const w = mountApp();
    await win(w, 'en-r5-l7');
    // Bảng kết quả vẫn hiện như mọi màn; gói đã ghi màn trùm (= "đã xem" cho lần sau)
    expect(sceneShown(w)).toBe(false);
    expect(vmOf(w).lastResult?.levelId).toBe('en-r5-l7');
    expect(activeDoc.value!.levels['en-r5-l7']!.bestStars).toBe(2);
    expect(vmOf(w).nextStep?.label).toBe('Nhận đồ mới');

    gameView(w).vm.$emit('exit');
    await settle();
    expect(sceneShown(w)).toBe(true);
    // Hộp nhắc Safari không che cảnh
    expect(w.find('[data-testid="safari-prompt"]').exists()).toBe(false);
    await w.get('[data-testid="island-end-done"]').trigger('click');
    await settle();
    // Xong cảnh: nhận đồ của màn trùm (đề xuất: cảnh trước, đồ sau)
    expect(decorShown(w)).toEqual(['en-r5-boss']);
    expect(w.find('[data-testid="safari-prompt"]').exists()).toBe(false);
    w.getComponent(DecorRewardView).vm.$emit('done');
    await settle();
    expect(w.getComponent(IslandView).props('deck')).toMatchObject({ subject: 'en' });
    expect(w.getComponent(IslandView).props('focusLevelId')).toBe('en-r5-l7');
    expect(w.find('[data-testid="safari-prompt"]').exists()).toBe(true);
    ua.mockRestore();
  });

  it('"Nhận đồ mới" ở bảng kết quả: cảnh trước, xong cảnh mới tới màn nhận đồ; "Bày ngay" mở Nhà, không phát lại', async () => {
    await doneToR5();
    const w = mountApp();
    await win(w, 'en-r5-l7');
    vmOf(w).nextStep!.go();
    await settle();
    expect(sceneShown(w)).toBe(true);
    expect(decorShown(w)).toBeNull();
    await w.get('[data-testid="island-end-done"]').trigger('click');
    await settle();
    expect(decorShown(w)).toEqual(['en-r5-boss']);
    w.getComponent(DecorRewardView).vm.$emit('place');
    await settle();
    expect(w.findComponent(TomoHouseView).exists()).toBe(true);
    expect(sceneShown(w)).toBe(false);
  });

  it('"Màn tiếp" ở bảng kết quả (lượt không cho đồ): phát cảnh thay cho màn sau, không quảng cáo; xong thì về đảo', async () => {
    noBossDecor();
    await doneToR5();
    const w = mountApp();
    await win(w, 'en-r5-l7');
    expect(vmOf(w).nextStep?.label).toBe('Màn tiếp');
    // Không chen quảng cáo toàn màn hình trước cảnh (chỉ trước màn sau thật, UI-12)
    expect(vmOf(w).nextStep?.interstitial).toBe(false);
    vmOf(w).nextStep!.go();
    await settle();
    expect(sceneShown(w)).toBe(true);
    expect(w.find('.game-view').exists()).toBe(false);
    await w.get('[data-testid="island-end-done"]').trigger('click');
    await settle();
    expect(w.findComponent(IslandView).exists()).toBe(true);
    // Cảnh đã phát: thắng lại màn trùm thì "Màn tiếp" đi đúng màn sau (bỏ qua trùm, vùng sau)
    await win(w, 'en-r5-l7');
    expect(vmOf(w).nextStep?.interstitial).toBe(true);
    vmOf(w).nextStep!.go();
    await settle();
    expect(sceneShown(w)).toBe(false);
    expect(vmOf(w).gameLevel.id).toBe('en-r6-l1');
  });

  it('nút Back của Android ở bảng kết quả: phát cảnh; Back ở cảnh như Bỏ qua', async () => {
    noBossDecor();
    await doneToR5();
    const w = mountApp();
    await win(w, 'en-r5-l7');
    expect(handleBack()).toBe(true);
    await settle();
    expect(sceneShown(w)).toBe(true);
    expect(handleBack()).toBe(true);
    await settle();
    expect(sceneShown(w)).toBe(false);
    expect(w.getComponent(IslandView).props('deck')).toMatchObject({ subject: 'en' });
    // Về đảo sau cảnh vẫn cuộn / focus tới màn trùm vừa chơi
    expect(w.getComponent(IslandView).props('focusLevelId')).toBe('en-r5-l7');
  });

  it('rời bảng kết quả ngay lúc đang ghi kết quả: vẫn phát cảnh (xét trên gói trước khi ghi)', async () => {
    await doneToR5();
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('playLevel', 'en-r5-l7');
    await settle();
    gameView(w).vm.$emit('finish', result('boss'));
    gameView(w).vm.$emit('exit');
    await flushProgress();
    await settle();
    expect(sceneShown(w)).toBe(true);
    expect(activeDoc.value!.levels['en-r5-l7']).toBeDefined();
  });

  it('rời màn trò qua màn Tài khoản (dải báo đồng bộ) hay màn mua: đóng màn đó thì phát cảnh', async () => {
    await doneToR5();
    const w = mountApp();
    await win(w, 'en-r5-l7');
    openAccount({ reason: 'settings' });
    await settle();
    w.getComponent(AccountView).vm.$emit('done');
    await settle();
    expect(sceneShown(w)).toBe(true);

    // Màn mua mở từ một bảng kết quả khác (không có cảnh chờ): đóng thì về đảo như cũ
    await sceneDone(w);
    await win(w, 'en-r5-l6');
    openAdFreeOffer();
    await settle();
    w.getComponent(BuyAdFree).vm.$emit('back');
    await settle();
    expect(sceneShown(w)).toBe(false);
    expect(w.findComponent(IslandView).exists()).toBe(true);
  });

  it('màn mua mở từ bảng kết quả màn trùm vừa thắng lần đầu: đóng thì phát cảnh', async () => {
    await doneToR5();
    const w = mountApp();
    await win(w, 'en-r5-l7');
    openAdFreeOffer();
    await settle();
    w.getComponent(BuyAdFree).vm.$emit('back');
    await settle();
    expect(sceneShown(w)).toBe(true);
  });

  it('"Chơi lại" rồi thắng lần nữa: cảnh của lần thắng đầu vẫn chờ, phát một lần khi rời trò', async () => {
    await doneToR5();
    const w = mountApp();
    await win(w, 'en-r5-l7');
    // Trận trùm tự chơi lại trong màn trò (App không mở lượt mới); lần thắng sau gói đã có màn này
    await finish(w, result('boss', { stars: 3 }));
    gameView(w).vm.$emit('exit');
    await settle();
    expect(sceneShown(w)).toBe(true);
    await sceneDone(w);
    // Không phát lại ở lượt sau
    await win(w, 'en-r5-l7');
    gameView(w).vm.$emit('exit');
    await settle();
    expect(sceneShown(w)).toBe(false);
    expect(w.getComponent(IslandView).props('focusLevelId')).toBe('en-r5-l7');
  });

  it('không phát: đã thắng màn trùm vùng cuối trước đó, màn trùm vùng khác, màn thường', async () => {
    await doneToR5({ 'en-r5-l7': 3 });
    const w = mountApp();
    const leave = async () => {
      gameView(w).vm.$emit('exit');
      await settle();
      expect(sceneShown(w)).toBe(false);
    };
    // Đã xem (gói có `en-r5-l7`, vd. gộp từ máy khác)
    await win(w, 'en-r5-l7');
    await leave();
    expect(w.findComponent(IslandView).exists()).toBe(true);
    // Thắng lần đầu màn trùm của vùng không phải vùng cuối: chỉ có màn nhận đồ trùm như thường
    await win(w, 'en-r1-l7');
    await leave();
    expect(decorShown(w)).toEqual(['en-r1-boss']);
    w.getComponent(DecorRewardView).vm.$emit('done');
    await settle();
    // Màn thường của vùng cuối
    await win(w, 'en-r5-l6');
    await leave();
    expect(w.findComponent(IslandView).exists()).toBe(true);
  });

  it('thua màn trùm vùng cuối (không phát `finish`, không ghi): về đảo như thường, chưa tính đã xem', async () => {
    await doneToR5();
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('playLevel', 'en-r5-l7');
    await settle();
    gameView(w).vm.$emit('exit');
    await settle();
    expect(sceneShown(w)).toBe(false);
    expect(activeDoc.value!.levels['en-r5-l7']).toBeUndefined();
    // Lần sau thắng thì vẫn là lần đầu
    await win(w, 'en-r5-l7');
    gameView(w).vm.$emit('exit');
    await settle();
    expect(sceneShown(w)).toBe(true);
  });
});

describe('App — góc chữ cái của Hạt (spec alphabet, design §8)', () => {
  it('Hạt có màn chữ cái: vào góc chữ cái, không thấy trang chủ / đảo; Back thoát app; quảng cáo nền là trang chủ', async () => {
    showDraftRegions(true);
    await profile('hat');
    const w = mountApp();
    await settle();
    expect(w.findComponent(AlphabetHomeView).exists()).toBe(true);
    expect(w.findComponent(HomeView).exists()).toBe(false);
    expect(adActivity.base).toBe('home');
    expect(handleBack()).toBe(false);
  });

  it('"Chơi" mở Tô Chữ; xong thì "Màn tiếp" là màn chữ cái sau; rời trò về góc chữ cái; mã màn từ không mở', async () => {
    showDraftRegions(true);
    await profile('hat');
    const w = mountApp();
    w.getComponent(AlphabetHomeView).vm.$emit('playLevel', 'en-r1-abc1');
    await settle();
    expect(vmOf(w).gameLevel.id).toBe('en-r1-abc1');
    expect(vmOf(w).gameLevel.game).toBe('trace');
    await finish(w, result('trace', { firstTry: ['en-letter-a', 'en-letter-b'] }));
    expect(vmOf(w).lastResult?.levelId).toBe('en-r1-abc1');
    expect(vmOf(w).nextStep?.label).toBe('Màn tiếp');
    vmOf(w).nextStep!.go();
    await settle();
    expect(vmOf(w).gameLevel.id).toBe('en-r1-abc2');
    gameView(w).vm.$emit('exit');
    await settle();
    expect(w.findComponent(AlphabetHomeView).exists()).toBe(true);
    w.getComponent(AlphabetHomeView).vm.$emit('playLevel', 'en-r1-l1');
    await settle();
    expect(w.findComponent(AlphabetHomeView).exists()).toBe(true);
    // Đổi hồ sơ từ góc chữ cái: mở danh sách hồ sơ
    w.getComponent(AlphabetHomeView).vm.$emit('switchProfile');
    await settle();
    expect(w.findComponent(ProfilePickerView).exists()).toBe(true);
  });

  it('Cài đặt của Hạt mở thẳng lớp bé (UI-8, thay AB-Q13 (a)); phần bố mẹ qua cổng, Back đóng cổng; đổi sang Mầm thì về trang chủ thường', async () => {
    showDraftRegions(true);
    await profile('hat');
    const w = mountApp();
    w.getComponent(AlphabetHomeView).vm.$emit('settings');
    await settle();
    expect(w.findComponent(ParentGate).exists()).toBe(false);
    expect(w.findComponent(SettingsView).exists()).toBe(true);
    w.getComponent(ParentHoldButton).vm.$emit('held');
    await settle();
    expect(w.findComponent(ParentGate).exists()).toBe(true);
    expect(handleBack()).toBe(true);
    await settle();
    expect(w.findComponent(ParentGate).exists()).toBe(false);
    expect(w.findComponent(SettingsView).exists()).toBe(true);
    await unlockParent(w);
    expect(w.find('[data-testid="age-hat"]').exists()).toBe(true);
    // Hạt không có chuỗi ngày (AB-Q5), kể cả ở phần của bố mẹ
    expect(w.find('[data-testid="settings-streak"]').exists()).toBe(false);
    settings.ageGroup = 'mam';
    await settle();
    expect(handleBack()).toBe(true);
    await settle();
    expect(w.findComponent(HomeView).exists()).toBe(true);
  });

  it('Mầm chơi màn chữ cái: "Màn tiếp" là màn chữ cái sau, rời trò về đảo', async () => {
    showDraftRegions(true);
    await profile('mam');
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('playLevel', 'en-r1-abc1');
    await settle();
    await finish(w, result('trace'));
    expect(vmOf(w).nextStep?.label).toBe('Màn tiếp');
    gameView(w).vm.$emit('exit');
    await settle();
    expect(w.findComponent(IslandView).exists()).toBe(true);
  });

  it('Hạt khi màn chữ cái chưa hiện (file chưa duyệt): trang chủ thường như hiện nay, Cài đặt mở thẳng lớp bé', async () => {
    await profile('hat');
    const w = mountApp();
    expect(w.findComponent(HomeView).exists()).toBe(true);
    w.getComponent(HomeView).vm.$emit('settings');
    await settle();
    expect(w.findComponent(ParentGate).exists()).toBe(false);
    expect(w.findComponent(SettingsView).exists()).toBe(true);
  });
});

describe('App — góc Luyện Gõ (phase-2 design §2.1)', () => {
  it('trang chủ → góc Luyện Gõ (quảng cáo theo luật bản đồ, A-5); Back và nút quay lại về trang chủ', async () => {
    await profile('cay');
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('typing');
    await settle();
    expect(w.findComponent(TypingHomeView).exists()).toBe(true);
    expect(adActivity.base).toBe('island-map');
    expect(handleBack()).toBe(true);
    await settle();
    expect(w.findComponent(HomeView).exists()).toBe(true);
    w.getComponent(HomeView).vm.$emit('typing');
    await settle();
    w.getComponent(TypingHomeView).vm.$emit('back');
    await settle();
    expect(w.findComponent(HomeView).exists()).toBe(true);
  });

  it('bài dùng màn trò: ghi sao như màn, "Màn tiếp" là bài sau, rời bài về góc Luyện Gõ; không đổi đảo vừa chơi', async () => {
    await profile('choi');
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('typing');
    await settle();
    w.getComponent(TypingHomeView).vm.$emit('play', 'typing-l1');
    await settle();
    expect(vmOf(w).gameLevel).toEqual({ id: 'typing-l1', game: 'typing' });
    expect(adActivity.base).toBe('playing');
    await finish(w, result('typing', { stars: 2 }));
    expect(vmOf(w).lastResult?.levelId).toBe('typing-l1');
    expect(activeDoc.value?.levels['typing-l1']?.bestStars).toBe(2);
    expect(progress.lastSubject).toBeNull();
    expect(vmOf(w).nextStep?.label).toBe('Màn tiếp');
    vmOf(w).nextStep!.go();
    await settle();
    expect(vmOf(w).gameLevel.id).toBe('typing-l2');
    // Giữa bài: Back hỏi "Thoát ván này?"; bài xong: Back về góc Luyện Gõ
    expect(handleBack()).toBe(true);
    await settle();
    expect(w.text()).toContain(phrases.quitAsk);
    expect(w.find('[data-testid="game-hold-quit"]').exists()).toBe(true);
    handleBack();
    await settle();
    expect(w.find('[data-testid="game-hold-quit"]').exists()).toBe(false);
    expect(vmOf(w).gameLevel.id).toBe('typing-l2');
    await finish(w, result('typing'));
    expect(handleBack()).toBe(true);
    await settle();
    expect(w.findComponent(TypingHomeView).exists()).toBe(true);
  });

  it('bài cuối không có "Màn tiếp"; mã bài lạ và bài còn khoá không mở; rời bài bằng nút thoát về góc Luyện Gõ', async () => {
    const before = Object.fromEntries(
      Array.from({ length: 17 }, (_, i) => [`typing-l${i + 1}`, 3 as LevelProgress['bestStars']]),
    );
    await profile('choi', { 'typing-l1': 3 });
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('typing');
    await settle();
    for (const id of ['typing-l99', 'typing-l3']) {
      w.getComponent(TypingHomeView).vm.$emit('play', id);
      await settle();
      expect(w.findComponent(TypingHomeView).exists()).toBe(true);
    }
    await updateActiveDoc((doc: GameDoc) => ({
      ...doc,
      levels: Object.fromEntries(Object.entries(before).map(([k, b]) => [k, { bestStars: b, firstDoneAt: 'x' }])),
    }));
    w.getComponent(TypingHomeView).vm.$emit('play', 'typing-l18');
    await settle();
    await finish(w, result('typing'));
    expect(vmOf(w).nextStep).toBeNull();
    gameView(w).vm.$emit('exit');
    await settle();
    expect(w.findComponent(TypingHomeView).exists()).toBe(true);
  });

  it('Hạt (trang chủ thường khi chữ cái chưa duyệt) không vào góc Luyện Gõ (AB-2)', async () => {
    await profile('hat');
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('typing');
    await settle();
    expect(w.findComponent(TypingHomeView).exists()).toBe(false);
    expect(w.findComponent(HomeView).exists()).toBe(true);
  });

  it('Mầm hết giờ: "Chơi" bài gõ hiện lớp nghỉ; qua cổng thì vào đúng bài; giữa bài "Về" của lớp nghỉ về góc Luyện Gõ', async () => {
    await profile('mam');
    for (let i = 0; i < 20; i++)
      await updateActiveDoc((doc: GameDoc) => addPlayMinute(doc, progress.deviceId, dayKey(new Date())));
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('typing');
    await settle();
    w.getComponent(TypingHomeView).vm.$emit('play', 'typing-l1');
    await settle();
    expect(w.find('[data-testid="play-rest"]').exists()).toBe(true);
    expect(w.find('.game-view').exists()).toBe(false);
    await w.get('[data-testid="rest-ask"]').trigger('click');
    await settle();
    const [, a, op, b] = /^(\d+) ([+×]) (\d+) = \?$/.exec(w.get('[data-testid="gate-question"]').text())!;
    await w.get('[data-testid="gate-answer"]').setValue(String(op === '+' ? +a! + +b! : +a! * +b!));
    await w.get('[data-testid="parent-gate"] form').trigger('submit');
    await settle();
    expect(vmOf(w).gameLevel.id).toBe('typing-l1');
    await w.get('[data-testid="game-back"]').trigger('click');
    await settle();
    expect(w.findComponent(TypingHomeView).exists()).toBe(true);
  });

  it('mở màn mua / Tài khoản từ bảng kết quả bài gõ: quay lại thì về góc Luyện Gõ, không về đảo', async () => {
    await profile('cay');
    const { openAdFreeOffer } = await import('./billing/offer');
    const { openAccount } = await import('./account/session');
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('typing');
    await settle();
    w.getComponent(TypingHomeView).vm.$emit('play', 'typing-l1');
    await settle();
    await finish(w, result('typing'));
    openAdFreeOffer();
    await flushPromises();
    await w.get('[data-testid="buy-back"]').trigger('click');
    await settle();
    expect(w.findComponent(TypingHomeView).exists()).toBe(true);
    w.getComponent(TypingHomeView).vm.$emit('play', 'typing-l1');
    await settle();
    openAccount({ reason: 'settings' });
    await settle();
    expect(handleBack()).toBe(true);
    await settle();
    expect(w.findComponent(TypingHomeView).exists()).toBe(true);
  });

  it('Cây: Thử thách tốc độ mở màn thử thách (không sao, không vào levels, không "Màn tiếp"), rời về góc Luyện Gõ', async () => {
    await profile('cay', { 'typing-l1': 3 });
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('typing');
    await settle();
    w.getComponent(TypingHomeView).vm.$emit('speed');
    await settle();
    expect(vmOf(w).gameLevel).toEqual({ id: 'typing-speed', game: 'typing' });
    expect(vmOf(w).mode).toBe('free');
    expect(w.find('[data-testid="typing-speed-word"]').exists()).toBe(true);
    expect(adActivity.base).toBe('playing');
    // Thử thách chạy theo giờ: app bị ẩn giữa lượt thì giữ trò, chờ "Chơi tiếp" (đồng hồ dừng theo `gamePaused`)
    notifyVisibility(false);
    await settle();
    expect(w.find('[data-testid="game-hold-resume"]').exists()).toBe(true);
    expect(gameHeld.value).toBe(true);
    await w.get('[data-testid="hold-stay"]').trigger('click');
    await settle();
    expect(gameHeld.value).toBe(false);
    await finish(w, result('typing', { levelId: 'typing-speed', stars: 0 }));
    expect(Object.keys(activeDoc.value!.levels)).toEqual(['typing-l1']);
    expect(vmOf(w).nextStep).toBeNull();
    gameView(w).vm.$emit('exit');
    await settle();
    expect(w.findComponent(TypingHomeView).exists()).toBe(true);
  });

  it('Thử thách tốc độ không mở khi chưa học phím nào hoặc không phải Cây', async () => {
    await profile('cay');
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('typing');
    await settle();
    w.getComponent(TypingHomeView).vm.$emit('speed');
    await settle();
    expect(w.findComponent(TypingHomeView).exists()).toBe(true);
    await updateActiveDoc((doc: GameDoc) => ({ ...doc, levels: { 'typing-l1': { bestStars: 3, firstDoneAt: 'x' } } }));
    settings.ageGroup = 'choi';
    w.getComponent(TypingHomeView).vm.$emit('speed');
    await settle();
    expect(w.findComponent(TypingHomeView).exists()).toBe(true);
  });

  it('hồ sơ đổi thành Hạt khi đang ở góc Luyện Gõ (đồng bộ / thẻ khác): về trang chủ', async () => {
    await profile('mam');
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('typing');
    await settle();
    settings.ageGroup = 'hat';
    await settle();
    expect(w.findComponent(TypingHomeView).exists()).toBe(false);
    expect(w.findComponent(HomeView).exists()).toBe(true);
  });
});

describe('App — Bảng tuần (engagement design §7)', () => {
  it('trang chủ → Bảng tuần (không quảng cáo); Back và nút quay lại về trang chủ', async () => {
    await profile('choi');
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('weekBoard');
    await settle();
    expect(w.findComponent(WeekBoardView).exists()).toBe(true);
    expect(adActivity.base).toBe('home');
    expect(handleBack()).toBe(true);
    await settle();
    expect(w.findComponent(HomeView).exists()).toBe(true);
    w.getComponent(HomeView).vm.$emit('weekBoard');
    await settle();
    w.getComponent(WeekBoardView).vm.$emit('back');
    await settle();
    expect(w.findComponent(HomeView).exists()).toBe(true);
  });

  it('Hạt: góc chữ cái → Bảng tuần; Back về góc chữ cái', async () => {
    showDraftRegions(true);
    await profile('hat');
    const w = mountApp();
    w.getComponent(AlphabetHomeView).vm.$emit('weekBoard');
    await settle();
    expect(w.findComponent(WeekBoardView).exists()).toBe(true);
    expect(handleBack()).toBe(true);
    await settle();
    expect(w.findComponent(AlphabetHomeView).exists()).toBe(true);
  });
});

describe('App — Nhà của Tomo (phase-2 design §7.2)', () => {
  const firstFive = Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`en-r1-l${n}`, 3 as const]));
  const rewardIds = (w: VueWrapper) =>
    (w.getComponent(DecorRewardView).props('items') as { id: string }[]).map((i) => i.id);
  const offerIds = (w: VueWrapper) =>
    (w.getComponent(DecorRewardView).props('bonusOffer') as { id: string }[]).map((i) => i.id);

  /** Thêm màn trùm `en-r1-l7` vào dữ liệu trong lúc chạy `run` (như test màn trùm ở trên). */
  async function withBoss(run: () => Promise<void>) {
    const kept = regions.en;
    regions.en = kept.map((r, i) =>
      i === 0 ? { ...r, levels: [...r.levels, { id: `${r.id}-l7`, game: 'boss', kind: 'boss' }] } : r,
    );
    try {
      await run();
    } finally {
      regions.en = kept;
    }
  }

  it('trang chủ → Nhà (không quảng cáo); nút quay lại và Back về trang chủ', async () => {
    await profile('choi');
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('house');
    await settle();
    expect(w.findComponent(TomoHouseView).exists()).toBe(true);
    expect(w.getComponent(TomoHouseView).props('focusSlot')).toBeUndefined();
    expect(adActivity.base).toBe('home');
    expect(document.activeElement).toBe(w.get('main h1').element);
    expect(handleBack()).toBe(true);
    await settle();
    expect(w.findComponent(HomeView).exists()).toBe(true);
    w.getComponent(HomeView).vm.$emit('house');
    await settle();
    w.getComponent(TomoHouseView).vm.$emit('back');
    await settle();
    expect(w.findComponent(HomeView).exists()).toBe(true);
  });

  it('đồ của tuần đến cùng rương tuần (learning-loop 9.2): không qua màn nhận đồ sau lượt chơi (hộp mở rương ở trang chủ báo)', async () => {
    setClock(() => new Date(2026, 10, 19, 9, 0));
    try {
      await profile('choi');
      const day = { at: '2026-11-16T02:00:00.000Z', hints: 1 };
      const task = { id: 'level:en-r1-l1', kind: 'level' as const, levelId: 'en-r1-l1' };
      await updateActiveDoc((doc) => ({
        ...doc,
        claims: { 'day:2026-11-16': day, 'day:2026-11-17': day, 'day:2026-11-18': day },
        missions: { '2026-11-19': { createdAt: '', tasks: [task], done: [] } },
      }));
      const w = mountApp();
      w.getComponent(HomeView).vm.$emit('playLevel', 'en-r1-l1');
      await settle();
      await finish(w, result(findLevel('en-r1-l1')!.level.game));
      // Màn có từ mới nối Viết Lại Từ: lượt xong khi phần viết xong
      vmOf(w).nextStep!.go();
      await settle();
      await finish(w, result('write'));
      expect(activeDoc.value!.claims!['week:2026-11-16']).toMatchObject({ hints: 3, decor: ['week-1'] });
      expect(vmOf(w).nextStep?.label).not.toBe('Nhận đồ mới');
      gameView(w).vm.$emit('exit');
      await settle();
      expect(w.findComponent(DecorRewardView).exists()).toBe(false);
    } finally {
      setClock(null);
    }
  });

  it('Chồi xong vùng lần đầu: "Nhận đồ mới" → màn nhận đồ (chỗ region-reward); Back về đảo; chơi lại không nhận lại', async () => {
    await profile('choi', firstFive);
    const w = mountApp();
    const vm = vmOf(w);
    w.getComponent(HomeView).vm.$emit('playLevel', 'en-r1-l6');
    await settle();
    await finish(w, result('write'));
    expect(vm.nextStep?.label).toBe('Nhận đồ mới');
    // Không phải sang màn mới: không có quảng cáo toàn màn hình
    expect(vm.nextStep?.interstitial).toBeUndefined();
    // Đồ thưởng của Chồi / Cây ở lời mời nhân đôi (việc 19.3), không nhận luôn
    expect(activeDoc.value!.decor?.bonus ?? {}).toEqual({});
    vm.nextStep!.go();
    await settle();
    expect(rewardIds(w)).toEqual(['en-r1-region']);
    expect(offerIds(w)).toEqual(['en-r1-bonus']);
    expect(w.getComponent(DecorRewardView).props('bossLevelId')).toBeNull();
    expect(adActivity.base).toBe('region-reward');
    expect(handleBack()).toBe(true);
    await settle();
    expect(w.getComponent(IslandView).props('focusLevelId')).toBe('en-r1-l6');

    w.getComponent(IslandView).vm.$emit('play', 'en-r1-l6');
    await settle();
    await finish(w, result('write'));
    expect(vm.nextStep?.label).toBe('Màn tiếp');
    gameView(w).vm.$emit('exit');
    await settle();
    expect(w.findComponent(IslandView).exists()).toBe(true);
  });

  it('Chồi nhân đôi (việc 19.3): xem quảng cáo → ghi đồ thưởng → đồ hiện thêm ở màn nhận đồ, đọc tên, hết lời mời', async () => {
    await profile('choi', firstFive);
    const offer = vi.spyOn(adService, 'rewardOffer').mockReturnValue('watch');
    // Như quảng cáo thật: bộ cộng ghi đồ vào gói (bảng `App.vue` đổi ngay) rồi lời mời mới báo `granted`
    const show = vi
      .spyOn(adService, 'showRewarded')
      .mockImplementation(async (kind, _screen, matchId) =>
        (await rewards.grant(kind, crypto.randomUUID(), matchId)) ? 'granted' : 'unavailable',
      );
    try {
      const w = mountApp();
      w.getComponent(HomeView).vm.$emit('playLevel', 'en-r1-l6');
      await settle();
      await finish(w, result('write'));
      gameView(w).vm.$emit('exit');
      await settle();
      expect(offer).toHaveBeenCalledWith('doubleDecor', 'region-reward', 'en-r1');
      await w.get('[data-testid="reward-watch"]').trigger('click');
      await settle();
      expect(show).toHaveBeenCalledWith('doubleDecor', 'region-reward', 'en-r1');
      expect(Object.keys(activeDoc.value!.decor!.bonus)).toEqual(['en-r1-bonus']);
      expect(rewardIds(w)).toEqual(['en-r1-region', 'en-r1-bonus']);
      expect(offerIds(w)).toEqual([]);
      expect(w.find('[data-testid="reward-offer"]').exists()).toBe(false);
      expect(audio.mock!.said.at(-1)!.map((x) => x.text)).toEqual([phrases.adRewardDecor, 'Vỏ sò']);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('Mầm xong vùng: nhận luôn đồ thưởng (D-1); rời bảng kết quả qua màn nhận đồ; "Bày ngay" mở Nhà ở ô của đồ', async () => {
    await profile('mam', firstFive);
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('playLevel', 'en-r1-l6');
    await settle();
    await finish(w, result('write'));
    expect(Object.keys(activeDoc.value!.decor!.bonus)).toEqual(['en-r1-bonus']);
    gameView(w).vm.$emit('exit');
    await settle();
    expect(rewardIds(w)).toEqual(['en-r1-region', 'en-r1-bonus']);
    // Đã nhận luôn: không mời nhân đôi (không nhận hai lần)
    expect(offerIds(w)).toEqual([]);
    w.getComponent(DecorRewardView).vm.$emit('place', 'wall-left');
    await settle();
    expect(w.getComponent(TomoHouseView).props('focusSlot')).toBe('wall-left');
    expect(w.find('[data-testid="house-item-en-r1-region"]').attributes('data-state')).toBe('owned');
  });

  it('trên Safari: hộp nhắc lưu không che màn nhận đồ, hiện khi rời màn đó về đảo', async () => {
    const ua = vi
      .spyOn(navigator, 'userAgent', 'get')
      .mockReturnValue(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1',
      );
    try {
      await profile('choi', firstFive);
      const w = mountApp();
      w.getComponent(HomeView).vm.$emit('playLevel', 'en-r1-l6');
      await settle();
      await finish(w, result('write'));
      gameView(w).vm.$emit('exit');
      await settle();
      expect(w.findComponent(DecorRewardView).exists()).toBe(true);
      expect(w.find('[data-testid="safari-prompt"]').exists()).toBe(false);
      w.getComponent(DecorRewardView).vm.$emit('done');
      await settle();
      expect(w.findComponent(IslandView).exists()).toBe(true);
      expect(w.find('[data-testid="safari-prompt"]').exists()).toBe(true);
    } finally {
      ua.mockRestore();
    }
  });

  it('vùng có màn trùm: màn nhận đồ mời màn trùm; thắng trùm lần đầu nhận đồ trùm; "Để sau" về đảo', async () => {
    await withBoss(async () => {
      await profile('choi', firstFive);
      const w = mountApp();
      const vm = vmOf(w);
      w.getComponent(HomeView).vm.$emit('playLevel', 'en-r1-l6');
      await settle();
      await finish(w, result('write'));
      vm.nextStep!.go();
      await settle();
      expect(w.getComponent(DecorRewardView).props('bossLevelId')).toBe('en-r1-l7');
      w.getComponent(DecorRewardView).vm.$emit('boss', 'en-r1-l7');
      await settle();
      expect(vm.gameLevel.game).toBe('boss');
      await finish(w, result('boss'));
      vm.nextStep!.go();
      await settle();
      expect(rewardIds(w)).toEqual(['en-r1-boss']);
      // Đồ thưởng chỉ mời ngay sau khi xong vùng (đề xuất P2-D2 (b)), không mời lại ở màn nhận đồ trùm
      expect(offerIds(w)).toEqual([]);
      expect(w.getComponent(DecorRewardView).props('bossLevelId')).toBeNull();
      w.getComponent(DecorRewardView).vm.$emit('done');
      await settle();
      expect(w.getComponent(IslandView).props('focusLevelId')).toBe('en-r1-l7');
    });
  });

  it('đề xuất: Mầm đã xong vùng trước khi có Nhà nhận bù đồ thưởng khi mở Nhà; Chồi thì không', async () => {
    await profile('choi', { ...firstFive, 'en-r1-l6': 3 });
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('house');
    await settle();
    expect(activeDoc.value!.decor?.bonus ?? {}).toEqual({});
    w.unmount();

    await profile('mam', { ...firstFive, 'en-r1-l6': 3 });
    const little = mountApp();
    little.getComponent(HomeView).vm.$emit('house');
    await settle();
    expect(Object.keys(activeDoc.value!.decor!.bonus)).toEqual(['en-r1-bonus']);
  });

  it('Hạt không có Nhà (P2-Q24): không mở, xong vùng không có màn nhận đồ; đổi thành Hạt khi đang ở Nhà thì về trang chủ', async () => {
    await profile('hat', firstFive);
    const w = mountApp();
    w.getComponent(HomeView).vm.$emit('house');
    await settle();
    expect(w.findComponent(TomoHouseView).exists()).toBe(false);
    w.getComponent(HomeView).vm.$emit('playLevel', 'en-r1-l6');
    await settle();
    expect(vmOf(w).gameLevel.id).toBe('en-r1-l6');
    await finish(w, result('write'));
    expect(activeDoc.value!.levels['en-r1-l6']).toBeDefined();
    expect(vmOf(w).nextStep?.label).toBe('Màn tiếp');
    gameView(w).vm.$emit('exit');
    await settle();
    expect(w.findComponent(DecorRewardView).exists()).toBe(false);
    w.unmount();

    await profile('mam');
    const little = mountApp();
    little.getComponent(HomeView).vm.$emit('house');
    await settle();
    settings.ageGroup = 'hat';
    await settle();
    expect(little.findComponent(TomoHouseView).exists()).toBe(false);
    expect(little.findComponent(HomeView).exists()).toBe(true);
  });
});
