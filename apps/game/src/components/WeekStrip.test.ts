import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount, mount } from '@vue/test-utils';
import { phrases, type AgeGroup, type RewardClaim } from '@study/content';
import { useDatabase } from '../db';
import { defaultSettings, settings } from '../settings';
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

const { createProfile, disposeProgress, flushProgress, initProgress, updateActiveDoc } =
  await import('../progress/store');
const { adService } = await import('../ads/adService');
const { default: WeekStrip } = await import('./WeekStrip.vue');

// 2026-11-19 là thứ Năm; tuần bắt đầu thứ Hai 2026-11-16
const claim: RewardClaim = { at: '2026-11-16T02:00:00.000Z', hints: 1 };
const days = (...list: string[]) => Object.fromEntries(list.map((d) => [`day:${d}`, claim]));

async function start(ageGroup: AgeGroup, claims: Record<string, RewardClaim> = {}) {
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
  await updateActiveDoc((doc) => ({ ...doc, claims }));
}

const said = () => audio.mock!.said.map((segments) => segments.map((s) => s.text));

enableAutoUnmount(afterEach);

beforeEach(() => {
  setClock(() => new Date(2026, 10, 19, 9, 0));
  Object.assign(settings, defaultSettings());
  audio.mock!.said.length = 0;
});

afterEach(async () => {
  await flushProgress();
  disposeProgress();
  setClock(null);
  useDatabase(null);
  vi.restoreAllMocks();
});

describe('WeekStrip (learning-loop design §6.4)', () => {
  it('Chồi: 7 ô T2…CN, ô có rương ngày tô màu, ô hôm nay viền, "🎁 2/4"; ngày sau hôm nay và tuần trước không tính', async () => {
    const ads = Object.entries(adService)
      .filter(([, v]) => typeof v === 'function')
      .map(([k]) => vi.spyOn(adService as unknown as Record<string, () => unknown>, k));
    await start('choi', days('2026-11-15', '2026-11-16', '2026-11-18', '2026-11-21'));
    const w = mount(WeekStrip);
    const strip = w.get('[data-testid="week-strip"]');
    expect(strip.element.tagName).toBe('BUTTON');
    expect(strip.attributes('aria-label')).toBe('Tuần này đã xong 2 trên 4 ngày');
    expect(w.findAll('.day').map((d) => d.text())).toEqual(['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']);
    expect(w.findAll('.day.got').map((d) => d.attributes('data-testid'))).toEqual(['week-day-0', 'week-day-2']);
    expect(w.findAll('.day.today').map((d) => d.attributes('data-testid'))).toEqual(['week-day-3']);
    expect(w.get('[data-testid="week-goal"]').text()).toBe('🎁 2/4');
    await strip.trigger('click');
    expect(said()).toEqual([[phrases.weekProgress, '2', phrases.weekProgressDays, '2', phrases.weekProgressLeft]]);
    for (const spy of ads) expect(spy).not.toHaveBeenCalled();
  });

  it('Cây đã nhận rương tuần: "🎁 Đã mở", Tomo khen', async () => {
    await start('cay', { ...days('2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19'), 'week:2026-11-16': claim });
    const w = mount(WeekStrip);
    expect(w.get('[data-testid="week-goal"]').text()).toBe('🎁 Đã mở');
    expect(w.get('[data-testid="week-strip"]').attributes('aria-label')).toBe(
      'Tuần này đã xong 4 ngày, đã mở rương tuần',
    );
    await w.get('[data-testid="week-strip"]').trigger('click');
    expect(said()).toEqual([[phrases.weekDone]]);
  });

  it('đủ ngày mà rương tuần chưa lưu: không hiện quá mục tiêu', async () => {
    await start('choi', days('2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19'));
    settings.ageGroup = 'mam';
    const w = mount(WeekStrip);
    expect(w.get('[data-testid="week-goal"]').text()).toBe('🎁 3/3');
    expect(w.get('[data-testid="week-strip"]').attributes('aria-label')).toBe('Tuần này đã xong 3 trên 3 ngày');
  });

  it('Mầm: hộp quà nhỏ với chấm theo mục tiêu, không chữ; chạm thì Tomo đọc', async () => {
    await start('mam', days('2026-11-17'));
    const w = mount(WeekStrip, { props: { little: true } });
    const box = w.get('[data-testid="week-strip"]');
    expect(box.classes()).toContain('week-little');
    expect(box.attributes('aria-label')).toBe('Tuần này đã xong 1 trên 3 ngày');
    expect(w.findAll('.dot')).toHaveLength(3);
    expect(w.findAll('.dot.got')).toHaveLength(1);
    expect(w.find('.day').exists()).toBe(false);
    await box.trigger('click');
    expect(said()).toEqual([[phrases.weekProgress, '1', phrases.weekProgressDays, '2', phrases.weekProgressLeft]]);
  });

  it('Mầm đã mở rương tuần: mọi chấm tô, hộp quà đổi màu', async () => {
    await start('mam', { 'week:2026-11-16': claim });
    const w = mount(WeekStrip, { props: { little: true } });
    expect(w.get('[data-testid="week-strip"]').classes()).toContain('claimed');
    expect(w.findAll('.dot.got')).toHaveLength(3);
  });

  it('Hạt không có tuần (LL-Q15): không hiện gì', async () => {
    await start('hat', days('2026-11-16', '2026-11-17', '2026-11-18'));
    expect(mount(WeekStrip).find('[data-testid="week-strip"]').exists()).toBe(false);
    expect(
      mount(WeekStrip, { props: { little: true } })
        .find('[data-testid="week-strip"]')
        .exists(),
    ).toBe(false);
  });
});
