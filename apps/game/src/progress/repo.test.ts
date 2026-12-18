import { afterEach, describe, expect, it, vi } from 'vitest';
import { recordLevel, type AgeGroup } from '@study/content';
import { useDatabase, type Db } from '../db';
import { openSqlJs } from '../db/sqljs';
import { migrate } from '../db/schema';
import { defaultSettings } from '../settings';
import { memoryDb, memoryStorage } from '../test/progress';
import {
  CHANNEL_NAME,
  DEFAULT_AVATAR,
  DEVICE_STATE_BACKUP_ID,
  LEGACY_SETTINGS_KEY,
  LOCK_NAME,
  cleanNickname,
  deleteProgress,
  emptyDeviceState,
  extraMinutesOn,
  isQuotaError,
  keepCorrupt,
  loadDeviceState,
  loadProfiles,
  newId,
  newProfileDoc,
  openChannel,
  openSavedFile,
  parseDeviceState,
  readCorruptRows,
  readDeviceRow,
  readDeviceState,
  readLegacySettings,
  readProgressRows,
  requestPersist,
  saveDeviceState,
  saveProgress,
  saveRawDeviceState,
  toGameDoc,
  webLock,
  type GameDoc,
} from './repo';

const NOW = new Date('2026-11-19T08:00:00Z');
const ctx = { deviceId: 'dev-1', now: NOW };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const doc = (profileId = 'p1', ageGroup: AgeGroup = 'choi'): GameDoc =>
  newProfileDoc({ profileId, deviceId: 'dev-1', now: NOW, ageGroup, avatar: 'cat' });

async function insertRaw(db: Db, id: string, raw: string) {
  await db.run('INSERT INTO progress (profile_id, doc, updated_at) VALUES (?, ?, ?)', [id, raw, NOW.toISOString()]);
}

afterEach(() => {
  useDatabase(null);
  vi.restoreAllMocks();
});

describe('newId', () => {
  it('dùng randomUUID khi có', () => {
    expect(
      newId({ randomUUID: () => 'a-b-c-d-e', getRandomValues: (a) => a } as Pick<
        Crypto,
        'getRandomValues' | 'randomUUID'
      >),
    ).toBe('a-b-c-d-e');
    expect(newId()).toMatch(UUID);
  });

  it('không có randomUUID (http trong mạng nhà) thì tự ghép UUID v4 từ getRandomValues', () => {
    const fill = <T extends ArrayBufferView | null>(a: T) => {
      (a as unknown as Uint8Array).fill(0xff);
      return a;
    };
    const id = newId({ getRandomValues: fill } as Pick<Crypto, 'getRandomValues'>);
    expect(id).toMatch(UUID);
    expect(id).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
  });
});

describe('biệt danh', () => {
  it('bỏ khoảng trắng hai đầu, tối đa 12 ký tự (kể cả chữ có dấu, emoji)', () => {
    expect(cleanNickname('  Bé Na  ')).toBe('Bé Na');
    expect(cleanNickname('Nguyễn Văn Bình An')).toBe('Nguyễn Văn B');
    expect(cleanNickname('🐱'.repeat(15))).toBe('🐱'.repeat(12));
    expect(cleanNickname(undefined)).toBe('');
  });
});

