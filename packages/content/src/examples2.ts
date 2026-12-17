import examples2EnR1 from '../data/examples2/en-r1.json' with { type: 'json' };
import examples2JaR1 from '../data/examples2/ja-r1.json' with { type: 'json' };
import examples2ItR1 from '../data/examples2/it-r1.json' with { type: 'json' };
import { isKanaOnly } from './answer.js';
import { decks } from './decks.js';
import { MASTERED_IVL } from './progress/srs.js';
import { draftRegionsShown, playableDeck } from './regions.js';
import { example2Segments } from './speech.js';
import type { Deck, Example2, Example2Entry, Examples2File, LearnItem, SpeechSegment, Subject } from './types.js';

/**
 * Câu ví dụ thứ hai (engagement Yêu cầu 2.4, design §4), **mỗi lô vùng một file** `data/examples2/<lô>.json` (chủ sản phẩm chốt
 * 2026-12-17): khoá là tên lô, cũng là tên file, bắt đầu bằng `<môn>-` (`en-r1`, sau này `en-r2-r5`). Mỗi file có `status` riêng
 * nên duyệt lô này không làm lộ lô sau. Bản nháp do AI soạn (`draft`) thì người chơi không thấy (trừ bản xem trước
 * `VITE_SHOW_DRAFTS=1`). Thêm lô mới: tạo file và thêm một dòng ở đây.
 */
export const examples2Files: Record<string, Examples2File> = {
  'en-r1': examples2EnR1 as Examples2File,
  'ja-r1': examples2JaR1 as Examples2File,
  'it-r1': examples2ItR1 as Examples2File,
};

/** Số ký tự tối đa của câu ví dụ thứ hai: câu ngắn, đọc dưới khoảng 5 giây (như lời thoại). */
export const EXAMPLE2_TEXT_MAX = 60;

/** Người chơi thấy câu của file: file đã duyệt (thiếu `status` là `reviewed`), hoặc đang xem trước bản nháp. */
export function examples2Shown(file: Examples2File): boolean {
  return draftRegionsShown() || (file.status ?? 'reviewed') === 'reviewed';
}

/** Dòng câu của một thẻ cùng file chứa nó (mỗi thẻ chỉ ở một file, `validateExamples2Files`), không kể trạng thái. */
function findEntry(
  subject: Subject,
  itemId: string,
  files: Record<string, Examples2File>,
): { file: Examples2File; entry: Example2Entry } | undefined {
  for (const file of Object.values(files)) {
    if (file.subject !== subject) continue;
    const entry = file.examples.find((e) => e.itemId === itemId);
    if (entry) return { file, entry };
  }
  return undefined;
}

/**
 * Câu ví dụ thứ hai người chơi được thấy của một từ: file chứa câu đã duyệt (hoặc xem trước) và từ thuộc vùng người chơi thấy
 * (vùng `draft` chưa duyệt thì chưa hiện, cùng luật `playableDeck`). Không có câu thì `undefined`.
 */
export function secondExample(
  subject: Subject,
  itemId: string,
  files: Record<string, Examples2File> = examples2Files,
): Example2 | undefined {
  const found = findEntry(subject, itemId, files);
  if (!found || !examples2Shown(found.file)) return undefined;
  if (!playableDeck(subject).items.some((i) => i.id === itemId)) return undefined;
  const { text, reading, textVi } = found.entry;
  return reading === undefined ? { text, textVi } : { text, reading, textVi };
}

/**
 * Thẻ để hiện ở thẻ kiến thức: từ đã thuộc (`ivl` của thẻ ôn ≥ `MASTERED_IVL`) và có câu người chơi được thấy thì gắn
 * `examples2`; còn lại trả đúng thẻ cũ. `ivl` thiếu = từ chưa có thẻ ôn.
 */
export function withSecondExample(
  subject: Subject,
  item: LearnItem,
  ivl: number | undefined,
  files: Record<string, Examples2File> = examples2Files,
): LearnItem {
  if (ivl === undefined || ivl < MASTERED_IVL) return item;
  const examples2 = secondExample(subject, item.id, files);
  return examples2 ? { ...item, examples2 } : item;
}

/**
 * Mọi đoạn cần tạo sẵn âm thanh của câu ví dụ thứ hai (`pnpm speech-list`). Gom cả file còn `draft` để chủ sản phẩm nghe khi
 * duyệt, như file chữ cái (AB-Q15).
 */
