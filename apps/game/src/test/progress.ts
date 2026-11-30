import { openBrowserDb, useDatabase, type Db, type FileStore } from '../db';
import { migrate } from '../db/schema';
import { openSqlJs } from '../db/sqljs';
import { openSavedFile, type ProgressChannel, type ProgressLock, type SavedMessage } from '../progress/repo';
import type { ProgressDeps } from '../progress/store';

/** DB tiến độ trong bộ nhớ (sql.js), đã chuyển lên phiên bản mới nhất và gắn làm `database()` của app. */
export async function memoryDb(): Promise<Db> {
  const db = await openSqlJs();
  await migrate(db);
  useDatabase(db);
  return db;
}

/** `localStorage` giả trong bộ nhớ. */
export function memoryStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    removeItem: (key: string) => void items.delete(key),
  };
}

/** Kênh giả giữa các "tab" trong một test: tin gửi từ một kênh tới mọi kênh khác (như BroadcastChannel). */
export function channelHub() {
  const listeners = new Map<number, (message: SavedMessage) => void>();
  const sent: SavedMessage[] = [];
  let next = 0;
  const open = (): ProgressChannel & { closed: boolean } => {
    const id = next++;
    const channel = {
      closed: false,
      post(message: SavedMessage) {
        sent.push(message);
        for (const [other, listener] of listeners) if (other !== id) listener(message);
      },
      listen(handler: (message: SavedMessage) => void) {
        listeners.set(id, handler);
      },
      close() {
        channel.closed = true;
        listeners.delete(id);
      },
    };
    return channel;
  };
  /** Giả một tab khác gửi tin. */
  const emit = (message: SavedMessage) => open().post(message);
  return { open, emit, sent };
}

export const quotaError = () => new DOMException('Hết chỗ', 'QuotaExceededError');

/**
 * "Máy" giả cho test nhiều tab: một file IndexedDB chung (`store`), khoá chung chạy lần lượt như Web Locks, kênh chung.
 * `tab()` trả phụ thuộc của một tab mới mở: DB riêng trong bộ nhớ nạp từ file chung lúc mở.
 */
export function fakeDevice() {
  let file: Uint8Array | undefined;
  const store: FileStore = {
    load: async () => file,
    save: async (data) => {
      file = data;
    },
  };
  const hub = channelHub();
  let held: Promise<unknown> = Promise.resolve();
  const lock: ProgressLock = (fn) => {
    const run = held.then(fn);
    held = run.catch(() => {});
    return run;
  };
  async function open() {
    const browser = await openBrowserDb({ store });
    await migrate(browser.db);
    return browser;
  }
  async function tab(name: string, extra: ProgressDeps = {}): Promise<ProgressDeps> {
    const { db, flush } = await open();
    let n = 0;
    return {
      db,
      flush,
      storage: null,
      channel: hub.open(),
      openSavedFile: () => openSavedFile(store),
      persist: async () => {},
      newId: () => `${name}-${++n}`,
      lock,
      ...extra,
    };
  }
  /** Tab khác (vd. bản game khác) ghi thẳng vào file chung. */
  async function write(change: (db: Db) => Promise<unknown>): Promise<void> {
    const { db, flush } = await open();
    await change(db);
    await flush();
    db.close();
  }
  /** Đọc file chung (đóng sau khi đọc). */
  async function read<T>(query: (db: Db) => Promise<T>): Promise<T> {
    const db = (await openSavedFile(store))!;
    try {
      return await query(db);
    } finally {
      db.close();
    }
  }
  return { store, hub, lock, tab, write, read };
}