describe('trạng thái máy', () => {
  it('không đọc được (thiếu deviceId, sai kiểu) thì null', () => {
    expect(parseDeviceState(null)).toBeNull();
    expect(parseDeviceState([])).toBeNull();
    expect(parseDeviceState({ deviceId: '' })).toBeNull();
    expect(parseDeviceState({ deviceId: 3 })).toBeNull();
  });

  it('giữ trường đúng, bỏ phần tử hỏng', () => {
    const state = parseDeviceState({
      deviceId: 'd',
      profileIds: ['a', 'b', 'a', 3],
      activeProfileId: 'b',
      nicknames: { a: 'Na', b: 5 },
      hints: { safariSaveShown: true },
      lastSubject: { a: 'ja', b: 'xx', c: 'chess' },
      lastIsland: { a: 'chess', b: 'xiangqi', c: 'it', d: 'xx', e: 3 },
      playExtra: {
        a: { day: '2026-11-19', minutes: 20 },
        b: { day: '2026-13-01', minutes: 20 },
        c: { day: '2026-11-19', minutes: 0 },
        d: { day: '2026-11-19', minutes: 1.5 },
        e: 20,
      },
      typingClock: {
        a: { on: true, best: { 'typing-l1': 41_500, 'typing-l2': 0, 'typing-l3': 'x', 'typing-l4': -3 } },
        b: { on: 'yes', best: [] },
        c: 1,
      },
      deleted: { gone: '2026-11-19T08:00:00.000Z', bad: 3 },
    });
    expect(state).toEqual({
      schema: 1,
      deviceId: 'd',
      profileIds: ['a', 'b'],
      activeProfileId: 'b',
      nicknames: { a: 'Na' },
      hints: { safariSaveShown: true },
      // `lastSubject` chỉ giữ đảo bộ từ; `lastIsland` giữ cả đảo cờ (spec `chess` CH-Q42 câu 2)
      lastSubject: { a: 'ja' },
      lastIsland: { a: 'chess', b: 'xiangqi', c: 'it' },
      playExtra: { a: { day: '2026-11-19', minutes: 20 } },
      typingClock: { a: { on: true, best: { 'typing-l1': 41_500 } }, b: { on: false, best: {} } },
      deleted: { gone: '2026-11-19T08:00:00.000Z' },
    });
    expect(parseDeviceState({ deviceId: 'd', hints: 1, nicknames: [], profileIds: 'a' })).toEqual(
      emptyDeviceState('d'),
    );
  });

  it('biệt danh đọc từ bộ nhớ máy cũng được gọt như lúc nhập (bỏ khoảng trắng hai đầu, tối đa 12 ký tự)', () => {
    const state = parseDeviceState({ deviceId: 'd', nicknames: { a: '  Bông  ', b: 'Một Hai Ba Bốn Năm' } });
    expect(state!.nicknames).toEqual({ a: 'Bông', b: 'Một Hai Ba B' });
  });

  it('bản lưu trước CC-26 (chưa có playExtra, dấu xoá) đọc ra trống', () => {
    const old = { schema: 1, deviceId: 'd', profileIds: [], activeProfileId: null, nicknames: {}, lastSubject: {} };
    expect(parseDeviceState(old)).toMatchObject({ playExtra: {}, typingClock: {}, deleted: {}, lastIsland: {} });
    // `lastIsland` hỏng (không phải object) cũng đọc ra trống
    expect(parseDeviceState({ ...old, lastIsland: ['chess'] })!.lastIsland).toEqual({});
  });

  it('phút chơi thêm chỉ tính trong ngày ghi', () => {
    const state = { playExtra: { a: { day: '2026-11-19', minutes: 20 } } };
    expect(extraMinutesOn(state, 'a', '2026-11-19')).toBe(20);
    expect(extraMinutesOn(state, 'a', '2026-11-20')).toBe(0);
    expect(extraMinutesOn(state, 'b', '2026-11-19')).toBe(0);
  });

  it('lần đầu tạo deviceId ngẫu nhiên và lưu; mở lại vẫn là deviceId đó', async () => {
    const db = await memoryDb();
    const first = await loadDeviceState(db, () => 'dev-new');
    expect(first).toEqual({ state: emptyDeviceState('dev-new'), readOnly: false });
    const run = vi.spyOn(db, 'run');
    expect(await loadDeviceState(db, () => 'khác')).toEqual(first);
    // Không đổi gì thì không ghi lại
    expect(run).not.toHaveBeenCalled();
  });

  it('device_state hỏng: giữ bản gốc trong progress_corrupt, warn không kèm nội dung, tạo máy mới giữ mọi hồ sơ', async () => {
    const db = await memoryDb();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await saveProgress(db, doc('p1'), NOW);
    for (const raw of ['{hỏng', JSON.stringify({ schema: 1, nicknames: { p1: 'Bông' } })]) {
      await db.run('INSERT OR REPLACE INTO device_state (id, doc) VALUES (1, ?)', [raw]);
      expect(await readDeviceRow(db)).toEqual({ kind: 'invalid', raw });
      expect(await readDeviceState(db)).toBeNull();
      const { state, readOnly } = await loadDeviceState(db, () => 'dev-2', NOW);
      expect(readOnly).toBe(false);
      expect(state.deviceId).toBe('dev-2');
      expect(state.profileIds).toEqual(['p1']);
      expect((await readDeviceState(db))!.deviceId).toBe('dev-2');
    }
    expect(await readCorruptRows(db)).toEqual([
      { profile_id: DEVICE_STATE_BACKUP_ID, raw: '{hỏng', saved_at: NOW.toISOString() },
      {
        profile_id: DEVICE_STATE_BACKUP_ID,
        raw: JSON.stringify({ schema: 1, nicknames: { p1: 'Bông' } }),
        saved_at: NOW.toISOString(),
      },
    ]);
    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn.mock.calls[0]![0]).not.toContain('hỏng');
    expect(warn.mock.calls[1]![0]).not.toContain('Bông');
  });

  it('device_state của bản mới hơn: đọc tạm phần hiểu được, chỉ đọc, không bao giờ bị ghi đè (kể cả trường lạ)', async () => {
    const db = await memoryDb();
    await saveProgress(db, doc('p1'), NOW);
    const newer = { ...emptyDeviceState('d'), schema: 2, nicknames: { p1: 'Na' }, lạ: { giữ: true } };
    const raw = JSON.stringify(newer);
    await saveRawDeviceState(db, raw);
    expect(await readDeviceRow(db)).toMatchObject({ kind: 'newer', raw, state: { deviceId: 'd' } });
    const run = vi.spyOn(db, 'run');
    const loaded = await loadDeviceState(db, () => 'không-dùng');
    expect(loaded.readOnly).toBe(true);
    expect(loaded.state).toMatchObject({ deviceId: 'd', profileIds: ['p1'], nicknames: { p1: 'Na' } });
    expect(run).not.toHaveBeenCalled();
    expect(await saveDeviceState(db, emptyDeviceState('khác'))).toBe(false);
    expect((await db.get<{ doc: string }>('SELECT doc FROM device_state'))!.doc).toBe(raw);

    // Bản mới hơn mà không đọc được phần nào: dùng máy mới trong phiên, vẫn không ghi đè
    await saveRawDeviceState(db, JSON.stringify({ schema: 9 }));
    expect(await readDeviceRow(db)).toMatchObject({ kind: 'newer', state: null });
    expect(await readDeviceState(db)).toBeNull();
    expect((await loadDeviceState(db, () => 'tạm')).state.deviceId).toBe('tạm');
    expect(JSON.parse((await db.get<{ doc: string }>('SELECT doc FROM device_state'))!.doc)).toEqual({ schema: 9 });
  });

  it('chưa có device_state thì readDeviceRow là none', async () => {
    expect(await readDeviceRow(await memoryDb())).toEqual({ kind: 'none' });
  });

  it('khớp danh sách với bảng progress: bỏ mã không còn gói, thêm gói chưa có, bỏ hồ sơ đang chơi đã mất', async () => {
    const db = await memoryDb();
    await saveProgress(db, doc('p1'), NOW);
    await saveProgress(db, doc('p2'), NOW);
    await saveDeviceState(db, { ...emptyDeviceState('d'), profileIds: ['p2', 'gone'], activeProfileId: 'gone' });
    const { state } = await loadDeviceState(db);
    expect(state.profileIds).toEqual(['p2', 'p1']);
    expect(state.activeProfileId).toBeNull();
    const again = await loadDeviceState(db);
    expect(again.state).toEqual(state);
  });
});

