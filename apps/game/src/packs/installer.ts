import {
  CATALOG_FILE,
  PACK_CONTENT_FILE,
  PACK_INDEX_FILE,
  PACKS_DIR,
  SIGNATURE_SUFFIX,
  dayKey,
  packBundled,
  packCompatible,
  parseCatalog,
  parsePackContent,
  parsePackIndex,
  pendingPacks,
  sha256Hex,
  validatePack,
  verifyTrusted,
  type CatalogEntry,
  type PackCatalog,
  type PackContent,
  type PackFile,
  type PackIndex,
  type PackJwk,
  type PackSubtle,
  type Subject,
} from '@study/content';
import { AUDIO_CACHE } from '../audio/offlineCache';
import { cleanTempFiles, deletePackFiles, finalCacheOf, packFilePaths, packFileUrl, readPackJson } from './cacheFiles';
import {
  CATALOG_CLOCK_SKEW_MS,
  CATALOG_MAX_BYTES,
  INDEX_MAX_BYTES,
  PACK_BOOT_CHECK_BATCH,
  PACK_DOWNLOAD_PARALLEL,
  PACK_FETCH_TIMEOUT_MS,
  PACKS_CACHE,
  PACKS_TEMP_CACHE,
  SIGNATURE_MAX_BYTES,
  STORAGE_HEADROOM,
} from './constants';
import type { ConnectionKind } from './network';
import {
  dependents,
  readBootingFlag,
  readPacksState,
  sameEntry,
  setBootingFlag,
  writePacksState,
  type InstalledPack,
  type PacksState,
} from './state';

export interface PackDeps {
  storage: Storage | null;
  caches: CacheStorage | undefined;
  subtle: PackSubtle | undefined;
  /** Khoá công khai app tin (`PACK_KEYS`). Rỗng thì không kiểm, không tải gì. */
  keys: Readonly<Record<string, PackJwk>>;
  /** Gốc URL máy phát gói (`''` = cùng origin với trang); `null` = không có nơi phát (bản app thiếu biến build). */
  origin: string | null;
  /** `import.meta.env.BASE_URL`: khoá URL của tệp gói trong Cache Storage. */
  base: string;
  /** Dấu của bản app (`appContentKey`): gói đã từ chối được thử lại khi bản app đổi. */
  appKey: string;
  fetch: typeof fetch;
  now: () => Date;
  /** Trình duyệt báo có mạng (`navigator.onLine`); báo mất mạng thì không gọi máy phát. */
  online: () => boolean;
  connection: () => Promise<ConnectionKind>;
  estimate: () => Promise<{ quota?: number; usage?: number } | undefined>;
  /** Xin trình duyệt lưu lâu dài (CS-Q20) trước khi tải. */
  persist: () => void;
  /** Bật các gói cho cả app: `installPacks` + gộp âm thanh. */
  apply: (packs: readonly PackContent[]) => void;
  /** Một dòng log không có dữ liệu cá nhân (design §8.4). */
  log: (line: string) => void;
  /** Báo trạng thái mới cho giao diện (Góc phụ huynh). */
  changed: (state: PacksState) => void;
}

/**
 * Kết quả một lượt kiểm: `off` app không nhận gói (chưa có khoá, không có nơi phát, không có Cache Storage / WebCrypto);
 * `offline` không tải được danh mục; `checked` đã kiểm, không tải gì (không có gói mới, hoặc chưa phải Wi-Fi); `installed` đã cài
 * ít nhất một gói; `nospace` máy không đủ chỗ; `failed` danh mục / gói không qua kiểm hoặc mất mạng giữa chừng.
 */
export type CheckResult = 'off' | 'offline' | 'checked' | 'installed' | 'nospace' | 'failed';

/**
 * `network`: mất mạng, lỗi bộ nhớ đệm, hoặc lỗi đường truyền (chữ ký sai, tệp quá cỡ / sai băm): lần sau thử lại (lượt tự động
 * tối đa một lần mỗi ngày); `rejected`: dữ liệu đã ký mà không dùng được (không hợp với bản app, nội dung sai): nhớ, không tải
 * lại; `skipped`: gói `requires` một gói chưa bật lần này: chưa tải, lần sau thử lại.
 */
