import dialoguesEn from '../data/dialogues/en.json' with { type: 'json' };
import dialoguesJa from '../data/dialogues/ja.json' with { type: 'json' };
import { draftRegionsShown } from './regions.js';
import type { Deck, Dialogue, DialogueChoice, DialogueFile, Level, Region, SpeechSegment, Subject } from './types.js';

/**
 * File lời thoại của Ai Nói Gì theo môn (phase-2 G6, design §4.2). Hiện là bản nháp do AI soạn (`status: 'draft'`), chờ chủ
 * sản phẩm duyệt: người chơi không thấy (trừ bản xem trước `VITE_SHOW_DRAFTS=1`), vùng đã duyệt không dùng được. Đảo IT chưa
 * có file (chờ chủ sản phẩm chốt lời thoại IT nói bằng tiếng gì).
 */
export const dialogueFiles: Partial<Record<Subject, DialogueFile>> = {
  en: dialoguesEn as DialogueFile,
  ja: dialoguesJa as DialogueFile,
};

/** Nhân vật nói của Ai Nói Gì (kịch bản mục 2): tên hiện trên màn, hình tạm bằng emoji tới khi có hình vẽ, đảo của nhân vật. */
export const DIALOGUE_SPEAKERS: Record<string, { nameVi: string; emoji: string; subject: Subject }> = {
  lily: { nameVi: 'Cô Lily', emoji: '👩‍🏫', subject: 'en' },
  haru: { nameVi: 'Ông Haru', emoji: '👴', subject: 'ja' },
  bit: { nameVi: 'Bit', emoji: '😺', subject: 'it' },
  byte: { nameVi: 'Byte', emoji: '😸', subject: 'it' },
};

/** Số câu đáp của một lời thoại: một câu đúng và ít nhất một câu sai; tối đa 4 cho vừa màn điện thoại. */
export const DIALOGUE_CHOICES = { min: 2, max: 4 } as const;
/** Số ký tự tối đa của lời nhân vật / câu đáp: câu ngắn, đọc dưới khoảng 5 giây. */
export const DIALOGUE_TEXT_MAX = 60;

const KANJI = /[一-龯㐀-䶿]/;

/** Dòng dịch tiếng Việt như `translationSegment` (viết lại ở đây để `speech.ts` import file này mà không vòng). */
const translation = (text: string): SpeechSegment => ({ lang: 'vi', text, translation: true });
const KANA_ONLY = /^[\p{Script=Hiragana}\p{Script=Katakana}ー\s、。！？!?…]+$/u;

/** Người chơi thấy lời thoại của file: file đã duyệt (thiếu `status` là `reviewed`), hoặc đang xem trước bản nháp. */
export function dialoguesShown(file: DialogueFile): boolean {
  return draftRegionsShown() || (file.status ?? 'reviewed') === 'reviewed';
}

/** Môn của một mã lời thoại (`en-dlg-…` → `en`). */
function subjectOf(id: string): Subject | undefined {
  const s = id.split('-')[0];
  return s === 'en' || s === 'ja' || s === 'it' ? s : undefined;
}

/** Tìm lời thoại theo mã trong file của môn ghi ở đầu mã; không kể trạng thái file (bảng duyệt dùng). */
export function dialogueById(
  id: string,
  files: Partial<Record<Subject, DialogueFile>> = dialogueFiles,
): Dialogue | undefined {
  const subject = subjectOf(id);
  return subject ? files[subject]?.dialogues.find((d) => d.id === id) : undefined;
}

/** Lời thoại của màn theo thứ tự `level.dialogues`; file `draft` thì không có (trừ xem trước), mã không có thì bỏ. */
export function levelDialogues(
  subject: Subject,
  level: Level,
  files: Partial<Record<Subject, DialogueFile>> = dialogueFiles,
): Dialogue[] {
  const file = files[subject];
  if (!file || !dialoguesShown(file)) return [];
  return (level.dialogues ?? [])
    .map((id) => file.dialogues.find((d) => d.id === id))
    .filter((d): d is Dialogue => d !== undefined);
}

/** Câu đáp đúng của lời thoại (dữ liệu đã kiểm có đúng một câu). */
export function correctChoice(dialogue: Dialogue): DialogueChoice {
  return dialogue.choices.find((c) => c.correct)!;
}

/** Lời nhân vật: câu bằng ngôn ngữ đang học (tiếng Nhật đọc theo かな), rồi dòng dịch tiếng Việt. */
export function dialogueLineSegments(deck: Deck, d: Dialogue): SpeechSegment[] {
  return [{ lang: deck.termLang, text: d.reading ?? d.line }, translation(d.lineVi)];
}

/** Câu đáp người chơi chọn đúng: đọc lại câu đáp rồi dòng dịch. */
export function dialogueChoiceSegments(deck: Deck, c: DialogueChoice): SpeechSegment[] {
  return [{ lang: deck.termLang, text: c.reading ?? c.text }, translation(c.textVi)];
}

/** Mọi đoạn cần tạo sẵn âm thanh của một lời thoại: lời nhân vật và câu đáp đúng (câu sai không đọc). */
export function dialogueSegments(deck: Deck, d: Dialogue): SpeechSegment[] {
  const right = d.choices.find((c) => c.correct);
  return [...dialogueLineSegments(deck, d), ...(right ? dialogueChoiceSegments(deck, right) : [])];
}

