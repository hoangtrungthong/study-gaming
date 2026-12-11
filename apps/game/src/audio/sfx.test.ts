import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { settings, defaultSettings } from '../settings';
import {
  createBrowserSfxBackend,
  DUCK_GAIN,
  IDLE_SUSPEND_MS,
  MAX_LATE_MS,
  playSfx,
  REPEAT_GAP_MS,
  SFX,
  SFX_CREDIT,
  SFX_FORMATS,
  SFX_GAIN,
  SfxPlayer,
  type SfxBackend,
  type SfxOptions,
} from './sfx';

const flush = () => new Promise((r) => setTimeout(r, 0));

/** AudioContext giả: ghi lại nút đã tạo, giải mã thành `{ from: <đuôi> }`, đuôi trong `bad` thì giải mã lỗi. */
function fakeContext(bad: string[] = []) {
  const sources: { buffer: unknown; onended: (() => void) | null; start: ReturnType<typeof vi.fn> }[] = [];
  const gains: { gain: { value: number }; disconnect: ReturnType<typeof vi.fn> }[] = [];
  const ctx = {
    state: 'suspended',
    destination: {},
    resume: vi.fn(async () => void (ctx.state = 'running')),
    suspend: vi.fn(async () => void (ctx.state = 'suspended')),
    decodeAudioData: vi.fn(async (data: ArrayBuffer & { ext?: string }) => {
      if (bad.includes(data.ext!)) throw new Error('không giải mã được');
      return { from: data.ext };
    }),
    createGain: vi.fn(() => {
      const g = { gain: { value: 1 }, connect: vi.fn(), disconnect: vi.fn() };
      gains.push(g);
      return g;
    }),
    createBufferSource: vi.fn(() => {
      const s = { buffer: null, onended: null, connect: vi.fn(), disconnect: vi.fn(), start: vi.fn() };
      sources.push(s);
      return s;
    }),
  };
  return { ctx, sources, gains };
}

function setup(over: Partial<SfxBackend> = {}, opts: Partial<SfxOptions> = {}, bad: string[] = []) {
  const fake = fakeContext(bad);
  let time = 1000;
  const backend: SfxBackend = {
    createContext: vi.fn(() => fake.ctx as unknown as AudioContext),
    load: vi.fn(async (url: string) => Object.assign(new ArrayBuffer(1), { ext: url.split('.').pop() })),
    canPlayOgg: () => true,
    now: () => time,
    ...over,
  };
  const options: SfxOptions = { enabled: true, ducked: false, ...opts };
  const player = new SfxPlayer(backend, () => options, '/base/');
  return { player, backend, options, ...fake, tick: (ms: number) => (time += ms) };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Object.assign(settings, defaultSettings());
});

