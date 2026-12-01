import { ref } from 'vue';
import { speechKey, type SpeechLang, type SpeechSegment } from '@study/content';

export interface VoiceInfo {
  id: string;
  lang: SpeechLang;
  /** vieneu | voicevox | kokoro */
  engine: string;
  label: string;
  /** Dòng ghi công bắt buộc (VOICEVOX:<tên>), nếu có. */
  credit?: string;
  /** Bản app: file của giọng này nằm sẵn trong app (giọng mặc định, CC-7); không có thì là giọng tải thêm (CC-9). */
  bundled?: boolean;
}

export interface AudioManifest {
  voices: VoiceInfo[];
  /** voiceId → (lang|text → đường dẫn file trong public/). */
  clips: Record<string, Record<string, string>>;
}

export interface SpeakerOptions {
  rate: number;
  voices: Partial<Record<SpeechLang, string>>;
  /** Bỏ các dòng dịch tiếng Việt (khi người học tắt tiếng Việt). Lời hướng dẫn vẫn đọc. */
  skipTranslations: boolean;
}

export interface SpeakerBackend {
  /** Phát một file; trả false nếu không phát được (lỗi tải, không giải mã được, bị chặn tự phát). */
  playFile(url: string, rate: number): Promise<boolean>;
  /**
   * Đọc bằng giọng có sẵn trên máy; trả false nếu máy không có giọng cho ngôn ngữ đó. `localOnly`: chỉ dùng giọng chạy trên
   * máy (`localService`), không bao giờ dùng giọng gửi chữ lên mạng (biệt danh, CC-3).
   */
  speakSystem(segment: SpeechSegment, rate: number, localOnly?: boolean): Promise<boolean>;
  stop(): void;
}

export interface SayOptions {
  /** Chữ riêng tư (biệt danh, CC-3): chỉ đọc bằng file tạo sẵn hoặc giọng chạy trên máy; không có thì im lặng. */
  localOnly?: boolean;
}

export const emptyManifest = (): AudioManifest => ({ voices: [], clips: {} });

/** File tạo sẵn của một đoạn: đường dẫn trong manifest và giọng của nó. */
export interface Clip {
  path: string;
  voice: VoiceInfo | undefined;
}

/**
 * Đổi đường dẫn clip thành URL phát được; `null` khi file không có trên máy (bản app, giọng tải thêm chưa tải). Mặc định là
 * `base + path` (bản web: service worker lo phần không có mạng). Trả thẳng giá trị khi không phải đọc gì (để phát ngay trong
 * cùng lượt gọi `say`), Promise khi phải đọc Cache Storage.
 */
export type ClipUrlResolver = (clip: Clip) => string | null | Promise<string | null>;

/**
 * Tìm file âm thanh tạo sẵn cho một đoạn: ưu tiên giọng người dùng chọn,
 * sau đó giọng đầu tiên của ngôn ngữ đó có file.
 */
export function findClip(manifest: AudioManifest, segment: SpeechSegment, chosen?: string): Clip | null {
  const key = speechKey(segment);
  const candidates = manifest.voices.filter((v) => v.lang === segment.lang).map((v) => v.id);
  const order = chosen ? [chosen, ...candidates.filter((id) => id !== chosen)] : candidates;
  for (const id of order) {
    const path = manifest.clips[id]?.[key];
    if (path) return { path, voice: manifest.voices.find((v) => v.id === id) };
  }
  return null;
}

/** Như `findClip`, chỉ trả đường dẫn. */
export function resolveClip(manifest: AudioManifest, segment: SpeechSegment, chosen?: string): string | null {
  return findClip(manifest, segment, chosen)?.path ?? null;
}

export class Speaker {
  private run = 0;

  /** Đang đọc (lời giải thích, hướng dẫn…): quảng cáo không được hiện lúc này (spec mvp-ads, quyết định 5). */
  readonly speaking = ref(false);

  /** Lượt đọc hiện tại: tăng mỗi lần `say` / `stop`, để biết lời mình vừa đọc đã bị lời khác cắt chưa. */
  get turn(): number {
    return this.run;
  }

  constructor(
    private backend: SpeakerBackend,
    private getManifest: () => AudioManifest,
    private getOptions: () => SpeakerOptions,
    private baseUrl = '/',
    private clipUrl: ClipUrlResolver = (clip) => this.baseUrl + clip.path,
  ) {}

  /**
   * Đọc lần lượt các đoạn. Lần gọi mới huỷ lần đang đọc.
   * `onSegment(i)` báo đoạn đang đọc để tô sáng phụ đề; `-1` khi xong.
   * `rateFactor` nhân với tốc độ trong cài đặt cho riêng lượt này (ví dụ 0,8 để đọc chậm khi người học gõ sai).
   */
  async say(
    segments: SpeechSegment[],
    onSegment?: (index: number) => void,
    rateFactor = 1,
    { localOnly = false }: SayOptions = {},
  ): Promise<void> {
    const run = ++this.run;
    this.backend.stop();
    this.speaking.value = true;
    const base = this.getOptions();
    const opts = { ...base, rate: base.rate * rateFactor };
    try {
      for (const [i, seg] of segments.entries()) {
        if (run !== this.run) break;
        if (opts.skipTranslations && seg.translation) continue;
        onSegment?.(i);
        const clip = findClip(this.getManifest(), seg, opts.voices[seg.lang]);
        const resolved = clip ? this.clipUrl(clip) : null;
        const url = resolved instanceof Promise ? await resolved : resolved;
        // Đọc Cache Storage có thể chậm: lượt mới đã cắt thì không phát nữa
        if (run !== this.run) {
          releaseUrl(url);
          break;
        }
        const played = url ? await this.backend.playFile(url, opts.rate) : false;
        releaseUrl(url);
        // File hỏng hoặc trình duyệt không phát được: đọc bằng giọng của máy.
        if (!played && run === this.run) await this.backend.speakSystem(seg, opts.rate, localOnly);
      }
    } finally {
      // Lượt mới đã bắt đầu thì cờ là của lượt đó
      if (run === this.run) this.speaking.value = false;
    }
    // Báo xong cả khi bị lượt mới huỷ, để phụ đề không bị tô sáng mãi.
    onSegment?.(-1);
  }

  stop(): void {
    this.run++;
    this.speaking.value = false;
    this.backend.stop();
  }
}

/** URL `blob:` (giọng tải thêm trong app) giữ cả file trong bộ nhớ tới khi thu hồi. */
function releaseUrl(url: string | null): void {
  if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
}
