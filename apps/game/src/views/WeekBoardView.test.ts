import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { emptyCounters, emptyProgress, phrases } from '@study/content';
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

const {
  createProfile,
  disposeProgress,
  flushProgress,
  initProgress,
  progress,
  receiveSyncedDocs,
  selectProfile,
  updateActiveDoc,
} = await import('../progress/store');
const { default: WeekBoardView } = await import('./WeekBoardView.vue');

const vi_ = (text: string) => ({ lang: 'vi', text });
const texts = () => audio.mock!.said.at(-1)!.map((s) => s.text);

/**
 * Hai hồ sơ: An (30 điểm tuần này, 12 tuần trước) và Bin (không biệt danh, 60 điểm tuần này). Hồ sơ đang chơi là
 * `active`. 2026-12-16 là thứ Tư: tuần này từ 2026-12-14.
 */
async function start(active: 'an' | 'bin' = 'an'): Promise<{ an: string; bin: string }> {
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
  const an = await createProfile({ ageGroup: 'choi', avatar: 'fox', nickname: 'An' });
  await selectProfile(an);
  await updateActiveDoc((doc) => ({
    ...doc,
    byDevice: { a: { ...emptyCounters(), xp: { '2026-12-14': 30, '2026-12-08': 12 } } },
  }));
  const bin = await createProfile({ ageGroup: 'choi', avatar: 'cat', nickname: '' });
  await selectProfile(bin);
  await updateActiveDoc((doc) => ({ ...doc, byDevice: { a: { ...emptyCounters(), xp: { '2026-12-16': 60 } } } }));
  const ids = { an, bin };
  await selectProfile(ids[active]);
  return ids;
}

beforeEach(() => {
  setClock(() => new Date(2026, 11, 16, 9, 0));
  Object.assign(settings, defaultSettings());
  audio.mock!.said.length = 0;
  audio.mock!.speaker.stop.mockClear();
});

afterEach(async () => {
  vi.useRealTimers();
  await flushProgress();
  disposeProgress();
  setClock(null);
  useDatabase(null);
});

