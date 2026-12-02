import { describe, expect, it, vi } from 'vitest';
import type { SpeechSegment } from '@study/content';
import {
  emptyManifest,
  findClip,
  resolveClip,
  Speaker,
  type AudioManifest,
  type SpeakerBackend,
  type SpeakerOptions,
} from './speaker';

const manifest: AudioManifest = {
  voices: [
    { id: 'vi-a', lang: 'vi', engine: 'vieneu', label: 'A' },
    { id: 'vi-b', lang: 'vi', engine: 'vieneu', label: 'B' },
    { id: 'ja-z', lang: 'ja', engine: 'voicevox', label: 'Z', credit: 'VOICEVOX:Z' },
  ],
  clips: {
    'vi-a': { 'vi|xin chào': 'audio/vi-a/1.ogg', 'vi|chỉ a': 'audio/vi-a/2.ogg' },
    'vi-b': { 'vi|xin chào': 'audio/vi-b/1.ogg' },
    'ja-z': { 'ja|ねこ': 'audio/ja-z/1.ogg' },
  },
};

describe('resolveClip', () => {
  it('ưu tiên giọng đã chọn', () => {
    expect(resolveClip(manifest, { lang: 'vi', text: 'xin chào' }, 'vi-b')).toBe('audio/vi-b/1.ogg');
  });
  it('giọng đã chọn thiếu file thì lấy giọng khác cùng ngôn ngữ', () => {
    expect(resolveClip(manifest, { lang: 'vi', text: 'chỉ a' }, 'vi-b')).toBe('audio/vi-a/2.ogg');
  });
  it('không chọn giọng thì lấy giọng đầu tiên có file', () => {
    expect(resolveClip(manifest, { lang: 'vi', text: 'xin chào' })).toBe('audio/vi-a/1.ogg');
  });
  it('không có file thì trả null', () => {
    expect(resolveClip(manifest, { lang: 'en', text: 'hello' })).toBeNull();
    expect(resolveClip(emptyManifest(), { lang: 'vi', text: 'xin chào' })).toBeNull();
  });

  describe('giọng tiếng Anh theo accent', () => {
    const en: AudioManifest = {
      voices: [
        { id: 'en-vieneu', lang: 'en', engine: 'vieneu', label: 'VieNeu' },
        { id: 'en-us', lang: 'en', engine: 'kokoro', label: 'US', accent: 'us' },
        { id: 'en-uk-1', lang: 'en', engine: 'kokoro', label: 'UK 1', accent: 'uk' },
        { id: 'en-uk-2', lang: 'en', engine: 'kokoro', label: 'UK 2', accent: 'uk' },
      ],
      clips: {
        'en-vieneu': { 'en|cat': 'v/cat', 'en|only-v': 'v/only' },
        'en-us': { 'en|cat': 'us/cat', 'en|dog': 'us/dog' },
        'en-uk-1': { 'en|cat': 'uk1/cat' },
        'en-uk-2': { 'en|cat': 'uk2/cat' },
      },
    };
    const cat = { lang: 'en' as const, text: 'cat' };

    it('UK: lấy giọng UK đầu tiên, không lấy giọng chưa xếp loại hay giọng US đứng trước', () => {
      expect(resolveClip(en, cat, undefined, 'uk')).toBe('uk1/cat');
      expect(resolveClip(en, cat, undefined, 'us')).toBe('us/cat');
    });

    it('giọng người chọn chỉ đứng đầu khi cùng accent', () => {
      expect(resolveClip(en, cat, 'en-uk-2', 'uk')).toBe('uk2/cat');
      expect(resolveClip(en, cat, 'en-us', 'uk')).toBe('uk1/cat');
    });

    it('không có giọng đúng accent thì lấy giọng tiếng Anh khác (giọng người chọn trước), cuối cùng là null', () => {
      expect(resolveClip(en, { lang: 'en', text: 'dog' }, undefined, 'uk')).toBe('us/dog');
      expect(resolveClip(en, { lang: 'en', text: 'only-v' }, 'en-us', 'uk')).toBe('v/only');
      expect(resolveClip(en, { lang: 'en', text: 'mouse' }, undefined, 'uk')).toBeNull();
    });

    it('accent không ảnh hưởng ngôn ngữ khác; không truyền accent thì giữ thứ tự cũ', () => {
      expect(resolveClip(manifest, { lang: 'vi', text: 'xin chào' }, undefined, 'uk')).toBe('audio/vi-a/1.ogg');
      expect(resolveClip(en, cat)).toBe('v/cat');
    });
  });
});

describe('findClip', () => {
  it('trả kèm giọng của file để biết giọng nằm sẵn trong app hay tải thêm', () => {
    expect(findClip(manifest, { lang: 'ja', text: 'ねこ' })).toEqual({
      path: 'audio/ja-z/1.ogg',
      voice: manifest.voices[2],
    });
  });
});

