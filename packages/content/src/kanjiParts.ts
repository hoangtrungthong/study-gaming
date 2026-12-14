import kanjiPartsJa from '../data/kanji-parts/ja.json' with { type: 'json' };
import { draftRegionsShown } from './regions.js';
import { translationSegment, viSegment } from './speech.js';
import type { Deck, KanjiPart, KanjiPartsFile, Level, Region, SpeechSegment, Subject } from './types.js';

/**
 * Bảng ghép kanji của Ghép Bộ Kanji (phase-2 J3, P2-Q16 (a)): AI tự soạn cho các kanji N5 ghép rõ, kèm âm Hán Việt. File còn
 * `draft` (chờ chủ sản phẩm duyệt): người chơi không thấy (trừ bản xem trước `VITE_SHOW_DRAFTS=1`), vùng đã duyệt không được
 * có màn Ghép Bộ Kanji (`validateKanjiLevels`).
 */
export const kanjiPartsFile: KanjiPartsFile = kanjiPartsJa as KanjiPartsFile;

/**
 * 79 kanji N5 theo danh sách JLPT của Waller (CS-Q13, `tools/content-sources` đọc `waller-n5-kanji`): chữ đưa vào trò phải
 * thuộc danh sách này (design §4.3). Bộ phận ghép thì không cần.
 */
export const N5_KANJI: ReadonlySet<string> = new Set(
  '日一国人年大十二本中長出三時行見月後前生五間上東四今金九入学高円子外八六下来気小七山話女北午百書先名川千水半男西電校語土木聞食車何南万毎白天母火右読友左休父雨',
);

/** Số bộ phận của một chữ: ít nhất 2 (chữ không ghép rõ như 一, 二 không đưa vào trò), nhiều nhất 3 cho dễ nhớ. */
export const KANJI_PARTS_MIN = 2;
export const KANJI_PARTS_MAX = 3;

const KATAKANA = /^[゠-ヿ]+$/;
const HIRAGANA = /^[぀-ゟ]+$/;

/** Người chơi thấy bảng ghép: file đã duyệt (thiếu `status` là `reviewed`), hoặc đang xem trước bản nháp. */
export function kanjiPartsShown(file: KanjiPartsFile = kanjiPartsFile): boolean {
  return draftRegionsShown() || (file.status ?? 'reviewed') === 'reviewed';
}

/** Các chữ của màn Ghép Bộ Kanji theo thứ tự `kanjiSet`; file `draft` thì không có (trừ xem trước), chữ lạ thì bỏ. */
export function levelKanji(level: Level, file: KanjiPartsFile = kanjiPartsFile): KanjiPart[] {
  if (!kanjiPartsShown(file)) return [];
  return (level.kanjiSet ?? []).flatMap((k) => file.kanji.filter((e) => e.kanji === k));
}

/** Âm Hán Việt để Tomo đọc: viết thường, hoa chữ đầu ("HƯU" → "Hưu"), như tên riêng. */
export function hanVietName(hanViet: string): string {
  const lower = hanViet.toLocaleLowerCase('vi');
  return lower.charAt(0).toLocaleUpperCase('vi') + lower.slice(1);
}

/** Đề của một chữ (lời Tomo, luôn đọc): "Ghép chữ Hưu." rồi nghĩa (dòng dịch, tắt tiếng Việt thì bỏ). */
export function kanjiPromptSegments(entry: KanjiPart): SpeechSegment[] {
  return [viSegment(`Ghép chữ ${hanVietName(entry.hanViet)}.`), translationSegment(entry.meaningVi)];
}

/** Câu ghép (lời Tomo, luôn đọc): "Nhân với Mộc thành Hưu.". */
export function kanjiFormulaText(entry: KanjiPart, file: KanjiPartsFile = kanjiPartsFile): string {
  const parts = entry.parts.map((p) => hanVietName(file.names[p]?.hanViet ?? p));
  return `${parts.join(' với ')} thành ${hanVietName(entry.hanViet)}.`;
}

/** Đọc khi ghép xong: câu ghép, âm On và Kun (giọng Nhật), rồi câu dễ nhớ (dòng giải thích). */
export function kanjiSolvedSegments(entry: KanjiPart, file: KanjiPartsFile = kanjiPartsFile): SpeechSegment[] {
  const out: SpeechSegment[] = [viSegment(kanjiFormulaText(entry, file)), { lang: 'ja', text: entry.on }];
  if (entry.kun) out.push({ lang: 'ja', text: entry.kun });
  out.push(translationSegment(entry.explainVi));
  return out;
}

/** Tên một bộ phận (lời Tomo khi chạm ô bộ phận): "Mộc, cây.". */
export function kanjiPartSegment(part: string, file: KanjiPartsFile = kanjiPartsFile): SpeechSegment {
  const name = file.names[part];
  return viSegment(name ? `${hanVietName(name.hanViet)}, ${name.meaningVi}.` : part);
}

