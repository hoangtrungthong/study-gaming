import { describe, expect, it } from 'vitest';
import { AUDIO_CACHE } from '../audio/offlineCache';
import { FakeCacheStorage } from '../test/fakeCaches';
import { PACKS_CACHE, PACKS_TEMP_CACHE } from './constants';
import type { PackIndex } from '@study/content';
import { cleanTempFiles, deletePackFiles, finalCacheOf, packFilePaths, packFileUrl, readPackJson } from './cacheFiles';

describe('tệp gói trong Cache Storage', () => {
  it('URL khoá theo origin của trang; âm thanh vào tomo-audio-v1, còn lại tomo-packs-v1', () => {
    expect(packFileUrl('/', 'p-1', 'content.json')).toBe(`${location.origin}/packs/p-1/content.json`);
    expect(finalCacheOf('audio/v/0123456789abcdef.m4a')).toBe(AUDIO_CACHE);
    expect(finalCacheOf('content.json')).toBe(PACKS_CACHE);
  });

  it('đọc JSON; thiếu hay hỏng thì undefined; Cache Storage lỗi thì ném lỗi (không coi là gói đã mất)', async () => {
    const caches = new FakeCacheStorage();
    const cache = await caches.open(PACKS_CACHE);
    await cache.put(packFileUrl('/', 'p-1', 'content.json'), new Response('{"a":1}'));
    await cache.put(packFileUrl('/', 'p-1', 'pack.json'), new Response('{hỏng'));
    expect(await readPackJson(caches.asCacheStorage(), '/', 'p-1', 'content.json')).toEqual({ a: 1 });
    expect(await readPackJson(caches.asCacheStorage(), '/', 'p-1', 'pack.json')).toBeUndefined();
    expect(await readPackJson(caches.asCacheStorage(), '/', 'p-2', 'content.json')).toBeUndefined();
    caches.failOpen = true;
    await expect(readPackJson(caches.asCacheStorage(), '/', 'p-1', 'content.json')).rejects.toThrow();
  });

  it('xoá mọi tệp của một gói ở cả ba bộ nhớ, không đụng gói khác; lỗi thì bỏ qua', async () => {
    const caches = new FakeCacheStorage();
    for (const name of [PACKS_CACHE, PACKS_TEMP_CACHE, AUDIO_CACHE]) {
      const cache = await caches.open(name);
      await cache.put(packFileUrl('/', 'p-1', 'x'), new Response('1'));
      await cache.put(packFileUrl('/', 'p-10', 'x'), new Response('1'));
    }
    await deletePackFiles(caches.asCacheStorage(), '/', 'p-1');
    for (const name of [PACKS_CACHE, PACKS_TEMP_CACHE, AUDIO_CACHE])
      expect(caches.urls(name)).toEqual([packFileUrl('/', 'p-10', 'x')]);
    caches.failOpen = true;
    await expect(deletePackFiles(caches.asCacheStorage(), '/', 'p-10')).resolves.toBeUndefined();
  });

  it('biết danh sách tệp (theo chỉ mục) thì xoá đúng các khoá đó, không duyệt cả bộ nhớ', async () => {
    const caches = new FakeCacheStorage();
    const audio = await caches.open(AUDIO_CACHE);
    await audio.put(packFileUrl('/', 'p-1', 'audio/v/0123456789abcdef.m4a'), new Response('1'));
    await audio.put(packFileUrl('/', 'p-1', 'audio/v/ffffffffffffffff.m4a'), new Response('1'));
    await (await caches.open(PACKS_CACHE)).put(packFileUrl('/', 'p-1', 'pack.json'), new Response('{}'));
    audio.keys = () => Promise.reject(new Error('không được duyệt'));
    const index = { files: { 'content.json': {}, 'audio/v/0123456789abcdef.m4a': {} } } as unknown as PackIndex;
    expect(packFilePaths(index)).toEqual(['pack.json', 'content.json', 'audio/v/0123456789abcdef.m4a']);
    await deletePackFiles(caches.asCacheStorage(), '/', 'p-1', packFilePaths(index));
    expect(caches.urls(AUDIO_CACHE)).toEqual([packFileUrl('/', 'p-1', 'audio/v/ffffffffffffffff.m4a')]);
    expect(caches.urls(PACKS_CACHE)).toEqual([]);
  });

  it('xoá theo danh sách chỉ ở bộ nhớ chính của tệp và bộ nhớ tạm; Cache Storage lỗi thì bỏ qua', async () => {
    const caches = new FakeCacheStorage();
    const key = packFileUrl('/', 'p-1', 'content.json');
    for (const name of [PACKS_CACHE, PACKS_TEMP_CACHE, AUDIO_CACHE])
      await (await caches.open(name)).put(key, new Response('1'));
    await deletePackFiles(caches.asCacheStorage(), '/', 'p-1', ['content.json']);
    expect(caches.urls(PACKS_CACHE)).toEqual([]);
    expect(caches.urls(PACKS_TEMP_CACHE)).toEqual([]);
    expect(caches.urls(AUDIO_CACHE)).toEqual([key]);
    caches.failOpen = true;
    await expect(deletePackFiles(caches.asCacheStorage(), '/', 'p-1', ['content.json'])).resolves.toBeUndefined();
  });

  it('dọn tệp tạm của gói không còn chờ, giữ gói còn chờ; Cache Storage lỗi thì bỏ qua', async () => {
    const caches = new FakeCacheStorage();
    const temp = await caches.open(PACKS_TEMP_CACHE);
    await temp.put(packFileUrl('/', 'p-1', 'content.json'), new Response('1'));
    await temp.put(packFileUrl('/', 'p-2', 'content.json'), new Response('1'));
    await temp.put('https://khac.example/packs/p-1/x', new Response('1'));
    await cleanTempFiles(caches.asCacheStorage(), '/', new Set(['p-1']));
    expect(caches.urls(PACKS_TEMP_CACHE)).toEqual([packFileUrl('/', 'p-1', 'content.json')]);
    caches.failOpen = true;
    await expect(cleanTempFiles(caches.asCacheStorage(), '/', new Set())).resolves.toBeUndefined();
  });
});
