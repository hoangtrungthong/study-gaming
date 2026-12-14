import bakeryJa from '../data/bakery/ja.json' with { type: 'json' };
import { draftRegionsShown } from './regions.js';
import { translationSegment } from './speech.js';
import type { BakeryFile, Deck, LearnItem, Region, SpeechSegment, Subject } from './types.js';

/**
 * Thực đơn Tiệm Bánh Ông Haru (phase-2 J2, P2-Q15 (a)). File còn `draft` (AI soạn, chờ chủ sản phẩm duyệt): người chơi không
 * thấy thực đơn (trừ bản xem trước `VITE_SHOW_DRAFTS=1`), vùng đã duyệt không được có màn Tiệm Bánh (`validateBakeryLevels`).
 */
export const bakeryFile: BakeryFile = bakeryJa as BakeryFile;

/** Cách đọc chuẩn của số đếm đồ vật 1…10 (`counters[i]` phải đọc đúng `COUNTER_READINGS[i]`). */
export const COUNTER_READINGS = [
  'ひとつ',
  'ふたつ',
  'みっつ',
  'よっつ',
  'いつつ',
  'むっつ',
  'ななつ',
  'やっつ',
  'ここのつ',
  'とお',
] as const;

/** Số đếm bằng chữ tiếng Việt cho dòng dịch câu khách ("Cho tôi ba quả táo."), đọc tự nhiên hơn chữ số. */
export const COUNT_VI = ['một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín', 'mười'] as const;

/** Số món của thực đơn (P2-Q15 (a): 5–8 món có emoji). */
export const BAKERY_MENU_MIN = 5;
export const BAKERY_MENU_MAX = 8;

/** Ông Haru chào khách khi vào màn và cảm ơn khi bán xong (kịch bản §8), giọng Nhật. */
export const BAKERY_GREETING: SpeechSegment = { lang: 'ja', text: 'いらっしゃいませ！' };
export const BAKERY_THANKS: SpeechSegment = { lang: 'ja', text: 'ありがとう！' };

/** Thực đơn đã tra thẻ: món bán và số đếm theo thứ tự (phần tử thứ i là số i + 1). */
export interface BakeryShop {
  menu: LearnItem[];
  counters: LearnItem[];
}

const kana = (item: LearnItem) => item.reading ?? item.term;

/** Người chơi thấy thực đơn: file đã duyệt (thiếu `status` là `reviewed`), hoặc đang xem trước bản nháp. */
export function bakeryShown(file: BakeryFile = bakeryFile): boolean {
  return draftRegionsShown() || (file.status ?? 'reviewed') === 'reviewed';
}

/** Thực đơn của tiệm theo thẻ của bộ; file `draft` thì không có (trừ xem trước). Id không có trong bộ thì bỏ. */
export function bakeryShop(deck: Deck, file: BakeryFile = bakeryFile): BakeryShop | undefined {
  if (!bakeryShown(file)) return undefined;
  const byId = new Map(deck.items.map((i) => [i.id, i]));
  const pick = (ids: string[]) => ids.map((id) => byId.get(id)).filter((i): i is LearnItem => i !== undefined);
  return { menu: pick(file.menu), counters: pick(file.counters) };
}

/** Câu khách gọi một món, viết bằng かな để giọng tạo sẵn đọc đúng: "パンを みっつ ください。". */
export function bakeryLineText(food: LearnItem, counter: LearnItem): string {
  return `${kana(food)}を ${kana(counter)} ください。`;
}

/** Dòng dịch câu khách: "Cho tôi ba bánh mì." (`count` từ 1 tới 10). */
export function bakeryLineVi(food: LearnItem, count: number): string {
  return `Cho tôi ${COUNT_VI[count - 1]} ${food.meaningVi}.`;
}

/** Câu khách (giọng Nhật) và dòng dịch của một món. */
export function bakeryLineSegments(food: LearnItem, counter: LearnItem, count: number): SpeechSegment[] {
  return [{ lang: 'ja', text: bakeryLineText(food, counter) }, translationSegment(bakeryLineVi(food, count))];
}

