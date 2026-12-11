import { reactive } from 'vue';
import { AGE_GROUPS, type AgeGroup, type SpeechLang } from '@study/content';
import { DEFAULT_ENGLISH_ACCENT, isEnglishAccent, type EnglishAccent } from './audio/accent';

export interface Settings {
  ageGroup: AgeGroup;
  /** Tự đọc giải thích khi hiện ra. */
  autoRead: boolean;
  /** Tốc độ đọc, 0.75–1.5. */
  rate: number;
  /** Hiện dòng tiếng Việt (chữ và tiếng). */
  showVietnamese: boolean;
  /** Giọng chọn cho từng ngôn ngữ; rỗng là giọng mặc định. */
  voices: Partial<Record<SpeechLang, string>>;
  /** Giọng tiếng Anh: Anh (mặc định) hoặc Mỹ. Chọn giọng tạo sẵn và giọng máy dự phòng theo trường này. */
  englishAccent: EnglishAccent;
  /** Âm thanh hiệu ứng ngắn (đúng, sai, sao; ui-redesign UI-10). Không ảnh hưởng giọng đọc. */
  soundEffects: boolean;
}

export const DEFAULT_RATE: Record<AgeGroup, number> = { hat: 0.8, mam: 0.8, choi: 1, cay: 1 };

const SPEECH_LANGS: readonly SpeechLang[] = ['vi', 'en', 'ja'];

export function defaultSettings(): Settings {
  return {
    ageGroup: 'choi',
    autoRead: true,
    rate: 1,
    showVietnamese: true,
    voices: {},
    englishAccent: DEFAULT_ENGLISH_ACCENT,
    soundEffects: true,
  };
}

/**
 * Đọc cài đặt từ dữ liệu đã lưu (gói tiến độ hoặc khoá `localStorage` cũ): trường thiếu / sai kiểu lấy mặc định, tốc độ
 * giới hạn 0,75–1,5, bỏ trường lạ; cài đặt cũ chưa có `englishAccent` thì lấy giọng Anh (UK), chưa có `soundEffects` thì bật. Thứ tự khoá cố định để so
 * sánh bằng JSON được.
 */
export function parseSettings(raw: unknown): Settings {
  const base = defaultSettings();
  if (raw === null || typeof raw !== 'object') return base;
  const value = raw as Record<string, unknown>;
  const voices: Settings['voices'] = {};
  if (value.voices !== null && typeof value.voices === 'object') {
    for (const lang of SPEECH_LANGS) {
      const voice = (value.voices as Record<string, unknown>)[lang];
      if (typeof voice === 'string') voices[lang] = voice;
    }
  }
  return {
    ageGroup: AGE_GROUPS.includes(value.ageGroup as AgeGroup) ? (value.ageGroup as AgeGroup) : base.ageGroup,
    autoRead: typeof value.autoRead === 'boolean' ? value.autoRead : base.autoRead,
    rate: Math.min(1.5, Math.max(0.75, Number(value.rate) || 1)),
    showVietnamese: typeof value.showVietnamese === 'boolean' ? value.showVietnamese : base.showVietnamese,
    voices,
    englishAccent: isEnglishAccent(value.englishAccent) ? value.englishAccent : base.englishAccent,
    soundEffects: typeof value.soundEffects === 'boolean' ? value.soundEffects : base.soundEffects,
  };
}

/**
 * Cài đặt của hồ sơ đang chơi (CC-4). Các màn đọc / sửa trực tiếp; `progress/store.ts` nạp cài đặt của hồ sơ vào đây khi
 * đổi hồ sơ và lưu lại vào gói tiến độ khi có thay đổi. Chưa có hồ sơ thì chỉ giữ trong bộ nhớ.
 */
export const settings = reactive(defaultSettings());
