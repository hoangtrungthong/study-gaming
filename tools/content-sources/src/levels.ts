import type { CefrLevel, JlptLevel, LearnItem } from '@study/content';
import { wallerForms } from './parse/waller';
import { isKana } from './text';
import type { CefrjEntry, WallerWord } from './types';

/** Kết quả tra cấp một từ: `level` chỉ có khi nguồn cho đúng một cấp; nhiều cấp thì để người duyệt chọn. */
export interface LevelMatch<L extends string> {
  level?: L;
  /** Mọi cấp nguồn ghi cho từ này (kèm từ loại / dạng đã khớp), để báo cáo. */
  candidates: { level: L; note: string }[];
  /** Khớp qua dạng từ điển (食べます → 食べる), không khớp nguyên dạng. */
  viaDictionaryForm?: boolean;
  /** CEFR-J: cấp chọn theo từ loại `pos` của mục (từ có nhiều từ loại). */
  viaPos?: boolean;
  /** CEFR-J: mục ghi `pos` nhưng nguồn không có từ loại đó (quay về luật một cấp). */
  posNotFound?: boolean;
}

/** Dạng để tra: nguyên dạng, thêm dạng từ điển khi là động từ nhóm 2 đuôi ます (食べます → 食べる). */
export function dictionaryForms(term: string): string[] {
  return term.endsWith('ます') ? [term, `${term.slice(0, -2)}る`] : [term];
}

function single<L extends string>(candidates: { level: L }[]): L | undefined {
  const levels = new Set(candidates.map((c) => c.level));
  return levels.size === 1 ? [...levels][0] : undefined;
}

/**
 * Cấp CEFR-J của một từ tiếng Anh (so chữ thường với mọi dạng của mục). Khi mục ghi `pos` và nguồn có từ loại đó, cấp
 * lấy theo từ loại app dạy; không thì chỉ gắn khi nguồn ghi đúng một cấp.
 */
export function cefrOf(item: LearnItem, index: Map<string, CefrjEntry[]>): LevelMatch<CefrLevel> {
  const entries = index.get(item.term.trim().toLowerCase()) ?? [];
  const candidates = entries.map((e) => ({ level: e.cefr, note: e.pos }));
  if (!item.pos || candidates.length === 0) return { level: single(candidates), candidates };
  const byPos = candidates.filter((c) => c.note === item.pos);
  if (byPos.length === 0) return { level: single(candidates), candidates, posNotFound: true };
  const level = single(byPos);
  return level ? { level, candidates, viaPos: true } : { level, candidates };
}

/**
 * Cấp JLPT theo Waller của một từ tiếng Nhật: khớp khi cách đọc (かな) trùng và dạng kanji trùng `term` — hoặc từ chỉ
 * viết bằng かな ở một trong hai phía.
 */
export function jlptOf(item: LearnItem, words: WallerWord[]): LevelMatch<JlptLevel> {
  const kanaTerm = isKana(item.term);
  const match = (term: string, reading: string) =>
    words.filter((w) => {
      if (!wallerForms(w.kana).includes(reading)) return false;
      return kanaTerm || !w.kanji || wallerForms(w.kanji).includes(term);
    });

  let found = match(item.term, item.reading ?? item.term);
  let viaDictionaryForm = false;
  if (found.length === 0) {
    const [, term] = dictionaryForms(item.term);
    const [, reading] = dictionaryForms(item.reading ?? item.term);
    if (term && reading) {
      found = match(term, reading);
      viaDictionaryForm = found.length > 0;
    }
  }
  const candidates = found.map((w) => ({ level: w.level, note: `${w.kanji || w.kana} 「${w.kana}」 ${w.english}` }));
  const result: LevelMatch<JlptLevel> = { level: single(candidates), candidates };
  if (viaDictionaryForm) result.viaDictionaryForm = true;
  return result;
}