describe('WeekBoardView (engagement Yêu cầu 5)', () => {
  it('Chồi: mỗi hồ sơ một dòng theo thứ tự trên máy, có số; chỉ mình có "Tuần trước"; Tomo đọc tiêu đề và điểm của mình', async () => {
    const ids = await start('an');
    // Đổi hồ sơ nạp cài đặt của hồ sơ: đặt nhóm tuổi sau
    settings.ageGroup = 'choi';
    const w = mount(WeekBoardView);
    expect(w.get('h1').text()).toBe(phrases.weekBoardName);
    const rows = w.findAll('[data-testid^="week-row-"]');
    expect(rows.map((r) => r.attributes('data-testid'))).toEqual([`week-row-${ids.an}`, `week-row-${ids.bin}`]);
    const [an, bin] = rows;
    expect(an!.text()).toContain('An');
    expect(an!.get('[data-testid="week-points"]').text()).toContain('30');
    expect(an!.get('[data-testid="week-last"]').text()).toBe('Tuần trước: 12');
    expect(an!.classes()).toContain('mine');
    expect(an!.attributes('data-share')).toBe('0.50');
    expect(an!.attributes('aria-label')).toBe('An: 30 Hạt Sáng tuần này, tuần trước 12');
    // Không biệt danh: tên của hình
    expect(bin!.find('[data-testid="week-last"]').exists()).toBe(false);
    expect(bin!.attributes('data-share')).toBe('1.00');
    expect(bin!.attributes('aria-label')).toMatch(/: 60 Hạt Sáng tuần này$/);
    expect(texts()).toEqual([
      phrases.weekBoardTitle,
      phrases.weekBoardMine,
      '30',
      phrases.goalUnit,
      phrases.weekBoardLast,
      '12',
      phrases.goalUnit,
    ]);

    await bin!.trigger('click');
    expect(texts()).toEqual([phrases.weekBoardOther, '60', phrases.goalUnit]);
    await an!.trigger('click');
    expect(texts()).toEqual([
      phrases.weekBoardMine,
      '30',
      phrases.goalUnit,
      phrases.weekBoardLast,
      '12',
      phrases.goalUnit,
    ]);

    // Nút quay lại: nhóm lớn về ngay
    await w.get('[data-testid="week-board-back"]').trigger('click');
    expect(w.emitted('back')).toHaveLength(1);
    w.unmount();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
  });

  it('Hạt: chỉ thanh, không số, không "Tuần trước"; chạm dòng thì nghe lời động viên; quay lại đọc tên nút rồi mới về', async () => {
    const ids = await start('bin');
    // Đổi hồ sơ nạp cài đặt của hồ sơ: đặt nhóm tuổi sau
    settings.ageGroup = 'hat';
    const w = mount(WeekBoardView);
    expect(w.find('[data-testid="week-points"]').exists()).toBe(false);
    expect(w.find('[data-testid="week-last"]').exists()).toBe(false);
    expect(w.get(`[data-testid="week-row-${ids.an}"]`).attributes('aria-label')).toBe('An');
    expect(w.get(`[data-testid="week-row-${ids.bin}"]`).classes()).toContain('mine');
    expect(w.get(`[data-testid="week-row-${ids.bin}"] .bar`).attributes('style')).toContain('width: 100%');
    expect(audio.mock!.said.at(-1)).toEqual([vi_(phrases.weekBoardTitle), vi_(phrases.weekBoardCheer)]);
    await w.get(`[data-testid="week-row-${ids.an}"]`).trigger('click');
    expect(audio.mock!.said.at(-1)).toEqual([vi_(phrases.weekBoardCheer)]);

    const back = w.get('[data-testid="week-board-back"]');
    // Bấm lại trong lúc đọc: bỏ qua
    void back.trigger('click');
    await back.trigger('click');
    await flushPromises();
    expect(audio.mock!.said.at(-1)).toEqual([vi_(phrases.buttonBack)]);
    expect(w.emitted('back')).toHaveLength(1);
  });

  it('Mầm: giọng không đọc xong thì sau 1,5 giây vẫn về; rời màn trong lúc chờ thì không phát back', async () => {
    await start('an');
    // Đổi hồ sơ nạp cài đặt của hồ sơ: đặt nhóm tuổi sau
    settings.ageGroup = 'mam';
    vi.useFakeTimers();
    const say = audio.mock!.speaker.say;
    // Giọng treo: lời đọc tên nút không bao giờ xong, chỉ hết giờ chờ mới đi tiếp
    say.mockImplementationOnce(() => new Promise(() => {}));
    const stays = mount(WeekBoardView);
    say.mockImplementationOnce(() => new Promise(() => {}));
    await stays.get('[data-testid="week-board-back"]').trigger('click');
    await vi.advanceTimersByTimeAsync(1500);
    expect(stays.emitted('back')).toHaveLength(1);
    stays.unmount();

    const gone = mount(WeekBoardView);
    say.mockImplementationOnce(() => new Promise(() => {}));
    await gone.get('[data-testid="week-board-back"]').trigger('click');
    // Rời màn mà lượt đọc không bị cắt (stop không đổi lượt): lời đọc vẫn "xong" sau 1,5 giây, nhưng màn đã gỡ thì không về
    audio.mock!.speaker.stop.mockImplementationOnce(() => {});
    gone.unmount();
    await vi.advanceTimersByTimeAsync(1500);
    expect(gone.emitted('back')).toBeUndefined();
  });

  it('màn mở qua 0 giờ sang thứ Hai: bảng tự sang tuần mới; chạm dòng đọc số của tuần mới', async () => {
    const ids = await start('an');
    settings.ageGroup = 'choi';
    // Chủ nhật 23:59 của tuần từ 2026-12-14
    setClock(() => new Date(2026, 11, 20, 23, 59));
    vi.useFakeTimers();
    const w = mount(WeekBoardView);
    const an = () => w.get(`[data-testid="week-row-${ids.an}"]`);
    expect(an().get('[data-testid="week-points"]').text()).toContain('30');
    expect(an().get('[data-testid="week-last"]').text()).toBe('Tuần trước: 12');

    setClock(() => new Date(2026, 11, 21, 0, 1));
    // Chạm trước khi tới lượt xem lại ngày: vẫn đọc số của tuần mới
    await an().trigger('click');
    expect(texts()).toEqual([
      phrases.weekBoardMine,
      '0',
      phrases.goalUnit,
      phrases.weekBoardLast,
      '30',
      phrases.goalUnit,
    ]);
    await w.get(`[data-testid="week-row-${ids.bin}"]`).trigger('click');
    expect(texts()).toEqual([phrases.weekBoardOther, '0', phrases.goalUnit]);
    expect(an().get('[data-testid="week-points"]').text()).toContain('0');
    expect(an().get('[data-testid="week-last"]').text()).toBe('Tuần trước: 30');
    w.unmount();

    // Không chạm gì: sau một lượt xem lại ngày (30 giây) bảng cũng sang tuần mới
    setClock(() => new Date(2026, 11, 20, 23, 59, 50));
    const idle = mount(WeekBoardView);
    expect(idle.get(`[data-testid="week-row-${ids.bin}"]`).attributes('data-share')).toBe('1.00');
    setClock(() => new Date(2026, 11, 21, 0, 0, 20));
    await vi.advanceTimersByTimeAsync(30_000);
    expect(idle.get(`[data-testid="week-row-${ids.bin}"]`).attributes('data-share')).toBe('0.00');
    expect(idle.get(`[data-testid="week-row-${ids.an}"] [data-testid="week-last"]`).text()).toBe('Tuần trước: 30');
  });

  it('nhiều dòng mà không có hồ sơ đang chơi, hoặc gói của hồ sơ đang chơi không có: không dòng nào có tuần trước, chỉ đọc tiêu đề', async () => {
    const ids = await start('an');
    settings.ageGroup = 'choi';
    progress.activeProfileId = null;
    const none = mount(WeekBoardView);
    expect(none.findAll('[data-testid^="week-row-"]')).toHaveLength(2);
    expect(none.find('[data-testid="week-last"]').exists()).toBe(false);
    expect(none.find('.mine').exists()).toBe(false);
    expect(audio.mock!.said.at(-1)).toEqual([vi_(phrases.weekBoardTitle)]);
    none.unmount();

    // Hồ sơ đang chơi có trong danh sách nhưng không có gói trên máy: bỏ dòng đó, các dòng khác vẫn hiện
    progress.profiles = [
      ...progress.profiles,
      { id: 'ghost', nickname: 'Ma', avatar: 'cat', ageGroup: 'choi', readOnly: false },
    ];
    progress.activeProfileId = 'ghost';
    const missing = mount(WeekBoardView);
    expect(missing.findAll('[data-testid^="week-row-"]').map((r) => r.attributes('data-testid'))).toEqual([
      `week-row-${ids.an}`,
      `week-row-${ids.bin}`,
    ]);
    expect(missing.find('[data-testid="week-last"]').exists()).toBe(false);
    expect(audio.mock!.said.at(-1)).toEqual([vi_(phrases.weekBoardTitle)]);
  });

  it('nhận gói đồng bộ lúc màn đang mở: thêm dòng của hồ sơ mới, thanh tính lại', async () => {
    const ids = await start('an');
    settings.ageGroup = 'choi';
    const w = mount(WeekBoardView);
    expect(w.findAll('[data-testid^="week-row-"]')).toHaveLength(2);
    const doc = emptyProgress({
      profileId: 'srv-1',
      deviceId: 'other',
      now: new Date(2026, 11, 16, 8),
      ageGroup: 'cay',
      avatar: 'fox',
      settings: {},
    });
    await receiveSyncedDocs([{ ...doc, byDevice: { other: { ...emptyCounters(), xp: { '2026-12-15': 120 } } } }]);
    await flushPromises();
    const rows = w.findAll('[data-testid^="week-row-"]');
    expect(rows.map((r) => r.attributes('data-testid'))).toEqual([
      `week-row-${ids.an}`,
      `week-row-${ids.bin}`,
      'week-row-srv-1',
    ]);
    expect(rows[2]!.get('[data-testid="week-points"]').text()).toContain('120');
    expect(rows[2]!.attributes('data-share')).toBe('1.00');
    expect(rows[1]!.attributes('data-share')).toBe('0.50');
  });

  it('không biệt danh mà trùng hình: thêm số theo thứ tự dòng ("Mèo", "Mèo 2"); có biệt danh thì giữ nguyên', async () => {
    const ids = await start('an');
    settings.ageGroup = 'choi';
    const synced = (profileId: string, avatar: string) =>
      emptyProgress({
        profileId,
        deviceId: 'other',
        now: new Date(2026, 11, 16, 8),
        ageGroup: 'cay',
        avatar,
        settings: {},
      });
    // An (cáo, có biệt danh), Bin (mèo, không biệt danh) rồi hai hồ sơ đồng bộ về không có biệt danh: một mèo, một cáo
    await receiveSyncedDocs([synced('srv-cat', 'cat'), synced('srv-fox', 'fox')]);
    const w = mount(WeekBoardView);
    const name = (id: string) => w.get(`[data-testid="week-row-${id}"] .name`).text();
    const cat = avatarOf('cat').label;
    const fox = avatarOf('fox').label;
    expect([name(ids.an), name(ids.bin), name('srv-cat'), name('srv-fox')]).toEqual(['An', cat, `${cat} 2`, fox]);
    expect(w.get('[data-testid="week-row-srv-cat"]').attributes('aria-label')).toBe(`${cat} 2: 0 Hạt Sáng tuần này`);
  });

  it('chưa mở kho: không có dòng, chỉ đọc tiêu đề', () => {
    settings.ageGroup = 'choi';
    const empty = mount(WeekBoardView);
    expect(empty.findAll('[data-testid^="week-row-"]')).toHaveLength(0);
    expect(audio.mock!.said.at(-1)).toEqual([vi_(phrases.weekBoardTitle)]);
  });
});