describe('gói tiến độ', () => {
  it('hồ sơ mới: tốc độ đọc theo nhóm tuổi, nhóm tuổi trong cài đặt khớp hồ sơ', () => {
    const mam = doc('p1', 'mam');
    expect(mam.settings.rate).toBe(0.8);
    expect(mam.settings.ageGroup).toBe('mam');
    expect(mam.profile).toMatchObject({ ageGroup: 'mam', avatar: 'cat', updatedBy: 'dev-1' });
    const custom = newProfileDoc({
      ...ctx,
      profileId: 'p2',
      ageGroup: 'cay',
      avatar: 'a',
      settings: defaultSettings(),
    });
    expect(custom.settings.ageGroup).toBe('cay');
  });

  it('cài đặt trong gói được đọc theo Settings của game, nhóm tuổi theo hồ sơ', () => {
    const base = doc('p1', 'mam');
    const raw = { ...base, settings: { rate: 9, ageGroup: 'cay', lạ: 1, updatedAt: 'x', updatedBy: 'y' } };
    const game = toGameDoc(raw as unknown as Parameters<typeof toGameDoc>[0]);
    expect(game.settings).toEqual({ ...defaultSettings(), ageGroup: 'mam', rate: 1.5, updatedAt: 'x', updatedBy: 'y' });
  });

  it('cài đặt mới của gói 4 hợp nhóm thì giữ khi đọc gói', () => {
    const base = doc('p1', 'choi');
    const ok = { ...base, settings: { ...base.settings, playLimit: 45, playExtra: 15, littleQwerty: false } };
    expect(toGameDoc(ok).settings).toMatchObject({ playLimit: 45, playExtra: 15, littleQwerty: false });
  });

  it('gói 4 có typingBest, decor, cài đặt mới: ghi rồi đọc lại y nguyên', async () => {
    const db = await memoryDb();
    const base = doc('p1', 'mam');
    const full: GameDoc = {
      ...base,
      settings: { ...base.settings, playLimit: 20, playExtra: 10, littleQwerty: false },
      typingBest: { wpm: 12, accuracy: 0.9, at: NOW.toISOString() },
      decor: { bonus: { b1: NOW.toISOString() }, room: { floor: 'rug', updatedAt: NOW.toISOString(), updatedBy: 'd' } },
    };
    expect(await saveProgress(db, full, NOW)).toBe(true);
    expect(await readProgressRows(db, ctx)).toEqual([{ id: 'p1', kind: 'ok', doc: full }]);
  });

  it('dấu sửa ở tương lai (máy từng chạy giờ trước) kẹp về giờ đọc', async () => {
    const db = await memoryDb();
    const base = doc('p1');
    const ahead = { updatedAt: '2027-06-01T00:00:00.000Z', updatedBy: 'dev-2' };
    await saveProgress(db, { ...base, settings: { ...base.settings, ...ahead } }, NOW);
    const [row] = await readProgressRows(db, ctx);
    expect(row!.kind === 'ok' && row!.doc.settings).toMatchObject({ updatedAt: NOW.toISOString(), updatedBy: 'dev-2' });
  });

  it('ghi rồi đọc lại; ghi lần hai thì cập nhật dòng cũ; xoá được', async () => {
    const db = await memoryDb();
    const first = doc('p1');
    expect(await saveProgress(db, first, NOW)).toBe(true);
    const played = recordLevel(
      first,
      { levelId: 'ja-1', stars: 3, firstTry: [], wrong: [] },
      { ...ctx, ageGroup: 'choi' },
    );
    expect(await saveProgress(db, played, NOW)).toBe(true);
    const rows = await readProgressRows(db, ctx);
    expect(rows).toEqual([{ id: 'p1', kind: 'ok', doc: played }]);
    await deleteProgress(db, 'p1');
    expect(await readProgressRows(db, ctx)).toEqual([]);
  });

  it('hồ sơ Hạt: gói schema 6, đọc chậm 0,8; ghi rồi đọc lại y nguyên (AB-Q14, phase-2 P2-Q28)', async () => {
    const db = await memoryDb();
    const hat = doc('p1', 'hat');
    expect(hat).toMatchObject({ schema: 6, settings: { rate: 0.8, ageGroup: 'hat' } });
    expect(await saveProgress(db, hat, NOW)).toBe(true);
    expect(await readProgressRows(db, ctx)).toEqual([{ id: 'p1', kind: 'ok', doc: hat }]);
  });

  it('gói bản 1 (MVP) trong SQLite được nâng lên bản 5 khi đọc, có lịch ôn từ bộ đếm; lần ghi sau lưu bản 5', async () => {
    const db = await memoryDb();
    const counters = { plays: {}, minutes: {}, hintsUsed: 0, adHints: 0 };
    const v1: Record<string, unknown> = {
      ...doc('p1'),
      schema: 1,
      byDevice: { 'dev-1': { ...counters, items: { 'en-cat': { seen: 2, wrong: 1, lastDay: '2026-11-10' } } } },
    };
    delete v1.srs;
    await insertRaw(db, 'p1', JSON.stringify(v1));
    const [row] = await readProgressRows(db, ctx);
    expect(row).toMatchObject({ kind: 'ok', doc: { schema: 6 } });
    const loaded = (row as { doc: GameDoc }).doc;
    expect(loaded.srs).toEqual({
      'en-cat': {
        due: '2026-11-11',
        ivl: 1,
        ease: 250,
        lapses: 0,
        updatedAt: '1970-01-01T00:00:00.000Z',
        updatedBy: '',
      },
    });
    expect(loaded.byDevice['dev-1']!.review).toEqual({ runs: 0, cards: {} });
    // Đọc không ghi gì; lần lưu sau ghi bản 5
    const before = await db.get<{ doc: string }>('SELECT doc FROM progress WHERE profile_id = ?', ['p1']);
    expect(JSON.parse(before!.doc).schema).toBe(1);
    expect(await saveProgress(db, loaded, NOW)).toBe(true);
    const after = await db.get<{ doc: string }>('SELECT doc FROM progress WHERE profile_id = ?', ['p1']);
    expect(JSON.parse(after!.doc)).toMatchObject({ schema: 6, srs: loaded.srs });
  });

  it('gói của bản game mới hơn: đọc tạm phần hiểu được, chỉ đọc, không bao giờ bị ghi đè', async () => {
    const db = await memoryDb();
    const newer = {
      ...doc('p1', 'cay'),
      schema: 7,
      levels: { 'ja-1': { bestStars: 2, firstDoneAt: NOW.toISOString() } },
    };
    await insertRaw(db, 'p1', JSON.stringify(newer));
    await insertRaw(db, 'p2', JSON.stringify({ schema: 8, profileId: 'p2' }));
    const loaded = await loadProfiles(db, ctx);
    expect(loaded.map((p) => [p.id, p.readOnly])).toEqual([
      ['p1', true],
      ['p2', true],
    ]);
    expect(loaded[0]!.doc.levels['ja-1']?.bestStars).toBe(2);
    expect(loaded[0]!.doc.profile.ageGroup).toBe('cay');
    // Phần không đọc được thì gói trống cùng mã
    expect(loaded[1]!.doc).toMatchObject({ profileId: 'p2', levels: {}, profile: { avatar: DEFAULT_AVATAR } });

    expect(await saveProgress(db, doc('p1'), NOW)).toBe(false);
    const row = await db.get<{ doc: string }>('SELECT doc FROM progress WHERE profile_id = ?', ['p1']);
    expect(JSON.parse(row!.doc).schema).toBe(7);
  });

  it('gói hỏng: chép bản gốc vào progress_corrupt, thay bằng gói trống, console.warn chỉ có mã hồ sơ', async () => {
    const db = await memoryDb();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await insertRaw(db, 'p1', '{hỏng');
    await insertRaw(db, 'p2', JSON.stringify(doc('khác')));
    await saveProgress(db, doc('p3'), NOW);
    const loaded = await loadProfiles(db, ctx);

    expect(loaded.map((p) => [p.id, p.readOnly])).toEqual([
      ['p1', false],
      ['p2', false],
      ['p3', false],
    ]);
    expect(loaded[0]!.doc).toMatchObject({ profileId: 'p1', levels: {}, profile: { ageGroup: 'choi' } });
    const corrupt = await db.all<{ profile_id: string; raw: string }>('SELECT profile_id, raw FROM progress_corrupt');
    expect(corrupt).toEqual([
      { profile_id: 'p1', raw: '{hỏng' },
      { profile_id: 'p2', raw: JSON.stringify(doc('khác')) },
    ]);
    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn.mock.calls[0]![0]).toContain('p1');
    expect(warn.mock.calls[0]![0]).not.toContain('hỏng');
    // Lần mở sau đọc được gói trống, không chép thêm
    expect((await readProgressRows(db, ctx)).every((row) => row.kind === 'ok')).toBe(true);
  });
});

