import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { Capacitor } from '@capacitor/core';
import {
  XP,
  dayKey,
  dayXp,
  emptyCounters,
  emptyProgress,
  hintCount,
  missionComplete,
  recordLevel,
  regions,
  type GameKind,
  type Mission,
} from '@study/content';
import { SAVE_DELAY_MS, useDatabase, type Db } from '../db';
import { migrate } from '../db/schema';
import { openSqlJs } from '../db/sqljs';
import { assignSettings, defaultSettings, settings } from '../settings';
import { channelHub, fakeDevice, memoryDb, memoryStorage, quotaError } from '../test/progress';
import { ageAnswers } from './ageAnswer';
import { now, setClock } from './clock';
import {
  DEVICE_STATE_BACKUP_ID,
  LEGACY_SETTINGS_KEY,
  emptyDeviceState,
  newProfileDoc,
  readCorruptRows,
  readDeviceRow,
  readDeviceState,
  readProgressRows,
  saveDeviceState,
  saveProgress,
  saveRawDeviceState,
  saveRawProgress,
  type GameDoc,
  type ProgressLock,
} from './repo';
import {
  ENGINE_TIMEOUT_MS,
  INIT_TIMEOUT_MS,
  MAX_PROFILES,
  RESULT_SAVE_WAIT_MS,
  SAVE_TIMEOUT_MS,
  CLOCK_OFFSET_MAX_MS,
  activeDoc,
  addAdHintsToActive,
  claimActiveRewards,
  clockOffset,
  createProfile,
  deleteProfile,
  forgetDeletedProfiles,
  disposeProgress,
  docsForSync,
  flushProgress,
  grantActiveBonusDecor,
  grantActiveRegionBonus,
  grantPlayExtra,
  hintsLeft,
  initProgress,
  initProgressWithin,
  markSafariSaveShown,
  markSkipTry,
  placeActiveDecor,
  playExtraToday,
  progress,
  receiveSyncedDocs,
  recordLevelResult,
  recordSkipResult,
  saveLessonTime,
  saveTypingBest,
  selectProfile,
  setLastSubject,
  setTypingClock,
  spendHint,
  updateActiveDoc,
  updateProfile,
  type ProgressDeps,
} from './store';

type Store = typeof import('./store');

const NOW = new Date('2026-11-19T08:00:00Z');
const ctx = { deviceId: 'dev-x', now: NOW };
const HOUR = 60 * 60_000;
/** Giờ của một máy chạy trước giờ thật (giờ máy chủ = NOW) 300 ngày, thêm `ms`. */
const OFFSET = 300 * 24 * HOUR;
const fast = (ms = 0) => new Date(NOW.getTime() + OFFSET + ms);
/** Giờ máy chủ (NOW) cộng `ms`, dạng ISO. */
const real = (ms = 0) => new Date(NOW.getTime() + ms).toISOString();
/** Bản máy chủ lưu của gói gửi lên: dấu sửa ở tương lai đã kẹp về giờ máy chủ (NOW). */
const serverCopy = (doc: GameDoc): GameDoc => ({
  ...doc,
  profile: { ...doc.profile, updatedAt: NOW.toISOString() },
  settings: { ...doc.settings, updatedAt: NOW.toISOString() },
});
const level = (levelId: string, stars = 3) => ({ levelId, stars, firstTry: ['ja-mizu'], wrong: [] });

/** Phụ thuộc giả mặc định của một lần mở store; `extra` ghi đè từng phụ thuộc. */
async function testDeps(extra: ProgressDeps = {}) {
  let n = 0;
  return {
    db: extra.db ?? (await memoryDb()),
    flush: vi.fn(async () => {}),
    storage: memoryStorage(),
    channel: null,
    openSavedFile: async () => null,
    persist: vi.fn(async () => {}),
    newId: () => `id-${++n}`,
    ...extra,
  };
}

/** Mở store với DB trong bộ nhớ và phụ thuộc giả. */
async function start(extra: ProgressDeps = {}) {
  const deps = await testDeps(extra);
  await initProgress(deps);
  return { db: deps.db, deps };
}

/** Như mở lại app trên cùng DB. */
async function reopen(db: Db, extra: ProgressDeps = {}) {
  await flushProgress();
  disposeProgress();
  return start({ db, newId: () => 'không-dùng', ...extra });
}

/** Gói đang lưu, đọc theo giờ hiện tại của store (dấu sửa muộn hơn giờ đọc bị kẹp). */
async function storedDoc(db: Db, id: string): Promise<GameDoc> {
  const rows = await readProgressRows(db, { ...ctx, now: now() });
  const row = rows.find((r) => r.id === id)!;
  if (row.kind === 'invalid') throw new Error('hỏng');
  return row.doc;
}

/** Bản store thứ hai (một tab khác trong cùng test): module mới, đồng hồ riêng đặt về NOW. */
const extraTabs: Store[] = [];
async function otherStore(): Promise<Store> {
  vi.resetModules();
  const [mod, clock] = await Promise.all([import('./store'), import('./clock')]);
  clock.setClock(() => NOW);
  extraTabs.push(mod);
  return mod;
}

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}

