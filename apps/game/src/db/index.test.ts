import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Capacitor } from '@capacitor/core';
import {
  database,
  deviceFileStore,
  flushDatabase,
  idbFileStore,
  loadDbEngine,
  openBrowserDb,
  useDatabase,
  type FileStore,
} from './index';
import { openSqlJs } from './sqljs';
import { SCHEMA_VERSION } from './schema';

// Driver SQLite gốc của app (có test riêng ở capacitor.test.ts): ở đây thay bằng sql.js trong bộ nhớ
const native = vi.hoisted(() => ({ names: [] as string[] }));
vi.mock('./capacitor', () => ({
  openCapacitorSqlite: async (name: string) => {
    native.names.push(name);
    const { openSqlJs: open } = await import('./sqljs');
    return open();
  },
}));

type Handler = (() => void) | null;
interface FakeRequest {
  result?: unknown;
  error?: unknown;
  onsuccess: Handler;
  onerror: Handler;
  onupgradeneeded: Handler;
}
interface FakeTx {
  error: unknown;
  oncomplete: Handler;
  onerror: Handler;
  onabort: Handler;
  objectStore(): unknown;
}

/** IndexedDB giả tối thiểu (jsdom không có IndexedDB): chỉ phần idbFileStore dùng */
function fakeIndexedDB() {
  const files = new Map<string, unknown>();
  const state = { failOpen: false, failGet: false, commit: 'ok' as 'ok' | 'quota' | 'abort' };
  const createObjectStore = vi.fn();
  let created = false;
  const request = (): FakeRequest => ({ onsuccess: null, onerror: null, onupgradeneeded: null });
  const idb = {
    createObjectStore,
    close: vi.fn(),
    onversionchange: null as Handler,
    transaction(): FakeTx {
      const tx: FakeTx = {
        error: null,
        oncomplete: null,
        onerror: null,
        onabort: null,
        objectStore: () => ({
          get(key: string) {
            const req = request();
            queueMicrotask(() => {
              if (state.failGet) {
                req.error = new Error('đọc lỗi');
                req.onerror?.();
              } else {
                req.result = files.get(key);
                req.onsuccess?.();
              }
            });
            return req;
          },
          put(data: unknown, key: string) {
            queueMicrotask(() => {
              if (state.commit === 'quota') {
                tx.error = new DOMException('đầy', 'QuotaExceededError');
                tx.onerror?.();
              } else if (state.commit === 'abort') {
                tx.onabort?.();
              } else {
                files.set(key, data);
                tx.oncomplete?.();
              }
            });
          },
        }),
      };
      return tx;
    },
  };
  const factory = {
    opened: 0,
    open() {
      factory.opened++;
      const req = request();
      queueMicrotask(() => {
        if (state.failOpen) {
          req.error = new Error('bị chặn');
          req.onerror?.();
          return;
        }
        req.result = idb;
        if (!created) {
          created = true;
          req.onupgradeneeded?.();
        }
        req.onsuccess?.();
      });
      return req;
    },
  };
  return {
    factory: factory as unknown as IDBFactory,
    opens: () => factory.opened,
    idb,
    files,
    state,
    createObjectStore,
  };
}

function memoryStore(initial?: Uint8Array) {
  let file = initial;
  return {
    load: vi.fn(async () => file),
    save: vi.fn(async (data: Uint8Array) => {
      file = data;
    }),
    get file() {
      return file;
    },
  } satisfies FileStore & { file: Uint8Array | undefined };
}

beforeAll(async () => {
  // Nạp sql.js một lần từ node_modules; database() dùng lại bản này nên không cần tải .wasm theo URL
  await openSqlJs();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  useDatabase(null);
});

