import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { phrases, type AgeGroup } from '@study/content';
import { useDatabase, type Db } from '../db';
import { memoryDb, memoryStorage } from '../test/progress';
import { PLAY_LIMIT_CHOICES, type Settings } from '../settings';
import { setClock } from './clock';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const {
  activeDoc,
  createProfile,
  disposeProgress,
  flushProgress,
  initProgress,
  playExtraToday,
  progress,
  updateActiveDoc,
} = await import('./store');
const {
  EXTRA_MINUTES,
  PLAY_LIMIT_MINUTES,
  addPlayMinute,
  disposePlayTime,
  extraMinutes,
  grantExtraTime,
  limitMinutes,
  minutesOn,
  onPlayLimit,
  playLimit,
  playLocked,
  playMinutesToday,
  playPaused,
  startPlayTime,
  stopPlayTime,
} = await import('./playTime');

const DAY = '2026-11-19';
let clock = new Date(2026, 10, 19, 9, 0);
let visibility: DocumentVisibilityState = 'visible';

async function start(ageGroup: AgeGroup | null, db?: Db) {
  let n = 0;
  await initProgress({
    db: db ?? (await memoryDb()),
    flush: async () => {},
    onSaveError: () => () => {},
    storage: memoryStorage(),
    channel: null,
    openSavedFile: async () => null,
    persist: async () => {},
    newId: () => `id-${++n}`,
  });
  if (ageGroup) await createProfile({ ageGroup, avatar: 'cat' });
}

/** Đặt sẵn số phút đã chơi trong ngày (mặc định hôm nay) của máy này. */
async function playedAlready(minutes: number, day = DAY) {
  await updateActiveDoc((doc) => {
    let next = doc;
    for (let i = 0; i < minutes; i++) next = addPlayMinute(next, progress.deviceId, day);
    return next;
  });
}

/** Phụ huynh đặt giờ chơi trong cài đặt của gói (đồng bộ mọi máy, design §8.3). */
async function setLimits(limits: Pick<Settings, 'playLimit' | 'playExtra'>) {
  await updateActiveDoc((doc) => ({ ...doc, settings: { ...doc.settings, ...limits } }));
}

function setVisibility(value: DocumentVisibilityState) {
  visibility = value;
  document.dispatchEvent(new Event('visibilitychange'));
}

const minutes = (n: number) => vi.advanceTimersByTime(n * 60_000);
const said = () => audio.mock!.said.map((s) => s[0]!.text);

beforeEach(() => {
  vi.useFakeTimers();
  clock = new Date(2026, 10, 19, 9, 0);
  setClock(() => clock);
  visibility = 'visible';
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
  audio.mock!.said.length = 0;
});

afterEach(async () => {
  disposePlayTime();
  vi.useRealTimers();
  await flushProgress();
  disposeProgress();
  setClock(null);
  useDatabase(null);
  vi.restoreAllMocks();
});

describe('playLimit', () => {
  it('Mầm: tới 20 phút (+ phút mở thêm) thì cần cổng; Chồi: 30 phút thì nhắc; Cây không giới hạn', () => {
    expect(playLimit('mam', 19)).toBe('none');
    expect(playLimit('mam', 20)).toBe('gate');
    expect(playLimit('mam', 39, EXTRA_MINUTES.mam)).toBe('none');
    expect(playLimit('mam', 40, EXTRA_MINUTES.mam)).toBe('gate');
    expect(playLimit('choi', 29)).toBe('none');
    expect(playLimit('choi', 30)).toBe('remind');
    expect(playLimit('cay', 600)).toBe('none');
  });

  it('Hạt: tới 15 phút thì cần cổng như Mầm (alphabet AB-Q10)', () => {
    expect(PLAY_LIMIT_MINUTES.hat).toBe(15);
    expect(playLimit('hat', 14)).toBe('none');
    expect(playLimit('hat', 15)).toBe('gate');
    expect(EXTRA_MINUTES.hat).toBe(15);
    expect(playLimit('hat', 29, EXTRA_MINUTES.hat)).toBe('none');
    expect(playLimit('hat', 30, EXTRA_MINUTES.hat)).toBe('gate');
  });

  it('phút trong ngày cộng mọi máy; thêm phút chỉ tăng phần của máy này', () => {
    const counters = { plays: {}, items: {}, hintsUsed: 0, adHints: 0 };
    const doc = { byDevice: { a: { ...counters, minutes: { [DAY]: 3 } }, b: { ...counters, minutes: {} } } };
    const added = addPlayMinute(doc as never, 'b', DAY);
    expect(minutesOn(added, DAY)).toBe(4);
    expect(added.byDevice.a).toBe(doc.byDevice.a);
    expect(minutesOn(addPlayMinute(added, 'c', DAY), DAY)).toBe(5);
  });
});

