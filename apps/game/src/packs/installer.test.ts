import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as content from '@study/content';
import { defaultSubtle, installPacks, regions, regionsOfSubject, type PackContent } from '@study/content';

/** Bật để `validatePack` ném lỗi (thử dữ liệu lạ làm hàm kiểm ném lỗi). */
const broken = vi.hoisted(() => ({ validate: false, parseIndex: false }));
vi.mock('@study/content', async (importOriginal) => {
  const real = await importOriginal<typeof content>();
  return {
    ...real,
    validatePack: (...args: Parameters<typeof real.validatePack>) => {
      if (broken.validate) throw new Error('dữ liệu lạ');
      return real.validatePack(...args);
    },
    parsePackIndex: (...args: Parameters<typeof real.parsePackIndex>) => {
      if (broken.parseIndex) throw new Error('dữ liệu lạ');
      return real.parsePackIndex(...args);
    },
  };
});
import { AUDIO_CACHE } from '../audio/offlineCache';
import { FakeCacheStorage } from '../test/fakeCaches';
import {
  AUDIO_FILE,
  buildCatalog,
  buildPack,
  draftRegion,
  resignPack,
  testKey,
  type BuiltPack,
} from '../test/packServer';
import { packFileUrl } from './cacheFiles';
import { PACKS_BOOTING_KEY, PACKS_CACHE, PACKS_STATE_KEY, PACKS_TEMP_CACHE } from './constants';
import { PackInstaller, type PackDeps } from './installer';
import type { ConnectionKind } from './network';
import { readPacksState, type PacksState } from './state';

const key = testKey('key-a');
const ORIGIN = 'https://tomo.example';

/** Máy phát gói giả: đường dưới `/packs/` → byte; ghi lại mọi yêu cầu. */
function server(files: Record<string, Uint8Array>) {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  let down = false;
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    if (down) throw new TypeError('mất mạng');
    const bytes = files[url.replace(`${ORIGIN}/packs/`, '')];
    return bytes ? new Response(bytes.slice()) : new Response('', { status: 404 });
  });
  return {
    fetch: fetch as unknown as typeof globalThis.fetch,
    calls,
    files,
    setDown: (value: boolean) => {
      down = value;
    },
  };
}

function setup(files: Record<string, Uint8Array>, over: Partial<PackDeps> = {}) {
  const caches = new FakeCacheStorage();
  const srv = server(files);
  const applied: (readonly PackContent[])[] = [];
  const logs: string[] = [];
  const changes: PacksState[] = [];
  let connection: ConnectionKind = 'wifi';
  let online = true;
  const deps: PackDeps = {
    storage: localStorage,
    caches: caches.asCacheStorage(),
    subtle: defaultSubtle(),
    keys: { [key.keyId]: key.jwk },
    origin: ORIGIN,
    base: '/',
    appKey: 'app-1',
    fetch: srv.fetch,
    now: () => new Date('2027-01-05T08:00:00'),
    online: () => online,
    connection: async () => connection,
    estimate: async () => ({ quota: 10_000_000, usage: 0 }),
    persist: vi.fn(),
    apply: (list) => {
      applied.push(list);
      installPacks(list);
    },
    log: (line) => logs.push(line),
    changed: (state) => changes.push(state),
    ...over,
  };
  return {
    installer: new PackInstaller(deps),
    deps,
    caches,
    srv,
    applied,
    logs,
    changes,
    setConnection: (value: ConnectionKind) => {
      connection = value;
    },
    setOnline: (value: boolean) => {
      online = value;
    },
  };
}

const withCatalog = (packs: BuiltPack[], over: Parameters<typeof buildCatalog>[2] = {}) => ({
  ...buildCatalog(key, packs, over),
  ...Object.assign({}, ...packs.map((p) => p.files)),
});
const state = () => readPacksState(localStorage);

beforeEach(() => localStorage.clear());
afterEach(() => installPacks([]));