describe('SfxPlayer', () => {
  it('phát file .ogg của tiếng được gọi, âm lượng nhỏ hơn giọng đọc; lần đầu tải sẵn mọi tiếng', async () => {
    const t = setup();
    t.player.play('correct');
    await flush();
    expect(t.ctx.resume).toHaveBeenCalled();
    expect(t.backend.load).toHaveBeenCalledWith('/base/sfx/confirmation_001.ogg');
    for (const { file } of Object.values(SFX)) expect(t.backend.load).toHaveBeenCalledWith(`/base/sfx/${file}.ogg`);
    expect(t.sources).toHaveLength(1);
    expect(t.sources[0]!.buffer).toEqual({ from: 'ogg' });
    expect(t.sources[0]!.start).toHaveBeenCalled();
    expect(t.gains[0]!.gain.value).toBeCloseTo(SFX_GAIN * SFX.correct.gain);
    // Lần sau dùng lại bản đã giải mã, không tải lại
    t.tick(1000);
    t.player.play('correct');
    await flush();
    expect(t.backend.load).toHaveBeenCalledTimes(Object.keys(SFX).length);
    expect(t.sources).toHaveLength(2);
  });

  it('tắt trong Cài đặt thì không tạo gì, không tải gì', async () => {
    const t = setup({}, { enabled: false });
    t.player.play('wrong');
    await flush();
    expect(t.backend.createContext).not.toHaveBeenCalled();
    expect(t.backend.load).not.toHaveBeenCalled();
  });

  it('máy không có Web Audio thì im lặng, chỉ thử tạo một lần', async () => {
    const t = setup({ createContext: vi.fn(() => null) });
    t.player.play('star');
    t.tick(1000);
    t.player.play('star');
    await flush();
    expect(t.backend.createContext).toHaveBeenCalledTimes(1);
    expect(t.backend.load).not.toHaveBeenCalled();
  });

  it('Tomo đang nói thì phát nhỏ lại', async () => {
    const t = setup({}, { ducked: true });
    t.player.play('wrong');
    await flush();
    expect(t.gains[0]!.gain.value).toBeCloseTo(SFX_GAIN * SFX.wrong.gain * DUCK_GAIN);
  });

  it('cùng một tiếng gọi hai lần sát nhau chỉ phát một lần; tiếng khác vẫn phát', async () => {
    const t = setup();
    t.player.play('correct');
    t.player.play('correct');
    t.player.play('wrong');
    await flush();
    expect(t.sources).toHaveLength(2);
    t.tick(REPEAT_GAP_MS);
    t.player.play('correct');
    await flush();
    expect(t.sources).toHaveLength(3);
  });

  it('không giải mã được .ogg thì thử .m4a; máy không phát được Ogg thì thử .m4a trước', async () => {
    const t = setup({}, {}, ['ogg']);
    t.player.play('star');
    await flush();
    expect(t.backend.load).toHaveBeenCalledWith('/base/sfx/glass_001.m4a');
    expect(t.sources[0]!.buffer).toEqual({ from: 'm4a' });

    const safari = setup({ canPlayOgg: () => false });
    safari.player.play('star');
    await flush();
    expect(safari.backend.load).toHaveBeenCalledWith(`/base/sfx/glass_001.${SFX_FORMATS[1]}`);
    expect(safari.backend.load).not.toHaveBeenCalledWith('/base/sfx/glass_001.ogg');
  });

  it('tải lỗi thì im lặng, lần sau tải lại', async () => {
    const t = setup({ load: vi.fn(async () => null) });
    t.player.play('complete');
    await flush();
    expect(t.sources).toHaveLength(0);
    const calls = vi.mocked(t.backend.load).mock.calls.length;
    t.tick(1000);
    t.player.play('complete');
    await flush();
    expect(vi.mocked(t.backend.load).mock.calls.length).toBeGreaterThan(calls);
  });

  it('tải xong quá muộn so với lúc chạm thì bỏ, không phát lệch hình', async () => {
    let finish: (v: ArrayBuffer) => void = () => {};
    const t = setup({ load: vi.fn(() => new Promise<ArrayBuffer>((r) => (finish = r))) });
    t.player.play('wrong');
    t.tick(MAX_LATE_MS + 1);
    finish(Object.assign(new ArrayBuffer(1), { ext: 'ogg' }));
    await flush();
    expect(t.sources).toHaveLength(0);
  });

  it('phát xong thì gỡ nút; hết tiếng một lúc mới tạm dừng AudioContext cho đỡ tốn pin', async () => {
    const t = setup();
    t.player.play('correct');
    t.player.play('wrong');
    await flush();
    vi.useFakeTimers();
    t.sources[0]!.onended!();
    expect(t.gains[0]!.disconnect).toHaveBeenCalled();
    t.sources[1]!.onended!();
    vi.advanceTimersByTime(IDLE_SUSPEND_MS - 1);
    expect(t.ctx.suspend).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(t.ctx.suspend).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('có tiếng mới trước khi hết giờ chờ thì không tạm dừng', async () => {
    vi.useFakeTimers();
    const t = setup();
    t.player.play('correct');
    await vi.advanceTimersByTimeAsync(0);
    t.sources[0]!.onended!();
    vi.advanceTimersByTime(IDLE_SUSPEND_MS / 2);
    t.tick(1000);
    t.player.play('star');
    await vi.advanceTimersByTimeAsync(0);
    expect(t.sources).toHaveLength(2);
    vi.advanceTimersByTime(IDLE_SUSPEND_MS);
    expect(t.ctx.suspend).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('AudioContext không chạy được (bị từ chối, hoặc Safari ngoài lượt chạm) thì bỏ tiếng, không xếp hàng phát dồn', async () => {
    const t = setup();
    t.ctx.resume.mockRejectedValue(new Error('chưa chạm'));
    t.player.play('correct');
    await flush();
    expect(t.sources).toHaveLength(0);

    const ios = setup();
    ios.ctx.resume.mockResolvedValue(undefined);
    ios.player.play('star');
    await flush();
    expect(ios.ctx.state).toBe('suspended');
    expect(ios.sources).toHaveLength(0);
  });

  it('tạm dừng bị từ chối thì bỏ qua; start lỗi vẫn trả lượt để còn tạm dừng', async () => {
    const t = setup();
    t.ctx.suspend.mockRejectedValue(new Error('đã đóng'));
    t.ctx.createBufferSource.mockImplementationOnce(() => {
      const s = {
        buffer: null,
        onended: null,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(() => {
          throw new Error('hỏng');
        }),
      };
      t.sources.push(s);
      return s;
    });
    vi.useFakeTimers();
    t.player.play('correct');
    await vi.advanceTimersByTimeAsync(0);
    expect(t.gains[0]!.disconnect).toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(IDLE_SUSPEND_MS);
    expect(t.ctx.suspend).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});

describe('createBrowserSfxBackend', () => {
  it('tạo AudioContext (cả bản webkit của Safari cũ); không có thì null', () => {
    class Ctx {}
    vi.stubGlobal('AudioContext', Ctx);
    expect(createBrowserSfxBackend().createContext()).toBeInstanceOf(Ctx);
    vi.stubGlobal('AudioContext', undefined);
    vi.stubGlobal('webkitAudioContext', Ctx);
    expect(createBrowserSfxBackend().createContext()).toBeInstanceOf(Ctx);
    vi.stubGlobal('webkitAudioContext', undefined);
    expect(createBrowserSfxBackend().createContext()).toBeNull();
  });

  it('đọc file bằng fetch; mã lỗi hoặc mất mạng thì null', async () => {
    const data = new ArrayBuffer(4);
    const fetchMock = vi.fn(async () => ({ ok: true, arrayBuffer: async () => data }));
    vi.stubGlobal('fetch', fetchMock);
    const backend = createBrowserSfxBackend();
    expect(await backend.load('/sfx/a.ogg')).toBe(data);
    expect(fetchMock).toHaveBeenCalledWith('/sfx/a.ogg');
    fetchMock.mockResolvedValueOnce({ ok: false, arrayBuffer: async () => data });
    expect(await backend.load('/sfx/a.ogg')).toBeNull();
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    expect(await backend.load('/sfx/a.ogg')).toBeNull();
  });

  it('hỏi trình duyệt có phát được Ogg Vorbis không; đồng hồ là performance.now', () => {
    const backend = createBrowserSfxBackend();
    const can = vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('probably');
    expect(backend.canPlayOgg()).toBe(true);
    expect(can).toHaveBeenCalledWith('audio/ogg; codecs="vorbis"');
    can.mockReturnValue('');
    expect(backend.canPlayOgg()).toBe(false);
    vi.stubGlobal('Audio', undefined);
    expect(backend.canPlayOgg()).toBe(false);
    vi.spyOn(performance, 'now').mockReturnValue(42);
    expect(backend.now()).toBe(42);
  });
});

describe('playSfx (bản dùng trong game)', () => {
  it('đọc công tắc trong Cài đặt; jsdom không có Web Audio nên im lặng, không lỗi', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    settings.soundEffects = false;
    expect(() => playSfx('correct')).not.toThrow();
    settings.soundEffects = true;
    expect(() => playSfx('correct')).not.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('file âm thanh hiệu ứng', () => {
  const dir = join(process.cwd(), 'public', 'sfx');

  it('mỗi tiếng có đủ .ogg và .m4a, không có file thừa, mỗi file nhỏ (< 20 KB)', () => {
    const expected = Object.values(SFX).flatMap(({ file }) => SFX_FORMATS.map((ext) => `${file}.${ext}`));
    expect(readdirSync(dir).sort()).toEqual(expected.sort());
    for (const name of expected) expect(statSync(join(dir, name)).size).toBeLessThan(20 * 1024);
  });

  it('nằm trong precache của service worker (chơi offline) và có ghi công CC0', () => {
    const config = readFileSync(join(process.cwd(), 'vite.config.ts'), 'utf8');
    expect(config).toContain("'sfx/*.{ogg,m4a}'");
    expect(SFX_CREDIT.license).toBe('CC0 1.0');
    expect(SFX_CREDIT.licenseUrl).toBe('https://creativecommons.org/publicdomain/zero/1.0/');
  });
});