/** Chờ các việc trong hàng (promise) chạy hết mà không đụng đồng hồ giả. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(() => {
  setClock(() => NOW);
  assignSettings(settings, defaultSettings());
});

afterEach(async () => {
  for (const tab of extraTabs.splice(0)) {
    await tab.flushProgress();
    tab.disposeProgress();
  }
  await flushProgress();
  disposeProgress();
  vi.useRealTimers();
  setClock(null);
  useDatabase(null);
  vi.restoreAllMocks();
});

describe('mở app', () => {
  it('lần đầu: tạo deviceId, chưa có hồ sơ, cài đặt mặc định, 3 Đèn Pin; lưu deviceId mới xuống máy', async () => {
    const { db, deps } = await start();
    expect(progress).toMatchObject({ ready: true, deviceId: 'id-1', profiles: [], activeProfileId: null });
    expect(activeDoc.value).toBeNull();
    expect(settings).toEqual(defaultSettings());
    expect(hintsLeft.value).toBe(3);
    await flushProgress();
    expect(deps.flush).toHaveBeenCalledOnce();
    // Mở lại không đổi gì thì không lưu
    const again = await reopen(db);
    await flushProgress();
    expect(again.deps.flush).not.toHaveBeenCalled();
  });

  it('chưa gọi initProgress thì các hành động cần phiên báo lỗi, hành động của hồ sơ đang chơi bỏ qua', async () => {
    await expect(createProfile({ ageGroup: 'mam', avatar: 'cat' })).rejects.toThrow('initProgress');
    await expect(recordLevelResult(level('ja-1'))).resolves.toBeUndefined();
    await expect(addAdHintsToActive()).resolves.toBeUndefined();
    await expect(updateActiveDoc((d) => d)).resolves.toBeUndefined();
    await expect(flushProgress()).resolves.toBeUndefined();
  });

  it('dùng phụ thuộc mặc định (DB của app, IndexedDB, BroadcastChannel thật) khi không truyền', async () => {
    await memoryDb();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await initProgress();
    expect(progress.ready).toBe(true);
    await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    await recordLevelResult(level('ja-1'));
    // jsdom không có IndexedDB: không đọc được file mới nhất thì không lưu đè mù, chỉ báo chưa lưu
    expect(progress.unsaved).toBe(true);
    expect(activeDoc.value!.levels['ja-1']).toBeDefined();
    // Tab khác báo đã lưu: đọc file lỗi → chỉ ghi console, không vỡ app
    const other = new BroadcastChannel('tomo-progress');
    other.postMessage({ type: 'saved', deleted: [] });
    other.close();
    await vi.waitFor(() => expect(warn).toHaveBeenCalled());
    expect(warn.mock.calls[0]![0]).toContain('tab khác');
  });

  it('trình duyệt chặn localStorage thì vẫn mở được', async () => {
    vi.spyOn(globalThis, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('chặn', 'SecurityError');
    });
    await start({ storage: undefined });
    expect(progress.ready).toBe(true);
  });

  it('bản xem trước bản nháp: không đọc / xoá khoá cài đặt cũ trong localStorage của kho thật', async () => {
    const legacy = JSON.stringify({ ...defaultSettings(), ageGroup: 'mam' });
    localStorage.setItem(LEGACY_SETTINGS_KEY, legacy);
    (globalThis as { __SHOW_DRAFTS__?: boolean }).__SHOW_DRAFTS__ = true;
    try {
      await start({ storage: undefined });
    } finally {
      (globalThis as { __SHOW_DRAFTS__?: boolean }).__SHOW_DRAFTS__ = false;
    }
    expect(progress.ready).toBe(true);
    expect(localStorage.getItem(LEGACY_SETTINGS_KEY)).toBe(legacy);
    localStorage.removeItem(LEGACY_SETTINGS_KEY);
  });

  it('gói hỏng không làm hỏng việc mở app; bản sửa được lưu xuống máy', async () => {
    const db = await memoryDb();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await db.run('INSERT INTO progress (profile_id, doc, updated_at) VALUES (?, ?, ?)', ['p1', '{hỏng', 'x']);
    const { deps } = await start({ db });
    expect(progress.profiles.map((p) => p.id)).toEqual(['p1']);
    expect(progress.activeProfileId).toBe('p1');
    await flushProgress();
    expect(deps.flush).toHaveBeenCalled();
  });

  it('kho đọc chậm: tin "saved" đến lúc đang mở thì gộp ngay khi mở xong (không lỡ tin nào)', async () => {
    const hub = channelHub();
    const db = await memoryDb();
    // Đã có trạng thái máy: mở xong không có gì phải lưu, lần đọc file duy nhất là lần gộp tin nghe được lúc mở
    await saveDeviceState(db, emptyDeviceState('d1'));
    const get = db.get.bind(db);
    let sent = false;
    db.get = (async (sql: string, params?: (string | number | null)[]) => {
      if (!sent) {
        sent = true;
        hub.emit({ type: 'saved', deleted: ['đã-xoá'] });
      }
      return get(sql, params);
    }) as Db['get'];
    const opened = vi.fn(async () => null);
    await start({ db, channel: hub.open(), openSavedFile: opened });
    await flushProgress();
    expect(opened).toHaveBeenCalledOnce();
  });

  it('bản app: SQLite gốc là file duy nhất trên máy, lưu không đọc file của tab khác (IndexedDB)', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    const idb = vi.fn();
    vi.stubGlobal('indexedDB', { open: idb });
    const { db } = await start({ openSavedFile: undefined });
    await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    await flushProgress();
    expect(progress.unsaved).toBe(false);
    expect(await db.all('SELECT profile_id FROM progress')).toHaveLength(1);
    expect(idb).not.toHaveBeenCalled();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('mở lỗi thì đóng kênh và báo lỗi', async () => {
    const hub = channelHub();
    const channel = hub.open();
    const db = await memoryDb();
    db.get = () => Promise.reject(new Error('hỏng đọc'));
    await expect(initProgress(await testDeps({ db, channel }))).rejects.toThrow('hỏng đọc');
    expect(channel.closed).toBe(true);
    expect(progress.ready).toBe(false);
  });
});

describe('mở kho quá lâu (main.ts)', () => {
  it('quá INIT_TIMEOUT_MS thì trả về (app dựng ở chế độ không lưu); việc mở bị huỷ, đóng kênh, không đụng giao diện', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const hub = channelHub();
    const channel = hub.open();
    const db = await memoryDb();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const get = db.get.bind(db);
    db.get = (async (sql: string, params?: (string | number | null)[]) => {
      await gate;
      return get(sql, params);
    }) as Db['get'];
    let done = false;
    const opening = initProgressWithin(INIT_TIMEOUT_MS, await testDeps({ db, channel })).then(() => (done = true));
    await vi.advanceTimersByTimeAsync(INIT_TIMEOUT_MS - 1);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await opening;
    expect(progress.ready).toBe(false);
    // Không im lặng: App hiện dải "chưa lưu được" (progress.storeOff)
    expect(progress.storeOff).toBe(true);
    expect(channel.closed).toBe(true);
    expect(warn.mock.calls[0]![0]).toContain('Mở kho tiến độ quá lâu');
    // Kho mở xong muộn: bỏ, không bật ready giữa lúc đang chơi
    release();
    await settle();
    expect(progress.ready).toBe(false);
    expect(activeDoc.value).toBeNull();
  });

  it('quá giờ khi đã có phiên (đang lưu hồ sơ chép từ bản cũ) thì đóng phiên', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const storage = memoryStorage({ [LEGACY_SETTINGS_KEY]: JSON.stringify(defaultSettings()) });
    const deps = await testDeps({ storage, flush: () => new Promise<void>(() => {}) });
    const opening = initProgressWithin(1000, deps);
    await vi.advanceTimersByTimeAsync(1000);
    await opening;
    expect(progress).toMatchObject({ ready: false, profiles: [] });
    expect(storage.items.has(LEGACY_SETTINGS_KEY)).toBe(true);
  });

  it('mở kịp thì như initProgress; mở lỗi thì trả lỗi', async () => {
    await initProgressWithin(1000, await testDeps());
    expect(progress.ready).toBe(true);
    const db = await memoryDb();
    db.get = () => Promise.reject(new Error('hỏng đọc'));
    await expect(initProgressWithin(1000, await testDeps({ db }))).rejects.toThrow('hỏng đọc');
    expect(progress.storeOff).toBe(true);
  });

  it('tải sql.js + .wasm (mạng chậm) không tính vào INIT_TIMEOUT_MS; quá ENGINE_TIMEOUT_MS hay lỗi thì báo không lưu', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    // Không truyền db: initProgress mở database() (ở đây là DB trong bộ nhớ đã gắn) sau khi tải bộ máy
    const noDb: ProgressDeps = { ...(await testDeps()), db: undefined };
    let loaded!: () => void;
    const engine = vi.fn(() => new Promise<void>((resolve) => (loaded = resolve)));
    const opening = initProgressWithin(INIT_TIMEOUT_MS, noDb, engine);
    await vi.advanceTimersByTimeAsync(INIT_TIMEOUT_MS * 3);
    expect(progress.ready).toBe(false);
    loaded();
    await opening;
    expect(progress).toMatchObject({ ready: true, storeOff: false });
    expect(engine).toHaveBeenCalledTimes(1);
    disposeProgress();

    const stuck = initProgressWithin(INIT_TIMEOUT_MS, noDb, () => new Promise<void>(() => {}));
    await vi.advanceTimersByTimeAsync(ENGINE_TIMEOUT_MS);
    await stuck;
    expect(progress).toMatchObject({ ready: false, storeOff: true });
    expect(warn.mock.calls.at(-1)![0]).toContain('Tải bộ lưu tiến độ quá lâu');

    const failing = initProgressWithin(INIT_TIMEOUT_MS, noDb, () => Promise.reject(new Error('mất mạng')));
    await expect(failing).rejects.toThrow('mất mạng');
    expect(progress.storeOff).toBe(true);
  });
});

describe('hồ sơ', () => {
  it('tạo hồ sơ: chọn luôn, cài đặt theo nhóm tuổi, biệt danh chỉ trên máy; mở lại vẫn còn', async () => {
    const { db } = await start();
    const id = await createProfile({ ageGroup: 'mam', avatar: 'cat', nickname: '  Bé Na  ' });
    expect(id).toBe('id-2');
    expect(progress.activeProfileId).toBe(id);
    expect(progress.profiles).toEqual([{ id, nickname: 'Bé Na', avatar: 'cat', ageGroup: 'mam', readOnly: false }]);
    expect(settings.rate).toBe(0.8);
    expect(settings.ageGroup).toBe('mam');
    await flushProgress();
    const stored = await storedDoc(db, id);
    expect(JSON.stringify(stored)).not.toContain('Bé Na');
    expect((await readDeviceState(db))!.nicknames).toEqual({ [id]: 'Bé Na' });

    disposeProgress();
    Object.assign(settings, defaultSettings());
    await reopen(db);
    expect(progress.activeProfileId).toBe(id);
    expect(progress.profiles[0]!.nickname).toBe('Bé Na');
    expect(settings.rate).toBe(0.8);
  });

  it('tối đa 4 hồ sơ', async () => {
    await start();
    for (let i = 0; i < MAX_PROFILES; i++) await createProfile({ ageGroup: 'choi', avatar: `a${i}` });
    await expect(createProfile({ ageGroup: 'choi', avatar: 'thừa' })).rejects.toThrow('tối đa 4');
    expect(progress.profiles).toHaveLength(4);
  });

  it('đổi hồ sơ thì cài đặt và Đèn Pin đổi theo ngay', async () => {
    const { db } = await start();
    const a = await createProfile({ ageGroup: 'mam', avatar: 'cat' });
    spendHint();
    const b = await createProfile({ ageGroup: 'cay', avatar: 'dog' });
    expect(settings.ageGroup).toBe('cay');
    expect(hintsLeft.value).toBe(3);
    await selectProfile(a);
    expect(settings.ageGroup).toBe('mam');
    expect(hintsLeft.value).toBe(2);
    await expect(selectProfile('không-có')).rejects.toThrow('không có hồ sơ');
    // Hai hồ sơ trở lên: mở lại vào hồ sơ đang chơi lần trước
    await reopen(db);
    expect(progress.activeProfileId).toBe(a);
    expect(progress.profiles.map((p) => p.id)).toEqual([a, b]);
  });

  it('đổi hồ sơ không mang giới hạn giờ của hồ sơ trước sang (trường tuỳ chọn của gói 4)', async () => {
    await start();
    const a = await createProfile({ ageGroup: 'mam', avatar: 'cat' });
    settings.playLimit = 15;
    settings.littleQwerty = false;
    await nextTick();
    await flushProgress();
    expect(activeDoc.value!.settings).toMatchObject({ playLimit: 15, littleQwerty: false });
    await createProfile({ ageGroup: 'mam', avatar: 'dog' });
    expect(settings).not.toHaveProperty('playLimit');
    expect(settings).not.toHaveProperty('littleQwerty');
    await selectProfile(a);
    expect(settings).toMatchObject({ playLimit: 15, littleQwerty: false });
  });

  it('sửa hồ sơ: biệt danh (đặt / xoá), hình, nhóm tuổi giữ nguyên tiến độ (CC-12)', async () => {
    const { db } = await start();
    const id = await createProfile({ ageGroup: 'choi', avatar: 'cat' });
    await recordLevelResult(level('ja-1'));
    await updateProfile(id, { nickname: 'Su' });
    expect(progress.profiles[0]!.nickname).toBe('Su');
    await flushProgress();
    expect((await readDeviceState(db))!.nicknames).toEqual({ [id]: 'Su' });
    await updateProfile(id, { nickname: '  ' });
    expect(progress.profiles[0]!.nickname).toBe('');
    await flushProgress();
    expect((await readDeviceState(db))!.nicknames).toEqual({});

    await updateProfile(id, { ageGroup: 'mam' });
    expect(settings.ageGroup).toBe('mam');
    await updateProfile(id, { avatar: 'dog' });
    await flushProgress();
    const stored = await storedDoc(db, id);
    expect(stored.profile).toMatchObject({ ageGroup: 'mam', avatar: 'dog' });
    expect(stored.settings.ageGroup).toBe('mam');
    // Đổi sang Hạt hay nhóm khác gói vẫn là bản 5 (phase-2 P2-Q28 (a), learning-loop LL-Q4)
    await updateProfile(id, { ageGroup: 'hat' });
    await flushProgress();
    expect((await storedDoc(db, id)).schema).toBe(6);
    await updateProfile(id, { ageGroup: 'mam' });
    await flushProgress();
    expect((await storedDoc(db, id)).schema).toBe(6);
    expect(stored.levels['ja-1']?.bestStars).toBe(3);
    await expect(updateProfile('không-có', { avatar: 'x' })).rejects.toThrow('không có hồ sơ');
  });

  it('sửa hồ sơ không đang chơi thì không đổi cài đặt đang dùng', async () => {
    await start();
    const a = await createProfile({ ageGroup: 'choi', avatar: 'cat' });
    await createProfile({ ageGroup: 'cay', avatar: 'dog' });
    await updateProfile(a, { ageGroup: 'mam' });
    expect(settings.ageGroup).toBe('cay');
    expect(progress.profiles[0]!.ageGroup).toBe('mam');
  });

  it('xoá hồ sơ: lưu ngay, còn một hồ sơ thì vào thẳng; còn hai thì về màn chọn; để dấu xoá; báo tab khác', async () => {
    const hub = channelHub();
    const { db, deps } = await start({ channel: hub.open() });
    const a = await createProfile({ ageGroup: 'mam', avatar: 'cat', nickname: 'A' });
    const b = await createProfile({ ageGroup: 'cay', avatar: 'dog' });
    const c = await createProfile({ ageGroup: 'choi', avatar: 'fox' });
    await setLastSubject('ja');
    await deleteProfile(c);
    expect(deps.flush).toHaveBeenCalled();
    expect(progress.activeProfileId).toBeNull();
    expect(settings).toEqual(defaultSettings());
    await deleteProfile(a);
    expect(progress.activeProfileId).toBe(b);
    expect(settings.ageGroup).toBe('cay');
    await deleteProfile('không-có');
    expect(hub.sent.at(-1)).toEqual({ type: 'saved', deleted: [a] });
    expect((await readProgressRows(db, ctx)).map((r) => r.id)).toEqual([b]);
    const device = (await readDeviceState(db))!;
    expect(device).toMatchObject({ profileIds: [b], activeProfileId: b, nicknames: {}, lastSubject: {} });
    expect(Object.keys(device.deleted).sort()).toEqual([a, c].sort());
  });
});

describe('cài đặt theo hồ sơ (CC-4)', () => {
  it('sửa cài đặt thì lưu vào gói của hồ sơ đang chơi kèm dấu sửa; đổi nhóm tuổi đổi cả hồ sơ', async () => {
    const { db } = await start();
    const id = await createProfile({ ageGroup: 'choi', avatar: 'cat' });
    setClock(() => new Date('2026-11-19T09:00:00Z'));
    settings.showVietnamese = false;
    await nextTick();
    await flushProgress();
    let stored = await storedDoc(db, id);
    expect(stored.settings).toMatchObject({
      showVietnamese: false,
      updatedAt: '2026-11-19T09:00:00.000Z',
      updatedBy: 'id-1',
    });
    expect(stored.profile.updatedAt).toBe(NOW.toISOString());

    settings.ageGroup = 'mam';
    settings.rate = 0.8;
    await nextTick();
    await flushProgress();
    stored = await storedDoc(db, id);
    expect(stored.profile).toMatchObject({ ageGroup: 'mam', updatedAt: '2026-11-19T09:00:00.000Z' });
    expect(stored.settings).toMatchObject({ ageGroup: 'mam', rate: 0.8 });
    expect(stored.schema).toBe(6);

    // Đổi sang Hạt rồi đổi lại, gói vẫn là bản 5 (phase-2 P2-Q28 (a), learning-loop LL-Q4)
    settings.ageGroup = 'hat';
    await nextTick();
    await flushProgress();
    expect(await storedDoc(db, id)).toMatchObject({ schema: 6, profile: { ageGroup: 'hat' } });
    settings.ageGroup = 'mam';
    await nextTick();
    await flushProgress();
    expect((await storedDoc(db, id)).schema).toBe(6);
  });

  it('kéo thanh tốc độ đọc (nhiều lần sửa liên tục) chỉ lưu file một lần, sau SAVE_DELAY_MS (design §3.4)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const flush = vi.fn(async () => {});
    const { db } = await start({ flush });
    const id = await createProfile({ ageGroup: 'choi', avatar: 'cat' });
    await flushProgress();
    flush.mockClear();
    for (const rate of [0.8, 0.9, 1, 1.1, 1.2]) {
      settings.rate = rate;
      await nextTick();
    }
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS - 1);
    expect(flush).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await flushProgress();
    expect(flush).toHaveBeenCalledOnce();
    expect((await storedDoc(db, id)).settings.rate).toBe(1.2);
  });

  it('chưa có hồ sơ thì cài đặt chỉ ở trong bộ nhớ', async () => {
    const { db } = await start();
    await flushProgress();
    const run = vi.spyOn(db, 'run');
    settings.rate = 1.2;
    await nextTick();
    await flushProgress();
    expect(run).not.toHaveBeenCalled();
  });
});

describe('ghi kết quả màn', () => {
  it('ghi sao, ngày học, theo deviceId và giờ của clock, lưu xuống máy trước khi trả về; xin lưu bền một lần', async () => {
    const { db, deps } = await start();
    const id = await createProfile({ ageGroup: 'mam', avatar: 'cat' });
    await recordLevelResult(level('ja-1', 2));
    expect(deps.flush).toHaveBeenCalled();
    const stored = await storedDoc(db, id);
    expect(stored.levels['ja-1']).toEqual({ bestStars: 2, firstDoneAt: NOW.toISOString() });
    expect(stored.activeDays).toEqual(['2026-11-19']);
    expect(stored.byDevice['id-1']?.plays['ja-1']).toBe(1);
    // Mầm được quà 1 Đèn Pin ngày học đầu tiên
    expect(hintsLeft.value).toBe(4);
    await recordLevelResult(level('ja-2'));
    expect(deps.persist).toHaveBeenCalledOnce();
  });

  it('Yêu cầu 5.3: chỉ trả về khi IndexedDB đã lưu xong lần lưu có kết quả, kể cả khi đang có lần lưu khác chạy', async () => {
    const gates: (() => void)[] = [];
    const flush = vi.fn(() => new Promise<void>((resolve) => gates.push(resolve)));
    const { db } = await start({ flush });
    const id = await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    void flushProgress();
    await vi.waitFor(() => expect(gates).toHaveLength(1));
    let done = false;
    const recorded = recordLevelResult(level('ja-1')).then(() => (done = true));
    gates[0]!();
    await vi.waitFor(() => expect(gates).toHaveLength(2));
    await settle();
    expect(done).toBe(false);
    gates[1]!();
    await recorded;
    expect((await storedDoc(db, id)).levels['ja-1']).toBeDefined();
  });

  it('IndexedDB treo thì vẫn hiện kết quả sau RESULT_SAVE_WAIT_MS', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await start({ flush: () => new Promise<void>(() => {}) });
    await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    let done = false;
    const recorded = recordLevelResult(level('ja-1')).then(() => (done = true));
    await vi.advanceTimersByTimeAsync(RESULT_SAVE_WAIT_MS - 1);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await recorded;
    expect(activeDoc.value!.levels['ja-1']).toBeDefined();
    disposeProgress();
  });

  it('xin lưu bền bị từ chối thì vẫn chơi bình thường; chưa có hồ sơ thì không ghi', async () => {
    const { db } = await start({ persist: () => Promise.reject(new Error('từ chối')) });
    await recordLevelResult(level('ja-1'));
    expect(await db.get('SELECT COUNT(*) AS n FROM progress')).toEqual({ n: 0 });
    await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    await recordLevelResult(level('ja-1'));
    expect(activeDoc.value!.levels['ja-1']?.bestStars).toBe(3);
  });

  it('đổi gói bằng hàm thuần, đảo gần nhất, nhắc Safari', async () => {
    const { db } = await start();
    await setLastSubject('ja');
    expect(progress.lastSubject).toBeNull();
    const id = await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    await updateActiveDoc((d) => ({ ...d, introSeen: true }));
    await setLastSubject('ja');
    await setLastSubject('ja');
    await markSafariSaveShown();
    await markSafariSaveShown();
    expect(progress).toMatchObject({ lastSubject: 'ja', safariSaveShown: true });
    await flushProgress();
    expect((await storedDoc(db, id)).introSeen).toBe(true);
    expect(await readDeviceState(db)).toMatchObject({ lastSubject: { [id]: 'ja' }, hints: { safariSaveShown: true } });
  });
});

describe('phút chơi thêm của Mầm (CC-26)', () => {
  it('lưu trên máy theo hồ sơ + ngày: mở lại trong ngày vẫn còn, ngày khác là 0; chưa có hồ sơ thì bỏ qua', async () => {
    const { db } = await start();
    expect(playExtraToday('2026-11-19')).toBe(0);
    await grantPlayExtra('2026-11-19', 20);
    expect(playExtraToday('2026-11-19')).toBe(0);
    const a = await createProfile({ ageGroup: 'mam', avatar: 'cat' });
    await grantPlayExtra('2026-11-19', 20);
    await grantPlayExtra('2026-11-19', 20);
    expect(playExtraToday('2026-11-19')).toBe(40);
    const b = await createProfile({ ageGroup: 'mam', avatar: 'dog' });
    expect(playExtraToday('2026-11-19')).toBe(0);

    await reopen(db);
    await selectProfile(a);
    expect(playExtraToday('2026-11-19')).toBe(40);
    expect(playExtraToday('2026-11-20')).toBe(0);
    // Ngày mới mở thêm thì đếm lại từ đầu, ghi đè ngày cũ
    await grantPlayExtra('2026-11-20', 20);
    expect(playExtraToday('2026-11-20')).toBe(20);
    expect(playExtraToday('2026-11-19')).toBe(0);
    await flushProgress();
    expect((await readDeviceState(db))!.playExtra).toEqual({ [a]: { day: '2026-11-20', minutes: 20 } });

    await deleteProfile(a);
    expect((await readDeviceState(db))!.playExtra).toEqual({});
    expect(progress.activeProfileId).toBe(b);
  });

  it('không nằm trong gói đồng bộ', async () => {
    const { db } = await start();
    const id = await createProfile({ ageGroup: 'mam', avatar: 'cat' });
    await grantPlayExtra('2026-11-19', 20);
    await flushProgress();
    expect(JSON.stringify(await storedDoc(db, id))).not.toContain('playExtra');
  });
});

describe('Luyện gõ: kỷ lục tốc độ và đồng hồ (phase-2 design §2.5)', () => {
  const best = (wpm: number, accuracy: number) => ({ wpm, accuracy, at: NOW.toISOString() });

  it('kỷ lục tốc độ: ghi vào gói và lưu ngay; chỉ cao hơn mới là kỷ lục mới; chưa có hồ sơ thì không ghi', async () => {
    const { db } = await start();
    expect(saveTypingBest(best(30, 0.9))).toBe(false);
    const id = await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    expect(saveTypingBest(best(30, 0.9))).toBe(true);
    expect(activeDoc.value!.typingBest).toEqual(best(30, 0.9));
    expect(saveTypingBest(best(25, 1))).toBe(false);
    expect(saveTypingBest(best(30, 0.95))).toBe(true);
    // Số hỏng (quá 200 từ / phút) không ghi
    expect(saveTypingBest(best(250, 1))).toBe(false);
    await flushProgress();
    expect((await storedDoc(db, id)).typingBest).toEqual(best(30, 0.95));
    // Kết quả từ phút chơi không vào `levels`
    expect(Object.keys((await storedDoc(db, id)).levels)).toEqual([]);
  });

  it('đồng hồ của Chồi: công tắc và kỷ lục giờ theo hồ sơ, chỉ trên máy, mở lại vẫn còn; xoá hồ sơ thì bỏ', async () => {
    const { db } = await start();
    setTypingClock(true);
    expect(saveLessonTime('typing-l1', 40_000)).toBe(false);
    expect(progress.typingClock).toEqual({ on: false, best: {} });
    const a = await createProfile({ ageGroup: 'choi', avatar: 'cat' });
    expect(saveLessonTime('typing-l1', 40_000)).toBe(true);
    expect(progress.typingClock).toEqual({ on: false, best: { 'typing-l1': 40_000 } });
    setTypingClock(true);
    expect(saveLessonTime('typing-l1', 45_000)).toBe(false);
    expect(saveLessonTime('typing-l1', 40_000)).toBe(false);
    expect(saveLessonTime('typing-l1', 0)).toBe(false);
    expect(saveLessonTime('typing-l1', 35_500)).toBe(true);
    expect(progress.typingClock).toEqual({ on: true, best: { 'typing-l1': 35_500 } });
    const b = await createProfile({ ageGroup: 'choi', avatar: 'dog' });
    expect(progress.typingClock).toEqual({ on: false, best: {} });

    await reopen(db);
    await selectProfile(a);
    expect(progress.typingClock).toEqual({ on: true, best: { 'typing-l1': 35_500 } });
    setTypingClock(false);
    expect(progress.typingClock.on).toBe(false);
    await flushProgress();
    expect(JSON.stringify(await storedDoc(db, a))).not.toContain('typing-l1');
    expect((await readDeviceState(db))!.typingClock).toEqual({ [a]: { on: false, best: { 'typing-l1': 35_500 } } });

    await deleteProfile(a);
    expect((await readDeviceState(db))!.typingClock).toEqual({});
    expect(progress.activeProfileId).toBe(b);
  });
});

describe('Nhà của Tomo (phase-2 design §7)', () => {
  const r1 = Object.fromEntries(
    [1, 2, 3, 4, 5, 6].map((n) => [`en-r1-l${n}`, { bestStars: 3 as const, firstDoneAt: NOW.toISOString() }]),
  );

  it('bày / cất đồ đã có, dấu sửa của máy; đồ thưởng lưu ngay; mở lại vẫn còn; chưa có hồ sơ thì thôi', async () => {
    const { db } = await start();
    placeActiveDecor('wall-left', 'en-r1-region');
    grantActiveBonusDecor(['en-r1-bonus']);
    expect(activeDoc.value).toBeNull();
    const id = await createProfile({ ageGroup: 'mam', avatar: 'cat' });
    await updateActiveDoc((doc) => ({ ...doc, levels: r1 }));
    // Đồ chưa có thì không bày
    placeActiveDecor('table', 'en-r1-bonus');
    expect(activeDoc.value!.decor?.room.table).toBeUndefined();
    grantActiveBonusDecor([]);
    grantActiveBonusDecor(['en-r1-bonus', 'en-r1-region']);
    expect(activeDoc.value!.decor!.bonus).toEqual({ 'en-r1-bonus': NOW.toISOString() });
    placeActiveDecor('wall-left', 'en-r1-region');
    placeActiveDecor('table', 'en-r1-bonus');
    const deviceId = activeDoc.value!.decor!.room.updatedBy;
    expect(deviceId).not.toBe('');
    expect(activeDoc.value!.decor!.room).toEqual({
      'wall-left': 'en-r1-region',
      table: 'en-r1-bonus',
      updatedAt: NOW.toISOString(),
      updatedBy: deviceId,
    });
    placeActiveDecor('table', null);
    await reopen(db);
    expect((await storedDoc(db, id)).decor).toEqual({
      bonus: { 'en-r1-bonus': NOW.toISOString() },
      room: { 'wall-left': 'en-r1-region', updatedAt: NOW.toISOString(), updatedBy: deviceId },
    });
  });
});

describe('Nhà của Tomo — nhân đôi (phase-2 việc 19.3)', () => {
  it('ghi đồ thưởng của vùng và lưu ngay; đã có thì giữ lúc nhận cũ; chưa có hồ sơ / vùng lạ thì báo lỗi', async () => {
    const { db } = await start();
    await expect(grantActiveRegionBonus('en-r1')).rejects.toThrow('Không ghi được');
    const id = await createProfile({ ageGroup: 'choi', avatar: 'cat' });
    await grantActiveRegionBonus('en-r1');
    expect((await storedDoc(db, id)).decor!.bonus).toEqual({ 'en-r1-bonus': NOW.toISOString() });
    await grantActiveRegionBonus('en-r1');
    await expect(grantActiveRegionBonus('xx-r9')).rejects.toThrow('Không ghi được');
    expect(activeDoc.value!.decor!.bonus).toEqual({ 'en-r1-bonus': NOW.toISOString() });
  });
});

describe('Thử vượt vùng (engagement design §5)', () => {
  it('ghi lần thử lúc bắt đầu, lần đạt lúc xong, lưu xuống máy; chưa có hồ sơ thì thôi', async () => {
    const { db } = await start();
    markSkipTry('en-r1');
    await recordSkipResult('en-r1', { asked: [], firstTry: [], wrong: [] });
    expect(activeDoc.value).toBeNull();
    const id = await createProfile({ ageGroup: 'choi', avatar: 'cat' });
    markSkipTry('en-r1');
    const deviceId = Object.keys(activeDoc.value!.byDevice)[0]!;
    expect(activeDoc.value!.byDevice[deviceId]!.skipTries).toEqual({ '2026-11-19': ['en-r1'] });
    const asked = Array.from({ length: 10 }, (_, i) => `w${i}`);
    await recordSkipResult('en-r1', { asked, firstTry: asked, wrong: [] });
    const stored = await storedDoc(db, id);
    expect(stored.byDevice[deviceId]!.skipTries).toEqual({ '2026-11-19': ['en-r1'] });
    expect(stored.skips).toEqual({ 'en-r1': { at: NOW.toISOString(), score: 10 } });
  });
});

describe('máy chạy giờ trước giờ máy chủ (engagement design §2.1, cách (a))', () => {
  it('bản sửa lúc chờ phản hồi không mất; độ lệch và gói đã dời được lưu (mở lại DB); phản hồi sau bị mất vẫn không gửi mốc tương lai', async () => {
    setClock(() => fast());
    const { db } = await start();
    const id = await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    const sent = docsForSync()[0]!;
    const sentAt = fast();
    // Sửa trong lúc chờ phản hồi
    setClock(() => fast(60_000));
    await updateProfile(id, { avatar: 'dog' });
    await receiveSyncedDocs([serverCopy(sent)], { serverNow: NOW.toISOString(), sentAt });
    expect(activeDoc.value!.profile).toMatchObject({ avatar: 'dog', updatedAt: real(60_000) });
    expect(activeDoc.value!.settings.updatedAt).toBe(real());
    // Nhận lại với cùng độ lệch: không dời thêm (luỹ đẳng)
    await receiveSyncedDocs([serverCopy(sent)], { serverNow: NOW.toISOString(), sentAt });
    expect(activeDoc.value!.profile.updatedAt).toBe(real(60_000));
    expect(activeDoc.value!.settings.updatedAt).toBe(real());

    // Mở lại app trên cùng DB: gói đã dời, độ lệch và mốc còn nguyên
    await reopen(db);
    expect(activeDoc.value!.profile).toMatchObject({ avatar: 'dog', updatedAt: real(60_000) });
    // Sửa tiếp theo giờ máy; phản hồi của lần đồng bộ đó bị mất: gói gửi lần sau vẫn dời theo độ lệch đã lưu
    setClock(() => fast(2 * HOUR));
    await updateProfile(id, { avatar: 'fox' });
    expect(activeDoc.value!.profile.updatedAt).toBe(fast(2 * HOUR).toISOString());
    expect(docsForSync()[0]!.profile).toMatchObject({ avatar: 'fox', updatedAt: real(2 * HOUR) });

    // `serverNow` hỏng hoặc lệch quá một năm: giữ độ lệch cũ
    await receiveSyncedDocs([], { serverNow: 'x', sentAt: fast(2 * HOUR) });
    await receiveSyncedDocs([], { serverNow: '2020-01-01T00:00:00.000Z', sentAt: fast(2 * HOUR) });
    expect(docsForSync()[0]!.profile.updatedAt).toBe(real(2 * HOUR));
    // Máy chủ cho thấy máy đã đúng giờ: bỏ độ lệch, gói gửi lên không dời nữa
    await receiveSyncedDocs([], { serverNow: fast(3 * HOUR).toISOString(), sentAt: fast(3 * HOUR) });
    expect(docsForSync()[0]!.profile.updatedAt).toBe(fast(2 * HOUR).toISOString());
  });

  it('dời mọi dấu của máy này chưa dời, cả bản sửa cũ hơn giờ máy chủ (chơi offline); dấu của máy khác không dời', async () => {
    const offset = 2 * HOUR;
    // Máy chạy trước 2 giờ, sửa lúc 3 giờ trước (giờ máy = giờ máy chủ − 1 giờ)
    setClock(() => new Date(NOW.getTime() - HOUR));
    await start();
    await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    const theirs = emptyProgress({
      profileId: 'remote',
      deviceId: 'other',
      now: new Date(NOW.getTime() - HOUR),
      ageGroup: 'cay',
      avatar: 'tomo',
      settings: {},
    });
    await receiveSyncedDocs([theirs]);
    setClock(() => new Date(NOW.getTime() + offset));
    await receiveSyncedDocs([], { serverNow: NOW.toISOString(), sentAt: new Date(NOW.getTime() + offset) });
    const [mine, remote] = docsForSync();
    expect(mine!.profile.updatedAt).toBe(real(-3 * HOUR));
    expect(remote!.profile.updatedAt).toBe(real(-HOUR));
  });

  it('đồng hồ được chỉnh lại: bỏ độ lệch, mốc đã dời không lùi, bản sửa sau đó không bị dời', async () => {
    setClock(() => fast());
    await start();
    const id = await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    await receiveSyncedDocs([], { serverNow: NOW.toISOString(), sentAt: fast() });
    expect(docsForSync()[0]!.profile.updatedAt).toBe(real());
    setClock(() => new Date(NOW.getTime() + 10 * 60_000));
    await receiveSyncedDocs([], { serverNow: real(10 * 60_000), sentAt: new Date(NOW.getTime() + 10 * 60_000) });
    await updateProfile(id, { avatar: 'dog' });
    expect(docsForSync()[0]!.profile).toMatchObject({ avatar: 'dog', updatedAt: real(10 * 60_000) });
  });

  it('gói từ máy chủ kẹp dấu tương lai theo serverNow, không theo giờ máy', async () => {
    setClock(() => fast());
    await start();
    await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    const ahead = new Date(NOW.getTime() + 24 * HOUR);
    const theirs = emptyProgress({
      profileId: 'remote',
      deviceId: 'other',
      now: ahead,
      ageGroup: 'cay',
      avatar: 'tomo',
      settings: {},
    });
    await receiveSyncedDocs([theirs], { serverNow: NOW.toISOString(), sentAt: fast() });
    expect(docsForSync().find((d) => d.profileId === 'remote')!.profile.updatedAt).toBe(real());
  });

  it('clockOffset: serverNow thiếu / không phải giờ ISO / lệch quá một năm → null; máy không chạy trước quá 5 phút → 0', () => {
    const sentAt = fast();
    for (const bad of [undefined, null, 0, '0', 'NaN', '', '2026-11-20', '2026-13-45T00:00:00.000Z', 'x'.repeat(30)]) {
      expect(clockOffset(bad, sentAt)).toBeNull();
    }
    expect(clockOffset(NOW.toISOString(), new Date(NOW.getTime() + 5 * 60_000))).toBe(0);
    expect(clockOffset(NOW.toISOString(), new Date(NOW.getTime() - HOUR))).toBe(0);
    expect(clockOffset(NOW.toISOString(), sentAt)).toBe(OFFSET);
    expect(clockOffset(NOW.toISOString(), new Date(NOW.getTime() + CLOCK_OFFSET_MAX_MS))).toBe(CLOCK_OFFSET_MAX_MS);
    expect(clockOffset(NOW.toISOString(), new Date(NOW.getTime() + CLOCK_OFFSET_MAX_MS + 1))).toBeNull();
    expect(clockOffset(NOW.toISOString(), new Date(NOW.getTime() - CLOCK_OFFSET_MAX_MS - 1))).toBeNull();
    expect(clockOffset('1970-01-01T00:00:00.000Z', sentAt)).toBeNull();
  });
});

describe('Đèn Pin (Yêu cầu 12)', () => {
  it('dùng thì trừ kho của hồ sơ và lưu; mở lại vẫn đúng; hết thì false; quảng cáo cộng 3 và lưu ngay', async () => {
    const { db } = await start();
    const id = await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    expect(spendHint()).toBe(true);
    expect(spendHint()).toBe(true);
    expect(hintsLeft.value).toBe(1);
    await reopen(db);
    expect(hintsLeft.value).toBe(1);
    expect(spendHint()).toBe(true);
    expect(spendHint()).toBe(false);
    await addAdHintsToActive();
    expect(hintsLeft.value).toBe(3);
    expect(hintCount(await storedDoc(db, id))).toBe(3);
  });

  it('chưa có hồ sơ thì chỉ đếm trong bộ nhớ', async () => {
    await start();
    expect(spendHint()).toBe(true);
    expect(hintsLeft.value).toBe(2);
    hintsLeft.value = 0;
    expect(spendHint()).toBe(false);
  });

  it('số hiển thị lệch với kho (đã hết) thì vẫn báo hết, không trừ', async () => {
    await start();
    await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    await updateActiveDoc((d) => ({ ...d, byDevice: { 'id-1': { ...emptyCounters(), hintsUsed: 3 } } }));
    expect(hintsLeft.value).toBe(0);
    hintsLeft.value = 2;
    expect(spendHint()).toBe(false);
  });
});

describe('cài đặt bản cũ tomo.settings.v1 (CC-4)', () => {
  const legacy = JSON.stringify({ ...defaultSettings(), ageGroup: 'mam', rate: 0.9, voices: { ja: 'v3' } });

  it('chưa có hồ sơ: tạo hồ sơ đầu mang cài đặt cũ, xoá khoá sau khi lưu xong', async () => {
    const storage = memoryStorage({ [LEGACY_SETTINGS_KEY]: legacy });
    const { db, deps } = await start({ storage });
    expect(progress.profiles).toHaveLength(1);
    expect(settings).toMatchObject({ ageGroup: 'mam', rate: 0.9, voices: { ja: 'v3' } });
    expect(deps.flush).toHaveBeenCalled();
    expect(storage.items.has(LEGACY_SETTINGS_KEY)).toBe(false);
    expect((await storedDoc(db, progress.activeProfileId!)).profile.ageGroup).toBe('mam');
  });

  it('hồ sơ chép từ bản cũ đánh dấu chưa trả lời tuổi (nhóm tuổi của bản cũ là mặc định, mvp-ads CC-7)', async () => {
    const storage = memoryStorage({ [LEGACY_SETTINGS_KEY]: legacy });
    await start({ storage });
    expect(ageAnswers.isUnanswered(progress.activeProfileId!)).toBe(true);
    ageAnswers.markAnswered(progress.activeProfileId!);
  });

  it('tạo hồ sơ mới thì đã trả lời tuổi', async () => {
    await start();
    expect(ageAnswers.isUnanswered(progress.activeProfileId ?? 'none')).toBe(false);
  });

  it('lưu xuống máy lỗi thì giữ khoá cũ để lần sau chép lại', async () => {
    const storage = memoryStorage({ [LEGACY_SETTINGS_KEY]: legacy });
    await start({ storage, flush: () => Promise.reject(quotaError()) });
    expect(storage.items.has(LEGACY_SETTINGS_KEY)).toBe(true);
    expect(progress).toMatchObject({ unsaved: true, quotaError: true });
  });

  it('đã có hồ sơ (lần trước chép xong nhưng chưa xoá được khoá) thì chỉ xoá khoá', async () => {
    const db = await memoryDb();
    await saveProgress(db, newProfileDoc({ profileId: 'p1', ...ctx, ageGroup: 'cay', avatar: 'cat' }), NOW);
    const storage = memoryStorage({ [LEGACY_SETTINGS_KEY]: legacy });
    await start({ db, storage });
    expect(progress.profiles.map((p) => p.id)).toEqual(['p1']);
    expect(settings.ageGroup).toBe('cay');
    expect(storage.items.has(LEGACY_SETTINGS_KEY)).toBe(false);
  });
});

describe('lưu lỗi (Yêu cầu 8.3)', () => {
  it('hết chỗ: vẫn chơi, bật unsaved + quotaError; lần lưu sau được thì tắt và lưu đủ', async () => {
    const flush = vi.fn(async () => {});
    const { db } = await start({ flush });
    const id = await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    await flushProgress();
    flush.mockRejectedValueOnce(quotaError());
    await recordLevelResult(level('ja-1'));
    expect(progress).toMatchObject({ unsaved: true, quotaError: true });
    expect(activeDoc.value!.levels['ja-1']).toBeDefined();
    flush.mockRejectedValueOnce(new Error('khác'));
    spendHint();
    await flushProgress();
    expect(progress).toMatchObject({ unsaved: true, quotaError: false });
    spendHint();
    await flushProgress();
    expect(progress).toMatchObject({ unsaved: false, quotaError: false });
    const stored = await storedDoc(db, id);
    expect(stored.levels['ja-1']).toBeDefined();
    expect(hintCount(stored)).toBe(1);
  });

  it('trang ẩn / đóng thì lưu ngay phần đang hẹn; lần lưu trước lỗi thì thử lại; hiện lại thì không', async () => {
    const flush = vi.fn(async () => {});
    await start({ flush });
    await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    setVisibility('visible');
    await settle();
    expect(flush).not.toHaveBeenCalled();
    setVisibility('hidden');
    await vi.waitFor(() => expect(flush).toHaveBeenCalledTimes(1));
    setVisibility('visible');

    flush.mockRejectedValueOnce(quotaError());
    spendHint();
    window.dispatchEvent(new Event('pagehide'));
    await vi.waitFor(() => expect(progress.unsaved).toBe(true));
    window.dispatchEvent(new Event('pagehide'));
    await vi.waitFor(() => expect(progress.unsaved).toBe(false));
    expect(flush).toHaveBeenCalledTimes(3);
    // Không có gì chờ lưu thì trang ẩn không lưu
    window.dispatchEvent(new Event('pagehide'));
    await settle();
    expect(flush).toHaveBeenCalledTimes(3);
    disposeProgress();
    spendHint();
    window.dispatchEvent(new Event('pagehide'));
    await settle();
    expect(flush).toHaveBeenCalledTimes(3);
  });
});

describe('hồ sơ của bản game mới hơn (Yêu cầu 9.5)', () => {
  it('chỉ đọc: chơi được trong phiên nhưng không bao giờ ghi đè dòng của nó', async () => {
    const db = await memoryDb();
    const newer = { ...newProfileDoc({ profileId: 'p1', ...ctx, ageGroup: 'mam', avatar: 'cat' }), schema: 7 };
    const raw = JSON.stringify(newer);
    await db.run('INSERT INTO progress (profile_id, doc, updated_at) VALUES (?, ?, ?)', ['p1', raw, 'x']);
    await start({ db });
    expect(progress).toMatchObject({ activeProfileId: 'p1', readOnly: true });
    expect(progress.profiles[0]!.readOnly).toBe(true);
    expect(settings.ageGroup).toBe('mam');
    expect(spendHint()).toBe(true);
    await recordLevelResult(level('ja-1'));
    settings.autoRead = false;
    await nextTick();
    await flushProgress();
    expect(activeDoc.value!.levels['ja-1']).toBeDefined();
    const row = await db.get<{ doc: string }>('SELECT doc FROM progress WHERE profile_id = ?', ['p1']);
    expect(row!.doc).toBe(raw);
  });

  it('device_state của bản mới hơn: dùng tạm, không ghi đè khi lưu', async () => {
    const db = await memoryDb();
    const raw = JSON.stringify({ ...emptyDeviceState('d-new'), schema: 2, lạ: 1 });
    await saveRawDeviceState(db, raw);
    await start({ db });
    expect(progress.deviceId).toBe('d-new');
    await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    await flushProgress();
    expect((await db.get<{ doc: string }>('SELECT doc FROM device_state'))!.doc).toBe(raw);
  });
});

describe('khoá và file chung khi lưu (design §3.4)', () => {
  it('mỗi lần lưu chạy trong khoá: đọc file mới nhất, lưu, rồi mới nhả khoá; đóng bản đọc tạm', async () => {
    const events: string[] = [];
    const close = vi.fn();
    const lock: ProgressLock = async (fn) => {
      events.push('khoá');
      const result = await fn();
      events.push('nhả');
      return result;
    };
    await start({
      lock,
      openSavedFile: async () => {
        events.push('đọc');
        const file = await openSqlJs();
        await migrate(file);
        file.close = close;
        return file;
      },
      flush: async () => void events.push('lưu'),
    });
    await flushProgress();
    events.length = 0;
    await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    await flushProgress();
    expect(events).toEqual(['khoá', 'đọc', 'lưu', 'nhả']);
    expect(close).toHaveBeenCalled();
  });

  it('đóng phiên khi đang lưu / gộp thì việc đó không đụng phiên mới, không báo, không bật unsaved', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const hub = channelHub();
    let release!: () => void;
    const slowFile = vi.fn(() => new Promise<null>((resolve) => (release = () => resolve(null))));
    let releaseFlush!: () => void;
    const flush = vi.fn(() => new Promise<void>((resolve) => (releaseFlush = resolve)));
    await start({ channel: hub.open(), openSavedFile: slowFile, flush });
    await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    void flushProgress();
    await vi.waitFor(() => expect(slowFile).toHaveBeenCalledTimes(1));
    release();
    await vi.waitFor(() => expect(flush).toHaveBeenCalledTimes(1));
    // Đang chờ IndexedDB thì đóng phiên
    hub.emit({ type: 'saved', deleted: [] });
    spendHint();
    disposeProgress();
    releaseFlush();
    await settle();
    // Chỉ có tin giả của tab kia (emit), store đã đóng không báo gì
    expect(hub.sent).toHaveLength(1);
    expect(progress.unsaved).toBe(false);

    // Đóng phiên khi đang đọc file của tab khác: lần gộp bỏ, lần lưu xếp sau cũng bỏ
    const hub2 = channelHub();
    await start({ channel: hub2.open(), openSavedFile: slowFile });
    await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    hub2.emit({ type: 'saved', deleted: [] });
    void flushProgress();
    await vi.waitFor(() => expect(slowFile).toHaveBeenCalledTimes(3));
    disposeProgress();
    release();
    await settle();
    expect(warn.mock.calls.at(-1)![0]).toContain('tab khác');
    expect(hub2.sent).toHaveLength(1);
  });
});

describe('lưu treo (IndexedDB không trả lời)', () => {
  it('quá SAVE_TIMEOUT_MS thì nhả khoá, bật unsaved; lần lưu sau chạy được; lần lưu treo xong muộn không đụng phiên', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const device = fakeDevice();
    const deps = await device.tab('a');
    let release!: () => void;
    const realFlush = deps.flush!;
    const flush = vi.fn(realFlush);
    flush.mockImplementationOnce(() => new Promise<void>((resolve) => (release = resolve)));
    await start({ ...deps, flush });
    await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    const first = flushProgress();
    await vi.advanceTimersByTimeAsync(SAVE_TIMEOUT_MS - 1);
    expect(progress.unsaved).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await first;
    expect(progress.unsaved).toBe(true);

    // Khoá đã nhả: lần lưu sau (và tab khác) lưu được
    spendHint();
    await flushProgress();
    expect(progress.unsaved).toBe(false);
    expect(hintsLeft.value).toBe(2);
    release();
    await vi.advanceTimersByTimeAsync(0);
    expect(hintsLeft.value).toBe(2);
    const rows = await device.read((db) => readProgressRows(db, ctx));
    expect(rows[0]!.kind === 'ok' && hintCount(rows[0]!.doc)).toBe(2);
  });

  it('đọc file treo: quá giờ thì bỏ; file đọc được muộn thì đóng, không gộp', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const close = vi.fn();
    let deliver!: () => Promise<void>;
    const late = vi.fn(
      () =>
        new Promise<Db | null>((resolve) => {
          deliver = async () => {
            const file = await openSqlJs();
            await migrate(file);
            file.close = close;
            resolve(file);
          };
        }),
    );
    const flush = vi.fn(async () => {});
    await start({ openSavedFile: late, flush });
    await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    const saving = flushProgress();
    await vi.advanceTimersByTimeAsync(SAVE_TIMEOUT_MS);
    await saving;
    expect(progress.unsaved).toBe(true);
    await deliver();
    await vi.advanceTimersByTimeAsync(0);
    expect(close).toHaveBeenCalled();
    expect(flush).not.toHaveBeenCalled();
  });
});

describe('hai tab (Yêu cầu 8.4)', () => {
  /** "Tab kia": một DB riêng, giống file IndexedDB tab kia vừa lưu; mỗi lần mở là một bản đọc mới. */
  async function otherTab() {
    let exportFile!: () => Uint8Array;
    const db = await openSqlJs({ onChange: (fn) => (exportFile = fn) });
    await migrate(db);
    return { db, open: async () => openSqlJs({ data: exportFile() }) };
  }

  it('máy chạy giờ trước: bản sửa ở tab khác trong lúc chờ phản hồi đồng bộ không mất', async () => {
    const other = await otherTab();
    setClock(() => fast());
    const { db } = await start({ openSavedFile: other.open });
    const id = await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    await flushProgress();
    const sent = docsForSync()[0]!;
    const sentAt = fast();
    // Tab kia đổi ảnh đại diện một phút sau lúc gửi (giờ máy)
    const theirs = { ...sent, profile: { ...sent.profile, avatar: 'dog', updatedAt: fast(60_000).toISOString() } };
    await saveProgress(other.db, theirs, NOW);
    setClock(() => fast(2 * 60_000));
    await receiveSyncedDocs([serverCopy(sent)], { serverNow: NOW.toISOString(), sentAt });
    await flushProgress();
    expect(activeDoc.value!.profile.avatar).toBe('dog');
    expect((await storedDoc(db, id)).profile).toMatchObject({
      avatar: 'dog',
      updatedAt: new Date(NOW.getTime() + 60_000).toISOString(),
    });
  });

  it('máy chạy giờ trước, tab này chưa biết lần dời của tab kia: gói và hành động chưa lưu của tab này được dời theo mốc của file', async () => {
    const other = await otherTab();
    setClock(() => fast());
    const { db } = await start({ openSavedFile: other.open });
    const id = await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    await flushProgress();
    const deviceId = activeDoc.value!.profile.updatedBy;
    // Tab kia đã nhận gói (dời tới fast(1 phút)) và lưu file; tab này đổi ảnh lúc fast(30 giây), chưa lưu
    const mine = activeDoc.value!;
    const shiftedDoc = {
      ...mine,
      profile: { ...mine.profile, updatedAt: real() },
      settings: { ...mine.settings, updatedAt: real() },
    };
    await saveProgress(other.db, shiftedDoc, NOW);
    await saveDeviceState(other.db, {
      ...emptyDeviceState(deviceId),
      profileIds: [id],
      clockOffsetMs: OFFSET,
      clockShiftedTo: fast(60_000).toISOString(),
    });
    setClock(() => fast(30_000));
    await updateProfile(id, { avatar: 'dog' });
    setClock(() => fast(2 * 60_000));
    await flushProgress();
    expect(activeDoc.value!.profile).toMatchObject({ avatar: 'dog', updatedAt: real(30_000) });
    expect(activeDoc.value!.settings.updatedAt).toBe(real());
    expect((await storedDoc(db, id)).profile.updatedAt).toBe(real(30_000));
  });

  it('máy chạy giờ trước, tab kia lưu sau bằng trạng thái máy cũ: dấu chưa dời của nó được dời theo mốc của tab này', async () => {
    const hub = channelHub();
    const other = await otherTab();
    setClock(() => fast());
    await start({ channel: hub.open(), openSavedFile: other.open });
    const id = await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    const sent = docsForSync()[0]!;
    setClock(() => fast(60_000));
    await receiveSyncedDocs([serverCopy(sent)], { serverNow: NOW.toISOString(), sentAt: fast() });
    await flushProgress();
    expect(activeDoc.value!.profile.updatedAt).toBe(real());
    // Tab kia (chưa biết lần dời) lưu ảnh đổi lúc fast(30 giây), dấu chưa dời, trạng thái máy không có mốc
    const deviceId = sent.profile.updatedBy;
    const theirs = { ...sent, profile: { ...sent.profile, avatar: 'dog', updatedAt: fast(30_000).toISOString() } };
    await saveProgress(other.db, theirs, NOW);
    await saveDeviceState(other.db, { ...emptyDeviceState(deviceId), profileIds: [id] });
    hub.emit({ type: 'saved', deleted: [] });
    await flushProgress();
    expect(activeDoc.value!.profile).toMatchObject({ avatar: 'dog', updatedAt: real(30_000) });
    // Gửi lên không còn dấu tương lai, mốc của tab này được giữ
    expect(docsForSync()[0]!.profile.updatedAt).toBe(real(30_000));
  });

  it('lưu xong thì báo tab khác', async () => {
    const hub = channelHub();
    const channel = hub.open();
    await start({ channel });
    await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    await flushProgress();
    expect(hub.sent).toEqual([{ type: 'saved', deleted: [] }]);
    disposeProgress();
    expect(channel.closed).toBe(true);
  });

  it('tab kia lưu: gộp từng hồ sơ (không mất kết quả tab nào), thêm hồ sơ mới, lấy trạng thái máy của file', async () => {
    const hub = channelHub();
    const other = await otherTab();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { db } = await start({ channel: hub.open(), openSavedFile: other.open });
    const id = await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    await recordLevelResult(level('ja-1', 1));
    const mine = activeDoc.value!;

    // Tab kia: cùng hồ sơ chơi màn khác, đổi cài đặt sau; thêm một hồ sơ mới
    const later = { updatedAt: '2026-11-19T10:00:00.000Z', updatedBy: 'id-1' };
    const theirs = recordLevel(mine, level('ja-2'), { deviceId: 'id-1', now: NOW, ageGroup: 'cay' });
    await saveProgress(other.db, { ...theirs, settings: { ...theirs.settings, showVietnamese: false, ...later } }, NOW);
    const fresh = newProfileDoc({ profileId: 'p-new', ...ctx, ageGroup: 'mam', avatar: 'dog' });
    await saveProgress(other.db, fresh, NOW);
    await other.db.run('INSERT INTO progress (profile_id, doc, updated_at) VALUES (?, ?, ?)', ['p-bad', '{hỏng', 'x']);
    await saveDeviceState(other.db, {
      ...emptyDeviceState('id-1'),
      profileIds: [id, 'p-new'],
      nicknames: { 'p-new': 'Bin' },
      lastSubject: { [id]: 'en' },
      hints: { safariSaveShown: true },
      playExtra: { [id]: { day: '2026-11-19', minutes: 20 } },
    });

    // Tab kia sửa lúc 10:00 nên giờ máy đã qua 10:00 (dấu sửa muộn hơn giờ đọc bị kẹp)
    setClock(() => new Date(later.updatedAt));
    hub.emit({ type: 'saved', deleted: [] });
    await flushProgress();

    expect(Object.keys(activeDoc.value!.levels).sort()).toEqual(['ja-1', 'ja-2']);
    expect(settings.showVietnamese).toBe(false);
    expect(progress.profiles.map((p) => [p.id, p.nickname])).toEqual([
      [id, ''],
      ['p-new', 'Bin'],
    ]);
    expect(progress).toMatchObject({ lastSubject: 'en', safariSaveShown: true, activeProfileId: id });
    expect(playExtraToday('2026-11-19')).toBe(20);
    // Gói hỏng trong file: giữ bản gốc ở DB tab này
    expect((await readCorruptRows(db)).map((r) => [r.profile_id, r.raw])).toEqual([['p-bad', '{hỏng']]);

    // Báo lại lần nữa mà không có gì mới thì không ghi
    const run = vi.spyOn(db, 'run');
    hub.emit({ type: 'saved', deleted: [] });
    await flushProgress();
    expect(run).not.toHaveBeenCalled();
    run.mockRestore();

    // Lần lưu sau của tab này mang theo phần đã gộp
    spendHint();
    await flushProgress();
    expect(Object.keys((await storedDoc(db, id)).levels).sort()).toEqual(['ja-1', 'ja-2']);
    expect((await readDeviceState(db))!.profileIds).toEqual([id, 'p-new']);
  });

  it('tab kia quên dấu xoá (đăng nhập lại sau "Xoá dữ liệu trên máy này"): dấu cũ của tab này không làm hồ sơ mất lại', async () => {
    const hub = channelHub();
    const other = await otherTab();
    const { db } = await start({ channel: hub.open(), openSavedFile: other.open });
    const id = await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    await deleteProfile(id);
    await flushProgress();
    // Tab kia: đăng nhập lại, nhận hồ sơ từ máy chủ, quên dấu xoá cũ
    await saveProgress(other.db, newProfileDoc({ profileId: id, ...ctx, ageGroup: 'cay', avatar: 'cat' }), NOW);
    const later = '2026-11-19T09:00:00.000Z';
    await saveDeviceState(other.db, { ...emptyDeviceState('id-1'), profileIds: [id], forgotDeletedAt: later });
    hub.emit({ type: 'saved', deleted: [] });
    await flushProgress();
    expect(progress.profiles.map((p) => p.id)).toEqual([id]);
    // Tab này lưu tiếp: không ghi lại dấu xoá, không xoá gói
    spendHint();
    await flushProgress();
    expect((await readDeviceState(db))!).toMatchObject({ deleted: {}, forgotDeletedAt: later });
    expect((await readProgressRows(db, ctx)).map((r) => r.id)).toEqual([id]);
    // Xoá sau lần quên vẫn giữ dấu
    setClock(() => new Date('2026-11-19T10:00:00Z'));
    await deleteProfile(id);
    await flushProgress();
    expect(Object.keys((await readDeviceState(db))!.deleted)).toEqual([id]);
    // Quên dấu xoá ở tab này (không có dấu thì thôi)
    await forgetDeletedProfiles();
    await forgetDeletedProfiles();
    expect((await readDeviceState(db))!).toMatchObject({ deleted: {}, forgotDeletedAt: '2026-11-19T10:00:00.000Z' });
  });

  it('tab kia xoá hồ sơ: bỏ khỏi tab này; gói bản mới hơn thành chỉ đọc; chưa có file thì thôi', async () => {
    const hub = channelHub();
    const other = await otherTab();
    let file: (() => Promise<Db>) | null = null;
    const { db } = await start({ channel: hub.open(), openSavedFile: async () => (file ? file() : null) });
    const a = await createProfile({ ageGroup: 'cay', avatar: 'cat', nickname: 'A' });
    const b = await createProfile({ ageGroup: 'mam', avatar: 'dog' });
    await setLastSubject('it');
    await flushProgress();

    const newer = { ...newProfileDoc({ profileId: a, ...ctx, ageGroup: 'cay', avatar: 'cat' }), schema: 7 };
    await other.db.run('INSERT INTO progress (profile_id, doc, updated_at) VALUES (?, ?, ?)', [
      a,
      JSON.stringify(newer),
      'x',
    ]);
    file = other.open;
    hub.emit({ type: 'saved', deleted: [b] });
    await flushProgress();
    expect(progress.profiles.map((p) => [p.id, p.readOnly])).toEqual([[a, true]]);
    // Hồ sơ đang chơi bị xoá, còn một hồ sơ thì vào thẳng hồ sơ đó
    expect(progress.activeProfileId).toBe(a);
    expect(progress.readOnly).toBe(true);
    const rows = (await readProgressRows(db, ctx)).map((r) => [r.id, r.kind]);
    expect(rows.sort()).toEqual([
      [a, 'newer'],
      [b, 'ok'],
    ]);

    // Lần lưu sau: bỏ hồ sơ đã xoá, giữ nguyên gói bản mới hơn
    await markSafariSaveShown();
    await flushProgress();
    expect((await readProgressRows(db, ctx)).map((r) => [r.id, r.kind])).toEqual([[a, 'newer']]);
    expect((await readDeviceState(db))!.nicknames).toEqual({ [a]: 'A' });

    // Đã chỉ đọc thì bỏ qua lần gộp sau
    hub.emit({ type: 'saved', deleted: [] });
    await flushProgress();
    expect(progress.readOnly).toBe(true);
  });

  it('hai tab cùng máy cùng dùng Đèn Pin / nhận quảng cáo trước khi nghe nhau: không mất lần nào (Yêu cầu 12.2, 9.2)', async () => {
    const device = fakeDevice();
    await start(await device.tab('a'));
    const id = await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    await flushProgress();
    const B = await otherStore();
    await B.initProgress(await device.tab('b'));
    expect(B.progress.deviceId).toBe(progress.deviceId);

    // Cả hai tab dùng một Đèn Pin trong cùng một nhịp, chưa tab nào lưu
    expect(spendHint()).toBe(true);
    expect(B.spendHint()).toBe(true);
    await Promise.all([flushProgress(), B.flushProgress()]);
    await Promise.all([flushProgress(), B.flushProgress()]);
    expect(hintsLeft.value).toBe(1);
    expect(B.hintsLeft.value).toBe(1);
    const stored = await device.read((db) => readProgressRows(db, ctx));
    expect(stored[0]).toMatchObject({ id, kind: 'ok' });
    expect(stored[0]!.kind === 'ok' && hintCount(stored[0]!.doc)).toBe(1);

    await Promise.all([addAdHintsToActive(), B.addAdHintsToActive()]);
    await Promise.all([flushProgress(), B.flushProgress()]);
    expect(hintsLeft.value).toBe(7);
    expect(B.hintsLeft.value).toBe(7);
  });

  it('hai tab cùng ôn trước khi nghe nhau: thẻ ôn của cả hai đều còn, cùng mã lượt chỉ đếm một lần (review-srs §3.3)', async () => {
    const device = fakeDevice();
    await start(await device.tab('a'));
    await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    await flushProgress();
    const B = await otherStore();
    await B.initProgress(await device.tab('b'));

    const part1 = (firstTry: string[]) => ({ levelId: 'review-2026-11-19-0-1', stars: 3, firstTry, wrong: [] });
    await Promise.all([recordLevelResult(part1(['en-apple'])), B.recordLevelResult(part1(['en-dog', 'en-cat']))]);
    await Promise.all([flushProgress(), B.flushProgress()]);
    await Promise.all([flushProgress(), B.flushProgress()]);
    const stored = await device.read((db) => readProgressRows(db, ctx));
    const doc = stored[0]!.kind === 'ok' ? stored[0]!.doc : null;
    expect(Object.keys(doc!.srs).sort()).toEqual(['en-apple', 'en-cat', 'en-dog']);
    // Hai tab lập kế hoạch từ cùng một gói nên cùng mã lượt `…-0-1`: lượt đó đã đếm thì lần ghi sau (gộp lại) không đếm nữa
    expect(doc!.byDevice[progress.deviceId]!.review.runs).toBe(1);
    expect(Object.keys(activeDoc.value!.srs).sort()).toEqual(['en-apple', 'en-cat', 'en-dog']);

    // Lượt kế tiếp (mã mang số lượt mới) được đếm ở bất kỳ tab nào
    await B.recordLevelResult({ levelId: 'review-2026-11-19-1-1', stars: 3, firstTry: ['en-sun'], wrong: [] });
    await Promise.all([flushProgress(), B.flushProgress()]);
    expect(B.activeDoc.value!.byDevice[progress.deviceId]!.review.runs).toBe(2);
  });

  it('tab vừa mở lỡ tin "saved" rồi lưu: không ghi đè kết quả tab kia vừa lưu', async () => {
    const device = fakeDevice();
    await start(await device.tab('a'));
    const id = await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    await flushProgress();
    const B = await otherStore();
    await B.initProgress(await device.tab('b', { channel: null }));

    await recordLevelResult(level('ja-1'));
    B.spendHint();
    await B.flushProgress();

    const rows = await device.read((db) => readProgressRows(db, ctx));
    const doc = rows[0]!.kind === 'ok' ? rows[0]!.doc : null;
    expect(doc!.levels['ja-1']?.bestStars).toBe(3);
    expect(hintCount(doc!)).toBe(2);
    expect(B.activeDoc.value!.levels['ja-1']).toBeDefined();
    expect(B.progress.activeProfileId).toBe(id);
  });

  it('hồ sơ đã xoá không sống lại khi tab kia (lỡ tin) còn giữ, dùng và lưu nó (CC-19)', async () => {
    const device = fakeDevice();
    await start(await device.tab('a'));
    const p = await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    const q = await createProfile({ ageGroup: 'mam', avatar: 'dog' });
    await flushProgress();
    const B = await otherStore();
    await B.initProgress(await device.tab('b', { channel: null }));

    await deleteProfile(p);
    await B.selectProfile(p);
    B.spendHint();
    await B.flushProgress();

    expect(B.progress.profiles.map((x) => x.id)).toEqual([q]);
    const rows = await device.read((db) => readProgressRows(db, ctx));
    expect(rows.map((r) => r.id)).toEqual([q]);
    const state = await device.read(readDeviceState);
    expect(Object.keys(state!.deleted)).toEqual([p]);

    spendHint();
    await flushProgress();
    expect(progress.profiles.map((x) => x.id)).toEqual([q]);
  });

  it('xoá biệt danh ở tab kia thì không bị tab này viết lại', async () => {
    const device = fakeDevice();
    await start(await device.tab('a'));
    const id = await createProfile({ ageGroup: 'cay', avatar: 'cat', nickname: 'Bông' });
    await flushProgress();
    const B = await otherStore();
    await B.initProgress(await device.tab('b'));
    await B.updateProfile(id, { nickname: '' });
    await B.flushProgress();
    await flushProgress();
    expect(progress.profiles[0]!.nickname).toBe('');
    await setLastSubject('ja');
    await flushProgress();
    expect((await device.read(readDeviceState))!.nicknames).toEqual({});
  });

  it('file có device_state / gói của bản mới hơn, bản gốc hỏng: tab này lưu cả file vẫn giữ nguyên, lấy bản mới nhất', async () => {
    const device = fakeDevice();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await start(await device.tab('a'));
    const id = await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    await flushProgress();
    const newerDevice = JSON.stringify({ ...emptyDeviceState('d-new'), schema: 2, profileIds: [id], lạ: 1 });
    const newerDoc = (n: number) =>
      JSON.stringify({ ...newProfileDoc({ profileId: 'p-new', ...ctx, ageGroup: 'mam', avatar: 'x' }), schema: 7, n });
    await device.write(async (db) => {
      await saveRawDeviceState(db, newerDevice);
      await saveRawProgress(db, 'p-new', newerDoc(1), NOW);
      await db.run('INSERT INTO progress_corrupt (profile_id, raw, saved_at) VALUES (?, ?, ?)', ['p-old', '{cũ', 't']);
    });
    spendHint();
    await flushProgress();
    expect(progress.profiles.map((p) => [p.id, p.readOnly])).toEqual([
      [id, false],
      ['p-new', true],
    ]);
    const raw = (db: Db, sql: string) => db.get<{ doc: string }>(sql).then((row) => row!.doc);
    expect(await device.read((db) => raw(db, 'SELECT doc FROM device_state'))).toBe(newerDevice);
    expect(await device.read((db) => raw(db, "SELECT doc FROM progress WHERE profile_id = 'p-new'"))).toBe(newerDoc(1));
    expect((await device.read(readCorruptRows)).map((r) => r.profile_id)).toEqual(['p-old']);

    // Bản mới hơn sửa tiếp gói của nó: tab này lưu thì mang bản mới nhất, không phải bản đọc lúc trước
    await device.write((db) => saveRawProgress(db, 'p-new', newerDoc(2), NOW));
    spendHint();
    await flushProgress();
    expect(await device.read((db) => raw(db, "SELECT doc FROM progress WHERE profile_id = 'p-new'"))).toBe(newerDoc(2));
    expect(hintCount(activeDoc.value!)).toBe(1);
  });

  it('hai tab cùng thêm hồ sơ lúc 3/4: sau khi gộp vẫn tối đa 4 (CC-2)', async () => {
    const device = fakeDevice();
    await start(await device.tab('a'));
    for (let i = 0; i < MAX_PROFILES - 1; i++) await createProfile({ ageGroup: 'cay', avatar: `a${i}` });
    await flushProgress();
    const B = await otherStore();
    await B.initProgress(await device.tab('b', { channel: null }));
    await createProfile({ ageGroup: 'cay', avatar: 'của-a' });
    await B.createProfile({ ageGroup: 'cay', avatar: 'của-b' });
    expect(B.progress.profiles).toHaveLength(MAX_PROFILES);
    await flushProgress();
    await B.flushProgress();
    expect(B.progress.profiles).toHaveLength(MAX_PROFILES);
    expect(B.progress.profiles.map((p) => p.avatar)).not.toContain('của-b');
    const state = await device.read(readDeviceState);
    expect(state!.profileIds).toHaveLength(MAX_PROFILES);
    expect(await device.read((db) => readProgressRows(db, ctx))).toHaveLength(MAX_PROFILES);
  });

  it('hai tab cùng mở lần đầu với cài đặt bản cũ: chỉ một hồ sơ đầu (CC-4)', async () => {
    const device = fakeDevice();
    const legacy = JSON.stringify({ ...defaultSettings(), ageGroup: 'mam' });
    const storageA = memoryStorage({ [LEGACY_SETTINGS_KEY]: legacy });
    const storageB = memoryStorage({ [LEGACY_SETTINGS_KEY]: legacy });
    // Cả hai tab nạp DB khi file còn trống
    const depsA = await device.tab('a', { storage: storageA, channel: null });
    const depsB = await device.tab('b', { storage: storageB, channel: null });
    await start(depsA);
    const B = await otherStore();
    await B.initProgress(depsB);
    expect(B.progress.profiles.map((p) => p.id)).toEqual(progress.profiles.map((p) => p.id));
    expect(storageB.items.has(LEGACY_SETTINGS_KEY)).toBe(false);
    expect((await device.read(readDeviceState))!.profileIds).toHaveLength(1);
  });

  it('file có device_state hỏng: giữ bản gốc, dùng trạng thái máy của tab này', async () => {
    const device = fakeDevice();
    await start(await device.tab('a'));
    const id = await createProfile({ ageGroup: 'cay', avatar: 'cat', nickname: 'Na' });
    await flushProgress();
    await device.write((db) => db.run('UPDATE device_state SET doc = ? WHERE id = 1', ['{hỏng']));
    spendHint();
    await flushProgress();
    expect(progress.profiles[0]).toMatchObject({ id, nickname: 'Na' });
    expect(await device.read(readDeviceRow)).toMatchObject({ kind: 'ok', state: { nicknames: { [id]: 'Na' } } });
    expect((await device.read(readCorruptRows)).map((r) => [r.profile_id, r.raw])).toEqual([
      [DEVICE_STATE_BACKUP_ID, '{hỏng'],
    ]);
  });
});