describe('PackInstaller.check', () => {
  it('app chưa có khoá, không có nơi phát, không có Cache Storage / WebCrypto: không tải gì', async () => {
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    for (const over of [{ keys: {} }, { origin: null }, { caches: undefined }, { subtle: undefined }]) {
      const t = setup(withCatalog([pack]), over);
      expect(await t.installer.check(true)).toBe('off');
      expect(t.srv.calls).toEqual([]);
    }
  });

  it('Wi-Fi: tự tải, kiểm, bật gói; yêu cầu không kèm cookie, referrer hay định danh', async () => {
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const t = setup(withCatalog([pack]));
    expect(await t.installer.check(false)).toBe('installed');
    expect(t.srv.calls.map((c) => c.url)).toEqual([
      `${ORIGIN}/packs/catalog.json`,
      `${ORIGIN}/packs/catalog.json.sig`,
      `${ORIGIN}/packs/2027-01-en-1/pack.json`,
      `${ORIGIN}/packs/2027-01-en-1/pack.json.sig`,
      `${ORIGIN}/packs/2027-01-en-1/content.json`,
      `${ORIGIN}/packs/2027-01-en-1/${AUDIO_FILE}`,
    ]);
    for (const { init } of t.srv.calls) {
      expect(init).toMatchObject({
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
      });
      expect(init?.headers).toBeUndefined();
    }
    expect(t.deps.persist).toHaveBeenCalledOnce();
    // Âm thanh vào tomo-audio-v1, chỉ mục + nội dung vào tomo-packs-v1, bộ nhớ tạm trống
    expect(t.caches.urls(AUDIO_CACHE)).toEqual([packFileUrl('/', pack.id, AUDIO_FILE)]);
    expect(t.caches.urls(PACKS_CACHE).sort()).toEqual(
      [packFileUrl('/', pack.id, 'content.json'), packFileUrl('/', pack.id, 'pack.json')].sort(),
    );
    expect(t.caches.urls(PACKS_TEMP_CACHE)).toEqual([]);
    expect(state().packs).toEqual([
      {
        id: pack.id,
        seq: 1,
        subject: 'en',
        installedAt: new Date('2027-01-05T08:00:00').toISOString(),
        regions: [{ id: pack.content.regions[0]!.id, titleVi: pack.content.regions[0]!.titleVi }],
        requires: [],
        status: 'active',
        announced: false,
      },
    ]);
    expect(state().pending).toEqual([]);
    expect(t.applied.at(-1)).toEqual([pack.content]);
    expect(regionsOfSubject('en').find((r) => r.id === pack.content.regions[0]!.id)?.status).toBe('reviewed');
    // Tomo báo một lần
    expect(t.installer.takeAnnouncement()).toEqual(['en']);
    expect(t.installer.takeAnnouncement()).toEqual([]);
  });

  it('không phải Wi-Fi hoặc không biết: chỉ ghi gói chờ (cỡ), tối đa một lần kiểm mỗi ngày; bố mẹ bấm thì tải', async () => {
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const t = setup(withCatalog([pack]));
    for (const kind of ['other', 'unknown'] as const) {
      localStorage.clear();
      t.setConnection(kind);
      expect(await t.installer.check(false)).toBe('checked');
      expect(state().pending).toEqual([pack.entry]);
      expect(state().lastCheck).toBe('2027-01-05');
    }
    const calls = t.srv.calls.length;
    expect(await t.installer.check(false)).toBe('checked');
    expect(t.srv.calls).toHaveLength(calls);
    expect(t.changes.at(-1)?.pending).toEqual([pack.entry]);
    expect(await t.installer.check(true)).toBe('installed');
    expect(state().packs.map((p) => p.id)).toEqual([pack.id]);
    // Đã có hết: lượt bấm sau không có gì để tải
    expect(await t.installer.check(true)).toBe('checked');
  });

  it('mất mạng khi tải danh mục: offline, chưa ghi ngày kiểm', async () => {
    const t = setup({});
    expect(await t.installer.check(false)).toBe('offline');
    t.srv.setDown(true);
    expect(await t.installer.check(true)).toBe('offline');
    expect(state().lastCheck).toBeUndefined();
  });

  it('danh mục ký sai, khoá lạ, khoá đã thôi dùng, danh mục hỏng hay cũ hơn danh mục đã nhận: bỏ', async () => {
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const other = testKey('key-b');
    const cases: Record<string, Uint8Array>[] = [
      { ...withCatalog([pack]), 'catalog.json.sig': buildCatalog(other, [pack])['catalog.json.sig']! },
      withCatalog([pack], { keyId: 'key-x' }),
      withCatalog([pack], { retiredKeys: ['key-a'] }),
      { ...withCatalog([pack]), 'catalog.json': new TextEncoder().encode('{không phải json') },
    ];
    for (const files of cases) {
      localStorage.clear();
      const t = setup(files);
      expect(await t.installer.check(true)).toBe('failed');
      expect(t.logs).toEqual(['[packs] Bỏ danh mục gói: không qua kiểm chữ ký.']);
      expect(state().packs).toEqual([]);
    }
    // Đã nhận danh mục ngày 2: danh mục ngày 1 (phát lại) bị bỏ
    localStorage.clear();
    const t = setup(withCatalog([pack]));
    t.setConnection('other');
    expect(await t.installer.check(false)).toBe('checked');
    Object.assign(t.srv.files, buildCatalog(key, [pack], { issuedAt: '2027-01-01T00:00:00.000Z' }));
    expect(await t.installer.check(true)).toBe('failed');
  });

  it('khoá đã thôi tin theo danh mục trước thì gói ký bằng khoá đó bị bỏ', async () => {
    const backup = testKey('key-b');
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const t = setup(
      { ...buildCatalog(backup, [pack], { retiredKeys: ['key-a'] }), ...pack.files },
      {
        keys: { [key.keyId]: key.jwk, [backup.keyId]: backup.jwk },
      },
    );
    expect(await t.installer.check(true)).toBe('failed');
    expect(state().retiredKeys).toEqual(['key-a']);
    expect(t.logs).toEqual(['[packs] Chưa nhận gói 2027-01-en-1: chữ ký sai; lần sau thử lại.']);
  });

  it('chỉ mục không khớp danh mục, nội dung sai (dữ liệu đã ký): bỏ gói, nhớ, xoá tệp tạm; ký sai, tệp sai SHA-256 (đường truyền): thử lại sau', async () => {
    const other = testKey('key-b');
    const good = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const badSig = {
      ...good,
      files: {
        ...good.files,
        '2027-01-en-1/pack.json.sig': buildPack(other, { id: '2027-01-en-1', seq: 1 }).files[
          '2027-01-en-1/pack.json.sig'
        ]!,
      },
    };
    const otherSeq = { ...good, entry: { ...good.entry, seq: 2 } };
    const badAudio = {
      ...good,
      files: { ...good.files, [`2027-01-en-1/${AUDIO_FILE}`]: new TextEncoder().encode('âm thanh khác!') },
    };
    const wrong = { ...draftRegion(), levels: draftRegion().levels.map((l) => ({ ...l, items: ['en-khong-co'] })) };
    const badContent = buildPack(key, { id: '2027-01-en-1', seq: 1, region: wrong });
    const rejected: [BuiltPack, RegExp][] = [
      [otherSeq, /: chỉ mục không khớp danh mục\.$/],
      [badContent, /: \d+ lỗi nội dung\.$/],
    ];
    for (const [pack, why] of rejected) {
      localStorage.clear();
      const t = setup(withCatalog([pack]));
      expect(await t.installer.check(true)).toBe('failed');
      expect(t.logs).toHaveLength(1);
      expect(t.logs[0]).toMatch(why);
      expect(t.logs[0]).toMatch(/^\[packs\] Bỏ gói 2027-01-en-1: /);
      expect(state().packs).toEqual([]);
      expect(state().rejected.map((r) => r.id)).toEqual(['2027-01-en-1']);
      expect(t.caches.urls(PACKS_TEMP_CACHE)).toEqual([]);
      expect(t.applied).toEqual([]);
    }
    const retried: [BuiltPack, string][] = [
      [badSig, 'chữ ký sai'],
      [badAudio, 'tệp sai cỡ hoặc sai SHA-256'],
    ];
    for (const [pack, why] of retried) {
      localStorage.clear();
      const t = setup(withCatalog([pack]));
      expect(await t.installer.check(true)).toBe('failed');
      expect(t.logs).toEqual([`[packs] Chưa nhận gói 2027-01-en-1: ${why}; lần sau thử lại.`]);
      expect(state().packs).toEqual([]);
      expect(state().rejected).toEqual([]);
      expect(state().tried).toEqual([{ id: '2027-01-en-1', day: '2027-01-05' }]);
      expect(t.applied).toEqual([]);
    }
  });

  it('lượt tự động (Wi-Fi) gặp gói ký sai: thử lại tối đa một lần mỗi ngày, không tải lại mỗi lần mở trang chủ', async () => {
    const other = testKey('key-b');
    const t = setup(withCatalog([buildPack(other, { id: '2027-01-en-1', seq: 1, keyId: 'key-a' })]));
    expect(await t.installer.check(false)).toBe('failed');
    expect(t.logs).toEqual(['[packs] Chưa nhận gói 2027-01-en-1: chữ ký sai; lần sau thử lại.']);
    t.srv.calls.length = 0;
    expect(await t.installer.check(false)).toBe('checked');
    expect(t.srv.calls).toEqual([]);
  });

  it('content.json không đọc được thành nội dung gói: bỏ gói', async () => {
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const bytes = new TextEncoder().encode('{"regions": 1}');
    const { createHash } = await import('node:crypto');
    const index = {
      ...pack.index,
      size: bytes.length + pack.index.files[AUDIO_FILE]!.size,
      files: {
        ...pack.index.files,
        'content.json': { sha256: createHash('sha256').update(bytes).digest('hex'), size: bytes.length },
      },
    };
    const indexBytes = new TextEncoder().encode(JSON.stringify(index));
    const { signBytes } = await import('../test/packServer');
    const files = {
      ...pack.files,
      '2027-01-en-1/content.json': bytes,
      '2027-01-en-1/pack.json': indexBytes,
      '2027-01-en-1/pack.json.sig': new TextEncoder().encode(signBytes(indexBytes, key.privateKey)),
    };
    const t = setup({ ...buildCatalog(key, [{ ...pack, entry: { ...pack.entry, size: index.size } }]), ...files });
    expect(await t.installer.check(true)).toBe('failed');
    expect(t.logs).toEqual(['[packs] Bỏ gói 2027-01-en-1: nội dung sai dạng.']);
  });

  it('mất mạng giữa chừng: dừng, giữ tệp đã kiểm; lần sau tải tiếp phần còn thiếu', async () => {
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const files = withCatalog([pack]);
    const audio = files[`2027-01-en-1/${AUDIO_FILE}`]!;
    delete files[`2027-01-en-1/${AUDIO_FILE}`];
    const t = setup(files);
    expect(await t.installer.check(true)).toBe('failed');
    expect(t.caches.urls(PACKS_TEMP_CACHE)).toEqual([packFileUrl('/', pack.id, 'content.json')]);
    expect(state().packs).toEqual([]);
    t.srv.files[`2027-01-en-1/${AUDIO_FILE}`] = audio;
    t.srv.calls.length = 0;
    expect(await t.installer.check(true)).toBe('installed');
    expect(t.srv.calls.map((c) => c.url)).not.toContain(`${ORIGIN}/packs/2027-01-en-1/content.json`);
    // Mất mạng ngay ở chỉ mục
    localStorage.clear();
    const t2 = setup({ ...buildCatalog(key, [pack]) });
    expect(await t2.installer.check(true)).toBe('failed');
  });

  it('máy không đủ chỗ (giữ gấp đôi): dừng; trình duyệt không báo chỗ thì cứ tải', async () => {
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const tight = setup(withCatalog([pack]), { estimate: async () => ({ quota: pack.index.size * 2 - 1, usage: 0 }) });
    expect(await tight.installer.check(true)).toBe('nospace');
    expect(state().packs).toEqual([]);
    for (const estimate of [async () => undefined, async () => ({}), async () => Promise.reject(new Error('x'))]) {
      localStorage.clear();
      const t = setup(withCatalog([pack]), { estimate });
      expect(await t.installer.check(true)).toBe('installed');
    }
  });

  it('ghi bộ nhớ đệm lỗi (hết chỗ): dừng, không xoá gì', async () => {
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const t = setup(withCatalog([pack]));
    (await t.caches.open(PACKS_TEMP_CACHE)).failPut = true;
    expect(await t.installer.check(true)).toBe('failed');
    expect(t.logs).toEqual(['[packs] Dừng tải gói 2027-01-en-1: không ghi được bộ nhớ đệm.']);
  });

  it('gói requires gói trước: cài theo seq; gói thu hồi thì tắt, xoá tệp, sao / lịch ôn không đụng tới', async () => {
    const first = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const second = buildPack(key, { id: '2027-01-en-2', seq: 2, region: draftRegion(1), requires: [first.id] });
    const t = setup(withCatalog([second, first]));
    expect(await t.installer.check(true)).toBe('installed');
    expect(state().packs.map((p) => p.id)).toEqual([first.id, second.id]);
    expect(t.applied.at(-1)).toEqual([first.content, second.content]);
    Object.assign(
      t.srv.files,
      buildCatalog(key, [first, second], { revoked: [second.id], issuedAt: '2027-01-03T00:00:00.000Z' }),
    );
    expect(await t.installer.check(true)).toBe('checked');
    expect(state().packs.map((p) => p.id)).toEqual([first.id]);
    expect(t.applied.at(-1)).toEqual([first.content]);
    expect(t.caches.urls(AUDIO_CACHE)).toEqual([packFileUrl('/', first.id, AUDIO_FILE)]);
    expect(state().pending).toEqual([]);
  });

  it('một lượt chạy một lúc', async () => {
    const t = setup(withCatalog([buildPack(key, { id: '2027-01-en-1', seq: 1 })]));
    const a = t.installer.check(true);
    expect(t.installer.check(false)).toBe(a);
    expect(await a).toBe('installed');
  });
});

