import type { CreditSource } from '@study/content';
import { settings } from '../settings';
import { speaker } from './index';

/**
 * Âm thanh hiệu ứng ngắn (spec ui-redesign Yêu cầu 4, UI-10). File ở `public/sfx/<tên>.ogg` (bản gốc) và `.m4a` (AAC, cho
 * Safari / iOS), lấy từ bộ Interface Sounds của Kenney (CC0), không nằm trong `public/audio/` vì thư mục đó chỉ dành cho
 * giọng đọc (manifest, `split-audio-pack` báo lỗi file lạ). Không hiệu ứng nào dành cho lúc bé không có sao: không phạt.
 * Tên file giữ như bộ gốc để đối chiếu nguồn. File `.ogg` gốc to không đều nhau: `gain` đưa chúng về cùng độ to (RMS
 * khoảng -20 dB), đo bằng ffmpeg `astats` (docs/audio.md mục 6).
 */
export const SFX = {
  /** Chọn đúng: "ting" hai nốt. */
  correct: { file: 'confirmation_001', gain: 0.4 },
  /** Chọn sai: tiếng "bong" trầm, ngắn, không phải tiếng còi báo lỗi. */
  wrong: { file: 'bong_001', gain: 0.65 },
  /** Mỗi ngôi sao hiện ra ở màn kết quả. */
  star: { file: 'glass_001', gain: 1 },
  /** Đủ 3 sao, sau ngôi sao cuối. */
  complete: { file: 'confirmation_004', gain: 0.4 },
} as const satisfies Record<string, { file: string; gain: number }>;

export type SfxName = keyof typeof SFX;

/** Định dạng file, theo thứ tự thử khi máy không giải mã được định dạng đầu. */
export const SFX_FORMATS = ['ogg', 'm4a'] as const;

/** Ghi công trong màn Nguồn dữ liệu. CC0 không bắt buộc ghi công, Kenney chỉ đề nghị; ghi để phụ huynh biết nguồn. */
export const SFX_CREDIT: CreditSource = {
  name: 'kenney-interface-sounds',
  title: 'Kenney Interface Sounds (âm thanh hiệu ứng)',
  license: 'CC0 1.0',
  licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  attribution:
    'Âm thanh đúng / sai / sao lấy từ bộ "Interface Sounds" của Kenney (www.kenney.nl), ' +
    'tải tại https://opengameart.org/content/interface-sounds.',
};

/** Âm lượng so với giọng đọc (nhỏ hơn giọng đọc, research §4.2); lúc Tomo đang nói thì nhân thêm `DUCK_GAIN`. */
export const SFX_GAIN = 0.5;
export const DUCK_GAIN = 0.4;
/** Hai lần cùng một tiếng gần hơn mức này chỉ phát một lần (Lật Thẻ Nhớ báo hai thẻ cùng lúc). */
export const REPEAT_GAP_MS = 80;
/** Tải / giải mã xong quá muộn so với lúc chạm thì bỏ, để tiếng không lệch khỏi hình. */
export const MAX_LATE_MS = 400;
/**
 * Hết tiếng bao lâu thì tạm dừng AudioContext. Không dừng ngay: tiếng sao ở màn kết quả phát bằng hẹn giờ (ngoài lượt chạm),
 * Safari / iOS có thể không cho chạy lại AudioContext đã dừng khi không có lượt chạm.
 */
export const IDLE_SUSPEND_MS = 5000;

export interface SfxBackend {
  /** Tạo AudioContext; `null` khi máy không có Web Audio. */
  createContext(): AudioContext | null;
  /** Đọc file; `null` khi lỗi. Web Audio tải cả file một lần (không yêu cầu Range) nên precache trả lời được. */
  load(url: string): Promise<ArrayBuffer | null>;
  /** Máy phát được Ogg Vorbis không (Safari cũ thì không, thử `.m4a` trước). */
  canPlayOgg(): boolean;
  now(): number;
}

export interface SfxOptions {
  enabled: boolean;
  /** Tomo đang nói: phát nhỏ lại. */
  ducked: boolean;
}