describe('rương ngày (learning-loop việc 6.3)', () => {
  const DAY = dayKey(NOW);
  const [l1, l2] = regions.en[0]!.levels.map((l) => l.id);
  const task = (levelId: string) => ({ id: `level:${levelId}`, kind: 'level' as const, levelId });
  const mission = (done: string[]): Mission => ({ createdAt: NOW.toISOString(), tasks: [task(l1!), task(l2!)], done });
  const setMission = (m: Mission) => updateActiveDoc((d) => ({ ...d, missions: { [DAY]: m } }));

  it('việc cuối xong: rương vào gói trong cùng lần lưu kết quả, kho +1', async () => {
    const { db } = await start();
    const id = await createProfile({ ageGroup: 'choi', avatar: 'cat' });
    await setMission(mission([`level:${l1}`]));
    await recordLevelResult(level(l1!));
    expect(activeDoc.value!.claims).toBeUndefined();
    const before = hintsLeft.value;
    await recordLevelResult(level(l2!));
    // `recordLevelResult` chỉ chờ lần lưu của chính nó: gói trên máy đã có rương
    expect((await storedDoc(db, id)).claims).toEqual({ [`day:${DAY}`]: { at: NOW.toISOString(), hints: 1 } });
    expect(hintsLeft.value).toBe(before + 1);
    await recordLevelResult(level(l2!));
    expect(hintsLeft.value).toBe(before + 1);
  });

  it('việc cuối của ngày thứ 3 trong tuần (Mầm): rương ngày và rương tuần vào gói cùng lần lưu, kho +4 (learning-loop 8.2)', async () => {
    const { db } = await start();
    const id = await createProfile({ ageGroup: 'mam', avatar: 'cat' });
    const old = { at: NOW.toISOString(), hints: 1 };
    await updateActiveDoc((d) => ({ ...d, claims: { 'day:2026-11-16': old, 'day:2026-11-17': old } }));
    await setMission(mission([`level:${l1}`]));
    // Lượt đầu trong ngày đã nhận quà Đèn Pin của ngày, để chỉ đếm phần của rương
    await recordLevelResult(level(l1!));
    const before = hintsLeft.value;
    await recordLevelResult(level(l2!));
    expect((await storedDoc(db, id)).claims).toEqual({
      'day:2026-11-16': old,
      'day:2026-11-17': old,
      [`day:${DAY}`]: { at: NOW.toISOString(), hints: 1 },
      'week:2026-11-16': { at: NOW.toISOString(), hints: 3, decor: ['week-1'] },
    });
    expect(hintsLeft.value).toBe(before + 4);
  });

  it('Hạt không nhận rương', async () => {
    await start();
    await createProfile({ ageGroup: 'hat', avatar: 'cat' });
    await setMission(mission([`level:${l1}`]));
    await recordLevelResult(level(l2!));
    expect(activeDoc.value!.missions[DAY]!.done).toHaveLength(2);
    expect(activeDoc.value!.claims).toBeUndefined();
  });

  it('claimActiveRewards: nhận rương khi nhiệm vụ đủ (vd. nhờ gộp); không có gì mới thì không đổi gói', async () => {
    claimActiveRewards();
    await start();
    claimActiveRewards();
    await createProfile({ ageGroup: 'mam', avatar: 'cat' });
    await setMission(mission([`level:${l1}`]));
    const open = activeDoc.value;
    claimActiveRewards();
    expect(activeDoc.value).toBe(open);
    await setMission(mission([`level:${l1}`, `level:${l2}`]));
    claimActiveRewards();
    expect(Object.keys(activeDoc.value!.claims!)).toEqual([`day:${DAY}`]);
    const claimed = activeDoc.value;
    claimActiveRewards();
    expect(activeDoc.value).toBe(claimed);
  });

  it('việc không mở được ở bản app này tính là xong, cùng kiểm với thẻ nhiệm vụ (LL-Q19); thưởng Hạt Sáng giữ theo rương', async () => {
    await start();
    await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    // Trò Chơi tự do của bản app mới hơn: nội dung coi là còn, bản này không mở được
    const free = { id: 'free:en-future', kind: 'free' as const, subject: 'en' as const, game: 'future' as GameKind };
    const typing = { id: 'typing:typing-l1', kind: 'typing' as const, levelId: 'typing-l1' };
    const set = (tasks: Mission['tasks']) =>
      updateActiveDoc((d) => ({ ...d, missions: { [DAY]: { createdAt: '', tasks, done: [`level:${l1}`] } } }));
    await set([task(l1!), typing]);
    claimActiveRewards();
    expect(activeDoc.value!.claims).toBeUndefined();
    await set([task(l1!), free]);
    expect(missionComplete(activeDoc.value!.missions[DAY])).toBe(false);
    claimActiveRewards();
    expect(Object.keys(activeDoc.value!.claims!)).toEqual([`day:${DAY}`]);
    expect(dayXp(activeDoc.value!, DAY)).toBe(XP.mission);
  });
});