describe('PackInstaller.boot', () => {
  async function installed(packs: BuiltPack[]) {
    const t = setup(withCatalog(packs));
    expect(await t.installer.check(true)).toBe('installed');
    installPacks([]);
    return t;
  }

  it('gộp gói đã bật lúc khởi động, đặt cờ quay lui, màn đầu tiên hiện thì xoá cờ', async () => {
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 4 });
    const t = await installed([pack]);
    const fresh = new PackInstaller(t.deps);
    await fresh.boot();
    expect(t.applied.at(-1)).toEqual([pack.content]);
    expect(localStorage.getItem(PACKS_BOOTING_KEY)).toBe('4');
    fresh.markScreenShown();
    expect(localStorage.getItem(PACKS_BOOTING_KEY)).toBeNull();
  });

  it('không có gói: không đặt cờ, không gộp', async () => {
    const t = setup({});
    await t.installer.boot();
    expect(t.applied).toEqual([]);
    expect(localStorage.getItem(PACKS_BOOTING_KEY)).toBeNull();
    expect(t.changes).toHaveLength(1);
  });

  it('còn cờ quay lui: tắt gói seq mới nhất và gói requires nó, mở bằng gói cũ hơn; gói đã tắt không tải lại', async () => {
    const first = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const second = buildPack(key, { id: '2027-01-en-2', seq: 2, region: draftRegion(1) });
    const third = buildPack(key, { id: '2027-01-en-3', seq: 3, region: draftRegion(2), requires: [second.id] });
    const t = await installed([first, second, third]);
    localStorage.setItem(PACKS_BOOTING_KEY, '2');
    const fresh = new PackInstaller(t.deps);
    await fresh.boot();
    expect(state().packs.map((p) => [p.id, p.status])).toEqual([
      [first.id, 'active'],
      [second.id, 'disabled'],
      [third.id, 'disabled'],
    ]);
    expect(t.applied.at(-1)).toEqual([first.content]);
    expect(t.logs.at(-1)).toBe('[packs] Tắt 2 gói sau lần khởi động lỗi.');
    expect(localStorage.getItem(PACKS_BOOTING_KEY)).toBe('1');
    expect(await fresh.check(true)).toBe('checked');
    expect(state().pending).toEqual([]);
  });

  it('cờ không khớp gói nào: tắt gói mới nhất; cờ hỏng thì bỏ qua', async () => {
    const first = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const second = buildPack(key, { id: '2027-01-en-2', seq: 2, region: draftRegion(1) });
    const t = await installed([first, second]);
    localStorage.setItem(PACKS_BOOTING_KEY, '99');
    await new PackInstaller(t.deps).boot();
    expect(state().packs.map((p) => p.status)).toEqual(['active', 'disabled']);
    localStorage.setItem(PACKS_BOOTING_KEY, 'hỏng');
    await new PackInstaller(t.deps).boot();
    expect(state().packs.map((p) => p.status)).toEqual(['active', 'disabled']);
  });

  it('còn cờ mà không còn gói nào đang bật: chỉ xoá cờ', async () => {
    localStorage.setItem(PACKS_BOOTING_KEY, '3');
    const t = setup({});
    await t.installer.boot();
    expect(localStorage.getItem(PACKS_BOOTING_KEY)).toBeNull();
  });

  it('tệp gói đã mất (Cache Storage bị dọn): bỏ gói và gói requires nó khỏi danh sách để lần kiểm sau tải lại', async () => {
    const first = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const second = buildPack(key, { id: '2027-01-en-2', seq: 2, region: draftRegion(1), requires: [first.id] });
    const t = await installed([first, second]);
    await (await t.caches.open(PACKS_CACHE)).delete(packFileUrl('/', first.id, 'content.json'));
    const booted = new PackInstaller(t.deps);
    await booted.boot();
    await booted.settled();
    expect(state().packs).toEqual([]);
    expect(t.caches.urls(AUDIO_CACHE)).toEqual([]);
    expect(t.applied).toHaveLength(2);
  });

  it('app đã đóng gói mọi vùng của gói: xoá tệp, ghi bundled, không tải lại; gói requires nó vẫn bật', async () => {
    const reviewed = regions.en.find((r) => r.status !== 'draft')!;
    const old = buildPack(key, { id: '2026-12-en-1', seq: 1, region: reviewed });
    const next = buildPack(key, { id: '2027-01-en-1', seq: 2, requires: [old.id] });
    const t = await installed([old, next]);
    const booted = new PackInstaller(t.deps);
    await booted.boot();
    await booted.settled();
    expect(state().packs.map((p) => [p.id, p.status])).toEqual([
      [old.id, 'bundled'],
      [next.id, 'active'],
    ]);
    expect(t.caches.urls(PACKS_CACHE).some((u) => u.includes(old.id))).toBe(false);
    expect(t.applied.at(-1)).toEqual([next.content]);
    expect(await new PackInstaller(t.deps).check(true)).toBe('checked');
  });

  it('không có Cache Storage: không gộp gì', async () => {
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const t = await installed([pack]);
    const fresh = new PackInstaller({ ...t.deps, caches: undefined });
    await fresh.boot();
    expect(t.applied).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem(PACKS_STATE_KEY)!).packs).toHaveLength(1);
  });
});