/**
 * Mọi đoạn cần tạo sẵn âm thanh của tiệm: lời chào, lời cảm ơn và câu khách món × số đếm (kèm dòng dịch), design §4.3.
 * Gom cả file còn `draft` để chủ sản phẩm nghe khi duyệt, như file chữ cái (AB-Q15).
 */
export function bakerySpeech(deck: Deck, file: BakeryFile = bakeryFile): SpeechSegment[] {
  const shop = bakeryShop(deck, { ...file, status: 'reviewed' })!;
  const out = [BAKERY_GREETING, BAKERY_THANKS];
  for (const food of shop.menu) {
    shop.counters.forEach((counter, i) => out.push(...bakeryLineSegments(food, counter, i + 1)));
  }
  return out;
}

/**
 * Kiểm file thực đơn: `status` hợp lệ; `BAKERY_MENU_MIN`…`BAKERY_MENU_MAX` món, mỗi món là thẻ có thật của bộ, có emoji, không
 * trùng món, không trùng emoji (người chơi chọn món theo hình); số đếm 1…10 theo thứ tự, thẻ có thật, đọc đúng
 * `COUNTER_READINGS`.
 */
export function validateBakeryFile(file: BakeryFile, deck: Deck): string[] {
  const errors: string[] = [];
  if (file.status !== undefined && file.status !== 'draft' && file.status !== 'reviewed')
    errors.push('bakery: status phải là draft hoặc reviewed');
  const byId = new Map(deck.items.map((i) => [i.id, i]));
  if (file.menu.length < BAKERY_MENU_MIN || file.menu.length > BAKERY_MENU_MAX)
    errors.push(`bakery: thực đơn cần ${BAKERY_MENU_MIN}–${BAKERY_MENU_MAX} món`);
  const ids = new Set<string>();
  const emojis = new Set<string>();
  for (const id of file.menu) {
    const item = byId.get(id);
    if (ids.has(id)) errors.push(`bakery/${id}: trùng món`);
    ids.add(id);
    if (!item) {
      errors.push(`bakery/${id}: thẻ không tồn tại`);
      continue;
    }
    if (!item.emoji) errors.push(`bakery/${id}: món cần emoji`);
    else if (emojis.has(item.emoji)) errors.push(`bakery/${id}: trùng emoji ${item.emoji} với món khác`);
    emojis.add(item.emoji);
  }
  if (file.counters.length < 1 || file.counters.length > COUNTER_READINGS.length)
    errors.push(`bakery: cần 1–${COUNTER_READINGS.length} số đếm`);
  file.counters.forEach((id, i) => {
    const item = byId.get(id);
    if (!item) errors.push(`bakery/${id}: thẻ không tồn tại`);
    else if (kana(item) !== COUNTER_READINGS[i])
      errors.push(`bakery/${id}: số đếm thứ ${i + 1} phải đọc là ${COUNTER_READINGS[i] ?? '(quá 10)'}`);
  });
  return errors;
}

/**
 * Kiểm màn Tiệm Bánh của các vùng: chỉ đặt ở vùng có số đếm (một màn của vùng dạy hoặc ôn một số đếm của thực đơn, P2-Q15
 * (a)), và vùng đã duyệt không có màn Tiệm Bánh khi thực đơn còn `draft` (nội dung chưa duyệt không tới tay người chơi).
 */
export function validateBakeryLevels(subject: Subject, list: Region[], file: BakeryFile = bakeryFile): string[] {
  const errors: string[] = [];
  const counters = new Set(file.counters);
  for (const region of list) {
    const words = region.levels.flatMap((l) => [...(l.items ?? []), ...(l.newWords ?? [])]);
    const hasCounter = words.some((id) => counters.has(id));
    for (const level of region.levels) {
      if (level.game !== 'bakery') continue;
      const lw = `${subject}/${level.id}`;
      if (!hasCounter) errors.push(`${lw}: màn bakery chỉ đặt ở vùng có số đếm`);
      if ((region.status ?? 'reviewed') !== 'draft' && file.status === 'draft')
        errors.push(`${lw}: vùng đã duyệt không được dùng thực đơn tiệm bánh còn draft`);
    }
  }
  return errors;
}