type InstallOutcome = 'ok' | 'rejected' | 'network' | 'skipped';
type FileOutcome = 'ok' | 'bad' | 'network';
/** Máy phát gửi nhiều byte hơn trần (hoặc hơn cỡ ghi trong chỉ mục). */
const TOO_BIG = 'too-big';
type Fetched = Uint8Array<ArrayBuffer> | null | typeof TOO_BIG;

const enc = (bytes: Uint8Array<ArrayBuffer>) => new TextDecoder().decode(bytes);
const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
};

function concat(chunks: Uint8Array[], total: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

/**
 * Tải từng tệp bằng `task`, tối đa `limit` tệp cùng lúc; một tệp sai hay mất mạng thì không bắt đầu tệp mới. Không giữ byte:
 * mỗi tệp đã nằm trong bộ nhớ tạm khi `task` xong. Trả `bad` nếu có tệp sai, không thì `network` nếu mất mạng, không thì `ok`.
 */
async function downloadAll<T>(
  list: readonly T[],
  limit: number,
  task: (item: T) => Promise<FileOutcome>,
): Promise<FileOutcome> {
  let next = 0;
  let worst: FileOutcome = 'ok';
  /** Lỗi bộ nhớ đệm (`put` hết chỗ…) của một tệp: dừng mọi việc, ném lại khi các việc đang chạy đã xong. */
  let failure: { error: unknown } | undefined;
  const worker = async () => {
    while (next < list.length && worst === 'ok' && !failure) {
      try {
        const outcome = await task(list[next++]!);
        if (outcome === 'bad' || worst === 'ok') worst = outcome;
      } catch (error) {
        failure = { error };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, worker));
  if (failure) throw failure.error;
  return worst;
}

/** Chạy hàm kiểm dữ liệu chưa tin; hàm ném lỗi (dữ liệu lạ) thì coi như dữ liệu sai, không phải lỗi mạng. */
function safely<T>(check: () => T, broken: T): T {
  try {
    return check();
  } catch {
    return broken;
  }
}

interface Loaded {
  seq: number;
  index: PackIndex;
  content: PackContent;
}

/**
 * Nhận, kiểm, cài và gộp gói nội dung tải về trên máy (engagement design §8.6, §8.7). Mọi phụ thuộc (mạng, Cache Storage,
 * WebCrypto, đồng hồ) đi qua `PackDeps` để test thay được. Mỗi lần ghi `tomo.packs.v1` đọc lại bản mới nhất rồi chỉ đổi phần
 * của mình (`update`), để lượt tải dài không ghi đè việc khác đã ghi trong lúc chờ (vd. Tomo đã báo một gói, CP-Q12).
 */
export class PackInstaller {
  /** Gói đang bật, theo mã gói. */
  private loaded = new Map<string, Loaded>();
  private running: Promise<CheckResult> | null = null;
  private runningManual = false;
  /** Việc xoá tệp khởi động để chạy sau (không chặn màn đầu); lượt tải chờ chúng xong để không xoá nhầm tệp vừa tải. */
  private cleanups: Promise<void>[] = [];

  constructor(private deps: PackDeps) {}

  state(): PacksState {
    return readPacksState(this.deps.storage);
  }

  /** Đọc bản mới nhất, đổi bằng `change`, ghi lại và báo giao diện. */
  private update(change: (state: PacksState) => void): PacksState {
    const state = this.state();
    change(state);
    writePacksState(state, this.deps.storage);
    this.show(state);
    return state;
  }

  /**
   * Gói chờ tải mà gói nó `requires` đang bật trên máy nhưng lần này chưa đọc được (Cache Storage lỗi tạm lúc khởi động): chưa
   * tải được, không tính vào nút "Tải (N MB)", lượt tự động bỏ qua.
   */
  private blocked(state: PacksState, entry: CatalogEntry): boolean {
    return entry.requires.some(
      (id) => !this.loaded.has(id) && state.packs.some((p) => p.id === id && p.status === 'active'),
    );
  }

  /** Báo giao diện trạng thái, bỏ gói chờ chưa tải được (`blocked`). */
  private show(state: PacksState): void {
    this.deps.changed({ ...state, pending: state.pending.filter((p) => !this.blocked(state, p)) });
  }

  private sortedLoaded(): Loaded[] {
    return [...this.loaded.values()].sort((a, b) => a.seq - b.seq);
  }

  private applyLoaded(): void {
    this.deps.apply(this.sortedLoaded().map((p) => p.content));
  }

  /**
   * Gộp gói lúc khởi động, trước khi dựng màn. Còn cờ `tomo.packs.booting` (lần trước app lỗi sau khi gộp) thì tắt gói `seq` mới
   * nhất và gói `requires` nó. Gói mà tệp đã mất (Cache Storage bị dọn, kể cả âm thanh) thì bỏ khỏi danh sách để lần kiểm sau
   * tải lại; gói mà mọi vùng app đã đóng gói thì xoá tệp. Cache Storage lỗi tạm thì lần này không bật gói đó, không bỏ nó. Xoá
   * tệp chạy sau, không chặn màn đầu.
   */
  async boot(): Promise<void> {
    const { storage, caches, base } = this.deps;
    const before = this.state();
    const status = new Map<string, InstalledPack['status'] | 'drop'>();
    const flag = readBootingFlag(storage);
    if (flag !== null) {
      const active = before.packs.filter((p) => p.status === 'active');
      const newest = active.find((p) => p.seq === flag) ?? active.sort((a, b) => b.seq - a.seq)[0];
      if (newest) {
        const off = dependents(before.packs, newest.id);
        for (const p of before.packs) if (off.has(p.id) && p.status === 'active') status.set(p.id, 'disabled');
        this.deps.log(`[packs] Tắt ${off.size} gói sau lần khởi động lỗi.`);
      }
      setBootingFlag(storage, null);
    }
    if (caches) {
      for (const [id] of status) this.later(this.dropFiles(id));
      /** Gói lần này không đọc được (Cache Storage lỗi tạm): không bật, không bỏ; gói `requires` nó cũng chờ lần sau. */
      const skipped = new Set<string>();
      const active = before.packs
        .filter((p) => p.status === 'active' && !status.has(p.id))
        .sort((a, b) => a.seq - b.seq);
      for (const pack of active) {
        if (pack.requires.some((id) => skipped.has(id))) {
          skipped.add(pack.id);
          continue;
        }
        let index: PackIndex | null;
        let content: PackContent | null;
        let audioOk: boolean;
        try {
          // Đọc hỏng (hàm đọc ném lỗi) = tệp hỏng: bỏ gói để tải lại; chỉ lỗi của Cache Storage mới là lỗi tạm
          const rawIndex = await readPackJson(caches, base, pack.id, PACK_INDEX_FILE);
          index = safely(() => parsePackIndex(rawIndex), null);
          const rawContent = index && (await readPackJson(caches, base, pack.id, PACK_CONTENT_FILE));
          const checked = index;
          content = checked && safely(() => parsePackContent(rawContent, checked), null);
          audioOk = index !== null && (await this.hasAudio(caches, pack.id, index));
        } catch {
          this.deps.log(`[packs] Chưa đọc được gói ${pack.id} lần này.`);
          skipped.add(pack.id);
          continue;
        }
        const ready = pack.requires.every(
          (id) =>
            this.loaded.has(id) ||
            status.get(id) === 'bundled' ||
            before.packs.some((p) => p.id === id && p.status === 'bundled'),
        );
        if (!index || !content || !audioOk || !ready) {
          status.set(pack.id, 'drop');
          this.later(deletePackFiles(caches, base, pack.id, index ? packFilePaths(index) : undefined));
        } else if (packBundled(content)) {
          status.set(pack.id, 'bundled');
          this.later(deletePackFiles(caches, base, pack.id, packFilePaths(index)));
        } else {
          this.loaded.set(pack.id, { seq: pack.seq, index, content });
        }
      }
    }
    if (status.size > 0) {
      this.update((state) => {
        state.packs = state.packs.flatMap((p) => {
          const next = status.get(p.id);
          if (next === 'drop') return [];
          return next ? [{ ...p, status: next }] : [p];
        });
      });
    } else this.show(before);
    if (this.loaded.size > 0) this.applySafely(true);
  }

  /**
   * Bật các gói đang nạp. Bật lỗi (gói làm hỏng luật nội dung / âm thanh) thì tắt gói `first` (gói vừa cài) hoặc gói `seq` mới
   * nhất, cùng gói `requires` nó, rồi bật lại phần còn lại; không còn gói nào thì về dữ liệu đóng gói. Lúc khởi động (`boot`)
   * đặt cờ quay lui trước mỗi lần bật và xoá cờ khi không còn gói. Trả mã các gói đã tắt.
   */
  private applySafely(boot: boolean, first?: string): Set<string> {
    const { storage, caches, base } = this.deps;
    const disabled = new Set<string>();
    let culprit = first;
    while (this.loaded.size > 0) {
      const [newest, top] = [...this.loaded].reduce((a, b) => (b[1].seq > a[1].seq ? b : a));
      if (boot) setBootingFlag(storage, top.seq);
      try {
        this.applyLoaded();
        return disabled;
      } catch {
        const off = dependents(this.state().packs, culprit ?? newest);
        culprit = undefined;
        this.deps.log(`[packs] Tắt ${off.size} gói: bật gói bị lỗi.`);
        for (const id of off) {
          disabled.add(id);
          const loaded = this.loaded.get(id);
          this.loaded.delete(id);
          if (loaded && caches) this.later(deletePackFiles(caches, base, id, packFilePaths(loaded.index)));
        }
        this.update((state) => {
          for (const p of state.packs) if (off.has(p.id) && p.status === 'active') p.status = 'disabled';
        });
      }
    }
    if (boot) setBootingFlag(storage, null);
    this.deps.apply([]);
    return disabled;
  }

  /** Mọi tệp âm thanh của gói còn trong bộ nhớ đệm: hỏi đúng các khoá của gói theo đợt, gặp tệp thiếu thì dừng. */
  private async hasAudio(caches: CacheStorage, id: string, index: PackIndex): Promise<boolean> {
    const keys = Object.keys(index.files)
      .filter((path) => path !== PACK_CONTENT_FILE)
      .map((path) => packFileUrl(this.deps.base, id, path));
    if (keys.length === 0) return true;
    const audio = await caches.open(AUDIO_CACHE);
    for (let at = 0; at < keys.length; at += PACK_BOOT_CHECK_BATCH) {
      const hits = await Promise.all(keys.slice(at, at + PACK_BOOT_CHECK_BATCH).map((key) => audio.match(key)));
      if (hits.some((hit) => !hit)) return false;
    }
    return true;
  }

  /** Ghi một việc xoá tệp để chạy sau (không chờ). */
  private later(task: Promise<void>): void {
    this.cleanups.push(task);
  }

  /** Các việc xoá tệp đã hẹn (lúc khởi động) đã xong. */
  async settled(): Promise<void> {
    const tasks = this.cleanups;
    this.cleanups = [];
    await Promise.all(tasks);
  }

  /** Xoá tệp của gói theo chỉ mục còn trong bộ nhớ đệm (gói vừa tắt lúc khởi động). */
  private async dropFiles(id: string): Promise<void> {
    const { caches, base } = this.deps;
    try {
      const index = parsePackIndex(await readPackJson(caches!, base, id, PACK_INDEX_FILE));
      if (index) await deletePackFiles(caches!, base, id, packFilePaths(index));
    } catch {
      // Cache Storage lỗi: tệp của gói đã tắt không có tác dụng, lần sau xoá
    }
  }

  /** Màn đầu tiên đã hiện (kể cả màn chọn hồ sơ): lần khởi động này không lỗi, xoá cờ quay lui (2026-12-17). */
  markScreenShown(): void {
    setBootingFlag(this.deps.storage, null);
  }

  /** Đảo có gói mới bật mà Tomo chưa báo; ghi đã báo (mỗi gói một lần, CP-Q12). */
  takeAnnouncement(): Subject[] {
    const fresh = this.state().packs.filter((p) => p.status === 'active' && !p.announced);
    if (fresh.length === 0) return [];
    const ids = new Set(fresh.map((p) => p.id));
    this.update((state) => {
      for (const p of state.packs) if (ids.has(p.id)) p.announced = true;
    });
    return [...new Set(fresh.map((p) => p.subject))];
  }

  /**
   * Kiểm danh mục và tải gói mới (design §8.6 bước 1–6). Tự động (mở trang chủ): tối đa một lần mỗi ngày, chỉ tải khi biết là
   * Wi-Fi; lượt đang chạy thì dùng chung. `manual` (bố mẹ bấm ở Góc phụ huynh): luôn kiểm lại danh mục và tải trên mọi mạng;
   * lượt tự động đang chạy thì chờ nó xong rồi chạy lượt của bố mẹ.
   */
  check(manual: boolean): Promise<CheckResult> {
    if (this.running && (!manual || this.runningManual)) return this.running;
    const start = this.running
      ? this.running.then(
          () => this.run(manual),
          () => this.run(manual),
        )
      : this.run(manual);
    const current = start.finally(() => {
      if (this.running === current) {
        this.running = null;
        this.runningManual = false;
      }
    });
    this.running = current;
    this.runningManual = manual;
    return current;
  }

  private async run(manual: boolean): Promise<CheckResult> {
    const { caches, subtle, keys, origin } = this.deps;
    if (origin === null || !caches || !subtle || Object.keys(keys).length === 0) return 'off';
    const today = dayKey(this.deps.now());
    if (manual || this.state().lastCheck !== today) {
      if (!this.deps.online()) return 'offline';
      const got = await this.fetchCatalog();
      if (got === 'offline' || got === 'rejected') return got === 'offline' ? 'offline' : 'failed';
      await this.takeCatalog(got, today);
    }
    // Lượt tự động không thử lại trong ngày gói vừa tải dở vì mất mạng; bố mẹ bấm "Tải" thì thử ngay
    const state = this.state();
    const pending = state.pending.filter(
      (p) => !this.blocked(state, p) && (manual || !state.tried.some((t) => t.id === p.id && t.day === today)),
    );
    if (pending.length === 0) return 'checked';
    if (!manual && (await this.deps.connection()) !== 'wifi') return 'checked';
    await this.settled();
    this.deps.persist();
    let installed = false;
    for (const entry of pending) {
      if (!(await this.hasRoom(entry))) return 'nospace';
      const outcome = await this.install(entry);
      if (outcome === 'network') {
        this.update((s) => {
          s.tried = [...s.tried.filter((t) => t.id !== entry.id), { id: entry.id, day: today }];
        });
        return 'failed';
      }
      if (outcome === 'ok') installed = true;
    }
    return installed ? 'installed' : manual ? 'failed' : 'checked';
  }

  private url(path: string): string {
    return `${this.deps.origin}/${PACKS_DIR}/${path}`;
  }

  /**
   * GET trơn: không cookie, không referrer, không mã máy hay mã hồ sơ (CP-Q9). Đọc tối đa `max` byte: máy phát báo
   * `Content-Length` lớn hơn hay gửi quá thì dừng tải ngay, trả `TOO_BIG`. Mất mạng, lỗi HTTP thì `null`.
   */
  private async get(url: string, max: number): Promise<Fetched> {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), PACK_FETCH_TIMEOUT_MS);
    try {
      const res = await this.deps.fetch(url, {
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        signal: abort.signal,
      });
      if (!res.ok) return null;
      if (Number(res.headers.get('content-length')) > max) {
        abort.abort();
        return TOO_BIG;
      }
      if (!res.body) {
        const bytes = new Uint8Array(await res.arrayBuffer());
        return bytes.length > max ? TOO_BIG : bytes;
      }
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > max) {
          abort.abort();
          await reader.cancel().catch(() => undefined);
          return TOO_BIG;
        }
        chunks.push(value);
      }
      return concat(chunks, total);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  private async fetchCatalog(): Promise<PackCatalog | 'offline' | 'rejected'> {
    const state = this.state();
    const bytes = await this.get(this.url(CATALOG_FILE), CATALOG_MAX_BYTES);
    const sig = bytes && (await this.get(this.url(CATALOG_FILE + SIGNATURE_SUFFIX), SIGNATURE_MAX_BYTES));
    if (!bytes || !sig) return 'offline';
    const catalog = bytes !== TOO_BIG && sig !== TOO_BIG ? parseCatalog(parseJson(enc(bytes))) : null;
    const retired = new Set([...state.retiredKeys, ...(catalog?.retiredKeys ?? [])]);
    const trusted =
      catalog &&
      (await verifyTrusted(bytes as Uint8Array<ArrayBuffer>, enc(sig as Uint8Array<ArrayBuffer>), catalog.keyId, {
        keys: this.deps.keys,
        retired,
        subtle: this.deps.subtle!,
      }));
    // Ghi ngày tương lai: nhận thì mọi danh mục thật sau đó bị coi là phát lại, chặn thu hồi và thôi dùng khoá
    const future = catalog !== null && Date.parse(catalog.issuedAt) > this.deps.now().getTime() + CATALOG_CLOCK_SKEW_MS;
    if (!catalog || !trusted || future || !this.retiresAllowed(catalog) || this.stale(state, catalog)) {
      this.deps.log('[packs] Bỏ danh mục gói: không qua kiểm chữ ký.');
      return 'rejected';
    }
    return catalog;
  }

  /**
   * Thứ tự khoá trong `PACK_KEYS` là thứ tự đổi khoá (khoá đang dùng trước, khoá dự phòng sau): danh mục chỉ được cho thôi dùng
   * khoá đứng trước khoá ký nó, không bao giờ chính khoá ký. Khoá A đang dùng không cho khoá dự phòng B thôi dùng được (danh
   * mục ký bằng A bị lộ không khoá mãi được đường đổi khoá).
   */
  private retiresAllowed(catalog: PackCatalog): boolean {
    const order = Object.keys(this.deps.keys);
    const signer = order.indexOf(catalog.keyId);
    return catalog.retiredKeys.every((id) => id !== catalog.keyId && order.indexOf(id) < signer);
  }

  /**
   * Danh mục cũ hơn danh mục đã nhận (phát lại để gỡ lệnh thu hồi), trừ khi nó ký bằng khoá khác và cho khoá của danh mục đã
   * nhận thôi dùng (gỡ danh mục mà khoá lộ đã ký).
   */
  private stale(state: PacksState, catalog: PackCatalog): boolean {
    const rotated =
      state.catalogKeyId !== undefined &&
      catalog.keyId !== state.catalogKeyId &&
      catalog.retiredKeys.includes(state.catalogKeyId);
    return (
      !rotated &&
      state.catalogIssuedAt !== undefined &&
      Date.parse(catalog.issuedAt) < Date.parse(state.catalogIssuedAt)
    );
  }

  /**
   * Nhận danh mục đã kiểm: ghi ngày kiểm, khoá thôi tin, gỡ gói bị thu hồi và gói `requires` nó (sao, lịch ôn giữ nguyên), quên
   * gói đã từ chối mà dòng danh mục hay bản app đã đổi, tính lại danh sách chờ tải.
   */
  private async takeCatalog(catalog: PackCatalog, today: string): Promise<void> {
    const gone: string[] = [];
    let stale = false;
    this.update((state) => {
      // Thẻ khác đã nhận danh mục mới hơn trong lúc chờ: bỏ danh mục này
      if ((stale = this.stale(state, catalog))) return;
      state.lastCheck = today;
      state.catalogIssuedAt = catalog.issuedAt;
      state.catalogKeyId = catalog.keyId;
      state.retiredKeys = [...new Set([...state.retiredKeys, ...catalog.retiredKeys])];
      const revoked = new Set(catalog.revoked);
      const drop = new Set<string>();
      for (const p of state.packs)
        if (p.status !== 'bundled' && revoked.has(p.id)) for (const id of dependents(state.packs, p.id)) drop.add(id);
      for (const p of state.packs) if (drop.has(p.id) && p.status !== 'bundled') gone.push(p.id);
      state.packs = state.packs.filter((p) => !gone.includes(p.id));
      state.rejected = state.rejected.filter(
        (r) => r.app === this.deps.appKey && catalog.packs.some((entry) => sameEntry(r, entry)),
      );
      state.pending = pendingPacks(catalog, {
        installed: new Set(state.packs.filter((p) => p.status !== 'disabled').map((p) => p.id)),
        disabled: new Set(state.packs.filter((p) => p.status === 'disabled').map((p) => p.id)),
        rejected: new Set(state.rejected.map((r) => r.id)),
      });
      state.tried = state.tried.filter((t) => state.pending.some((p) => p.id === t.id));
    });
    if (stale) return;
    let unloaded = false;
    for (const id of gone) {
      const loaded = this.loaded.get(id);
      if (this.loaded.delete(id)) unloaded = true;
      await deletePackFiles(this.deps.caches!, this.deps.base, id, loaded && packFilePaths(loaded.index));
    }
    if (unloaded) this.applySafely(false);
    await cleanTempFiles(this.deps.caches!, this.deps.base, new Set(this.state().pending.map((p) => p.id)));
  }

  /** Máy còn chỗ ít nhất gấp đôi phần sẽ tải; trình duyệt không báo được thì cứ tải (hết chỗ thì `put` lỗi, dừng). */
  private async hasRoom(entry: CatalogEntry): Promise<boolean> {
    try {
      const est = await this.deps.estimate();
      if (est?.quota === undefined || est.usage === undefined) return true;
      return est.quota - est.usage >= STORAGE_HEADROOM * entry.size;
    } catch {
      return true;
    }
  }

  /** Gói đang bật theo `seq` và mã các gói `requires` coi là đã có (đang bật hoặc đã đóng gói vào app). */
  private context(): { active: PackContent[]; activeSeqs: number[]; installed: Set<string> } {
    const sorted = this.sortedLoaded();
    return {
      active: sorted.map((p) => p.content),
      activeSeqs: sorted.map((p) => p.seq),
      installed: new Set([
        ...this.loaded.keys(),
        ...this.state()
          .packs.filter((p) => p.status === 'bundled')
          .map((p) => p.id),
      ]),
    };
  }

  /**
   * Một tệp của gói vào bộ nhớ tạm: đã có ở lần trước và vẫn đúng cỡ + SHA-256 thì dùng lại, không thì tải (đọc tối đa đúng cỡ
   * ghi trong chỉ mục). `bad` khi tệp sai cỡ / sai băm, `network` khi mất mạng. Không trả byte: byte của tệp bỏ ngay khi đã ghi.
   */
  private async fetchFile(temp: Cache, id: string, path: string, file: PackFile): Promise<FileOutcome> {
    const subtle = this.deps.subtle!;
    const key = packFileUrl(this.deps.base, id, path);
    const hit = await temp.match(key);
    if (hit) {
      const bytes = new Uint8Array(await hit.arrayBuffer());
      if (bytes.length === file.size && (await sha256Hex(bytes, subtle)) === file.sha256) return 'ok';
      await temp.delete(key);
    }
    const bytes = await this.get(this.url(`${id}/${path}`), file.size);
    if (bytes === null) return 'network';
    if (bytes === TOO_BIG || bytes.length !== file.size || (await sha256Hex(bytes, subtle)) !== file.sha256)
      return 'bad';
    await temp.put(key, new Response(bytes));
    return 'ok';
  }

  /**
   * Tải, kiểm và bật một gói. Thứ tự: chỉ mục + chữ ký, gói có hợp với bản app không (`packCompatible`, chưa tải tệp nào),
   * `content.json` + kiểm nội dung (`validatePack`), rồi mới tải âm thanh. Gói bị từ chối thì nhớ (`rejected`) để không tải lại
   * mỗi lần mở trang chủ; gói chờ tải `requires` nó cũng bỏ khỏi danh sách chờ. Gói `requires` một gói chưa bật lần này thì chưa
   * tải (`skipped`). Chỉ ghi gói vào danh sách khi mọi bước đều qua: trước đó gói không có tác dụng.
   */
  private async install(entry: CatalogEntry): Promise<InstallOutcome> {
    const { caches, base } = this.deps;
    const context = this.context();
    if (entry.requires.some((id) => !context.installed.has(id))) {
      this.deps.log(`[packs] Chưa tải gói ${entry.id}: gói nó cần chưa bật.`);
      return 'skipped';
    }
    let index: PackIndex | null = null;
    const reject = async (why: string): Promise<InstallOutcome> => {
      this.deps.log(`[packs] Bỏ gói ${entry.id}: ${why}.`);
      this.update((state) => {
        state.rejected = [
          ...state.rejected.filter((r) => r.id !== entry.id),
          { id: entry.id, seq: entry.seq, size: entry.size, app: this.deps.appKey },
        ];
        const gone = new Set([entry.id]);
        for (let grew = true; grew;) {
          grew = false;
          for (const p of state.pending)
            if (!gone.has(p.id) && p.requires.some((id) => gone.has(id))) {
              gone.add(p.id);
              grew = true;
            }
        }
        state.pending = state.pending.filter((p) => !gone.has(p.id));
        state.tried = state.tried.filter((t) => t.id !== entry.id);
      });
      if (index) await deletePackFiles(caches!, base, entry.id, packFilePaths(index));
      return 'rejected';
    };
    // Lỗi đường truyền (máy phát / người giữa đường gửi sai, không cần khoá): không nhớ là từ chối, để gói thật không bị chặn
    // mãi; lượt tự động thử lại tối đa một lần mỗi ngày (`tried`)
    const retry = (why: string): InstallOutcome => {
      this.deps.log(`[packs] Chưa nhận gói ${entry.id}: ${why}; lần sau thử lại.`);
      return 'network';
    };
    try {
      const indexBytes = await this.get(this.url(`${entry.id}/${PACK_INDEX_FILE}`), INDEX_MAX_BYTES);
      const sig =
        indexBytes &&
        (await this.get(this.url(`${entry.id}/${PACK_INDEX_FILE}${SIGNATURE_SUFFIX}`), SIGNATURE_MAX_BYTES));
      if (!indexBytes || !sig) return 'network';
      if (indexBytes === TOO_BIG || sig === TOO_BIG) return retry('chỉ mục quá lớn');
      // Kiểm chữ ký trước khi đọc chỉ mục: chỉ mục đã ký mà sai / lạ là lỗi dữ liệu (từ chối), chưa ký đúng là lỗi đường truyền
      const raw = parseJson(enc(indexBytes));
      const keyId = (raw as { keyId?: unknown } | undefined)?.keyId;
      const trusted = await verifyTrusted(indexBytes, enc(sig), typeof keyId === 'string' ? keyId : '', {
        keys: this.deps.keys,
        retired: new Set(this.state().retiredKeys),
        subtle: this.deps.subtle!,
      });
      if (!trusted) return retry('chữ ký sai');
      const parsed = safely(() => parsePackIndex(raw), null);
      if (
        !parsed ||
        parsed.id !== entry.id ||
        parsed.seq !== entry.seq ||
        parsed.subject !== entry.subject ||
        parsed.size !== entry.size ||
        [...parsed.requires].sort().join() !== [...entry.requires].sort().join()
      )
        return reject('chỉ mục không khớp danh mục');
      index = parsed;
      const checked = index;
      const incompatible = safely(() => packCompatible(checked, context), ['không kiểm được']);
      if (incompatible.length > 0) return reject(`không hợp với bản app (${incompatible.join('; ')})`);
      const temp = await caches!.open(PACKS_TEMP_CACHE);
      const contentFile = await this.fetchFile(temp, entry.id, PACK_CONTENT_FILE, index.files[PACK_CONTENT_FILE]!);
      if (contentFile === 'network') return 'network';
      if (contentFile === 'bad') return retry('tệp sai cỡ hoặc sai SHA-256');
      const contentHit = await temp.match(packFileUrl(base, entry.id, PACK_CONTENT_FILE));
      const contentText = enc(new Uint8Array(await contentHit!.arrayBuffer()));
      const content = safely(() => parsePackContent(parseJson(contentText), checked), null);
      if (!content) return reject('nội dung sai dạng');
      const errors = safely(() => validatePack(checked, content, context), ['không kiểm được']);
      if (errors.length > 0) return reject(`${errors.length} lỗi nội dung`);
      const audio = Object.entries(index.files).filter(([path]) => path !== PACK_CONTENT_FILE);
      const files = await downloadAll(audio, PACK_DOWNLOAD_PARALLEL, ([path, file]) =>
        this.fetchFile(temp, entry.id, path, file),
      );
      if (files === 'bad') return retry('tệp sai cỡ hoặc sai SHA-256');
      if (files === 'network') return 'network';
      // Chuyển tệp sang bộ nhớ chính rồi mới ghi danh sách gói một lần
      for (const path of Object.keys(index.files)) {
        const key = packFileUrl(base, entry.id, path);
        await (await caches!.open(finalCacheOf(path))).put(key, (await temp.match(key))!);
        await temp.delete(key);
      }
      await (
        await caches!.open(PACKS_CACHE)
      ).put(packFileUrl(base, entry.id, PACK_INDEX_FILE), new Response(indexBytes));
      const record: InstalledPack = {
        id: index.id,
        seq: index.seq,
        subject: index.subject,
        installedAt: this.deps.now().toISOString(),
        regions: content.regions.map((r) => ({ id: r.id, titleVi: r.titleVi })),
        requires: index.requires,
        status: 'active',
        announced: false,
      };
      this.update((state) => {
        state.packs = [...state.packs.filter((p) => p.id !== record.id), record];
        state.pending = state.pending.filter((p) => p.id !== record.id);
        state.rejected = state.rejected.filter((r) => r.id !== record.id);
        state.tried = state.tried.filter((t) => t.id !== record.id);
      });
      this.loaded.set(index.id, { seq: index.seq, index, content });
      // Bật gói làm app lỗi: tắt gói (không tải lại), bật lại các gói khác
      return this.applySafely(false, index.id).has(index.id) ? 'rejected' : 'ok';
    } catch {
      // Cache Storage lỗi (hết chỗ, bị chặn): dừng, không xoá gì của người chơi; lần sau tải tiếp
      this.deps.log(`[packs] Dừng tải gói ${entry.id}: không ghi được bộ nhớ đệm.`);
      return 'network';
    }
  }
}
