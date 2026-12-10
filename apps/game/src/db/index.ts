import { isNativeApp } from '../platform';
import { storageName } from '../preview/draftPreview';
import { migrate } from './schema';
import type { Db } from './types';

export type { Db, Row, RunResult, SqlValue } from './types';

/** Nơi giữ cả file DB. Trình duyệt: IndexedDB (`idbFileStore`); test truyền bản giả. */
export interface FileStore {
  /** File đã lưu; chưa có thì `undefined` */
  load(): Promise<Uint8Array | undefined>;
  save(data: Uint8Array): Promise<void>;
}

const IDB_NAME = 'tomo';
/** Tên DB SQLite gốc của app Android (@capacitor-community/sqlite lưu thành `tomo-progressSQLite.db`). */
export const NATIVE_DB_NAME = 'tomo-progress';
const IDB_STORE = 'files';
const DB_FILE = 'progress.sqlite';

/**
 * Các lần ghi nhỏ (cài đặt, Đèn Pin…) trong khoảng này được lưu chung một lần (mỗi lần lưu là ghi lại cả file DB, design
 * §3.4). Lớp tiến độ (`progress/store.ts`) hẹn giờ lưu, vì phải gộp file của tab khác ngay trước khi lưu.
 */
export const SAVE_DELAY_MS = 300;

/** File DB lưu trong IndexedDB của trình duyệt */
export function idbFileStore(key = DB_FILE): FileStore {
  let opening: Promise<IDBDatabase> | null = null;
  const open = () =>
    (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(storageName(IDB_NAME), 1);
      req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE);
      req.onsuccess = () => {
        const idb = req.result;
        // Bản game mới cần nâng phiên bản IndexedDB (tab khác): đóng kết nối này để không chặn, lần sau mở lại
        idb.onversionchange = () => {
          idb.close();
          opening = null;
        };
        resolve(idb);
      };
      req.onerror = () => reject(req.error);
    }).catch((e: unknown) => {
      opening = null;
      throw e;
    }));

  return {
    async load() {
      const req = (await open()).transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).get(key);
      return new Promise<Uint8Array | undefined>((resolve, reject) => {
        req.onsuccess = () => resolve(req.result as Uint8Array | undefined);
        req.onerror = () => reject(req.error);
      });
    },
    async save(data) {
      const tx = (await open()).transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(data, key);
      // Chờ giao dịch xong chứ không chỉ chờ put: lỗi hết chỗ (QuotaExceededError) có thể chỉ báo lúc chốt giao dịch
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
      });
    },
  };
}

let deviceStore: FileStore | null = null;

/**
 * Kho file DB của máy, dùng chung cho DB của tab (`database()`) và mỗi lần đọc file mới nhất trước khi lưu
 * (`progress/repo.ts` `openSavedFile`): mở IndexedDB một lần, không mở thêm kết nối mỗi lần lưu.
 */
export function deviceFileStore(): FileStore {
  return (deviceStore ??= idbFileStore());
}

export interface BrowserDbOptions {
  store: FileStore;
  wasmUrl?: string;
}

export interface BrowserDb {
  db: Db;
  /**
   * Lưu ngay cả file nếu có thay đổi chưa lưu; trả về khi IndexedDB đã chốt giao dịch. Lỗi thì giữ thay đổi để lần sau lưu
   * lại và trả lỗi cho người gọi. Không có gì mới thì trả lần lưu gần nhất (có thể đang chạy): lần đó đã chứa mọi lần ghi
   * trước nó, vì ghi sau khi một lần lưu bắt đầu thì lại thành "chưa lưu".
   */
  flush(): Promise<void>;
}

/**
 * sql.js trong bộ nhớ, file DB lưu vào `store` khi gọi `flush()`. Không tự lưu theo giờ hay khi trang ẩn: lớp tiến độ
 * quyết định lúc lưu, sau khi đã gộp file tab khác vừa lưu (design §3.4), để không ghi đè bản mới hơn bằng bản cũ.
 */
