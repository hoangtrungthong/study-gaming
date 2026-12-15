import { reactive } from 'vue';
import {
  AGE_GROUPS,
  DAILY_GOALS,
  SETTINGS_V4_KEYS,
  SETTINGS_V6_KEYS,
  type AgeGroup,
  type DailyGoal,
  type SpeechLang,
} from '@study/content';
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
  /**
   * Phút chơi mỗi ngày phụ huynh đặt (phase-2 P2-Q31, design §8.3); `null` = không giới hạn / tắt nhắc. Thiếu = mặc định
   * theo nhóm (`PLAY_LIMIT_MINUTES`). Chỉ nhận giá trị trong `PLAY_LIMIT_CHOICES` của nhóm.
   */
  playLimit?: number | null;
  /** Số phút mở thêm qua cổng phụ huynh. Thiếu = `EXTRA_MINUTES` của nhóm. */
  playExtra?: PlayExtra;
  /** Phụ huynh cho Mầm đã xong chặng QWERTY dùng bàn phím QWERTY (design §2.6). Thiếu = bật. */
  littleQwerty?: boolean;
  /** Mục tiêu Hạt Sáng mỗi ngày (engagement EN-Q4). Thiếu = `DEFAULT_DAILY_GOAL`. */
  dailyGoal?: DailyGoal;
  /** Đèn Năng Lượng của hồ sơ Cây (EN-Q8): phụ huynh tắt được. Thiếu = bật. */
  energyOn?: boolean;
}

export type PlayExtra = 10 | 15 | 20;

/** Số phút mỗi ngày phụ huynh chọn được theo nhóm (P2-Q31 (a), phase-2 P2-4): Hạt / Mầm 10–60, Chồi 30 / 45 / 60, Cây 45 / 60 / 90. */
export const PLAY_LIMIT_CHOICES: Record<AgeGroup, readonly number[]> = {
  hat: [10, 15, 20, 30, 45, 60],
  mam: [10, 15, 20, 30, 45, 60],
  choi: [30, 45, 60],
  cay: [45, 60, 90],
};

export const PLAY_EXTRA_CHOICES: readonly PlayExtra[] = [10, 15, 20];

/**
 * Các trường tuỳ chọn (`SETTINGS_V4_KEYS`, `SETTINGS_V6_KEYS`): thiếu nghĩa là mặc định, nên khi nạp cài đặt hồ sơ khác phải
 * xoá chứ không giữ của hồ sơ trước. Thêm trường tuỳ chọn mới thì thêm vào danh sách của gói mới để app cũ không xoá được nó
 * qua đồng bộ.
 */
const OPTIONAL_KEYS = [...SETTINGS_V4_KEYS, ...SETTINGS_V6_KEYS] satisfies readonly (keyof Settings)[];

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
 * sánh bằng JSON được. Trường tuỳ chọn của gói 4 (`playLimit`, `playExtra`, `littleQwerty`) và gói 6 (`dailyGoal`, `energyOn`)
 * chỉ có mặt khi hợp lệ (giới hạn giờ theo nhóm tuổi); thiếu hoặc sai thì bỏ (= mặc định).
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
  const ageGroup = AGE_GROUPS.includes(value.ageGroup as AgeGroup) ? (value.ageGroup as AgeGroup) : base.ageGroup;
  const out: Settings = {
    ageGroup,
    autoRead: typeof value.autoRead === 'boolean' ? value.autoRead : base.autoRead,
    rate: Math.min(1.5, Math.max(0.75, Number(value.rate) || 1)),
    showVietnamese: typeof value.showVietnamese === 'boolean' ? value.showVietnamese : base.showVietnamese,
    voices,
    englishAccent: isEnglishAccent(value.englishAccent) ? value.englishAccent : base.englishAccent,
    soundEffects: typeof value.soundEffects === 'boolean' ? value.soundEffects : base.soundEffects,
  };
  const limit = value.playLimit;
  if (limit === null || (typeof limit === 'number' && PLAY_LIMIT_CHOICES[ageGroup].includes(limit)))
    out.playLimit = limit;
  if (PLAY_EXTRA_CHOICES.includes(value.playExtra as PlayExtra)) out.playExtra = value.playExtra as PlayExtra;
  if (typeof value.littleQwerty === 'boolean') out.littleQwerty = value.littleQwerty;
  if (DAILY_GOALS.includes(value.dailyGoal as DailyGoal)) out.dailyGoal = value.dailyGoal as DailyGoal;
  if (typeof value.energyOn === 'boolean') out.energyOn = value.energyOn;
  return out;
}

/** Nạp `next` vào `target` (cài đặt phản ứng): trường tuỳ chọn `next` không có thì xoá khỏi `target`. */
export function assignSettings(target: Settings, next: Settings): void {
  for (const key of OPTIONAL_KEYS) if (!(key in next)) delete target[key];
  Object.assign(target, next);
}

/**
 * Cài đặt của hồ sơ đang chơi (CC-4). Các màn đọc / sửa trực tiếp; `progress/store.ts` nạp cài đặt của hồ sơ vào đây khi
 * đổi hồ sơ và lưu lại vào gói tiến độ khi có thay đổi. Chưa có hồ sơ thì chỉ giữ trong bộ nhớ.
 */
export const settings = reactive(defaultSettings());