/**
 * Mọi đoạn cần tạo sẵn âm thanh của bảng ghép: đề, câu ghép, âm On / Kun, câu dễ nhớ của từng chữ và tên từng bộ phận. Gom cả
 * file còn `draft` để chủ sản phẩm nghe khi duyệt, như file chữ cái (AB-Q15).
 */
export function kanjiSpeech(file: KanjiPartsFile = kanjiPartsFile): SpeechSegment[] {
  const out: SpeechSegment[] = [];
  for (const entry of file.kanji) out.push(...kanjiPromptSegments(entry), ...kanjiSolvedSegments(entry, file));
  for (const part of Object.keys(file.names)) out.push(kanjiPartSegment(part, file));
  return out;
}

/**
 * Kiểm bảng ghép (design §4.3): `status` hợp lệ; mỗi chữ thuộc 79 kanji N5, không trùng, có 2–3 bộ phận đều có tên, có âm Hán
 * Việt (chữ in hoa, một âm), nghĩa, emoji, câu dễ nhớ, âm On bằng カタカナ, âm Kun (nếu có) bằng ひらがな; `itemId` (nếu có) là
 * thẻ có thật viết đúng chữ đó và cùng âm Hán Việt. Bộ phận nào cũng có âm Hán Việt và nghĩa, không có tên thừa.
 */
export function validateKanjiParts(file: KanjiPartsFile, deck: Deck): string[] {
  const errors: string[] = [];
  if (file.status !== undefined && file.status !== 'draft' && file.status !== 'reviewed')
    errors.push('kanji-parts: status phải là draft hoặc reviewed');
  if (file.kanji.length === 0) errors.push('kanji-parts: chưa có chữ nào');
  const items = new Map(deck.items.map((i) => [i.id, i]));
  const seen = new Set<string>();
  const used = new Set<string>();
  for (const entry of file.kanji) {
    const where = `kanji-parts/${entry.kanji}`;
    if (seen.has(entry.kanji)) errors.push(`${where}: trùng chữ`);
    seen.add(entry.kanji);
    if (!N5_KANJI.has(entry.kanji)) errors.push(`${where}: không thuộc 79 kanji N5`);
    if (entry.parts.length < KANJI_PARTS_MIN || entry.parts.length > KANJI_PARTS_MAX)
      errors.push(`${where}: cần ${KANJI_PARTS_MIN}–${KANJI_PARTS_MAX} bộ phận`);
    for (const part of entry.parts) {
      used.add(part);
      if (!file.names[part]) errors.push(`${where}: bộ phận "${part}" chưa có tên`);
    }
    if (!/^\p{Lu}+$/u.test(entry.hanViet ?? '')) errors.push(`${where}: hanViet phải là một âm viết in hoa`);
    for (const field of ['meaningVi', 'emoji', 'explainVi'] as const) {
      if (!entry[field]?.trim()) errors.push(`${where}: thiếu ${field}`);
    }
    if (!KATAKANA.test(entry.on ?? '')) errors.push(`${where}: âm On phải viết bằng カタカナ`);
    if (entry.kun !== undefined && !HIRAGANA.test(entry.kun)) errors.push(`${where}: âm Kun phải viết bằng ひらがな`);
    if (entry.itemId !== undefined) {
      const item = items.get(entry.itemId);
      if (!item) errors.push(`${where}: thẻ "${entry.itemId}" không tồn tại`);
      else if (item.term !== entry.kanji) errors.push(`${where}: thẻ "${entry.itemId}" không viết là ${entry.kanji}`);
      else if (item.hanViet !== entry.hanViet)
        errors.push(`${where}: hanViet khác thẻ "${entry.itemId}" (${item.hanViet ?? 'không có'})`);
    }
  }
  for (const [part, name] of Object.entries(file.names)) {
    if (!used.has(part)) errors.push(`kanji-parts/${part}: tên bộ phận không dùng ở chữ nào`);
    if (!/^\p{Lu}+$/u.test(name.hanViet ?? '') || !name.meaningVi?.trim())
      errors.push(`kanji-parts/${part}: bộ phận cần hanViet (in hoa) và meaningVi`);
  }
  return errors;
}

/**
 * Kiểm màn Ghép Bộ Kanji của các vùng: mỗi chữ của `kanjiSet` có trong bảng ghép, và vùng đã duyệt không có màn Ghép Bộ Kanji
 * khi bảng ghép còn `draft` (nội dung chưa duyệt không tới tay người chơi).
 */
export function validateKanjiLevels(subject: Subject, list: Region[], file: KanjiPartsFile = kanjiPartsFile): string[] {
  const errors: string[] = [];
  const known = new Set(file.kanji.map((e) => e.kanji));
  for (const region of list) {
    for (const level of region.levels) {
      const lw = `${subject}/${level.id}`;
      for (const k of level.kanjiSet ?? [])
        if (!known.has(k)) errors.push(`${lw}: kanji "${k}" chưa có trong bảng ghép`);
      if (level.game !== 'kanji') continue;
      if ((region.status ?? 'reviewed') !== 'draft' && file.status === 'draft')
        errors.push(`${lw}: vùng đã duyệt không được dùng bảng ghép kanji còn draft`);
    }
  }
  return errors;
}