describe('PackInstaller: sửa sau review vòng 1', () => {
  const urls = (t: ReturnType<typeof setup>) => t.srv.calls.map((c) => c.url.replace(`${ORIGIN}/packs/`, ''));

  it('gói không hợp với bản app (minContent): bỏ trước khi tải tệp nào, nhớ lại, không tải lại, không còn trong cỡ chờ', async () => {
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 1, minContent: '999999' });
    const t = setup(withCatalog([pack]));
    expect(await t.installer.check(false)).toBe('checked');
    expect(urls(t)).toEqual(['catalog.json', 'catalog.json.sig', `${pack.id}/pack.json`, `${pack.id}/pack.json.sig`]);
    expect(t.logs[0]).toMatch(/^\[packs\] Bỏ gói 2027-01-en-1: không hợp với bản app \(.*minContent 999999/);
    expect(state().rejected).toEqual([{ id: pack.id, seq: 1, size: pack.entry.size, app: 'app-1' }]);
    expect(state().pending).toEqual([]);
    expect(t.changes.at(-1)?.pending).toEqual([]);
    // Bố mẹ bấm lại: danh mục kiểm lại nhưng gói đã từ chối không tải lại
    t.srv.calls.length = 0;
    expect(await t.installer.check(true)).toBe('checked');
    expect(urls(t)).toEqual(['catalog.json', 'catalog.json.sig']);
    // Bản app đổi (dấu khác): thử lại
    const updated = new PackInstaller({ ...t.deps, appKey: 'app-2' });
    t.srv.calls.length = 0;
    expect(await updated.check(true)).toBe('failed');
    expect(urls(t)).toContain(`${pack.id}/pack.json`);
    expect(state().rejected.map((r) => r.app)).toEqual(['app-2']);
  });

  it('gói sửa lại là gói mã mới (đợt mới): tải như thường, gói cũ vẫn nhớ là đã từ chối', async () => {
    const bad = buildPack(key, { id: '2027-01-en-1', seq: 1, minContent: '999999' });
    const t = setup(withCatalog([bad]));
    expect(await t.installer.check(true)).toBe('failed');
    const fixed = buildPack(key, { id: '2027-02-en-1', seq: 2 });
    Object.assign(t.srv.files, withCatalog([bad, fixed], { issuedAt: '2027-01-03T00:00:00.000Z' }));
    expect(await t.installer.check(true)).toBe('installed');
    expect(state().rejected.map((r) => r.id)).toEqual([bad.id]);
    expect(state().packs.map((p) => p.id)).toEqual([fixed.id]);
  });

  it('phòng thủ: dòng danh mục của gói đã từ chối đổi (cùng mã, seq khác) thì thử lại', async () => {
    const bad = buildPack(key, { id: '2027-01-en-1', seq: 1, minContent: '999999' });
    const t = setup(withCatalog([bad]));
    expect(await t.installer.check(true)).toBe('failed');
    const fixed = buildPack(key, { id: '2027-01-en-1', seq: 2 });
    Object.assign(t.srv.files, withCatalog([fixed], { issuedAt: '2027-01-03T00:00:00.000Z' }));
    expect(await t.installer.check(true)).toBe('installed');
    expect(state().rejected).toEqual([]);
  });

  it('trò lạ trong chỉ mục, cỡ chỉ mục khác danh mục: bỏ ngay ở pack.json, nhớ lại', async () => {
    const base = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const unknownGame = resignPack(base, key, (index) => {
      index.games = ['eval'];
    });
    const otherSize = { ...base, entry: { ...base.entry, size: base.entry.size + 1 } };
    for (const pack of [unknownGame, otherSize]) {
      localStorage.clear();
      const t = setup(withCatalog([pack]));
      expect(await t.installer.check(true)).toBe('failed');
      expect(t.logs).toEqual(['[packs] Bỏ gói 2027-01-en-1: chỉ mục không khớp danh mục.']);
      expect(urls(t)).not.toContain(`${base.id}/content.json`);
      expect(state().rejected).toHaveLength(1);
    }
  });

  it('gói requires gói đã từ chối: bỏ khỏi danh sách chờ ngay, không tải, không chọn ở lượt kiểm sau', async () => {
    const first = buildPack(key, { id: '2027-01-en-1', seq: 1, minContent: '999999' });
    const second = buildPack(key, { id: '2027-01-en-2', seq: 2, region: draftRegion(1), requires: [first.id] });
    const t = setup(withCatalog([first, second]));
    expect(await t.installer.check(true)).toBe('failed');
    expect(state().rejected.map((r) => r.id)).toEqual([first.id]);
    expect(state().pending).toEqual([]);
    expect(urls(t)).not.toContain(`${second.id}/pack.json`);
    expect(await t.installer.check(true)).toBe('checked');
    expect(state().pending).toEqual([]);
  });

  it('Tomo báo một gói trong lúc lượt tải gói khác đang chạy: không bị ghi đè (CP-Q12)', async () => {
    const first = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const second = buildPack(key, { id: '2027-01-en-2', seq: 2, region: draftRegion(1) });
    const t = setup(withCatalog([first]));
    expect(await t.installer.check(true)).toBe('installed');
    Object.assign(t.srv.files, withCatalog([first, second], { issuedAt: '2027-01-03T00:00:00.000Z' }));
    const inner = t.deps.fetch;
    let announced: string[] | undefined;
    const slow = new PackInstaller({
      ...t.deps,
      fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input).endsWith(`${second.id}/content.json`)) announced ??= t.installer.takeAnnouncement();
        return inner(input, init);
      }) as typeof fetch,
    });
    expect(await slow.check(true)).toBe('installed');
    expect(announced).toEqual(['en']);
    expect(state().packs.map((p) => [p.id, p.announced])).toEqual([
      [first.id, true],
      [second.id, false],
    ]);
  });

  it('thu hồi một gói gỡ luôn gói requires nó trong lần chạy này', async () => {
    const first = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const second = buildPack(key, { id: '2027-01-en-2', seq: 2, region: draftRegion(1), requires: [first.id] });
    const t = setup(withCatalog([first, second]));
    expect(await t.installer.check(true)).toBe('installed');
    Object.assign(
      t.srv.files,
      buildCatalog(key, [first, second], { revoked: [first.id], issuedAt: '2027-01-03T00:00:00.000Z' }),
    );
    expect(await t.installer.check(true)).toBe('checked');
    expect(state().packs).toEqual([]);
    expect(t.applied.at(-1)).toEqual([]);
    expect(t.caches.urls(AUDIO_CACHE)).toEqual([]);
    expect(t.caches.urls(PACKS_CACHE)).toEqual([]);
  });

  it('trần byte: danh mục báo quá cỡ, chỉ mục gửi quá trần, tệp dài hơn cỡ trong chỉ mục', async () => {
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const big = new Response('x', { headers: { 'content-length': String(1024 * 1024) } });
    const t = setup(withCatalog([pack]), {
      fetch: (async () => big) as unknown as typeof fetch,
    });
    expect(await t.installer.check(true)).toBe('failed');
    expect(t.logs).toEqual(['[packs] Bỏ danh mục gói: không qua kiểm chữ ký.']);

    // Chỉ mục gửi từng khúc vượt trần (không báo Content-Length)
    localStorage.clear();
    const files = withCatalog([pack]);
    const t2 = setup(files);
    const inner = t2.deps.fetch;
    const streamed = new PackInstaller({
      ...t2.deps,
      fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
        if (!String(input).endsWith('pack.json')) return inner(input, init);
        const chunk = new Uint8Array(600 * 1024);
        const body = new ReadableStream<Uint8Array>({
          pull(controller) {
            controller.enqueue(chunk);
          },
        });
        return new Response(body);
      }) as typeof fetch,
    });
    expect(await streamed.check(true)).toBe('failed');
    expect(t2.logs).toEqual(['[packs] Chưa nhận gói 2027-01-en-1: chỉ mục quá lớn; lần sau thử lại.']);

    // Tệp âm thanh dài hơn cỡ ghi trong chỉ mục: sai, dừng đọc ở đúng cỡ
    localStorage.clear();
    const long = withCatalog([pack]);
    long[`${pack.id}/${AUDIO_FILE}`] = new Uint8Array(pack.index.files[AUDIO_FILE]!.size + 10);
    const t3 = setup(long);
    expect(await t3.installer.check(true)).toBe('failed');
    expect(t3.logs).toEqual(['[packs] Chưa nhận gói 2027-01-en-1: tệp sai cỡ hoặc sai SHA-256; lần sau thử lại.']);
  });

  it('phản hồi không có thân luồng (trình duyệt cũ): đọc cả khối, vẫn giữ trần', async () => {
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const files = withCatalog([pack]);
    const plain = (bytes: Uint8Array | undefined) =>
      ({
        ok: !!bytes,
        headers: new Headers(),
        body: null,
        arrayBuffer: async () => bytes!.slice().buffer,
      }) as unknown as Response;
    const t = setup(files, {
      fetch: (async (input: RequestInfo | URL) =>
        plain(files[String(input).replace(`${ORIGIN}/packs/`, '')])) as typeof fetch,
    });
    expect(await t.installer.check(true)).toBe('installed');
    localStorage.clear();
    files['catalog.json.sig'] = new Uint8Array(300);
    const t2 = setup(files, { fetch: t.deps.fetch });
    expect(await t2.installer.check(true)).toBe('failed');
  });

  it('trình duyệt báo mất mạng: không gọi máy phát', async () => {
    const t = setup(withCatalog([buildPack(key, { id: '2027-01-en-1', seq: 1 })]));
    t.setOnline(false);
    expect(await t.installer.check(true)).toBe('offline');
    expect(t.srv.calls).toEqual([]);
  });

  it('bố mẹ bấm tải khi lượt tự động đang chạy: chờ lượt đó xong rồi chạy lượt của bố mẹ', async () => {
    const t = setup(withCatalog([buildPack(key, { id: '2027-01-en-1', seq: 1 })]));
    t.setConnection('other');
    const auto = t.installer.check(false);
    const manual = t.installer.check(true);
    expect(manual).not.toBe(auto);
    expect(t.installer.check(true)).toBe(manual);
    expect(t.installer.check(false)).toBe(manual);
    expect(await auto).toBe('checked');
    expect(await manual).toBe('installed');
    // Lượt trước lỗi bất ngờ: lượt của bố mẹ vẫn chạy
    localStorage.clear();
    const t2 = setup(withCatalog([buildPack(key, { id: '2027-01-en-1', seq: 1 })]), {
      connection: () => Promise.reject(new Error('x')),
    });
    const broken = t2.installer.check(false);
    const after = t2.installer.check(true);
    await expect(broken).rejects.toThrow('x');
    expect(await after).toBe('installed');
  });

  it('tệp tạm hỏng từ lần trước: kiểm lại băm, tải lại', async () => {
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const t = setup(withCatalog([pack]));
    await (await t.caches.open(PACKS_TEMP_CACHE)).put(packFileUrl('/', pack.id, 'content.json'), new Response('hỏng'));
    expect(await t.installer.check(true)).toBe('installed');
    expect(urls(t)).toContain(`${pack.id}/content.json`);
  });

  it('khởi động: âm thanh của gói đã mất thì bỏ gói để tải lại; gói vừa tắt thì xoá tệp', async () => {
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const t = setup(withCatalog([pack]));
    expect(await t.installer.check(true)).toBe('installed');
    installPacks([]);
    await (await t.caches.open(AUDIO_CACHE)).delete(packFileUrl('/', pack.id, AUDIO_FILE));
    const booted = new PackInstaller(t.deps);
    await booted.boot();
    expect(state().packs).toEqual([]);
    await booted.settled();
    expect(t.caches.urls(PACKS_CACHE)).toEqual([]);

    localStorage.clear();
    const t2 = setup(withCatalog([pack]));
    expect(await t2.installer.check(true)).toBe('installed');
    localStorage.setItem(PACKS_BOOTING_KEY, '1');
    const rebooted = new PackInstaller(t2.deps);
    await rebooted.boot();
    expect(state().packs.map((p) => p.status)).toEqual(['disabled']);
    await rebooted.settled();
    expect(t2.caches.urls(PACKS_CACHE)).toEqual([]);
    expect(t2.caches.urls(AUDIO_CACHE)).toEqual([]);
  });

  it('khởi động: chỉ mục đã mất thì bỏ gói, dọn tệp sau (không chờ); Cache Storage lỗi tạm thì giữ gói, lần sau bật', async () => {
    const first = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const second = buildPack(key, { id: '2027-01-en-2', seq: 2, region: draftRegion(1), requires: [first.id] });
    const t = setup(withCatalog([first, second]));
    expect(await t.installer.check(true)).toBe('installed');
    installPacks([]);
    t.caches.failOpen = true;
    const logs = t.logs.length;
    await new PackInstaller(t.deps).boot();
    expect(state().packs.map((p) => [p.id, p.status])).toEqual([
      [first.id, 'active'],
      [second.id, 'active'],
    ]);
    expect(t.logs.slice(logs)).toEqual(['[packs] Chưa đọc được gói 2027-01-en-1 lần này.']);
    t.caches.failOpen = false;
    await (await t.caches.open(PACKS_CACHE)).delete(packFileUrl('/', first.id, 'pack.json'));
    await new PackInstaller(t.deps).boot();
    await vi.waitFor(() => expect(t.caches.urls(AUDIO_CACHE)).toEqual([]));
    expect(state().packs).toEqual([]);
  });

  it('gói requires gói app đã đóng gói (bundled): cài được', async () => {
    const pack = buildPack(key, { id: '2027-02-en-1', seq: 2, requires: ['2026-12-en-1'] });
    localStorage.setItem(
      PACKS_STATE_KEY,
      JSON.stringify({
        v: 1,
        packs: [
          {
            id: '2026-12-en-1',
            seq: 1,
            subject: 'en',
            installedAt: '2026-12-01T00:00:00.000Z',
            regions: [],
            requires: [],
            status: 'bundled',
            announced: true,
          },
        ],
        pending: [],
        retiredKeys: [],
        rejected: [],
      }),
    );
    const t = setup(withCatalog([pack]));
    expect(await t.installer.check(true)).toBe('installed');
  });

  it('Cache Storage lỗi khi xoá tệp của gói vừa tắt: bỏ qua', async () => {
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const t = setup(withCatalog([pack]));
    expect(await t.installer.check(true)).toBe('installed');
    localStorage.setItem(PACKS_BOOTING_KEY, '1');
    t.caches.failOpen = true;
    await new PackInstaller(t.deps).boot();
    expect(state().packs.map((p) => p.status)).toEqual(['disabled']);
  });
});

