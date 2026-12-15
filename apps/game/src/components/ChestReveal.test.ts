import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { phrases, type AgeGroup, type RewardClaim } from '@study/content';
import { useDatabase } from '../db';
import { defaultSettings, settings } from '../settings';
import { memoryDb, memoryStorage } from '../test/progress';
import { setClock } from '../progress/clock';
import { CHEST_SEEN_KEY, chestSeen, chestSegments, markChestSeen } from './chest';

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
const { adService } = await import('../ads/adService');
const { default: ChestReveal } = await import('./ChestReveal.vue');

const DAY = '2026-11-19';
const claim: RewardClaim = { at: '2026-11-19T02:00:00.000Z', hints: 1 };

async function start(
  ageGroup: AgeGroup = 'choi',
  claims: Record<string, RewardClaim> | null = { [`day:${DAY}`]: claim },
) {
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
  await createProfile({ ageGroup, avatar: 'cat' });
  settings.ageGroup = ageGroup;
  if (claims) await updateActiveDoc((doc) => ({ ...doc, claims }));
}

type Reveal = { opening: () => { text: string }[] };
const texts = (w: { vm: unknown }) => (w.vm as Reveal).opening().map((s) => s.text);
const said = () => audio.mock!.said.map((segments) => segments.map((s) => s.text));
const gift = ['Bạn đã xong nhiệm vụ hôm nay! Tomo tặng bạn', '1', 'Đèn Pin.'];
/** Mọi hàm của `adService`: rương không được gọi hàm nào (LL-Q10). */
const adSpies = () =>
  Object.entries(adService)
    .filter(([, v]) => typeof v === 'function')
    .map(([k]) => vi.spyOn(adService as unknown as Record<string, () => unknown>, k));

enableAutoUnmount(afterEach);

beforeEach(() => {
  setClock(() => new Date(2026, 10, 19, 9, 0));
  Object.assign(settings, defaultSettings());
  audio.mock!.said.length = 0;
  localStorage.clear();
});

afterEach(async () => {
  await flushProgress();
  disposeProgress();
  setClock(null);
  useDatabase(null);
  vi.restoreAllMocks();
});