describe('giới hạn của hồ sơ (phase-2 P2-Q31)', () => {
  const GROUPS: readonly AgeGroup[] = ['hat', 'mam', 'choi', 'cay'];

  it('bảng nhóm × giá trị: trẻ nhỏ tới giới hạn thì cổng, nhóm lớn thì nhắc; null thì không bao giờ', () => {
    for (const group of GROUPS) {
      const reached = group === 'hat' || group === 'mam' ? 'gate' : 'remind';
      for (const limit of PLAY_LIMIT_CHOICES[group]) {
        expect(playLimit(group, limit - 1, 0, limit), `${group} ${limit}`).toBe('none');
        expect(playLimit(group, limit, 0, limit), `${group} ${limit}`).toBe(reached);
        expect(playLimit(group, limit + 9, 10, limit), `${group} ${limit} + 10`).toBe('none');
      }
      expect(playLimit(group, 24 * 60, 0, null)).toBe('none');
    }
  });

  it('chưa đặt thì như cũ (mặc định theo nhóm); đặt thì theo phụ huynh', () => {
    expect(GROUPS.map((ageGroup) => limitMinutes({ ageGroup }))).toEqual([15, 20, 30, null]);
    expect(GROUPS.map((ageGroup) => extraMinutes({ ageGroup }))).toEqual([15, 20, 20, 20]);
    expect(limitMinutes({ ageGroup: 'mam', playLimit: 45 })).toBe(45);
    expect(limitMinutes({ ageGroup: 'choi', playLimit: null })).toBeNull();
    expect(limitMinutes({ ageGroup: 'cay', playLimit: 60 })).toBe(60);
    expect(extraMinutes({ ageGroup: 'hat', playExtra: 10 })).toBe(10);
  });

  it('Mầm đặt 10 phút, mở thêm 10: cổng ở phút 10, qua cổng chơi thêm đúng 10 phút', async () => {
    await start('mam');
    await setLimits({ playLimit: 10, playExtra: 10 });
    await playedAlready(9);
    expect(startPlayTime()).toBe('none');
    minutes(1);
    expect(playLocked()).toBe(true);
    grantExtraTime();
    expect(playExtraToday(DAY)).toBe(10);
    minutes(9);
    expect(playLocked()).toBe(false);
    minutes(1);
    expect(playLocked()).toBe(true);
  });

  it('Hạt không giới hạn: chơi quá mặc định vẫn không cổng', async () => {
    await start('hat');
    await setLimits({ playLimit: null });
    await playedAlready(120);
    expect(startPlayTime()).toBe('none');
    expect(playLocked()).toBe(false);
  });

  it('Cây bật nhắc 45 phút: tới 45 thì Tomo nhắc, không cổng; Chồi tắt nhắc thì không nhắc', async () => {
    await start('cay');
    await setLimits({ playLimit: 45 });
    await playedAlready(44);
    const listener = vi.fn();
    onPlayLimit(listener);
    startPlayTime();
    minutes(1);
    expect(listener).toHaveBeenCalledExactlyOnceWith('remind');
    expect(said()).toEqual([phrases.playRemind]);
    expect(playLocked()).toBe(false);
    stopPlayTime();

    await createProfile({ ageGroup: 'choi', avatar: 'fox' });
    await setLimits({ playLimit: null });
    await playedAlready(90);
    expect(startPlayTime()).toBe('none');
  });

  it('giá trị không hợp nhóm (vừa đổi nhóm tuổi) thì về mặc định của nhóm', async () => {
    await start('mam');
    // 90 chỉ hợp Cây: Mầm dùng lại mặc định 20 phút
    await setLimits({ playLimit: 90 });
    await playedAlready(20);
    expect(startPlayTime()).toBe('gate');
  });
});