export function examples2Speech(files: Record<string, Examples2File> = examples2Files): SpeechSegment[] {
  return Object.values(files).flatMap((file) => {
    const deck = decks[file.subject];
    return file.examples.flatMap((e) => example2Segments(deck, e));
  });
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Câu có dùng từ đang học: tiếng Anh / IT tìm nguyên từ (không phân biệt hoa thường), tiếng Nhật tìm chữ hoặc cách đọc. */
function usesTerm(deck: Deck, item: LearnItem, e: Example2): boolean {
  if (deck.subject === 'ja') return e.text.includes(item.term) || (e.reading ?? '').includes(item.reading ?? item.term);
  return new RegExp(`(^|[^a-z])${escapeRegExp(item.term.toLowerCase())}([^a-z]|$)`).test(e.text.toLowerCase());
}

/**
 * Kiểm một file lô `name`: `status` hợp lệ, đúng môn của bộ, tên lô bắt đầu bằng `<môn>-`; mỗi dòng là thẻ có thật của bộ,
 * không trùng; câu và dịch không rỗng, ngắn, có dùng từ đang học, khác câu ví dụ thứ nhất; tiếng Nhật có `reading` chỉ gồm
 * かな/カナ, môn khác không có `reading`.
 */
export function validateExamples2File(name: string, file: Examples2File, deck: Deck): string[] {
  const errors: string[] = [];
  const where0 = `examples2/${name}`;
  if (file.status !== undefined && file.status !== 'draft' && file.status !== 'reviewed')
    errors.push(`${where0}: status phải là draft hoặc reviewed`);
  if (file.subject !== deck.subject) errors.push(`${where0}: môn của file khác môn của bộ (${deck.subject})`);
  if (!name.startsWith(`${file.subject}-`)) errors.push(`${where0}: tên lô phải bắt đầu bằng "${file.subject}-"`);
  const seen = new Set<string>();
  for (const e of file.examples) {
    const where = `${where0}/${e.itemId}`;
    if (seen.has(e.itemId)) errors.push(`${where}: trùng thẻ`);
    seen.add(e.itemId);
    const item = deck.items.find((i) => i.id === e.itemId);
    if (!item) {
      errors.push(`${where}: thẻ không có trong bộ`);
      continue;
    }
    if (!e.text?.trim()) {
      errors.push(`${where}: thiếu câu`);
      continue;
    }
    if (!e.textVi?.trim()) errors.push(`${where}: thiếu textVi`);
    if ([...e.text].length > EXAMPLE2_TEXT_MAX) errors.push(`${where}: câu dài quá ${EXAMPLE2_TEXT_MAX} ký tự`);
    if (item.example !== undefined && e.text.trim() === item.example.trim())
      errors.push(`${where}: câu trùng câu ví dụ thứ nhất`);
    if (deck.subject === 'ja') {
      if (!e.reading?.trim()) errors.push(`${where}: câu tiếng Nhật phải có reading bằng かな`);
      else if (!isKanaOnly(e.reading.replace(/[、。！？!?]/g, ''))) errors.push(`${where}: reading chỉ gồm かな/カナ`);
    } else if (e.reading !== undefined) errors.push(`${where}: reading chỉ dùng cho tiếng Nhật`);
    if (!usesTerm(deck, item, e)) errors.push(`${where}: câu phải dùng từ "${item.term}"`);
  }
  return errors;
}

/** Kiểm mọi file lô (`validateExamples2File` từng file) và mỗi thẻ chỉ có câu ở một file của môn. */
export function validateExamples2Files(
  files: Record<string, Examples2File> = examples2Files,
  byDeck: Record<Subject, Deck> = decks,
): string[] {
  const errors: string[] = [];
  const owner = new Map<string, string>();
  for (const [name, file] of Object.entries(files)) {
    errors.push(...validateExamples2File(name, file, byDeck[file.subject]));
    for (const e of file.examples) {
      const other = owner.get(e.itemId);
      if (other !== undefined && other !== name)
        errors.push(`examples2/${name}/${e.itemId}: thẻ đã có câu ở lô ${other}, mỗi thẻ chỉ ở một file`);
      else owner.set(e.itemId, name);
    }
  }
  return errors;
}