describe('PackInstaller: sửa sau review vòng 2', () => {
  const urls = (t: ReturnType<typeof setup>) => t.srv.calls.map((c) => c.url.replace(`${ORIGIN}/packs/`, ''));
  afterEach(() => {
    broken.validate = false;
  });

  it('một tệp âm thanh sai: dừng, không bắt đầu tải tệp mới', async () => {
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 1, extraAudio: 8 });
    const t = setup(withCatalog([pack]));
    t.srv.files[`${pack.id}/${AUDIO_FILE}`] = new TextEncoder().encode('âm thanh khác');
    expect(await t.installer.check(true)).toBe('failed');
    expect(urls(t).filter((u) => u.includes('/audio/')).length).toBeLessThan(9);
    expect(state().rejected).toEqual([]);
    expect(state().tried.map((r) => r.id)).toEqual([pack.id]);
  });

  it('mất mạng giữa lượt tự động: không thử lại gói đó trong ngày; bố mẹ bấm thì thử ngay; hôm sau tự thử lại', async () => {
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const t = setup(withCatalog([pack]));
    const audio = t.srv.files[`${pack.id}/${AUDIO_FILE}`]!;
    delete t.srv.files[`${pack.id}/${AUDIO_FILE}`];
    expect(await t.installer.check(false)).toBe('failed');
    expect(state().tried).toEqual([{ id: pack.id, day: '2027-01-05' }]);
    t.srv.calls.length = 0;
    expect(await t.installer.check(false)).toBe('checked');
    expect(t.srv.calls).toEqual([]);
    const tomorrow = new PackInstaller({ ...t.deps, now: () => new Date('2027-01-06T08:00:00') });
    expect(await tomorrow.check(false)).toBe('failed');
    expect(state().tried).toEqual([{ id: pack.id, day: '2027-01-06' }]);
    t.srv.files[`${pack.id}/${AUDIO_FILE}`] = audio;
    expect(await t.installer.check(true)).toBe('installed');
    expect(state().tried).toEqual([]);
  });

  it('hàm kiểm ném lỗi với dữ liệu lạ: từ chối gói (không coi là mất mạng, không tải lại mãi)', async () => {
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const t = setup(withCatalog([pack]));
    broken.validate = true;
    expect(await t.installer.check(true)).toBe('failed');
    expect(t.logs).toEqual(['[packs] Bỏ gói 2027-01-en-1: 1 lỗi nội dung.']);
    expect(state().rejected.map((r) => r.id)).toEqual([pack.id]);
    expect(state().tried).toEqual([]);
  });

  it('hai gói cùng không hợp: nhớ cả hai, mỗi gói một dòng', async () => {
    const first = buildPack(key, { id: '2027-01-en-1', seq: 1, minContent: '999999' });
    const second = buildPack(key, { id: '2027-01-en-2', seq: 2, region: draftRegion(1), minContent: '999999' });
    const t = setup(withCatalog([first, second]));
    expect(await t.installer.check(true)).toBe('failed');
    expect(state().rejected.map((r) => r.id)).toEqual([first.id, second.id]);
  });

  it('chữ ký: WebCrypto ném lỗi thì coi là chữ ký sai', async () => {
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const real = defaultSubtle()!;
    let calls = 0;
    const subtle = {
      importKey: real.importKey.bind(real),
      digest: real.digest.bind(real),
      verify: (...args: Parameters<typeof real.verify>) => {
        // Danh mục kiểm được, chỉ mục thì WebCrypto ném lỗi
        if (++calls > 1) throw new Error('WebCrypto lỗi');
        return real.verify(...args);
      },
    } as unknown as typeof real;
    const t = setup(withCatalog([pack]), { subtle });
    expect(await t.installer.check(true)).toBe('failed');
    expect(t.logs).toEqual(['[packs] Chưa nhận gói 2027-01-en-1: chữ ký sai; lần sau thử lại.']);
  });

  it('chỉ mục ghi requires khác danh mục: bỏ', async () => {
    const pack = resignPack(buildPack(key, { id: '2027-01-en-1', seq: 1 }), key, (index) => {
      index.requires = ['2026-12-en-1'];
    });
    const t = setup(withCatalog([pack]));
    expect(await t.installer.check(true)).toBe('failed');
    expect(t.logs).toEqual(['[packs] Bỏ gói 2027-01-en-1: chỉ mục không khớp danh mục.']);
  });

  it('gói cần một gói đang bật mà lần này chưa đọc được: không tải, không từ chối, còn chờ, không tính vào nút Tải', async () => {
    const first = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const second = buildPack(key, { id: '2027-01-en-2', seq: 2, region: draftRegion(1), requires: [first.id] });
    const t = setup(withCatalog([first]));
    expect(await t.installer.check(true)).toBe('installed');
    Object.assign(t.srv.files, withCatalog([first, second], { issuedAt: '2027-01-03T00:00:00.000Z' }));
    // Bộ cài mới chưa bật gói đầu (vd. Cache Storage lỗi tạm lúc khởi động)
    const fresh = new PackInstaller(t.deps);
    t.srv.calls.length = 0;
    t.logs.length = 0;
    expect(await fresh.check(true)).toBe('checked');
    expect(urls(t)).toEqual(['catalog.json', 'catalog.json.sig']);
    expect(t.logs).toEqual([]);
    expect(state().rejected).toEqual([]);
    expect(state().pending.map((p) => p.id)).toEqual([second.id]);
    expect(t.changes.at(-1)?.pending).toEqual([]);
  });

  it('tệp tạm của gói không còn chờ tải (thu hồi khi đang tải dở) bị dọn khi nhận danh mục', async () => {
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const t = setup(withCatalog([]));
    const temp = await t.caches.open(PACKS_TEMP_CACHE);
    await temp.put(packFileUrl('/', pack.id, 'content.json'), new Response('dở'));
    await temp.put('https://khac.example/x', new Response('lạ'));
    expect(await t.installer.check(true)).toBe('checked');
    expect(t.caches.urls(PACKS_TEMP_CACHE)).toEqual([]);
  });

  it('danh mục ghi ngày tương lai (quá 1 ngày so với giờ máy): bỏ', async () => {
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const t = setup(withCatalog([pack], { issuedAt: '2027-01-07T00:00:00.000Z' }));
    expect(await t.installer.check(true)).toBe('failed');
    expect(state().catalogIssuedAt).toBeUndefined();
    Object.assign(t.srv.files, withCatalog([pack], { issuedAt: '2027-01-06T00:00:00.000Z' }));
    expect(await t.installer.check(true)).toBe('installed');
  });

  it('danh mục khoá mới cho khoá của danh mục đã nhận thôi dùng: nhận dù issuedAt cũ hơn', async () => {
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const fresh = testKey('key-b');
    const t = setup(withCatalog([pack], { issuedAt: '2027-01-05T12:00:00.000Z' }), {
      keys: { [key.keyId]: key.jwk, [fresh.keyId]: fresh.jwk },
    });
    expect(await t.installer.check(true)).toBe('installed');
    expect(state().catalogKeyId).toBe(key.keyId);
    // Cũ hơn, cùng khoá: phát lại, bỏ
    Object.assign(t.srv.files, buildCatalog(key, [pack], { issuedAt: '2027-01-04T00:00:00.000Z', revoked: [pack.id] }));
    expect(await t.installer.check(true)).toBe('failed');
    // Cũ hơn, khoá mới, cho khoá cũ thôi dùng: nhận, thu hồi chạy
    Object.assign(
      t.srv.files,
      buildCatalog(fresh, [pack], {
        issuedAt: '2027-01-04T00:00:00.000Z',
        revoked: [pack.id],
        retiredKeys: [key.keyId],
      }),
    );
    expect(await t.installer.check(true)).toBe('checked');
    expect(state().packs).toEqual([]);
    expect(state().catalogKeyId).toBe(fresh.keyId);
  });

  it('khởi động: bật gói lỗi thì tắt ngay gói mới nhất và gói requires nó, bật lại phần còn lại', async () => {
    const first = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const second = buildPack(key, { id: '2027-01-en-2', seq: 2, region: draftRegion(1) });
    const t = setup(withCatalog([first, second]));
    expect(await t.installer.check(true)).toBe('installed');
    installPacks([]);
    const applied: number[] = [];
    const booted = new PackInstaller({
      ...t.deps,
      apply: (list) => {
        applied.push(list.length);
        if (list.length > 1) throw new Error('gói hỏng luật');
        installPacks(list);
      },
    });
    await booted.boot();
    expect(applied).toEqual([2, 1]);
    expect(state().packs.map((p) => [p.id, p.status])).toEqual([
      [first.id, 'active'],
      [second.id, 'disabled'],
    ]);
    expect(localStorage.getItem(PACKS_BOOTING_KEY)).toBe('1');
    expect(t.logs.at(-1)).toBe('[packs] Tắt 1 gói: bật gói bị lỗi.');
    await booted.settled();
    expect(t.caches.urls(AUDIO_CACHE)).toEqual([packFileUrl('/', first.id, AUDIO_FILE)]);
  });

  it('khởi động: gói nào bật cũng lỗi thì tắt hết, về dữ liệu đóng gói, xoá cờ', async () => {
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const t = setup(withCatalog([pack]));
    expect(await t.installer.check(true)).toBe('installed');
    installPacks([]);
    const applied: number[] = [];
    const booted = new PackInstaller({
      ...t.deps,
      apply: (list) => {
        applied.push(list.length);
        if (list.length > 0) throw new Error('gói hỏng luật');
      },
    });
    await booted.boot();
    expect(applied).toEqual([1, 0]);
    expect(state().packs.map((p) => p.status)).toEqual(['disabled']);
    expect(localStorage.getItem(PACKS_BOOTING_KEY)).toBeNull();
  });
});