function fakeBackend() {
  const played: string[] = [];
  let release: (() => void) | null = null;
  const backend: SpeakerBackend & { played: string[]; hold: boolean; failFiles: boolean; release(): void } = {
    played,
    hold: false,
    failFiles: false,
    playFile: vi.fn(async (url: string) => {
      played.push(`file:${url}`);
      if (backend.hold) await new Promise<void>((r) => (release = r));
      return !backend.failFiles;
    }),
    speakSystem: vi.fn(async (s: SpeechSegment) => {
      played.push(`tts:${s.lang}:${s.text}`);
      return true;
    }),
    stop: vi.fn(() => {
      release?.();
      release = null;
    }),
    release: () => release?.(),
  };
  return backend;
}

const opts = (over: Partial<SpeakerOptions> = {}): SpeakerOptions => ({
  rate: 1,
  voices: {},
  skipTranslations: false,
  ...over,
});

describe('Speaker', () => {
  it('phát file tiếng Anh theo giọng tiếng Anh trong cài đặt', async () => {
    const backend = fakeBackend();
    const en: AudioManifest = {
      voices: [
        { id: 'us', lang: 'en', engine: 'kokoro', label: 'US', accent: 'us' },
        { id: 'uk', lang: 'en', engine: 'kokoro', label: 'UK', accent: 'uk' },
      ],
      clips: { us: { 'en|cat': 'us.m4a' }, uk: { 'en|cat': 'uk.m4a' } },
    };
    let accent: SpeakerOptions['englishAccent'] = 'uk';
    const speaker = new Speaker(
      backend,
      () => en,
      () => opts({ englishAccent: accent }),
      '/',
    );
    await speaker.say([{ lang: 'en', text: 'cat' }]);
    accent = 'us';
    await speaker.say([{ lang: 'en', text: 'cat' }]);
    expect(backend.played).toEqual(['file:/uk.m4a', 'file:/us.m4a']);
  });

  it('đọc lần lượt: có file thì phát file, không thì dùng giọng của máy, báo chỉ số đoạn', async () => {
    const backend = fakeBackend();
    const speaker = new Speaker(
      backend,
      () => manifest,
      () => opts(),
      '/base/',
    );
    const seen: number[] = [];
    await speaker.say(
      [
        { lang: 'ja', text: 'ねこ' },
        { lang: 'vi', text: 'con mèo' },
      ],
      (i) => seen.push(i),
    );
    expect(backend.played).toEqual(['file:/base/audio/ja-z/1.ogg', 'tts:vi:con mèo']);
    expect(seen).toEqual([0, 1, -1]);
  });

  it('localOnly: báo giọng của máy chỉ được dùng giọng chạy trên máy; mặc định không ép', async () => {
    const backend = fakeBackend();
    const speaker = new Speaker(
      backend,
      () => manifest,
      () => opts(),
    );
    await speaker.say([{ lang: 'vi', text: 'Bông' }], undefined, 1, { localOnly: true });
    expect(backend.speakSystem).toHaveBeenLastCalledWith({ lang: 'vi', text: 'Bông' }, 1, true);
    await speaker.say([{ lang: 'vi', text: 'chào' }]);
    expect(backend.speakSystem).toHaveBeenLastCalledWith({ lang: 'vi', text: 'chào' }, 1, false);
  });

  it('tắt tiếng Việt chỉ bỏ dòng dịch, lời hướng dẫn vẫn đọc', async () => {
    const backend = fakeBackend();
    const speaker = new Speaker(
      backend,
      () => manifest,
      () => opts({ skipTranslations: true }),
    );
    await speaker.say([
      { lang: 'vi', text: 'dòng dịch', translation: true },
      { lang: 'en', text: 'hello' },
      { lang: 'vi', text: 'hướng dẫn' },
    ]);
    expect(backend.played).toEqual(['tts:en:hello', 'tts:vi:hướng dẫn']);
  });

  it('file không phát được (lỗi, Safari không giải mã được) thì đọc bằng giọng của máy', async () => {
    const backend = fakeBackend();
    backend.failFiles = true;
    const speaker = new Speaker(
      backend,
      () => manifest,
      () => opts(),
      '',
    );
    await speaker.say([{ lang: 'ja', text: 'ねこ' }]);
    expect(backend.played).toEqual(['file:audio/ja-z/1.ogg', 'tts:ja:ねこ']);
  });

  it('tốc độ riêng cho một lượt nhân với tốc độ trong cài đặt (đọc chậm khi gõ sai)', async () => {
    const backend = fakeBackend();
    const speaker = new Speaker(
      backend,
      () => manifest,
      () => opts({ rate: 1.25 }),
      '',
    );
    await speaker.say([{ lang: 'ja', text: 'ねこ' }], undefined, 0.8);
    expect(backend.playFile).toHaveBeenCalledWith('audio/ja-z/1.ogg', 1);
  });

  it('dùng giọng người dùng chọn', async () => {
    const backend = fakeBackend();
    const speaker = new Speaker(
      backend,
      () => manifest,
      () => opts({ voices: { vi: 'vi-b' } }),
      '',
    );
    await speaker.say([{ lang: 'vi', text: 'xin chào' }]);
    expect(backend.played).toEqual(['file:audio/vi-b/1.ogg']);
  });

  it('lượt đọc (turn) tăng mỗi lần say / stop', async () => {
    const speaker = new Speaker(
      fakeBackend(),
      () => manifest,
      () => opts(),
    );
    const start = speaker.turn;
    await speaker.say([{ lang: 'vi', text: 'a' }]);
    expect(speaker.turn).toBe(start + 1);
    speaker.stop();
    expect(speaker.turn).toBe(start + 2);
  });

  it('lần gọi mới huỷ lần đang đọc', async () => {
    const backend = fakeBackend();
    backend.hold = true;
    const speaker = new Speaker(
      backend,
      () => manifest,
      () => opts(),
      '',
    );
    const seen: number[] = [];
    const first = speaker.say(
      [
        { lang: 'ja', text: 'ねこ' },
        { lang: 'vi', text: 'không được đọc' },
      ],
      (i) => seen.push(i),
    );
    backend.hold = false;
    const second = speaker.say([{ lang: 'en', text: 'hi' }]);
    await Promise.all([first, second]);
    expect(backend.played).toEqual(['file:audio/ja-z/1.ogg', 'tts:en:hi']);
    expect(seen).toEqual([0, -1]); // bị huỷ vẫn báo xong để bỏ tô sáng
  });

  it('stop dừng cả lần đang đọc', async () => {
    const backend = fakeBackend();
    backend.hold = true;
    const speaker = new Speaker(
      backend,
      () => manifest,
      () => opts(),
      '',
    );
    const run = speaker.say([
      { lang: 'ja', text: 'ねこ' },
      { lang: 'en', text: 'never' },
    ]);
    speaker.stop();
    await run;
    expect(backend.played).toEqual(['file:audio/ja-z/1.ogg']);
    expect(backend.stop).toHaveBeenCalled();
  });

  it('cờ speaking: bật khi đang đọc, tắt khi xong / stop / lỗi; lượt cũ bị huỷ không tắt cờ của lượt mới', async () => {
    const backend = fakeBackend();
    backend.hold = true;
    const speaker = new Speaker(
      backend,
      () => manifest,
      () => opts(),
      '',
    );
    expect(speaker.speaking.value).toBe(false);
    const first = speaker.say([{ lang: 'ja', text: 'ねこ' }]);
    expect(speaker.speaking.value).toBe(true);
    const second = speaker.say([{ lang: 'ja', text: 'ねこ' }]);
    await first;
    expect(speaker.speaking.value).toBe(true);
    speaker.stop();
    expect(speaker.speaking.value).toBe(false);
    await second;
    backend.hold = false;
    await speaker.say([{ lang: 'vi', text: 'xin chào' }]);
    expect(speaker.speaking.value).toBe(false);
    backend.failFiles = true;
    backend.speakSystem = vi.fn(async () => {
      throw new Error('hỏng');
    });
    await expect(speaker.say([{ lang: 'vi', text: 'xin chào' }])).rejects.toThrow('hỏng');
    expect(speaker.speaking.value).toBe(false);
  });
});