/** Lỗi chữ tiếng Nhật / ngôn ngữ khác của một câu (lời nhân vật hoặc câu đáp). */
function textErrors(subject: Subject, where: string, text: string, reading: string | undefined): string[] {
  const errors: string[] = [];
  if (!text?.trim()) return [`${where}: thiếu chữ`];
  if ([...text].length > DIALOGUE_TEXT_MAX) errors.push(`${where}: dài quá ${DIALOGUE_TEXT_MAX} ký tự`);
  if (subject !== 'ja') {
    if (reading !== undefined) errors.push(`${where}: reading chỉ dùng cho tiếng Nhật`);
    return errors;
  }
  if (KANJI.test(text) && !reading) errors.push(`${where}: câu có kanji phải có reading bằng かな`);
  if (reading !== undefined && !KANA_ONLY.test(reading)) errors.push(`${where}: reading chỉ gồm かな/カナ`);
  return errors;
}

/**
 * Kiểm file lời thoại của một môn: mã `<môn>-dlg-<slug>` không trùng, vùng có thật trong `regions`, nhân vật của đảo này, lời
 * và dịch không rỗng, ngắn; `DIALOGUE_CHOICES` câu đáp, đúng một câu đúng, chữ và hình không trùng trong lời thoại (Mầm chọn
 * bằng hình); tiếng Nhật có kanji thì có `reading`.
 */
export function validateDialogueFile(file: DialogueFile, regions: readonly Region[]): string[] {
  const errors: string[] = [];
  const subject = file.subject;
  if (file.status !== undefined && file.status !== 'draft' && file.status !== 'reviewed')
    errors.push(`dialogues/${subject}: status phải là draft hoặc reviewed`);
  const regionIds = new Set(regions.map((r) => r.id));
  const ids = new Set<string>();
  const idPattern = new RegExp(`^${subject}-dlg-[a-z0-9]+(-[a-z0-9]+)*$`);
  for (const d of file.dialogues) {
    const where = `dialogues/${d.id}`;
    if (!idPattern.test(d.id)) errors.push(`${where}: id phải có dạng ${subject}-dlg-<slug>`);
    if (ids.has(d.id)) errors.push(`${where}: trùng id`);
    ids.add(d.id);
    if (!regionIds.has(d.regionId)) errors.push(`${where}: vùng "${d.regionId}" không tồn tại`);
    const speaker = Object.hasOwn(DIALOGUE_SPEAKERS, d.speaker) ? DIALOGUE_SPEAKERS[d.speaker] : undefined;
    if (!speaker) errors.push(`${where}: nhân vật "${d.speaker}" không có trong DIALOGUE_SPEAKERS`);
    else if (speaker.subject !== subject) errors.push(`${where}: nhân vật "${d.speaker}" không thuộc đảo ${subject}`);
    errors.push(...textErrors(subject, `${where}/line`, d.line, d.reading));
    if (!d.lineVi?.trim()) errors.push(`${where}: thiếu lineVi`);
    const n = d.choices.length;
    if (n < DIALOGUE_CHOICES.min || n > DIALOGUE_CHOICES.max)
      errors.push(`${where}: cần ${DIALOGUE_CHOICES.min}–${DIALOGUE_CHOICES.max} câu đáp`);
    if (d.choices.filter((c) => c.correct === true).length !== 1) errors.push(`${where}: cần đúng một câu đáp đúng`);
    const texts = new Set<string>();
    const emojis = new Set<string>();
    d.choices.forEach((c, i) => {
      const cw = `${where}/choice ${i + 1}`;
      errors.push(...textErrors(subject, cw, c.text, c.reading));
      if (!c.textVi?.trim()) errors.push(`${cw}: thiếu textVi`);
      if (!c.emoji?.trim()) errors.push(`${cw}: thiếu emoji (Mầm chọn bằng hình)`);
      else if (emojis.has(c.emoji)) errors.push(`${cw}: emoji trùng câu đáp khác`);
      emojis.add(c.emoji);
      if (texts.has(c.text)) errors.push(`${cw}: trùng câu đáp khác`);
      texts.add(c.text);
    });
  }
  return errors;
}

/**
 * Kiểm màn Ai Nói Gì của các vùng: `dialogues` chỉ ở màn `dialog`, mã có trong file của môn, lời thoại thuộc vùng này hoặc
 * vùng trước (chỉ dùng từ đã học), và vùng đã duyệt không dùng lời thoại của file còn `draft` (bản nháp không tới tay người chơi).
 */
export function validateDialogueLevels(
  subject: Subject,
  list: readonly Region[],
  file: DialogueFile | undefined = dialogueFiles[subject],
): string[] {
  const errors: string[] = [];
  const order = new Map(list.map((r) => [r.id, r.order]));
  const byId = new Map((file?.dialogues ?? []).map((d) => [d.id, d]));
  for (const region of list) {
    for (const level of region.levels) {
      const lw = `${subject}/${level.id}`;
      if (level.dialogues !== undefined && level.game !== 'dialog')
        errors.push(`${lw}: dialogues chỉ dùng cho màn dialog`);
      if (level.game !== 'dialog') continue;
      for (const id of level.dialogues ?? []) {
        const d = byId.get(id);
        if (!d) errors.push(`${lw}: lời thoại "${id}" không tồn tại`);
        else if ((order.get(d.regionId) ?? Infinity) > region.order)
          errors.push(`${lw}: lời thoại "${id}" thuộc vùng sau (${d.regionId})`);
      }
      if ((region.status ?? 'reviewed') !== 'draft' && file?.status === 'draft')
        errors.push(`${lw}: vùng đã duyệt không được dùng lời thoại của file còn draft`);
    }
  }
  return errors;
}