describe('bản gốc không đọc được', () => {
  it('keepCorrupt giữ một lần mỗi bản (cùng mã, cùng nội dung)', async () => {
    const db = await memoryDb();
    const row = { profile_id: 'p1', raw: '{hỏng', saved_at: 't1' };
    await keepCorrupt(db, row);
    await keepCorrupt(db, { ...row, saved_at: 't2' });
    await keepCorrupt(db, { ...row, raw: '{khác' });
    expect(await readCorruptRows(db)).toEqual([row, { ...row, raw: '{khác' }]);
  });
});

describe('cài đặt bản cũ (CC-4)', () => {
  it('không có kho / không có khoá thì null; có khoá thì đọc, JSON hỏng thì mặc định', () => {
    expect(readLegacySettings(null)).toBeNull();
    expect(readLegacySettings(memoryStorage())).toBeNull();
    const saved = { ...defaultSettings(), ageGroup: 'mam', rate: 0.85 };
    expect(readLegacySettings(memoryStorage({ [LEGACY_SETTINGS_KEY]: JSON.stringify(saved) }))).toEqual(saved);
    expect(readLegacySettings(memoryStorage({ [LEGACY_SETTINGS_KEY]: '{hỏng' }))).toEqual(defaultSettings());
  });
});

describe('lỗi hết chỗ', () => {
  it('nhận QuotaExceededError, không nhận lỗi khác', () => {
    expect(isQuotaError(new DOMException('đầy', 'QuotaExceededError'))).toBe(true);
    expect(isQuotaError(new DOMException('khác', 'AbortError'))).toBe(false);
    expect(isQuotaError(new Error('QuotaExceededError'))).toBe(false);
  });
});