describe('idbFileStore', () => {
  it('chưa lưu thì không có file; lưu rồi đọc lại được, tạo kho một lần', async () => {
    const fake = fakeIndexedDB();
    vi.stubGlobal('indexedDB', fake.factory);
    const store = idbFileStore();
    expect(await store.load()).toBeUndefined();
    const data = new Uint8Array([1, 2, 3]);
    await store.save(data);
    expect(await store.load()).toBe(data);
    expect(await idbFileStore().load()).toBe(data);
    expect(fake.createObjectStore).toHaveBeenCalledTimes(1);
    expect(fake.files.has('progress.sqlite')).toBe(true);
  });

  it('tab khác cần nâng phiên bản IndexedDB thì đóng kết nối này, lần sau mở lại', async () => {
    const fake = fakeIndexedDB();
    vi.stubGlobal('indexedDB', fake.factory);
    const store = idbFileStore();
    await store.load();
    await store.load();
    expect(fake.opens()).toBe(1);
    fake.idb.onversionchange!();
    expect(fake.idb.close).toHaveBeenCalled();
    await store.load();
    expect(fake.opens()).toBe(2);
  });

  it('mở IndexedDB lỗi thì báo lỗi, lần sau thử mở lại', async () => {
    const fake = fakeIndexedDB();
    vi.stubGlobal('indexedDB', fake.factory);
    fake.state.failOpen = true;
    const store = idbFileStore('x');
    await expect(store.load()).rejects.toThrow('bị chặn');
    fake.state.failOpen = false;
    expect(await store.load()).toBeUndefined();
  });

  it('đọc lỗi thì báo lỗi', async () => {
    const fake = fakeIndexedDB();
    vi.stubGlobal('indexedDB', fake.factory);
    fake.state.failGet = true;
    await expect(idbFileStore().load()).rejects.toThrow('đọc lỗi');
  });

  it('hết chỗ hoặc giao dịch bị huỷ khi lưu thì báo lỗi', async () => {
    const fake = fakeIndexedDB();
    vi.stubGlobal('indexedDB', fake.factory);
    const store = idbFileStore();
    fake.state.commit = 'quota';
    await expect(store.save(new Uint8Array([1]))).rejects.toMatchObject({ name: 'QuotaExceededError' });
    fake.state.commit = 'abort';
    await expect(store.save(new Uint8Array([1]))).rejects.toThrow('IndexedDB transaction aborted');
    expect(fake.files.size).toBe(0);
  });
});

describe('openBrowserDb', () => {
  it('chỉ lưu khi gọi flush (không tự lưu theo giờ hay khi trang ẩn); mở lại từ file còn dữ liệu', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const store = memoryStore();
    const { db, flush } = await openBrowserDb({ store });
    await db.run('CREATE TABLE t (v INTEGER)');
    await db.run('INSERT INTO t VALUES (1)');
    await db.run('INSERT INTO t VALUES (2)');
    await vi.advanceTimersByTimeAsync(60_000);
    window.dispatchEvent(new Event('pagehide'));
    expect(store.save).not.toHaveBeenCalled();
    await flush();
    expect(store.save).toHaveBeenCalledTimes(1);
    const reopened = await openBrowserDb({ store: memoryStore(store.file) });
    expect(await reopened.db.all('SELECT v FROM t')).toEqual([{ v: 1 }, { v: 2 }]);
  });

  it('flush khi không có gì chờ thì không lưu; đang lưu thì trả đúng lần lưu đó (đã chốt mới xong)', async () => {
    const store = memoryStore();
    let finish!: () => void;
    store.save.mockImplementationOnce(() => new Promise<void>((resolve) => (finish = resolve)));
    const { db, flush } = await openBrowserDb({ store });
    await flush();
    expect(store.save).not.toHaveBeenCalled();
    await db.run('CREATE TABLE t (v INTEGER)');
    const first = flush();
    let done = false;
    const again = flush().then(() => (done = true));
    await Promise.resolve();
    await Promise.resolve();
    expect(done).toBe(false);
    finish();
    await first;
    await again;
    expect(done).toBe(true);
    expect(store.save).toHaveBeenCalledTimes(1);
  });

  it('ghi trong lúc đang lưu thì lần flush sau lưu tiếp, sau lần trước', async () => {
    const store = memoryStore();
    const { db, flush } = await openBrowserDb({ store });
    await db.run('CREATE TABLE t (v INTEGER)');
    const first = flush();
    await db.run('INSERT INTO t VALUES (1)');
    await Promise.all([first, flush()]);
    expect(store.save).toHaveBeenCalledTimes(2);
    const reopened = await openBrowserDb({ store: memoryStore(store.file) });
    expect(await reopened.db.all('SELECT v FROM t')).toEqual([{ v: 1 }]);
  });

  it('lưu lỗi thì giữ thay đổi, báo lỗi và lần flush sau lưu lại', async () => {
    const store = memoryStore();
    const quota = new DOMException('đầy', 'QuotaExceededError');
    store.save.mockRejectedValueOnce(quota);
    const { db, flush } = await openBrowserDb({ store });
    await db.run('CREATE TABLE t (v INTEGER)');
    await expect(flush()).rejects.toBe(quota);
    await flush();
    expect(store.save).toHaveBeenCalledTimes(2);
    expect(store.file).toBeInstanceOf(Uint8Array);
    await flush();
    expect(store.save).toHaveBeenCalledTimes(2);
  });
});

