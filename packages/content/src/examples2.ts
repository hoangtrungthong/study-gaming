import examples2En from '../data/examples2/en.json' with { type: 'json' };
import examples2Ja from '../data/examples2/ja.json' with { type: 'json' };
import { MASTERED_IVL } from './progress/srs.js';
import { draftRegionsShown } from './regions.js';
import type { Deck, Example2, Examples2File, LearnItem, SpeechSegment, Subject } from './types.js';

/**
 * File câu ví dụ thứ hai theo môn (engagement EN-Q24, design §4). Hiện là bản nháp do AI soạn (`status: 'draft'`) cho từ
 * của vùng 1–2, chờ chủ sản phẩm duyệt: người chơi không thấy (trừ bản xem trước `VITE_SHOW_DRAFTS=1`). Đảo IT chưa có file
 * (thẻ IT chưa có câu ví dụ thứ nhất).
 */
export const examples2Files: Partial<Record<Subject, Examples2File>> = {
  en: examples2En as Examples2File,
  ja: examples2Ja as Examples2File,
};

/** Số ký tự tối đa của câu thứ hai: câu ngắn, đọc dưới khoảng 5 giây (như lời thoại). */
export const EXAMPLE2_TEXT_MAX = 60;

const KANJI = /[一-龯㐀-䶿]/;
const KANA_ONLY = /^[\p{Script=Hiragana}\p{Script=Katakana}ー\s、。！？!?…]+$/u;

/** Người chơi thấy câu của file: file đã duyệt (thiếu `status` là `reviewed`), hoặc đang xem trước bản nháp. */
export function examples2Shown(file: Examples2File): boolean {
  return draftRegionsShown() || (file.status ?? 'reviewed') === 'reviewed';
}

/** Câu thứ hai của thẻ mà người chơi được thấy: file đã duyệt (hoặc xem trước) và có dòng của thẻ. */
export function example2Of(
  subject: Subject,
  item: Pick<LearnItem, 'id'>,
  files: Partial<Record<Subject, Examples2File>> = examples2Files,
): Example2 | undefined {
  const file = files[subject];
  if (!file || !examples2Shown(file)) return undefined;
  const entry = file.examples.find((e) => e.itemId === item.id);
  if (!entry) return undefined;
  return entry.reading === undefined
    ? { text: entry.text, textVi: entry.textVi }
    : { text: entry.text, reading: entry.reading, textVi: entry.textVi };
}

/**
 * Câu thứ hai hiện ở thẻ kiến thức (Yêu cầu 2.4): chỉ khi từ đã thuộc (thẻ ôn có `ivl ≥ MASTERED_IVL`) và người chơi được
 * thấy câu (`example2Of`).
 */
export function masteredExample2(
  subject: Subject,
  item: Pick<LearnItem, 'id'>,
  srs: Readonly<Record<string, { ivl: number }>> | undefined,
  files: Partial<Record<Subject, Examples2File>> = examples2Files,
): Example2 | undefined {
  const card = srs?.[item.id];
  if (!card || card.ivl < MASTERED_IVL) return undefined;
  return example2Of(subject, item, files);
}

/** Câu thứ hai (tiếng Nhật đọc theo かな), rồi dòng dịch tiếng Việt (tắt tiếng Việt thì bỏ). */
export function example2Segments(deck: Deck, ex: Example2): SpeechSegment[] {
  return [
    { lang: deck.termLang, text: ex.reading ?? ex.text },
    { lang: 'vi', text: ex.textVi, translation: true },
  ];
}

/** Lỗi chữ của câu: không rỗng, ngắn; tiếng Nhật có kanji thì có `reading` bằng かな; môn khác không có `reading`. */
function textErrors(subject: Subject, where: string, ex: Example2): string[] {
  if (!ex.text?.trim()) return [`${where}: thiếu text`];
  const errors: string[] = [];
  if ([...ex.text].length > EXAMPLE2_TEXT_MAX) errors.push(`${where}: dài quá ${EXAMPLE2_TEXT_MAX} ký tự`);
  if (subject !== 'ja') {
    if (ex.reading !== undefined) errors.push(`${where}: reading chỉ dùng cho tiếng Nhật`);
    return errors;
  }
  if (KANJI.test(ex.text) && !ex.reading) errors.push(`${where}: câu có kanji phải có reading bằng かな`);
  if (ex.reading !== undefined && !KANA_ONLY.test(ex.reading)) errors.push(`${where}: reading chỉ gồm かな/カナ`);
  return errors;
}

/**
 * Câu có chứa từ đang học: tiếng Anh / IT tìm nguyên từ (không phân biệt hoa thường, nhận thêm số nhiều -s / -es, không nhận
 * từ nằm giữa từ khác như "cat" trong "category"); tiếng Nhật so chữ hoặc cách đọc かな.
 */
function hasTerm(subject: Subject, item: LearnItem, ex: Example2): boolean {
  if (subject !== 'ja') {
    const term = item.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${term}(s|es)?\\b`, 'i').test(ex.text);
  }
  return ex.text.includes(item.term) || (ex.reading ?? ex.text).includes(item.reading ?? item.term);
}

/**
 * Kiểm file câu thứ hai của một môn: `status` hợp lệ, `subject` trùng bộ từ, thẻ có thật và đã có câu ví dụ thứ nhất (câu thứ
 * hai đi sau câu thứ nhất), mỗi thẻ một câu, câu chứa từ đang học và khác câu thứ nhất, có `textVi`, chữ hợp lệ (`textErrors`).
 */
export function validateExamples2File(file: Examples2File, deck: Deck): string[] {
  const subject = deck.subject;
  const head = `examples2/${subject}`;
  const errors: string[] = [];
  if (file.status !== undefined && file.status !== 'draft' && file.status !== 'reviewed')
    errors.push(`${head}: status phải là draft hoặc reviewed`);
  if (file.subject !== subject) errors.push(`${head}: subject phải là ${subject}`);
  const items = new Map(deck.items.map((i) => [i.id, i]));
  const seen = new Set<string>();
  for (const ex of file.examples) {
    const where = `${head}/${ex.itemId}`;
    if (seen.has(ex.itemId)) errors.push(`${where}: trùng thẻ`);
    seen.add(ex.itemId);
    const item = items.get(ex.itemId);
    if (!item) {
      errors.push(`${where}: thẻ không có trong bộ từ`);
      continue;
    }
    if (!item.example) errors.push(`${where}: thẻ chưa có câu ví dụ thứ nhất`);
    const textErr = textErrors(subject, where, ex);
    errors.push(...textErr);
    if (!ex.textVi?.trim()) errors.push(`${where}: thiếu textVi`);
    // Dịch trùng dòng đọc trước đó của thẻ thì thẻ kiến thức tô sáng nhầm dòng (tìm dòng theo chữ)
    else if (ex.textVi === item.exampleVi || ex.textVi === item.meaningVi)
      errors.push(`${where}: textVi trùng nghĩa hoặc dịch câu thứ nhất`);
    if (textErr.length > 0) continue;
    if (ex.text === item.example) errors.push(`${where}: trùng câu ví dụ thứ nhất`);
    if (!hasTerm(subject, item, ex)) errors.push(`${where}: câu phải có từ "${item.term}"`);
  }
  return errors;
}