export async function openBrowserDb(options: BrowserDbOptions): Promise<BrowserDb> {
  const { store, wasmUrl } = options;
  let pending: (() => Uint8Array) | null = null;
  let saving: Promise<void> = Promise.resolve();
  let last: Promise<void> = Promise.resolve();

  const flush = (): Promise<void> => {
    const exportFile = pending;
    pending = null;
    if (!exportFile) return last;
    // Lưu lần lượt: lần lưu sau không được chạy trước lần lưu trước
    const run = saving.then(() => store.save(exportFile()));
    saving = run.catch(() => {});
    last = run.catch((e: unknown) => {
      pending ??= exportFile;
      throw e;
    });
    return last;
  };

  // Tải lazy: sql.js (~1 MB cả .wasm) không nằm trong gói JS đầu. Đọc file IndexedDB song song với tải / dịch .wasm.
  const [data, { openSqlJs }] = await Promise.all([
    store.load(),
    import('./sqljs').then(async (mod) => {
      await mod.loadSqlJs(wasmUrl);
      return mod;
    }),
  ]);
  const db = await openSqlJs({
    data,
    wasmUrl,
    onChange: (exportFile) => {
      pending = exportFile;
    },
  });

  return { db, flush };
}

let opening: Promise<Db> | null = null;
let browser: BrowserDb | null = null;
let engine: Promise<string> | null = null;

/**
 * Tải sql.js và file .wasm (~690 KB; lần mở đầu qua mạng, sau đó từ precache), không đụng IndexedDB; trả URL của .wasm.
 * `main.ts` chờ bước này trước khi tính giờ mở kho (`initProgressWithin`): mạng chậm không được tính là kho treo.
 * Bản app không dùng sql.js: chỉ nạp driver SQLite gốc (nằm trong app), trả chuỗi rỗng.
 */
export function loadDbEngine(): Promise<string> {
  return (engine ??= (async () => {
    if (isNativeApp()) {
      await import('./capacitor');
      return '';
    }
    // .wasm đóng gói thành tài nguyên của Vite, nằm trong precache (vite.config.ts) để mở được khi không có mạng
    const { default: wasmUrl } = await import('sql.js/dist/sql-wasm.wasm?url');
    const { loadSqlJs } = await import('./sqljs');
    await loadSqlJs(wasmUrl);
    return wasmUrl;
  })());
}

/**
 * Chọn driver theo nền tảng: app Android dùng SQLite gốc (@capacitor-community/sqlite, mỗi câu ghi chốt ngay nên
 * `flushDatabase` không có gì để làm); trình duyệt dùng sql.js + IndexedDB.
 */
async function openPlatformDb(): Promise<Db> {
  if (isNativeApp()) {
    const { openCapacitorSqlite } = await import('./capacitor');
    return openCapacitorSqlite(storageName(NATIVE_DB_NAME));
  }
  const wasmUrl = await loadDbEngine();
  browser = await openBrowserDb({ store: deviceFileStore(), wasmUrl });
  return browser.db;
}

/** DB tiến độ của máy: mở một lần, chuyển lên phiên bản mới nhất khi mở */
export function database(): Promise<Db> {
  return (opening ??= (async () => {
    const db = await openPlatformDb();
    await migrate(db);
    return db;
  })().catch((e: unknown) => {
    opening = null;
    throw e;
  }));
}

/** Lưu ngay file DB (trình duyệt); không có gì chờ lưu (hoặc bản app: SQLite gốc đã ghi xong) thì xong luôn */
export function flushDatabase(): Promise<void> {
  return browser?.flush() ?? Promise.resolve();
}

/** Test gắn DB của mình (sql.js trong bộ nhớ); `null` để lần sau `database()` mở lại từ đầu */
export function useDatabase(db: Db | null): void {
  opening = db ? Promise.resolve(db) : null;
  browser = null;
  deviceStore = null;
  engine = null;
}
