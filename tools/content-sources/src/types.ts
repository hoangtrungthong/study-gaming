import type { CefrLevel, JlptLevel } from '@study/content';

/** Một mục CEFR-J (một từ + một từ loại). */
export interface CefrjEntry {
  /** Chữ gốc trong bảng, có thể gồm nhiều dạng ngăn bằng `/` ("a.m./A.M./am/AM"). */
  headword: string;
  /** Các dạng đã tách. */
  forms: string[];
  pos: string;
  cefr: CefrLevel;
  /** Nhóm chủ đề CoreInventory 1, 2 và Threshold (bỏ ô trống). */
  topics: string[];
}

/** Một từ trong danh sách Waller. */
export interface WallerWord {
  level: JlptLevel;
  /** Dạng kanji (rỗng khi từ chỉ viết bằng かな). */
  kanji: string;
  kana: string;
  english: string;
}

/** Một chữ kanji trong danh sách Waller. */
export interface WallerKanji {
  level: JlptLevel;
  kanji: string;
  onyomi: string[];
  kunyomi: string[];
  english: string;
}

export interface JmdictReading {
  text: string;
  /** Chỉ là cách đọc của các dạng kanji này (`re_restr`); rỗng = mọi dạng. */
  restr: string[];
  /** Không phải cách đọc thật của dạng kanji (`re_nokanji`). */
  noKanji: boolean;
}

export interface JmdictEntry {
  id: number;
  kanji: string[];
  readings: JmdictReading[];
  /** Nghĩa tiếng Anh theo từng nghĩa (sense). */
  senses: string[][];
}

export interface KanjiEntry {
  literal: string;
  /** Âm `r_type="vietnam"` (Hán Việt), giữ nguyên cách viết của KANJIDIC2. */
  vietnam: string[];
  meanings: string[];
  onyomi: string[];
  kunyomi: string[];
}

export type TatoebaLicense = 'CC BY 2.0 FR' | 'CC0';

export interface TatoebaSentence {
  id: number;
  lang: string;
  text: string;
  /** Người viết; `null` khi Tatoeba không ghi (`\N`). */
  author: string | null;
}

export interface NgslEntry {
  lemma: string;
  rank: number;
}

/** Bản dịch trong một bảng `{{trans-top}}` của Wiktionary. */
export interface WiktionaryTranslations {
  gloss: string;
  translations: Record<string, string[]>;
}

/** Một thuật ngữ của chương trình GDPT 2018 môn Tin học (CSV soạn tay, xem `parse/gdpt.ts`). */
export interface GdptTerm {
  grade: number;
  strand: string;
  term: string;
  english: string;
  reference: string;
}
