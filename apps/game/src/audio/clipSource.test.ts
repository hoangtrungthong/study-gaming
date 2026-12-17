import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveClipUrl } from './clipSource';
import { AUDIO_CACHE } from './offlineCache';
import type { Clip, VoiceInfo } from './speaker';

const bundled: VoiceInfo = { id: 'vi-a', lang: 'vi', engine: 'vieneu', label: 'A', bundled: true };
const extra: VoiceInfo = { id: 'vi-b', lang: 'vi', engine: 'vieneu', label: 'B' };
const clip = (voice: VoiceInfo | undefined): Clip => ({ path: `audio/${voice?.id ?? 'x'}/1.m4a`, voice });

/** Cache Storage giả: chỉ có các URL truyền vào. */
function fakeCaches(urls: string[]) {
  const open = vi.fn(async (name: string) => ({
    match: async (url: string) => (name === AUDIO_CACHE && urls.includes(url) ? new Response('âm thanh') : undefined),
  }));
  return { open } as unknown as CacheStorage & { open: typeof open };
}

afterEach(() => vi.restoreAllMocks());

describe('resolveClipUrl', () => {
  it('âm thanh của gói nội dung (packs/…): web và app đều đọc Cache Storage, kể cả giọng bundled; chưa có thì không có file', async () => {
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:pack');
    const packClip: Clip = { path: 'packs/p/audio/vi-a/0123456789abcdef.m4a', voice: bundled };
    const caches = fakeCaches(['/packs/p/audio/vi-a/0123456789abcdef.m4a']);
    expect(await resolveClipUrl(packClip, { native: false, base: '/', caches })).toBe('blob:pack');
    expect(await resolveClipUrl(packClip, { native: true, base: '/', caches })).toBe('blob:pack');
    expect(await resolveClipUrl(packClip, { native: false, base: '/', caches: fakeCaches([]) })).toBeNull();
    expect(create).toHaveBeenCalledTimes(2);
  });

  it('bản web: luôn là đường dẫn thường (service worker lo phần không có mạng)', async () => {
    const caches = fakeCaches([]);
    expect(await resolveClipUrl(clip(extra), { native: false, base: '/', caches })).toBe('/audio/vi-b/1.m4a');
    expect(caches.open).not.toHaveBeenCalled();
  });

  it('bản app, giọng nằm sẵn trong app: đường dẫn thường, không đọc Cache Storage', async () => {
    const caches = fakeCaches([]);
    expect(await resolveClipUrl(clip(bundled), { native: true, base: '/', caches })).toBe('/audio/vi-a/1.m4a');
    expect(caches.open).not.toHaveBeenCalled();
  });

  it('bản app, giọng tải thêm đã có trong Cache Storage: phát bằng URL blob', async () => {
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:tomo-1');
    const caches = fakeCaches(['/audio/vi-b/1.m4a']);
    expect(await resolveClipUrl(clip(extra), { native: true, base: '/', caches })).toBe('blob:tomo-1');
    expect(create).toHaveBeenCalledOnce();
  });

  it('bản app, giọng tải thêm chưa tải (hoặc giọng lạ không có trong manifest): không có file', async () => {
    const caches = fakeCaches([]);
    expect(await resolveClipUrl(clip(extra), { native: true, base: '/', caches })).toBeNull();
    expect(await resolveClipUrl(clip(undefined), { native: true, base: '/', caches })).toBeNull();
  });

  it('bản app không có Cache Storage hoặc Cache Storage lỗi: không có file, không ném lỗi', async () => {
    expect(await resolveClipUrl(clip(extra), { native: true, base: '/' })).toBeNull();
    const broken = { open: vi.fn().mockRejectedValue(new Error('hết chỗ')) } as unknown as CacheStorage;
    expect(await resolveClipUrl(clip(extra), { native: true, base: '/', caches: broken })).toBeNull();
  });
});
