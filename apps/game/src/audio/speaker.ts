import { speechKey, type SpeechLang, type SpeechSegment } from '@study/content';
import type { EnglishAccent } from './accent';

export interface VoiceInfo {
  id: string;
  lang: SpeechLang;
  /** vieneu | voicevox | kokoro */
  engine: string;
  label: string;
  /** Dòng ghi công bắt buộc (VOICEVOX:<tên>), nếu có. */
  credit?: string;
  /** Giọng tiếng Anh: `uk` / `us` (`tools/tts/voices.json`); thiếu là chưa xếp loại, chỉ dùng khi không có giọng đúng accent. */
  accent?: EnglishAccent;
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
  /** Giọng tiếng Anh đang chọn; thiếu thì không lọc theo accent. */
  englishAccent?: EnglishAccent;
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

/**
 * Tìm file âm thanh tạo sẵn cho một đoạn: ưu tiên giọng người dùng chọn, sau đó giọng đầu tiên của ngôn ngữ đó có file.
 * Tiếng Anh có `englishAccent`: giọng đúng accent đứng trước (giọng người chọn chỉ đứng đầu khi cùng accent), rồi tới giọng
 * tiếng Anh khác; không giọng nào có file thì trả null để đọc bằng giọng máy.
 */
export function resolveClip(
  manifest: AudioManifest,
  segment: SpeechSegment,
  chosen?: string,
  englishAccent?: EnglishAccent,
): string | null {
  const key = speechKey(segment);
  const otherAccent = (v: VoiceInfo) => segment.lang === 'en' && !!englishAccent && v.accent !== englishAccent;
  const rank = (v: VoiceInfo) => (otherAccent(v) ? 2 : 0) + (v.id === chosen ? 0 : 1);
  const order = manifest.voices.filter((v) => v.lang === segment.lang).sort((a, b) => rank(a) - rank(b));
  for (const { id } of order) {
    const path = manifest.clips[id]?.[key];
    if (path) return path;
  }
  return null;
}

export class Speaker {
  private run = 0;

  /** Lượt đọc hiện tại: tăng mỗi lần `say` / `stop`, để biết lời mình vừa đọc đã bị lời khác cắt chưa. */
  get turn(): number {
    return this.run;
  }

  constructor(
    private backend: SpeakerBackend,
    private getManifest: () => AudioManifest,
    private getOptions: () => SpeakerOptions,
    private baseUrl = '/',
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
    const base = this.getOptions();
    const opts = { ...base, rate: base.rate * rateFactor };
    for (const [i, seg] of segments.entries()) {
      if (run !== this.run) break;
      if (opts.skipTranslations && seg.translation) continue;
      onSegment?.(i);
      const clip = resolveClip(this.getManifest(), seg, opts.voices[seg.lang], opts.englishAccent);
      const played = clip ? await this.backend.playFile(this.baseUrl + clip, opts.rate) : false;
      // File hỏng hoặc trình duyệt không phát được: đọc bằng giọng của máy.
      if (!played && run === this.run) await this.backend.speakSystem(seg, opts.rate, localOnly);
    }
    // Báo xong cả khi bị lượt mới huỷ, để phụ đề không bị tô sáng mãi.
    onSegment?.(-1);
  }

  stop(): void {
    this.run++;
    this.backend.stop();
  }
}