describe('ChestReveal', () => {
  it('rương hôm nay chưa mở: hiện quà, lời Tomo cho trang chủ đọc; đóng thì ghi đã xem, mở lại không hiện; không quảng cáo', async () => {
    const ads = adSpies();
    await start();
    const w = mount(ChestReveal, { attachTo: document.body });
    expect(w.get('[data-testid="chest"]').attributes()).toBeDefined();
    expect(w.get('[role="dialog"]').attributes('aria-modal')).toBe('true');
    expect(w.get('#chest-title').text()).toBe(phrases.chestTitle);
    expect(w.get('[data-testid="chest-hints"]').text()).toBe('🔦 +1 Đèn Pin');
    expect(texts(w)).toEqual(gift);
    await nextTick();
    expect(document.activeElement).toBe(w.get('[data-testid="chest-close"]').element);
    // Chạm hộp quà: đọc lại
    await w.get('[data-testid="chest-read"]').trigger('click');
    expect(said()).toEqual([gift]);

    await w.get('[data-testid="chest-close"]').trigger('click');
    expect(w.find('[data-testid="chest"]').exists()).toBe(false);
    const id = activeDoc.value!.profileId;
    expect(chestSeen(id, `day:${DAY}`)).toBe(true);
    expect(JSON.parse(localStorage.getItem(CHEST_SEEN_KEY)!)).toEqual({ [id]: [`day:${DAY}`] });
    w.unmount();
    const again = mount(ChestReveal);
    expect(again.find('[data-testid="chest"]').exists()).toBe(false);
    expect(texts(again)).toEqual([]);
    again.unmount();
    for (const spy of ads) expect(spy).not.toHaveBeenCalled();
  });

  it('chưa có rương hôm nay (chỉ rương hôm qua) thì không hiện', async () => {
    await start('cay', { 'day:2026-11-18': claim });
    const w = mount(ChestReveal);
    expect(w.find('[data-testid="chest"]').exists()).toBe(false);
    expect(texts(w)).toEqual([]);
  });

  it('Hạt không có rương (LL-Q15), kể cả khi gói còn rương của nhóm cũ', async () => {
    await start('hat');
    const w = mount(ChestReveal);
    expect(w.find('[data-testid="chest"]').exists()).toBe(false);
  });

  it('rương đến khi trang chủ đang mở (nhận sau đồng bộ): Tomo đọc ngay; Esc đóng', async () => {
    await start('choi', null);
    const w = mount(ChestReveal, { attachTo: document.body });
    expect(w.find('[data-testid="chest"]').exists()).toBe(false);
    await updateActiveDoc((doc) => ({ ...doc, claims: { [`day:${DAY}`]: { ...claim, hints: 2 } } }));
    await nextTick();
    expect(w.get('[data-testid="chest-hints"]').text()).toBe('🔦 +2 Đèn Pin');
    expect(said()).toEqual([['Bạn đã xong nhiệm vụ hôm nay! Tomo tặng bạn', '2', 'Đèn Pin.']]);
    await w.get('[role="dialog"]').trigger('keydown', { key: 'Escape' });
    expect(w.find('[data-testid="chest"]').exists()).toBe(false);
    w.unmount();
  });

  it('Mầm: nút lớn, nghe "Cảm ơn Tomo" rồi mới đóng; bấm lại trong lúc đọc thì bỏ qua', async () => {
    await start('mam');
    const w = mount(ChestReveal);
    expect(w.get('.chest').classes()).toContain('little');
    let finish: () => void = () => {};
    audio.mock!.speaker.say.mockImplementationOnce(async (segments) => {
      audio.mock!.speaker.turn++;
      audio.mock!.said.push(segments);
      await new Promise<void>((resolve) => (finish = resolve));
    });
    await w.get('[data-testid="chest-close"]').trigger('click');
    await w.get('[data-testid="chest-close"]').trigger('click');
    expect(said()).toEqual([[phrases.chestThanks]]);
    expect(w.find('[data-testid="chest"]').exists()).toBe(true);
    finish();
    await flushPromises();
    expect(w.find('[data-testid="chest"]').exists()).toBe(false);
  });

  it('Mầm rời trang chủ trong lúc đọc tên nút: không ghi đã xem', async () => {
    await start('mam');
    const w = mount(ChestReveal);
    let finish: () => void = () => {};
    audio.mock!.speaker.say.mockImplementationOnce(async () => {
      audio.mock!.speaker.turn++;
      await new Promise<void>((resolve) => (finish = resolve));
    });
    await w.get('[data-testid="chest-close"]').trigger('click');
    const id = activeDoc.value!.profileId;
    w.unmount();
    finish();
    await flushPromises();
    expect(chestSeen(id, `day:${DAY}`)).toBe(false);
  });
});

describe('chest.ts', () => {
  it('lời tặng quà đọc số bằng `numberSegments`', () => {
    expect(chestSegments(3).map((s) => s.text)).toEqual([
      'Bạn đã xong nhiệm vụ hôm nay! Tomo tặng bạn',
      '3',
      'Đèn Pin.',
    ]);
  });

  it('chỉ giữ rương của hôm nay; mỗi hồ sơ một danh sách', () => {
    markChestSeen('a', 'day:2026-11-18', '2026-11-18');
    markChestSeen('b', 'day:2026-11-18', '2026-11-18');
    markChestSeen('a', 'day:2026-11-19', '2026-11-19');
    markChestSeen('a', 'day:2026-11-19', '2026-11-19');
    expect(JSON.parse(localStorage.getItem(CHEST_SEEN_KEY)!)).toEqual({
      a: ['day:2026-11-19'],
      b: ['day:2026-11-18'],
    });
  });

  it('dữ liệu hỏng / lạ thì coi như chưa xem; không có bộ nhớ hoặc ghi lỗi thì bỏ qua', () => {
    for (const raw of ['{hỏng', '[]', 'null', '{"a":"x","b":["day:1",2]}']) {
      localStorage.setItem(CHEST_SEEN_KEY, raw);
      expect(chestSeen('a', 'day:1')).toBe(false);
    }
    expect(chestSeen('b', 'day:1')).toBe(true);
    expect(chestSeen('a', 'day:1', null)).toBe(false);
    expect(() => markChestSeen('a', 'day:1', '1', null)).not.toThrow();
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    } as unknown as Storage;
    expect(() => markChestSeen('a', 'day:1', '1', full)).not.toThrow();
  });
});