export class SfxPlayer {
  private ctx: AudioContext | null | undefined;
  private buffers = new Map<SfxName, Promise<AudioBuffer | null>>();
  private lastPlayed = new Map<SfxName, number>();
  private active = 0;
  private idleTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private backend: SfxBackend,
    private getOptions: () => SfxOptions,
    private baseUrl = '/',
  ) {}

  /** Phát một hiệu ứng; tắt trong Cài đặt, máy không có Web Audio hoặc file lỗi thì im lặng. */
  play(name: SfxName): void {
    const { enabled } = this.getOptions();
    if (!enabled) return;
    const at = this.backend.now();
    const last = this.lastPlayed.get(name);
    if (last !== undefined && at - last < REPEAT_GAP_MS) return;
    if (this.ctx === undefined) this.ctx = this.backend.createContext();
    const ctx = this.ctx;
    if (!ctx) return;
    this.lastPlayed.set(name, at);
    // Trình duyệt chỉ cho chạy AudioContext sau một lần chạm; hiệu ứng phát ngay trong lượt chạm nên mở được ở đây
    void ctx.resume().catch(() => 0);
    // Lần đầu: tải sẵn mọi tiếng để các lần sau phát ngay
    for (const other of Object.keys(SFX) as SfxName[]) void this.buffer(ctx, other);
    void this.buffer(ctx, name).then(async (buf) => {
      if (!buf) return;
      clearTimeout(this.idleTimer);
      // Chỉ phát khi AudioContext chạy thật: Safari / iOS không cho chạy lại ngoài lượt chạm, tiếng xếp hàng trên đồng hồ
      // đang dừng sẽ phát dồn một lượt ở lần chạm sau
      const running = await ctx.resume().then(
        () => ctx.state === 'running',
        () => false,
      );
      if (!running || this.backend.now() - at > MAX_LATE_MS) return;
      this.start(ctx, name, buf);
    });
  }

  private start(ctx: AudioContext, name: SfxName, buf: AudioBuffer): void {
    const gain = ctx.createGain();
    gain.gain.value = SFX_GAIN * SFX[name].gain * (this.getOptions().ducked ? DUCK_GAIN : 1);
    gain.connect(ctx.destination);
    const source = ctx.createBufferSource();
    source.buffer = buf;
    source.connect(gain);
    this.active++;
    clearTimeout(this.idleTimer);
    const done = () => {
      source.disconnect();
      gain.disconnect();
      // Không còn tiếng nào một lúc thì tạm dừng AudioContext: đang chạy thì máy giữ phần cứng âm thanh, tốn pin
      if (--this.active === 0) {
        this.idleTimer = setTimeout(() => void ctx.suspend().catch(() => 0), IDLE_SUSPEND_MS);
      }
    };
    source.onended = done;
    try {
      source.start();
    } catch {
      // Không phát được thì vẫn trả lượt, để AudioContext còn được tạm dừng
      done();
    }
  }

  private buffer(ctx: AudioContext, name: SfxName): Promise<AudioBuffer | null> {
    const cached = this.buffers.get(name);
    if (cached) return cached;
    const loading = this.decode(ctx, name).then((buf) => {
      // Lỗi (mất mạng giữa chừng): lần sau tải lại
      if (!buf) this.buffers.delete(name);
      return buf;
    });
    this.buffers.set(name, loading);
    return loading;
  }

  private async decode(ctx: AudioContext, name: SfxName): Promise<AudioBuffer | null> {
    const formats = this.backend.canPlayOgg() ? SFX_FORMATS : [...SFX_FORMATS].reverse();
    for (const ext of formats) {
      const data = await this.backend.load(`${this.baseUrl}sfx/${SFX[name].file}.${ext}`);
      if (!data) continue;
      try {
        return await ctx.decodeAudioData(data);
      } catch {
        // Không giải mã được định dạng này: thử định dạng sau
      }
    }
    return null;
  }
}

/** Backend thật: Web Audio + `fetch`. */
export function createBrowserSfxBackend(): SfxBackend {
  return {
    createContext() {
      const Ctor =
        globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      return Ctor ? new Ctor() : null;
    },
    async load(url) {
      try {
        const res = await fetch(url);
        return res.ok ? await res.arrayBuffer() : null;
      } catch {
        return null;
      }
    },
    canPlayOgg() {
      return typeof Audio !== 'undefined' && new Audio().canPlayType('audio/ogg; codecs="vorbis"') !== '';
    },
    now: () => performance.now(),
  };
}

export const sfx = new SfxPlayer(
  createBrowserSfxBackend(),
  () => ({ enabled: settings.soundEffects, ducked: speaker.speaking.value }),
  import.meta.env.BASE_URL,
);

export function playSfx(name: SfxName): void {
  sfx.play(name);
}
