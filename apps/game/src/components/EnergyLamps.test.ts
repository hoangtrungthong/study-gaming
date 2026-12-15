import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { phrases, type AgeGroup, type EnergyState } from '@study/content';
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

const { createProfile, disposeProgress, flushProgress, initProgress, updateActiveDoc } =
  await import('../progress/store');
const energy = await import('../progress/energy');
const { default: EnergyLamps } = await import('./EnergyLamps.vue');

const T0 = new Date(2026, 11, 15, 9, 0);
const later = (min: number) => new Date(T0.getTime() + min * 60_000);
const said = () => audio.mock!.said.at(-1)!.map((s) => s.text);

async function start(age: AgeGroup = 'cay', withProfile = true) {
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
  settings.ageGroup = age;
  if (withProfile) await createProfile({ ageGroup: age, avatar: 'cat' });
}

/** Đặt đèn: `lamps` đèn lúc `at` (mặc định bây giờ). */
const lamps = (n: number, at = T0) =>
  updateActiveDoc((doc) => ({
    ...doc,
    energy: { lamps: n, at: at.toISOString(), updatedAt: at.toISOString(), updatedBy: 'd' } satisfies EnergyState,
  }));

beforeEach(() => {
  setClock(() => T0);
  audio.mock!.said.length = 0;
});

afterEach(async () => {
  vi.useRealTimers();
  delete settings.energyOn;
  settings.ageGroup = 'choi';
  energy.playingLamps.value = false;
  await flushProgress();
  disposeProgress();
  setClock(null);
  useDatabase(null);
});

describe('Đèn Năng Lượng trên app (engagement Yêu cầu 4)', () => {
  it('chỉ Cây có đèn, bố mẹ tắt được; chưa có hồ sơ thì không', async () => {
    await start('cay', false);
    expect(energy.energyOn.value).toBe(false);
    await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    expect(energy.energyOn.value).toBe(true);
    settings.energyOn = false;
    expect(energy.energyOn.value).toBe(false);
    delete settings.energyOn;
    settings.ageGroup = 'choi';
    expect(energy.energyOn.value).toBe(false);
  });

  it('hết đèn chỉ chặn màn chưa xong của vùng; màn đã xong, lượt ôn, khi còn đèn hoặc đèn tắt thì không', async () => {
    await start();
    expect(energy.energyBlocks('en-r1-l1')).toBe(false);
    await lamps(0);
    expect(energy.energyBlocks('en-r1-l1')).toBe(true);
    expect(energy.energyBlocks('review-2026-12-15-0-1')).toBe(false);
    await updateActiveDoc((doc) => ({
      ...doc,
      levels: { 'en-r1-l1': { bestStars: 2, firstDoneAt: T0.toISOString() } },
    }));
    expect(energy.energyBlocks('en-r1-l1')).toBe(false);
    expect(energy.energyBlocks('en-r1-l2')).toBe(true);
    settings.energyOn = false;
    expect(energy.energyBlocks('en-r1-l2')).toBe(false);
    delete settings.energyOn;
    setClock(() => later(30));
    expect(energy.energyBlocks('en-r1-l2')).toBe(false);
  });

  it('hết đèn: màn đã vượt cũng bị chặn (như màn trùm chưa thắng: mọi màn chưa "done"); lời nhắc theo công tắc', async () => {
    await start();
    await lamps(0);
    await updateActiveDoc((doc) => ({ ...doc, skips: { 'en-r2': { at: T0.toISOString(), score: 11 } } }));
    expect(energy.energyBlocks('en-r2-l1')).toBe(true);
    expect(energy.lampsEmpty.value).toBe(true);
    settings.energyOn = false;
    expect(energy.lampsEmpty.value).toBe(false);
  });

  it('lời Tomo khi chạm đèn: đầy, còn vài đèn, hết đèn', async () => {
    await start();
    expect(energy.lampsSpeech().map((s) => s.text)).toEqual([phrases.energyFull, phrases.energyExplain]);
    await lamps(3, later(-10));
    expect(energy.lampsSpeech().map((s) => s.text)).toEqual([
      phrases.energyHave,
      '3',
      phrases.energyUnit,
      phrases.energyNext,
      '20',
      phrases.energyMinutes,
      phrases.energyExplain,
    ]);
    await lamps(0);
    expect(energy.lampsSpeech().map((s) => s.text)).toEqual([
      phrases.energyEmpty,
      phrases.energyNext,
      '30',
      phrases.energyMinutes,
    ]);
  });

  it('lời báo trên bảng kết quả: mất đèn (hết thì nhắc ôn), nạp đầy sau phần 1 lượt ôn, không đổi thì không báo', () => {
    expect(energy.energyChange('en-r1-l1', 5, 5)).toBeNull();
    expect(energy.energyChange('review-2026-12-15-0-2', 2, 3)).toBeNull();
    const refilled = energy.energyChange('review-2026-12-15-0-1', 1, 5)!;
    expect(refilled).toEqual({ kind: 'refilled' });
    expect(energy.energyNoteText(refilled)).toBe(phrases.energyRefilled);
    expect(energy.energyNoteSpeech(refilled).map((s) => s.text)).toEqual([phrases.energyRefilled]);
    const lost = energy.energyChange('en-r1-l1', 5, 3)!;
    expect(lost).toEqual({ kind: 'lost', lost: 2, left: 3 });
    expect(energy.energyNoteText(lost)).toBe('Bạn mất 2 Đèn Năng Lượng. Bạn còn 3 Đèn Năng Lượng.');
    expect(energy.energyNoteSpeech(lost).map((s) => s.text)).toEqual([
      phrases.energyLost,
      '2',
      phrases.energyUnit,
      phrases.energyHave,
      '3',
      phrases.energyUnit,
    ]);
    const empty = energy.energyChange('en-r1-l1', 1, 0)!;
    // Hết đèn: không đọc "còn không đèn", báo luôn lời nhắc
    expect(energy.energyNoteText(empty)).toBe(`Bạn mất 1 Đèn Năng Lượng. ${phrases.energyEmpty}`);
    expect(energy.energyNoteSpeech(empty).map((s) => s.text)).toEqual([
      phrases.energyLost,
      '1',
      phrases.energyUnit,
      phrases.energyEmpty,
    ]);
  });

  it('nút đèn: số đèn, nhãn đọc màn hình, hết đèn có kiểu riêng, tự sáng lại theo giờ, chạm thì Tomo đọc', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    await start();
    await lamps(0);
    const w = mount(EnergyLamps, { props: { compact: true } });
    const btn = w.get('[data-testid="energy-lamps"]');
    expect(btn.get('.count').text()).toBe('0');
    expect(btn.get('.of').text()).toBe('/5');
    expect(btn.attributes('aria-label')).toBe('Đèn Năng Lượng còn 0 trên 5');
    expect(btn.classes()).toEqual(expect.arrayContaining(['empty', 'compact']));
    await btn.trigger('click');
    expect(said()[0]).toBe(phrases.energyEmpty);
    setClock(() => later(31));
    vi.advanceTimersByTime(20_000);
    await nextTick();
    expect(btn.attributes('data-lamps')).toBe('1');
    expect(btn.classes()).not.toContain('empty');
    w.unmount();
  });
});