describe('PackInstaller: sửa sau review vòng 3', () => {
  const urls = (t: ReturnType<typeof setup>) => t.srv.calls.map((c) => c.url.replace(`${ORIGIN}/packs/`, ''));
  afterEach(() => {
    broken.parseIndex = false;
  });

  it('ghi tệp âm thanh lỗi (hết chỗ): dừng mọi việc tải, không còn tải gì sau khi lượt kết thúc', async () => {
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 1, extraAudio: 8 });
    const t = setup(withCatalog([pack]));
    const temp = await t.caches.open(PACKS_TEMP_CACHE);
    const put = temp.put.bind(temp);
    let audioPuts = 0;
    temp.put = (req, res) => {
      if (String(req).includes('/audio/') && ++audioPuts === 2) return Promise.reject(new Error('hết chỗ'));
      return put(req, res);
    };
    expect(await t.installer.check(true)).toBe('failed');
    expect(t.logs.at(-1)).toBe('[packs] Dừng tải gói 2027-01-en-1: không ghi được bộ nhớ đệm.');
    const fetched = t.srv.calls.length;
    expect(urls(t).filter((u) => u.includes('/audio/')).length).toBeLessThan(9);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(t.srv.calls.length).toBe(fetched);
    expect(state().tried.map((r) => r.id)).toEqual([pack.id]);
  });

  it('cài xong mà bật gói lỗi: tắt gói đó (không tải lại), các gói khác vẫn bật', async () => {
    const first = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const second = buildPack(key, { id: '2027-01-en-2', seq: 2, region: draftRegion(1) });
    const t = setup(withCatalog([first, second]), {
      apply: (list) => {
        if (list.some((p) => p.regions[0]?.id === second.content.regions[0]!.id)) throw new Error('gói hỏng luật');
        installPacks(list);
      },
    });
    expect(await t.installer.check(true)).toBe('installed');
    expect(state().packs.map((p) => [p.id, p.status])).toEqual([
      [first.id, 'active'],
      [second.id, 'disabled'],
    ]);
    expect(regionsOfSubject('en').some((r) => r.id === first.content.regions[0]!.id)).toBe(true);
    expect(await t.installer.check(true)).toBe('checked');
  });

  it('thu hồi xong mà bật lại phần còn lại lỗi: tắt gói mới nhất còn lại', async () => {
    const first = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const second = buildPack(key, { id: '2027-01-en-2', seq: 2, region: draftRegion(1) });
    const third = buildPack(key, { id: '2027-01-en-3', seq: 3, region: draftRegion(2) });
    let failOn = -1;
    const t = setup(withCatalog([first, second, third]), {
      apply: (list) => {
        if (list.length === failOn) throw new Error('gói hỏng luật');
        installPacks(list);
      },
    });
    expect(await t.installer.check(true)).toBe('installed');
    failOn = 2;
    Object.assign(
      t.srv.files,
      withCatalog([first, second, third], { issuedAt: '2027-01-03T00:00:00.000Z', revoked: [first.id] }),
    );
    expect(await t.installer.check(true)).toBe('checked');
    expect(state().packs.map((p) => [p.id, p.status])).toEqual([
      [second.id, 'active'],
      [third.id, 'disabled'],
    ]);
  });

  it('khởi động: pack.json trong bộ nhớ đọc hỏng (hàm đọc ném lỗi) thì bỏ gói để tải lại, không bỏ qua mãi', async () => {
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const t = setup(withCatalog([pack]));
    expect(await t.installer.check(true)).toBe('installed');
    installPacks([]);
    broken.parseIndex = true;
    const booted = new PackInstaller(t.deps);
    await booted.boot();
    broken.parseIndex = false;
    expect(state().packs).toEqual([]);
    await booted.settled();
    expect(t.caches.urls(PACKS_CACHE)).toEqual([]);
  });

  it('danh mục chỉ cho thôi dùng khoá đứng trước khoá ký nó trong PACK_KEYS, không bao giờ chính khoá ký', async () => {
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const spare = testKey('key-b');
    const keys = { [key.keyId]: key.jwk, [spare.keyId]: spare.jwk };
    for (const retiredKeys of [['key-b'], ['key-a']]) {
      localStorage.clear();
      const t = setup({ ...buildCatalog(key, [pack], { retiredKeys }), ...pack.files }, { keys });
      expect(await t.installer.check(true)).toBe('failed');
      expect(t.logs).toEqual(['[packs] Bỏ danh mục gói: không qua kiểm chữ ký.']);
      expect(state().retiredKeys).toEqual([]);
    }
    localStorage.clear();
    const t = setup({ ...buildCatalog(spare, [pack], { retiredKeys: ['key-a', 'khoa-la'] }), ...pack.files }, { keys });
    expect(await t.installer.check(true)).toBe('failed');
    expect(state().retiredKeys).toEqual(['key-a', 'khoa-la']);
  });

  it('thẻ khác nhận danh mục mới hơn trong lúc chờ: danh mục cũ không ghi đè', async () => {
    const pack = buildPack(key, { id: '2027-01-en-1', seq: 1 });
    const t = setup(withCatalog([pack], { revoked: [] }));
    const inner = t.deps.fetch;
    const racing = new PackInstaller({
      ...t.deps,
      fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input).endsWith('catalog.json.sig'))
          localStorage.setItem(
            PACKS_STATE_KEY,
            JSON.stringify({ ...state(), catalogIssuedAt: '2027-01-04T00:00:00.000Z', catalogKeyId: key.keyId }),
          );
        return inner(input, init);
      }) as typeof fetch,
    });
    expect(await racing.check(true)).toBe('checked');
    expect(state().catalogIssuedAt).toBe('2027-01-04T00:00:00.000Z');
    expect(state().lastCheck).toBeUndefined();
    expect(state().pending).toEqual([]);
  });
});
