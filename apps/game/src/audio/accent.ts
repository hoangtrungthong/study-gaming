/** Giọng tiếng Anh người chơi chọn: Anh (British) hoặc Mỹ (American). Chuẩn phát âm tham chiếu: Cambridge Dictionary. */
export type EnglishAccent = 'uk' | 'us';

export const ENGLISH_ACCENTS: readonly EnglishAccent[] = ['uk', 'us'];

/** Mặc định giọng Anh (chủ sản phẩm chốt 2026-12-01). */
export const DEFAULT_ENGLISH_ACCENT: EnglishAccent = 'uk';

/** Mã BCP 47 của giọng máy (`speechSynthesis`) cho từng accent. */
export const ACCENT_TAG: Record<EnglishAccent, string> = { uk: 'en-GB', us: 'en-US' };

export const isEnglishAccent = (value: unknown): value is EnglishAccent =>
  ENGLISH_ACCENTS.includes(value as EnglishAccent);
