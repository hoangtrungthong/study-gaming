import { afterEach, describe, expect, it, vi } from 'vitest';
import { settings } from '../settings';
import { Capacitor } from '@capacitor/core';
import { loadManifest, manifest, setPackAudio, speaker } from './index';
import { emptyManifest } from './speaker';

afterEach(() => {
  setPackAudio([]);
  vi.unstubAllGlobals();
  settings.englishAccent = 'uk';
  vi.restoreAllMocks();
  manifest.value = emptyManifest();
});

const withClip = {
  voices: [{ id: 'v', lang: 'vi', engine: 'vieneu', label: 'V', bundled: true }],
  clips: { v: { 'vi|xin chào': 'audio/v/1.m4a' } },
};

describe('audio/index', () => {
  it('âm thanh của gói nội dung gộp vào manifest, giữ cả sau khi nạp lại manifest đóng gói', async () => {
    const pack = {
      regions: [],
      items: [],
      levelIds: [],
      voices: [{ id: 'v2', lang: 'vi' as const, engine: 'vieneu', label: 'V2', credit: 'Ghi công' }],
      clips: { v: { 'vi|mới': 'packs/p/audio/v/0123456789abcdef.m4a' } },
    };
    setPackAudio([pack]);
    expect(manifest.value.clips.v).toEqual({ 'vi|mới': 'packs/p/audio/v/0123456789abcdef.m4a' });
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(withClip), { status: 200 })),
    );
    await loadManifest();
    expect(manifest.value.clips.v).toEqual({
      'vi|xin chào': 'audio/v/1.m4a',
      'vi|mới': 'packs/p/audio/v/0123456789abcdef.m4a',
    });
    expect(manifest.value.voices.map((v) => [v.id, v.packOnly])).toEqual([
      ['v', undefined],
      ['v2', true],
    ]);
  });

  it('nạp manifest âm thanh tạo sẵn', async () => {
    const data = { voices: [{ id: 'v', lang: 'vi', engine: 'vieneu', label: 'V' }], clips: { v: {} } };
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(data), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await loadManifest();
    expect(fetchMock).toHaveBeenCalledWith('/audio/manifest.json');
    expect(manifest.value).toEqual(data);
    // Có mạng: tải sẵn âm thanh vào bộ nhớ đệm (ở đây manifest không có file nên không mở cache).
  });

  it('bản web có mạng: tải sẵn âm thanh vào Cache Storage', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(withClip), { status: 200 })),
    );
    const open = vi.fn(async () => ({ keys: async () => [], match: async () => undefined, add: vi.fn() }));
    vi.stubGlobal('caches', { open });
    await loadManifest();
    await vi.waitFor(() => expect(open).toHaveBeenCalled());
  });

  it('bản app: không chép âm thanh đã nằm sẵn trong app vào Cache Storage (Yêu cầu 2.3)', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(withClip), { status: 200 })),
    );
    const open = vi.fn();
    vi.stubGlobal('caches', { open });
    await loadManifest();
    await new Promise((resolve) => setTimeout(resolve));
    expect(manifest.value).toEqual(withClip);
    expect(open).not.toHaveBeenCalled();
  });

  it('không có manifest hoặc mất mạng thì giữ manifest rỗng (dùng giọng của máy)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 404 })),
    );
    await loadManifest();
    expect(manifest.value).toEqual(emptyManifest());
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new Error('offline'))),
    );
    await loadManifest();
    expect(manifest.value).toEqual(emptyManifest());
  });

  it('speaker dùng chung đọc theo cài đặt và manifest hiện tại', async () => {
    Object.defineProperty(window, 'speechSynthesis', {
      value: { getVoices: () => [], speak: vi.fn(), cancel: vi.fn() },
      configurable: true,
    });
    const played: string[] = [];
    vi.stubGlobal(
      'Audio',
      class {
        playbackRate = 1;
        onended: (() => void) | null = null;
        onerror: (() => void) | null = null;
        constructor(src: string) {
          played.push(src);
        }
        play() {
          queueMicrotask(() => this.onended?.());
          return Promise.resolve();
        }
        pause() {}
      },
    );
    manifest.value = {
      voices: [{ id: 'v', lang: 'vi', engine: 'vieneu', label: 'V' }],
      clips: { v: { 'vi|xin chào': 'audio/v/1.ogg' } },
    };
    await speaker.say([{ lang: 'vi', text: 'xin chào' }]);
    expect(played).toEqual(['/audio/v/1.ogg']);

    // Tiếng Anh theo giọng Anh / Mỹ trong cài đặt: file của giọng đúng accent; không có file thì giọng máy theo accent.
    manifest.value = {
      voices: [
        { id: 'us', lang: 'en', engine: 'kokoro', label: 'US', accent: 'us' },
        { id: 'uk', lang: 'en', engine: 'kokoro', label: 'UK', accent: 'uk' },
      ],
      clips: { us: { 'en|cat': 'audio/us/1.m4a' }, uk: { 'en|cat': 'audio/uk/1.m4a' } },
    };
    settings.englishAccent = 'uk';
    await speaker.say([{ lang: 'en', text: 'cat' }]);
    settings.englishAccent = 'us';
    await speaker.say([{ lang: 'en', text: 'cat' }]);
    expect(played.slice(1)).toEqual(['/audio/uk/1.m4a', '/audio/us/1.m4a']);
    await speaker.say([{ lang: 'en', text: 'dog' }]);
    expect(played).toHaveLength(3);
  });
});
