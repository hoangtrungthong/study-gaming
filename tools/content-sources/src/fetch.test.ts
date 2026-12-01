import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchSources, httpFetcher, type Fetcher } from './fetch';
import { emptyLock, entryFor, LOCK_NOTE, parseLock, serializeLock, sha256 } from './lock';
import { SOURCES, selectSources, type SourceDef } from './sources';

const remote: SourceDef = {
  name: 'demo',
  title: 'Nguồn thử',
  url: 'https://example.test/demo.txt',
  file: 'demo.txt',
  format: 'text',
  version: '1.0',
  snapshotOf: 'http://old.example/demo',
  license: 'CC BY',
  licenseUrl: 'https://example.test/license',
  attribution: 'Ghi công thử',
  groups: ['check'],
};
const local: SourceDef = { ...remote, name: 'local', file: 'data/local.csv', local: true, groups: ['it'] };
const bytes = (text: string) => new Uint8Array(Buffer.from(text));

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'content-sources-'));
  mkdirSync(join(dir, 'data'));
  writeFileSync(join(dir, 'data', 'local.csv'), 'a,b\n');
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** Fetcher giả đếm số lần gọi, không chạm mạng. */
function fakeFetcher(text: string): Fetcher & { calls: string[] } {
  const calls: string[] = [];
  const fetcher = async (url: string) => {
    calls.push(url);
    return bytes(text);
  };
  return Object.assign(fetcher, { calls });
}

const run = (fetcher: Fetcher, lock = emptyLock(), update = false, defs = [remote, local]) =>
  fetchSources({ defs, baseDir: dir, cacheDir: join(dir, '.cache'), lock, fetcher, today: '2026-11-20', update });

describe('fetchSources', () => {
  it('lần đầu: tải nguồn mạng vào cache, ghi khoá cho cả nguồn commit trong repo', async () => {
    const fetcher = fakeFetcher('v1');
    const { lock, results } = await run(fetcher);
    expect(fetcher.calls).toEqual([remote.url]);
    expect(readFileSync(join(dir, '.cache', 'demo.txt'), 'utf8')).toBe('v1');
    expect(results.map((r) => r.status)).toEqual(['downloaded', 'recorded']);
    expect(lock.sources[0]).toEqual({
      name: 'demo',
      title: 'Nguồn thử',
      url: remote.url,
      retrieved: '2026-11-20',
      license: 'CC BY',
      licenseUrl: remote.licenseUrl,
      attribution: 'Ghi công thử',
      bytes: 2,
      sha256: sha256(bytes('v1')),
      snapshotOf: remote.snapshotOf,
      version: '1.0',
    });
    expect(lock.sources[1]!.sha256).toBe(sha256(bytes('a,b\n')));
  });

  it('chạy lại khi checksum trùng thì không tải lại và giữ ngày tải cũ', async () => {
    const first = await run(fakeFetcher('v1'));
    const fetcher = fakeFetcher('v1');
    const second = await fetchSources({
      defs: [remote, local],
      baseDir: dir,
      cacheDir: join(dir, '.cache'),
      lock: first.lock,
      fetcher,
      today: '2026-12-01',
    });
    expect(fetcher.calls).toEqual([]);
    expect(second.results.map((r) => r.status)).toEqual(['skipped', 'skipped']);
    expect(second.lock.sources.map((e) => e.retrieved)).toEqual(['2026-11-20', '2026-11-20']);
  });

  it('thiếu file cache: tải lại, bản tải trùng khoá thì nhận', async () => {
    const first = await run(fakeFetcher('v1'));
    rmSync(join(dir, '.cache', 'demo.txt'));
    const { results } = await run(fakeFetcher('v1'), first.lock);
    expect(results[0]!.status).toBe('downloaded');
  });

  it('nguồn đổi bản mà không có --update: báo changed, không ghi đè cache', async () => {
    const first = await run(fakeFetcher('v1'));
    writeFileSync(join(dir, '.cache', 'demo.txt'), 'hỏng');
    writeFileSync(join(dir, 'data', 'local.csv'), 'đã sửa\n');
    const { results, lock } = await run(fakeFetcher('v2'), first.lock);
    expect(results.map((r) => r.status)).toEqual(['changed', 'changed']);
    expect(results[0]!.message).toContain('--update');
    expect(readFileSync(join(dir, '.cache', 'demo.txt'), 'utf8')).toBe('hỏng');
    expect(lock.sources[0]!.sha256).toBe(sha256(bytes('v1')));
  });

  it('có --update: nhận bản mới, ghi ngày tải mới', async () => {
    const first = await run(fakeFetcher('v1'));
    rmSync(join(dir, '.cache', 'demo.txt'));
    writeFileSync(join(dir, 'data', 'local.csv'), 'đã sửa\n');
    const { results, lock } = await fetchSources({
      defs: [remote, local],
      baseDir: dir,
      cacheDir: join(dir, '.cache'),
      lock: first.lock,
      fetcher: fakeFetcher('v2'),
      today: '2026-12-01',
      update: true,
    });
    expect(results.map((r) => r.status)).toEqual(['updated', 'recorded']);
    expect(lock.sources.map((e) => e.retrieved)).toEqual(['2026-12-01', '2026-12-01']);
    expect(readFileSync(join(dir, '.cache', 'demo.txt'), 'utf8')).toBe('v2');
  });

  it('file cache có sẵn mà khoá chưa có: ghi khoá, không tải', async () => {
    mkdirSync(join(dir, '.cache'));
    writeFileSync(join(dir, '.cache', 'demo.txt'), 'tay');
    const fetcher = fakeFetcher('v1');
    const { results } = await run(fetcher, emptyLock(), false, [remote]);
    expect(fetcher.calls).toEqual([]);
    expect(results[0]).toEqual({ name: 'demo', status: 'recorded', message: 'demo.txt' });
  });
});