describe('kênh giữa các tab', () => {
  it('không có BroadcastChannel thì null', () => {
    expect(openChannel(null)).toBeNull();
  });

  it('gửi / nhận tin "saved", bỏ tin lạ, đóng được', () => {
    const made: {
      name: string;
      postMessage: ReturnType<typeof vi.fn>;
      close: ReturnType<typeof vi.fn>;
      onmessage: unknown;
    }[] = [];
    class Fake {
      name: string;
      postMessage = vi.fn();
      close = vi.fn();
      onmessage: ((event: MessageEvent) => void) | null = null;
      constructor(name: string) {
        this.name = name;
        made.push(this);
      }
    }
    const channel = openChannel(Fake)!;
    const fake = made[0]!;
    expect(fake.name).toBe(CHANNEL_NAME);
    channel.post({ type: 'saved', deleted: ['p1'] });
    expect(fake.postMessage).toHaveBeenCalledWith({ type: 'saved', deleted: ['p1'] });

    const handler = vi.fn();
    channel.listen(handler);
    const deliver = (data: unknown) =>
      (fake.onmessage as (e: MessageEvent) => void)(new MessageEvent('message', { data }));
    deliver({ type: 'saved', deleted: ['p2', 3] });
    deliver({ type: 'saved' });
    deliver({ type: 'khác' });
    deliver('saved');
    expect(handler.mock.calls).toEqual([[{ type: 'saved', deleted: ['p2'] }], [{ type: 'saved', deleted: [] }]]);
    channel.close();
    expect(fake.close).toHaveBeenCalled();
    // Môi trường có BroadcastChannel thì mở thật
    const real = openChannel();
    expect(real).not.toBeNull();
    real!.close();
  });

  it('mở file DB tab khác vừa lưu; chưa có file thì null', async () => {
    expect(await openSavedFile({ load: async () => undefined, save: async () => {} })).toBeNull();
    let exportFile: (() => Uint8Array) | null = null;
    const other = await openSqlJs({ onChange: (fn) => (exportFile = fn) });
    await migrate(other);
    await saveProgress(other, doc('p1'), NOW);
    const file = await openSavedFile({ load: async () => exportFile!(), save: async () => {} });
    expect((await readProgressRows(file!, ctx)).map((row) => row.id)).toEqual(['p1']);
    file!.close();
  });
});

