import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { decorFile, phrases, type AgeGroup, type RewardClaim } from '@study/content';
import { useDatabase } from '../db';
import { defaultSettings, settings } from '../settings';
import { memoryDb, memoryStorage } from '../test/progress';
import { setClock } from '../progress/clock';
import { CHEST_SEEN_KEY, chestSeen, chestSegments, markChestSeen, weekChestSegments, weekSegments } from './chest';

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

describe('ChestReveal: rương tuần (learning-loop design §6)', () => {
  // 2026-11-19 là thứ Năm, tuần bắt đầu 2026-11-16
  const WEEK = 'week:2026-11-16';
  const weekGift = [phrases.weekChestOpen, '3', phrases.chestHints];

  it('có cả rương ngày và rương tuần: ngày trước, đóng thì tuần hiện và Tomo đọc ngay; đóng tiếp thì hết', async () => {
    const ads = adSpies();
    await start('choi', { [`day:${DAY}`]: claim, [WEEK]: { ...claim, hints: 3 } });
    const w = mount(ChestReveal, { attachTo: document.body });
    expect(w.get('[data-testid="chest"]').attributes('data-chest')).toBe('day');
    expect(texts(w)).toEqual(gift);
    await w.get('[data-testid="chest-close"]').trigger('click');
    await nextTick();
    expect(w.get('[data-testid="chest"]').attributes('data-chest')).toBe('week');
    expect(w.get('#chest-title').text()).toBe(phrases.weekChestTitle);
    expect(w.get('.chest').classes()).toContain('week');
    expect(w.get('[data-testid="chest-hints"]').text()).toBe('🔦 +3 Đèn Pin');
    expect(w.get('[data-testid="chest-read"]').attributes('aria-label')).toBe(`Nghe lại: ${phrases.weekChestTitle}`);
    expect(said()).toEqual([weekGift]);
    expect(document.activeElement).toBe(w.get('[data-testid="chest-close"]').element);
    await w.get('[data-testid="chest-close"]').trigger('click');
    expect(w.find('[data-testid="chest"]').exists()).toBe(false);
    const id = activeDoc.value!.profileId;
    expect(JSON.parse(localStorage.getItem(CHEST_SEEN_KEY)!)).toEqual({ [id]: [`day:${DAY}`, WEEK] });
    for (const spy of ads) expect(spy).not.toHaveBeenCalled();
  });

  it('rương ngày đã mở trên máy này, rương tuần chưa: trang chủ đọc lời rương tuần; rương tuần trước không hiện', async () => {
    await start('mam', { [`day:${DAY}`]: claim, [WEEK]: { ...claim, hints: 3 }, 'week:2026-11-09': claim });
    markChestSeen(activeDoc.value!.profileId, `day:${DAY}`, [`day:${DAY}`, WEEK]);
    const w = mount(ChestReveal);
    expect(texts(w)).toEqual(weekGift);
    expect(texts(w)).toEqual([]);
  });

  it('Mầm có cả hai rương: đóng rương ngày thì rương tuần hiện; chạm trong lúc Tomo đọc quà tuần không đóng', async () => {
    await start('mam', { [`day:${DAY}`]: claim, [WEEK]: { ...claim, hints: 3 } });
    const w = mount(ChestReveal, { attachTo: document.body });
    expect(texts(w)).toEqual(gift);
    let finish: () => void = () => {};
    audio
      .mock!.speaker.say.mockImplementationOnce(async (segments) => {
        audio.mock!.speaker.turn++;
        audio.mock!.said.push(segments);
      })
      .mockImplementationOnce(async (segments) => {
        audio.mock!.speaker.turn++;
        audio.mock!.said.push(segments);
        await new Promise<void>((resolve) => (finish = resolve));
      });
    await w.get('[data-testid="chest-close"]').trigger('click');
    await flushPromises();
    expect(w.get('[data-testid="chest"]').attributes('data-chest')).toBe('week');
    expect(said().at(-1)).toEqual(weekGift);
    await w.get('[data-testid="chest-close"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="chest"]').exists()).toBe(true);
    expect(said().at(-1)).toEqual(weekGift);
    finish();
    await flushPromises();
    await w.get('[data-testid="chest-close"]').trigger('click');
    await flushPromises();
    expect(said().at(-1)).toEqual([phrases.chestThanks]);
    expect(w.find('[data-testid="chest"]').exists()).toBe(false);
  });

  it('rương tuần có đồ của tuần: hình + tên, Tomo đọc tên; "Bày ngay" ghi đã xem và báo ô của đồ (LL-W5)', async () => {
    const item = decorFile.items.find((i) => i.id === 'week-1')!;
    const ads = adSpies();
    await start('choi', { [WEEK]: { ...claim, hints: 3, decor: ['week-1'] } });
    const w = mount(ChestReveal, { attachTo: document.body });
    expect(texts(w)).toEqual([...weekGift, phrases.weekChestDecor, item.nameVi]);
    expect(w.get('[data-testid="chest-decor-name"]').text()).toBe(item.nameVi);
    expect(w.get('[data-testid="chest-decor-name"]').classes()).not.toContain('sr-only');
    // "Bày ngay" là nút chính, đứng trước và có tiêu điểm; "Cảm ơn Tomo" là nút chữ
    expect(w.get('[data-testid="chest-close"]').classes()).toContain('ghost');
    const buttons = w.findAll('button').map((b) => b.attributes('data-testid'));
    expect(buttons.indexOf('chest-place')).toBeLessThan(buttons.indexOf('chest-close'));
    await nextTick();
    expect(document.activeElement).toBe(w.get('[data-testid="chest-place"]').element);
    await w.get('[data-testid="chest-place"]').trigger('click');
    expect(w.emitted('place')).toEqual([[item.slot]]);
    expect(chestSeen(activeDoc.value!.profileId, WEEK)).toBe(true);
    expect(w.find('[data-testid="chest"]').exists()).toBe(false);
    for (const spy of ads) expect(spy).not.toHaveBeenCalled();
  });

  it('rương ngày, rương tuần không có đồ (hết danh sách): không có "Bày ngay", nút cảm ơn là nút chính', async () => {
    await start('choi', { [`day:${DAY}`]: { ...claim, decor: ['week-1'] }, [WEEK]: { ...claim, hints: 3 } });
    const w = mount(ChestReveal);
    expect(w.find('[data-testid="chest-place"]').exists()).toBe(false);
    expect(w.find('[data-testid="chest-decor"]').exists()).toBe(false);
    await w.get('[data-testid="chest-close"]').trigger('click');
    expect(w.get('[data-testid="chest"]').attributes('data-chest')).toBe('week');
    expect(w.find('[data-testid="chest-place"]').exists()).toBe(false);
    expect(w.get('[data-testid="chest-close"]').classes()).not.toContain('ghost');
    expect(w.get('[data-testid="chest-close"]').classes()).toContain('primary');
  });

  it('Mầm: tên đồ chỉ cho trình đọc màn hình; "Bày ngay" đọc tên nút rồi mới mở Nhà, chạm lại lúc đang đọc bỏ qua', async () => {
    const item = decorFile.items.find((i) => i.id === 'week-1')!;
    await start('mam', { [WEEK]: { ...claim, hints: 3, decor: ['week-1'] } });
    const w = mount(ChestReveal);
    texts(w);
    expect(w.get('[data-testid="chest-decor-name"]').classes()).toContain('sr-only');
    let finish: () => void = () => {};
    audio.mock!.speaker.say.mockImplementationOnce(async (segments) => {
      audio.mock!.speaker.turn++;
      audio.mock!.said.push(segments);
      await new Promise<void>((resolve) => (finish = resolve));
    });
    await w.get('[data-testid="chest-place"]').trigger('click');
    await w.get('[data-testid="chest-place"]').trigger('click');
    await w.get('[data-testid="chest-close"]').trigger('click');
    expect(said()).toEqual([[phrases.decorRewardPlace]]);
    expect(w.emitted('place')).toBeUndefined();
    finish();
    await flushPromises();
    expect(w.emitted('place')).toEqual([[item.slot]]);
  });

  it('Mầm: gỡ thẻ trong lúc đọc tên "Bày ngay" thì không mở Nhà, không ghi đã xem', async () => {
    await start('mam', { [WEEK]: { ...claim, hints: 3, decor: ['week-1'] } });
    const w = mount(ChestReveal);
    let finish: () => void = () => {};
    audio.mock!.speaker.say.mockImplementationOnce(async (segments) => {
      audio.mock!.speaker.turn++;
      audio.mock!.said.push(segments);
      await new Promise<void>((resolve) => (finish = resolve));
    });
    await w.get('[data-testid="chest-place"]').trigger('click');
    const id = activeDoc.value!.profileId;
    w.unmount();
    finish();
    await flushPromises();
    expect(w.emitted('place')).toBeUndefined();
    expect(chestSeen(id, WEEK)).toBe(false);
  });

  it('đồ hiện là món rương vừa thêm: hai máy cùng ghi một món cho hai tuần thì rương sau hiện món bù (weekDecorGiven)', async () => {
    const second = decorFile.items.find((i) => i.id === 'week-2')!;
    await start('choi', {
      'week:2026-11-09': { ...claim, hints: 3, decor: ['week-1'] },
      [WEEK]: { ...claim, hints: 3, decor: ['week-1'] },
    });
    const w = mount(ChestReveal);
    expect(texts(w)).toEqual([...weekGift, phrases.weekChestDecor, second.nameVi]);
    expect(w.get('[data-testid="chest-decor-name"]').text()).toBe(second.nameVi);
    await w.get('[data-testid="chest-place"]').trigger('click');
    expect(w.emitted('place')).toEqual([[second.slot]]);
  });

  it('đã có rương tuần "tương lai" (đồng hồ từng chỉnh tới) có week-1: hộp rương tuần này hiện và "Bày ngay" món mới week-2', async () => {
    const second = decorFile.items.find((i) => i.id === 'week-2')!;
    await start('choi', {
      'week:2027-01-04': { ...claim, hints: 3, decor: ['week-1'] },
      [WEEK]: { ...claim, hints: 3, decor: ['week-2'] },
    });
    const w = mount(ChestReveal);
    expect(texts(w)).toEqual([...weekGift, phrases.weekChestDecor, second.nameVi]);
    await w.get('[data-testid="chest-place"]').trigger('click');
    expect(w.emitted('place')).toEqual([[second.slot]]);
  });

  it('chạm hai lần liền (chưa vẽ lại): "Bày ngay" / "Cảm ơn Tomo" lần hai không làm gì', async () => {
    await start('choi', { [WEEK]: { ...claim, hints: 3, decor: ['week-1'] } });
    const w = mount(ChestReveal);
    const place = w.get('[data-testid="chest-place"]').element as HTMLButtonElement;
    place.click();
    place.click();
    await flushPromises();
    expect(w.emitted('place')).toHaveLength(1);
    expect(w.find('[data-testid="chest"]').exists()).toBe(false);
    w.unmount();
    localStorage.clear();
    const day = mount(ChestReveal);
    const close = day.get('[data-testid="chest-close"]').element as HTMLButtonElement;
    close.click();
    close.click();
    await flushPromises();
    expect(day.find('[data-testid="chest"]').exists()).toBe(false);
    expect(JSON.parse(localStorage.getItem(CHEST_SEEN_KEY)!)).toEqual({ [activeDoc.value!.profileId]: [WEEK] });
  });

  it('chỉ có rương tuần trước thì không hiện', async () => {
    await start('cay', { 'week:2026-11-09': claim });
    const w = mount(ChestReveal);
    expect(w.find('[data-testid="chest"]').exists()).toBe(false);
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

  it('lời rương tuần và lời tiến độ tuần', () => {
    expect(weekChestSegments(3).map((s) => s.text)).toEqual([phrases.weekChestOpen, '3', phrases.chestHints]);
    expect(weekChestSegments(3, 'Đèn trăng').map((s) => s.text)).toEqual([
      phrases.weekChestOpen,
      '3',
      phrases.chestHints,
      phrases.weekChestDecor,
      'Đèn trăng',
    ]);
    const week = { monday: '2026-11-16', days: [], done: 1, goal: 3, claimed: false };
    expect(weekSegments(week).map((s) => s.text)).toEqual([
      phrases.weekProgress,
      '1',
      phrases.weekProgressDays,
      '2',
      phrases.weekProgressLeft,
    ]);
    // Đủ mà chưa nhận (rương đang chờ lưu): còn 0, không âm
    expect(weekSegments({ ...week, done: 5 }).map((s) => s.text)[3]).toBe('0');
    expect(weekSegments({ ...week, claimed: true }).map((s) => s.text)).toEqual([phrases.weekDone]);
  });

  it('chỉ giữ rương hôm nay và tuần này; mỗi hồ sơ một danh sách', () => {
    const day18 = ['day:2026-11-18', 'week:2026-11-16'];
    const day19 = ['day:2026-11-19', 'week:2026-11-16'];
    markChestSeen('a', 'day:2026-11-18', day18);
    markChestSeen('a', 'week:2026-11-16', day18);
    markChestSeen('b', 'day:2026-11-18', day18);
    markChestSeen('a', 'day:2026-11-19', day19);
    markChestSeen('a', 'day:2026-11-19', day19);
    // Rương hôm qua bỏ, rương tuần này giữ
    expect(JSON.parse(localStorage.getItem(CHEST_SEEN_KEY)!)).toEqual({
      a: ['week:2026-11-16', 'day:2026-11-19'],
      b: ['day:2026-11-18'],
    });
    markChestSeen('a', 'day:2026-11-23', ['day:2026-11-23', 'week:2026-11-23']);
    expect(JSON.parse(localStorage.getItem(CHEST_SEEN_KEY)!)).toMatchObject({ a: ['day:2026-11-23'] });
  });

  it('dữ liệu hỏng / lạ thì coi như chưa xem; không có bộ nhớ hoặc ghi lỗi thì bỏ qua', () => {
    for (const raw of ['{hỏng', '[]', 'null', '{"a":"x","b":["day:1",2],"__proto__":["day:1"]}']) {
      localStorage.setItem(CHEST_SEEN_KEY, raw);
      expect(chestSeen('a', 'day:1')).toBe(false);
    }
    expect(chestSeen('b', 'day:1')).toBe(true);
    expect(chestSeen('a', 'day:1', null)).toBe(false);
    expect(() => markChestSeen('a', 'day:1', ['day:1'], null)).not.toThrow();
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    } as unknown as Storage;
    expect(() => markChestSeen('a', 'day:1', ['day:1'], full)).not.toThrow();
  });
});
