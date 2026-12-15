import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { emptyCounters, phrases, type AgeGroup } from '@study/content';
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

const { createProfile, disposeProgress, flushProgress, initProgress, selectProfile, updateActiveDoc } =
  await import('../progress/store');
const { default: GoalRing, resetGoalCheered } = await import('./GoalRing.vue');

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

/** Điểm theo ngày của hai máy (dayXp cộng các máy). Hôm nay là thứ Năm 2026-11-19, tuần bắt đầu 2026-11-16. */
const earned = (a: Record<string, number>, b: Record<string, number> = {}) =>
  updateActiveDoc((doc) => ({
    ...doc,
    byDevice: { a: { ...emptyCounters(), xp: a }, b: { ...emptyCounters(), xp: b } },
  }));

type Ring = { opening: () => { text: string }[] };
const texts = (w: { vm: unknown }) => (w.vm as Ring).opening().map((s) => s.text);
const ring = (w: ReturnType<typeof mount>) => w.get('[data-testid="goal-ring"]');
const said = () => audio.mock!.said.at(-1)!.map((s) => s.text);

function age(group: AgeGroup) {
  settings.ageGroup = group;
}

beforeEach(() => {
  setClock(() => new Date(2026, 10, 19, 9, 0));
  audio.mock!.said.length = 0;
  resetGoalCheered();
  age('choi');
});

afterEach(async () => {
  delete settings.dailyGoal;
  settings.ageGroup = 'choi';
  await flushProgress();
  disposeProgress();
  setClock(null);
  useDatabase(null);
});

describe('GoalRing', () => {
  it('Chồi / Cây: số hôm nay (cộng các máy), mục tiêu, tổng tuần từ thứ Hai; chạm thì Tomo đọc đủ', async () => {
    await start();
    await earned({ '2026-11-19': 12, '2026-11-16': 30, '2026-11-15': 99 }, { '2026-11-19': 8 });
    const w = mount(GoalRing);
    expect(w.get('[data-testid="goal-today"]').text()).toBe('20');
    expect(w.get('[data-testid="goal-target"]').text()).toBe('/ 40');
    expect(w.get('[data-testid="goal-week"]').text()).toBe('Tuần: 50');
    expect(ring(w).attributes('data-fill')).toBe('0.50');
    expect(ring(w).attributes('aria-label')).toBe('Hạt Sáng hôm nay 20 trên 40, cả tuần 50');
    await ring(w).trigger('click');
    expect(said()).toEqual([
      phrases.goalRingLabel,
      '20',
      phrases.goalTarget,
      '40',
      phrases.goalWeek,
      '50',
      phrases.goalUnit,
      phrases.goalKeepGoing,
    ]);
    // Chưa đạt: không chúc
    expect(texts(w)).toEqual([]);
  });

  it('mục tiêu theo cài đặt; quá mục tiêu thì vòng đầy, không tràn', async () => {
    await start();
    settings.dailyGoal = 20;
    await earned({ '2026-11-19': 35 });
    const w = mount(GoalRing);
    expect(w.get('[data-testid="goal-target"]').text()).toBe('/ 20');
    expect(ring(w).attributes('data-fill')).toBe('1.00');
    expect(ring(w).classes()).toContain('done');
    await ring(w).trigger('click');
    expect(said().at(-1)).toBe(phrases.goalReached);
  });

  it('Mầm: vòng + số hôm nay, không có tổng tuần', async () => {
    await start();
    age('mam');
    await earned({ '2026-11-19': 10, '2026-11-17': 40 });
    const w = mount(GoalRing);
    expect(w.get('[data-testid="goal-today"]').text()).toBe('10');
    expect(w.find('[data-testid="goal-week"]').exists()).toBe(false);
    expect(ring(w).attributes('aria-label')).toBe('Hạt Sáng hôm nay 10 trên 40');
    await ring(w).trigger('click');
    expect(said()).toEqual([phrases.goalRingLabel, '10', phrases.goalTarget, '40', phrases.goalKeepGoing]);
  });

  it('Hạt: chỉ có vòng, không số; chạm nghe lời động viên hoặc lời chúc', async () => {
    await start();
    age('hat');
    await earned({ '2026-11-19': 10 });
    const w = mount(GoalRing);
    expect(w.find('[data-testid="goal-today"]').exists()).toBe(false);
    expect(ring(w).attributes('aria-label')).toBe('Vòng Hạt Sáng hôm nay');
    await ring(w).trigger('click');
    expect(said()).toEqual([phrases.goalKeepGoing]);
    await earned({ '2026-11-19': 40 });
    await w.vm.$nextTick();
    expect(ring(w).attributes('aria-label')).toBe('Vòng Hạt Sáng đã đầy');
    await ring(w).trigger('click');
    expect(said()).toEqual([phrases.goalReached]);
  });

  it('chỉ chúc khi chuyển từ chưa đạt sang đạt; mở lại app khi đã đạt thì không chúc lại; mỗi hồ sơ riêng', async () => {
    await start();
    await earned({ '2026-11-19': 30 });
    expect(texts(mount(GoalRing))).toEqual([]);
    await earned({ '2026-11-19': 40 });
    expect(texts(mount(GoalRing))).toEqual([phrases.goalReached]);
    expect(texts(mount(GoalRing))).toEqual([]);
    // Như mở lại app: lần hiện đầu đã đạt rồi thì chỉ ghi nhớ
    resetGoalCheered();
    expect(texts(mount(GoalRing))).toEqual([]);
    expect(texts(mount(GoalRing))).toEqual([]);
    const other = await createProfile({ ageGroup: 'choi', avatar: 'dog' });
    await selectProfile(other);
    expect(texts(mount(GoalRing))).toEqual([]);
    await earned({ '2026-11-19': 45 });
    expect(texts(mount(GoalRing))).toEqual([phrases.goalReached]);
  });

  it('chưa có hồ sơ: vòng rỗng, không chúc', async () => {
    await start(false);
    const w = mount(GoalRing);
    expect(w.get('[data-testid="goal-today"]').text()).toBe('0');
    expect(w.get('[data-testid="goal-week"]').text()).toBe('Tuần: 0');
    expect(texts(w)).toEqual([]);
  });
});