describe('khoá giữa các tab', () => {
  it('có Web Locks thì chạy trong khoá tomo-progress, trả kết quả của hàm', async () => {
    const request = vi.fn((_name: string, callback: () => Promise<unknown>) => callback());
    const lock = webLock({ request } as unknown as Pick<LockManager, 'request'>);
    expect(await lock(async () => 7)).toBe(7);
    expect(request).toHaveBeenCalledWith(LOCK_NAME, expect.any(Function));
  });

  it('bản xem trước bản nháp: khoá và kênh giữa các tab tách khỏi kho thật', async () => {
    const request = vi.fn((_name: string, callback: () => Promise<unknown>) => callback());
    const names: string[] = [];
    class Fake {
      postMessage = vi.fn();
      close = vi.fn();
      onmessage = null;
      constructor(name: string) {
        names.push(name);
      }
    }
    (globalThis as { __SHOW_DRAFTS__?: boolean }).__SHOW_DRAFTS__ = true;
    try {
      await webLock({ request } as unknown as Pick<LockManager, 'request'>)(async () => 1);
      openChannel(Fake)!.close();
    } finally {
      (globalThis as { __SHOW_DRAFTS__?: boolean }).__SHOW_DRAFTS__ = false;
    }
    expect(request).toHaveBeenCalledWith(`${LOCK_NAME}-draft-preview`, expect.any(Function));
    expect(names).toEqual([`${CHANNEL_NAME}-draft-preview`]);
  });

  it('không có Web Locks (trình duyệt cũ, jsdom) thì chạy luôn', async () => {
    expect(await webLock(undefined)(async () => 'xong')).toBe('xong');
    expect(await webLock()(async () => 'mặc định')).toBe('mặc định');
  });
});

describe('lưu bền', () => {
  it('có thì xin; không có hoặc bị từ chối thì thôi', async () => {
    const persist = vi.fn(async () => true);
    await requestPersist({ persist });
    expect(persist).toHaveBeenCalledOnce();
    await expect(requestPersist(undefined)).resolves.toBeUndefined();
    await expect(requestPersist({})).resolves.toBeUndefined();
    await expect(
      requestPersist({ persist: async () => Promise.reject(new Error('từ chối')) }),
    ).resolves.toBeUndefined();
  });
});