describe('database', () => {
  it('mở một lần, đã chuyển phiên bản, lưu vào IndexedDB và mở lại từ đó', async () => {
    const fake = fakeIndexedDB();
    vi.stubGlobal('indexedDB', fake.factory);
    const db = await database();
    expect(await database()).toBe(db);
    await db.run("INSERT INTO progress VALUES ('p1', '{}', 't')");
    await flushDatabase();
    expect(fake.files.get('progress.sqlite')).toBeInstanceOf(Uint8Array);
    useDatabase(null);
    const reopened = await database();
    expect(reopened).not.toBe(db);
    expect(await reopened.all('SELECT profile_id FROM progress')).toEqual([{ profile_id: 'p1' }]);
  });

  it('DB của tab và mỗi lần đọc file mới nhất dùng chung một kho / một kết nối IndexedDB', async () => {
    const fake = fakeIndexedDB();
    vi.stubGlobal('indexedDB', fake.factory);
    expect(typeof (await loadDbEngine())).toBe('string');
    const store = deviceFileStore();
    expect(deviceFileStore()).toBe(store);
    await database();
    await store.load();
    await deviceFileStore().load();
    expect(fake.opens()).toBe(1);
    useDatabase(null);
    expect(deviceFileStore()).not.toBe(store);
  });

  it('mở lỗi thì lần gọi sau thử mở lại', async () => {
    const fake = fakeIndexedDB();
    vi.stubGlobal('indexedDB', fake.factory);
    fake.state.failOpen = true;
    await expect(database()).rejects.toThrow('bị chặn');
    fake.state.failOpen = false;
    expect(await database()).toBeTruthy();
  });

  it('lưu lỗi (hết chỗ) thì flushDatabase báo lỗi', async () => {
    const fake = fakeIndexedDB();
    vi.stubGlobal('indexedDB', fake.factory);
    const db = await database();
    fake.state.commit = 'quota';
    await db.run("INSERT INTO progress VALUES ('p1', '{}', 't')");
    await expect(flushDatabase()).rejects.toMatchObject({ name: 'QuotaExceededError' });
  });

  it('bản app: mở SQLite gốc của máy (không IndexedDB, không sql.js), đã chuyển phiên bản; flush không làm gì', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    const idb = vi.fn();
    vi.stubGlobal('indexedDB', { open: idb });
    expect(await loadDbEngine()).toBe('');
    const db = await database();
    expect(native.names).toEqual(['tomo-progress']);
    expect(await db.get('SELECT version FROM schema_version')).toEqual({ version: SCHEMA_VERSION });
    await db.run("INSERT INTO progress VALUES ('p1', '{}', 't')");
    await flushDatabase();
    expect(idb).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('test gắn DB riêng thì database() trả DB đó, flushDatabase không làm gì', async () => {
    const own = await openSqlJs();
    useDatabase(own);
    expect(await database()).toBe(own);
    await flushDatabase();
  });
});
