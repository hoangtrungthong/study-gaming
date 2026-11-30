import { reactive } from 'vue';
import type { AgeGroup, SpeechLang } from '@study/content';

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
}

export const DEFAULT_RATE: Record<AgeGroup, number> = { mam: 0.8, choi: 1, cay: 1 };

const AGE_GROUPS: readonly AgeGroup[] = ['mam', 'choi', 'cay'];
const SPEECH_LANGS: readonly SpeechLang[] = ['vi', 'en', 'ja'];

export function defaultSettings(): Settings {
  return { ageGroup: 'choi', autoRead: true, rate: 1, showVietnamese: true, voices: {} };
}

/**
 * Đọc cài đặt từ dữ liệu đã lưu (gói tiến độ hoặc khoá `localStorage` cũ): trường thiếu / sai kiểu lấy mặc định, tốc độ
 * giới hạn 0,75–1,5, bỏ trường lạ. Thứ tự khoá cố định để so sánh bằng JSON được.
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
  };
}

/**
 * Cài đặt của hồ sơ đang chơi (CC-4). Các màn đọc / sửa trực tiếp; `progress/store.ts` nạp cài đặt của hồ sơ vào đây khi
 * đổi hồ sơ và lưu lại vào gói tiến độ khi có thay đổi. Chưa có hồ sơ thì chỉ giữ trong bộ nhớ.
 */
export const settings = reactive(defaultSettings());
