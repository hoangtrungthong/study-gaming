import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { addDays, phrases } from '@study/content';
import { useDatabase } from '../db';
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

const { createProfile, disposeProgress, flushProgress, initProgress, selectProfile, updateActiveDoc } =
  await import('../progress/store');
const { default: StreakBadge, resetStreakAnnounced } = await import('./StreakBadge.vue');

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

const learned = (...days: string[]) => updateActiveDoc((doc) => ({ ...doc, activeDays: days }));

type Badge = { opening: () => { text: string }[] };
const texts = (w: { vm: unknown }) => (w.vm as Badge).opening().map((s) => s.text);

beforeEach(() => {
  setClock(() => new Date(2026, 10, 19, 9, 0));
  audio.mock!.said.length = 0;
  resetStreakAnnounced();
});

afterEach(async () => {
  await flushProgress();
  disposeProgress();
  setClock(null);
  useDatabase(null);
});

describe('StreakBadge', () => {
  it('hiện chuỗi, kỷ lục, vé; chạm thì Tomo giải thích kèm các con số', async () => {
    await start();
    await learned('2026-11-10', '2026-11-11', '2026-11-12', '2026-11-17', '2026-11-18', '2026-11-19');
    const w = mount(StreakBadge);
    expect(w.get('[data-testid="streak-current"]').text()).toBe('3');
    expect(w.get('[data-testid="streak-best"]').text()).toBe('Kỷ lục 3');
    expect(w.get('[data-testid="streak-tickets"]').text()).toBe('🎟️ 1 vé');
    expect(w.get('[data-testid="streak"]').attributes('aria-label')).toBe('Chuỗi 3 ngày, kỷ lục 3 ngày, 1 vé nghỉ');
    await w.get('[data-testid="streak"]').trigger('click');
    expect(audio.mock!.said[0]!.map((s) => s.text)).toEqual([
      phrases.streakNow,
      '3',
      phrases.streakDays,
      phrases.streakBest,
      '3',
      phrases.streakDays,
      phrases.streakTickets,
      '1',
      phrases.streakExplain,
    ]);
    // Chuỗi đang chạy, không có vé vừa dùng: không báo gì
    expect(texts(w)).toEqual([]);
  });

  it('chuỗi trên 100 ngày đọc bằng các đoạn số tạo sẵn (trăm + "linh" + lẻ)', async () => {
    await start();
    await learned(...Array.from({ length: 205 }, (_, i) => addDays('2026-11-19', -i)));
    const w = mount(StreakBadge);
    await w.get('[data-testid="streak"]').trigger('click');
    expect(audio.mock!.said[0]!.map((s) => s.text).slice(0, 5)).toEqual([
      phrases.streakNow,
      '200',
      phrases.numberZeroTens,
      '5',
      phrases.streakDays,
    ]);
  });

  it('vé vừa bù ngày hôm qua: báo "Vé nghỉ đã giữ chuỗi" một lần mỗi lần mở app', async () => {
    await start();
    await learned('2026-11-16', '2026-11-17');
    const w = mount(StreakBadge);
    expect(w.get('[data-testid="streak-current"]').text()).toBe('2');
    expect(texts(w)).toEqual([phrases.streakTicketSaved]);
    await w.vm.$nextTick();
    expect(w.get('[data-testid="streak-notice"]').text()).toBe(phrases.streakTicketSaved);
    expect(texts(mount(StreakBadge))).toEqual([]);
    resetStreakAnnounced();
    expect(texts(mount(StreakBadge))).toEqual([phrases.streakTicketSaved]);
  });

  it('chuỗi về 0: Tomo động viên; hồ sơ chưa học ngày nào thì không nói gì; mỗi hồ sơ báo riêng', async () => {
    await start();
    await learned('2026-11-01');
    expect(texts(mount(StreakBadge))).toEqual([phrases.streakReset]);
    const other = await createProfile({ ageGroup: 'mam', avatar: 'dog' });
    await selectProfile(other);
    expect(texts(mount(StreakBadge))).toEqual([]);
  });

  it('chưa có hồ sơ: chuỗi 0, không báo', async () => {
    await start(false);
    const w = mount(StreakBadge);
    expect(w.get('[data-testid="streak-current"]').text()).toBe('0');
    expect(texts(w)).toEqual([]);
  });
});