describe('đếm phút chơi', () => {
  it('chỉ đếm khi đang ở màn chơi và trang đang hiện; ghi vào phút của máy theo ngày', async () => {
    await start('cay');
    expect(startPlayTime()).toBe('none');
    minutes(2);
    expect(playMinutesToday()).toBe(2);
    expect(activeDoc.value!.byDevice[progress.deviceId]!.minutes).toEqual({ [DAY]: 2 });

    setVisibility('hidden');
    minutes(5);
    expect(playMinutesToday()).toBe(2);
    setVisibility('visible');
    vi.advanceTimersByTime(30_000);
    stopPlayTime();
    minutes(5);
    expect(playMinutesToday()).toBe(2);
    // Giây lẻ giữ lại: vào màn khác thêm 30 giây là đủ phút thứ 3
    startPlayTime();
    startPlayTime();
    vi.advanceTimersByTime(30_000);
    expect(playMinutesToday()).toBe(3);

    // Sang ngày mới thì đếm ngày mới
    clock = new Date(2026, 10, 20, 9, 0);
    minutes(1);
    expect(playMinutesToday()).toBe(1);
    expect(said()).toEqual([]);
  });

  it('trang đang ẩn khi vào màn thì chưa đếm, hiện lại mới đếm', async () => {
    await start('cay');
    visibility = 'hidden';
    startPlayTime();
    minutes(3);
    expect(playMinutesToday()).toBe(0);
    setVisibility('visible');
    minutes(1);
    expect(playMinutesToday()).toBe(1);
  });

  it('chưa có hồ sơ thì không đếm, không báo', async () => {
    await start(null);
    const listener = vi.fn();
    onPlayLimit(listener);
    expect(startPlayTime()).toBe('none');
    minutes(40);
    grantExtraTime();
    expect(playMinutesToday()).toBe(0);
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('nhắc nghỉ', () => {
  it('Chồi: đủ 30 phút Tomo nhắc một lần, chơi tiếp vẫn đếm', async () => {
    await start('choi');
    await playedAlready(29);
    const listener = vi.fn();
    const off = onPlayLimit(listener);
    startPlayTime();
    minutes(1);
    expect(listener).toHaveBeenCalledExactlyOnceWith('remind');
    expect(said()).toEqual([phrases.playRemind]);
    minutes(5);
    stopPlayTime();
    expect(startPlayTime()).toBe('remind');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(playMinutesToday()).toBe(35);
    off();
  });

  it('Mầm: đủ 20 phút thì báo App (App đọc lời nghỉ), dừng đếm tới khi qua cổng phụ huynh (+20 phút)', async () => {
    await start('mam');
    await playedAlready(19);
    const listener = vi.fn();
    onPlayLimit(listener);
    startPlayTime();
    expect(playLocked()).toBe(false);
    minutes(1);
    expect(listener).toHaveBeenCalledExactlyOnceWith('gate');
    // Lời nghỉ do App đọc cùng lớp nghỉ, ở đây không đọc để không có hai lần đọc chồng nhau.
    expect(said()).toEqual([]);
    expect(playLocked()).toBe(true);
    expect(playPaused.value).toBe(true);
    minutes(10);
    expect(playMinutesToday()).toBe(20);
    // Ẩn / hiện trang khi đang chờ cổng cũng không đếm
    setVisibility('hidden');
    setVisibility('visible');
    minutes(1);
    expect(playMinutesToday()).toBe(20);

    grantExtraTime();
    expect(playLocked()).toBe(false);
    expect(playPaused.value).toBe(false);
    minutes(19);
    expect(playMinutesToday()).toBe(39);
    expect(listener).toHaveBeenCalledTimes(1);
    minutes(1);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('Hạt: hết 15 phút thì cổng; qua cổng chơi thêm 15 phút', async () => {
    await start('hat');
    await playedAlready(15);
    expect(startPlayTime()).toBe('gate');
    grantExtraTime();
    expect(playLocked()).toBe(false);
    minutes(14);
    expect(playLocked()).toBe(false);
    minutes(1);
    expect(playLocked()).toBe(true);
  });

  it('Mầm đã hết giờ: vào màn là báo cổng ngay; rời màn rồi vào lại thì báo lại', async () => {
    await start('mam');
    await playedAlready(20);
    const listener = vi.fn();
    onPlayLimit(listener);
    expect(startPlayTime()).toBe('gate');
    expect(listener).toHaveBeenCalledTimes(1);
    stopPlayTime();
    // Rời màn: hết dừng trò nhưng vẫn khoá tới khi qua cổng (CC-27).
    expect(playPaused.value).toBe(false);
    expect(playLocked()).toBe(true);
    expect(startPlayTime()).toBe('gate');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('Mầm: phút thêm sau cổng nhớ trong ngày, tải lại app vẫn còn; sang ngày mới thì hết (CC-26)', async () => {
    const db = await memoryDb();
    await start('mam', db);
    await playedAlready(20);
    expect(startPlayTime()).toBe('gate');
    grantExtraTime();
    disposePlayTime();
    await flushProgress();
    disposeProgress();

    // Tải lại app cùng ngày: vẫn còn 20 phút thêm
    await start(null, db);
    expect(startPlayTime()).toBe('none');
    minutes(19);
    expect(playMinutesToday()).toBe(39);
    const listener = vi.fn();
    onPlayLimit(listener);
    minutes(1);
    expect(listener).toHaveBeenCalledExactlyOnceWith('gate');
    disposePlayTime();
    await flushProgress();
    disposeProgress();

    // Ngày mới: hết phút thêm, đủ 20 phút là cần cổng lại
    clock = new Date(2026, 10, 20, 9, 0);
    await start(null, db);
    await playedAlready(20, '2026-11-20');
    expect(startPlayTime()).toBe('gate');
  });

  it('Mầm khoá giữa lượt lúc gần nửa đêm, qua cổng sau nửa đêm: chỉ mở khoá, không cộng phút thêm vào ngày mới', async () => {
    clock = new Date(2026, 10, 19, 23, 58);
    await start('mam');
    await playedAlready(20);
    expect(startPlayTime()).toBe('gate');
    expect(playPaused.value).toBe(true);
    clock = new Date(2026, 10, 20, 0, 1);
    grantExtraTime();
    expect(playPaused.value).toBe(false);
    expect(playExtraToday('2026-11-20')).toBe(0);
    expect(playExtraToday(DAY)).toBe(0);
  });

  it('chưa có hồ sơ thì qua cổng cũng không ghi gì', async () => {
    await start(null);
    expect(playLocked()).toBe(false);
    grantExtraTime();
    await flushProgress();
    expect(startPlayTime()).toBe('none');
  });
});