describe('httpFetcher', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('gửi User-Agent chung, trả về byte; lỗi HTTP thì ném lỗi', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      expect((init?.headers as Record<string, string>)['User-Agent']).toBe('content-sources-tool/0.1');
      return new Response('nội dung', { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);
    expect(Buffer.from(await httpFetcher('https://example.test/a')).toString()).toBe('nội dung');

    vi.stubGlobal('fetch', async () => new Response('', { status: 404 }));
    await expect(httpFetcher('https://example.test/b')).rejects.toThrow('lỗi HTTP 404');
  });
});

describe('sources.lock.json', () => {
  it('đọc khoá rỗng / thiếu / hỏng mảng', () => {
    expect(parseLock(undefined)).toEqual(emptyLock());
    expect(parseLock('  ')).toEqual(emptyLock());
    expect(parseLock('{"sources": 3}')).toEqual({ note: LOCK_NOTE, sources: [] });
  });

  it('ghi theo thứ tự danh sách nguồn, nguồn lạ xếp cuối theo tên, có xuống dòng cuối', () => {
    const a = entryFor(local, bytes('a'), '2026-11-20');
    const b = entryFor(remote, bytes('b'), '2026-11-20');
    const z = { ...b, name: 'zeta' };
    const y = { ...b, name: 'yota' };
    const text = serializeLock({ note: LOCK_NOTE, sources: [z, a, y, b] }, [remote, local]);
    expect(parseLock(text).sources.map((e) => e.name)).toEqual(['demo', 'local', 'yota', 'zeta']);
    expect(text.endsWith('}\n')).toBe(true);
  });

  it('entryFor bỏ trường không có', () => {
    const plain: SourceDef = { ...remote };
    delete plain.version;
    delete plain.snapshotOf;
    const keys = Object.keys(entryFor(plain, bytes('x'), 'd'));
    expect(keys).not.toContain('version');
    expect(keys).not.toContain('snapshotOf');
  });
});

describe('danh sách nguồn', () => {
  it('chọn theo tên, theo nhóm, rỗng là tất cả; tên lạ báo lỗi', () => {
    expect(selectSources([])).toBe(SOURCES);
    expect(selectSources(['jmdict']).map((s) => s.name)).toEqual(['jmdict']);
    const check = selectSources(['check', 'cefrj']).map((s) => s.name);
    expect(check).toContain('waller-n3-vocab');
    expect(check).toContain('unihan');
    expect(check).not.toContain('tatoeba-vie');
    expect(() => selectSources(['oxford'])).toThrow('Không có nguồn hay nhóm "oxford"');
  });

  it('mọi nguồn có giấy phép, ghi công; tên không trùng; không có nguồn phi thương mại', () => {
    const names = SOURCES.map((s) => s.name);
    expect(new Set(names).size).toBe(names.length);
    for (const s of SOURCES) {
      expect(s.license).toBeTruthy();
      expect(s.attribution).toBeTruthy();
      expect(s.license).not.toMatch(/NC/);
      expect(new URL(s.url).hostname).not.toMatch(/oxford|cambridge|^(www\.)?code\.org$|csta|ipa\.go\.jp/i);
    }
    expect(SOURCES.find((s) => s.name === 'waller-n5-vocab')?.url).toContain('id_/http://www.tanos.co.uk');
    expect(existsSync(new URL('../data/cefrj-1.6.csv', import.meta.url))).toBe(true);
  });
});