describe('Speaker với URL clip giải riêng (bản app)', () => {
  const opts = (): SpeakerOptions => ({ rate: 1, voices: {}, skipTranslations: false });
  const seg = { lang: 'vi', text: 'xin chào' } as const;

  it('phát URL đã giải, thu hồi URL blob sau khi phát', async () => {
    const backend = fakeBackend();
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const speaker = new Speaker(
      backend,
      () => manifest,
      opts,
      '/',
      async () => 'blob:tomo-1',
    );
    await speaker.say([seg]);
    expect(backend.played).toEqual(['file:blob:tomo-1']);
    expect(revoke).toHaveBeenCalledWith('blob:tomo-1');
    revoke.mockRestore();
  });

  it('file chưa có trên máy (giọng tải thêm chưa tải): dùng giọng của máy', async () => {
    const backend = fakeBackend();
    const speaker = new Speaker(
      backend,
      () => manifest,
      opts,
      '/',
      async () => null,
    );
    await speaker.say([seg]);
    expect(backend.played).toEqual(['tts:vi:xin chào']);
  });

  it('lượt mới cắt ngang trong lúc giải URL: không phát file cũ, vẫn thu hồi URL blob', async () => {
    const backend = fakeBackend();
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    let resolve: (url: string) => void = () => {};
    const speaker = new Speaker(
      backend,
      () => manifest,
      opts,
      '/',
      () => new Promise((r) => (resolve = r)),
    );
    const first = speaker.say([seg]);
    await Promise.resolve();
    speaker.stop();
    resolve('blob:cu');
    await first;
    expect(backend.played).toEqual([]);
    expect(revoke).toHaveBeenCalledWith('blob:cu');
    revoke.mockRestore();
  });
});
