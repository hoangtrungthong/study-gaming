import { decks, subjects } from './decks.js';
import { kanjiPartsFile } from './kanjiParts.js';
import { decorFile } from './progress/decor.js';
import { alphabets, regions, sentenceDecks } from './regions.js';
import type { AlphabetFile, Deck, DecorFile, KanjiPartsFile, Level, Region, SentenceDeck, Subject } from './types.js';

/**
 * Bộ emoji đóng gói (ui-redesign UI-4, UI-15): Twemoji của jdecked, ghim theo commit của bản phát hành để tải lại ra đúng
 * file. Đổi bản thì đổi cả hai hằng rồi chạy `pnpm twemoji`.
 */
export const TWEMOJI_VERSION = '17.0.3';
export const TWEMOJI_COMMIT = 'b6b55fef1e8636b540a6d016a4729ca8cdf2e60b';

/** Thư mục SVG trong game (tính từ `apps/game/`): nằm trong `public/` nên vào bản build và precache (đuôi `svg`). */
export const EMOJI_PUBLIC_DIR = 'public/emoji';

const ZWJ = '‍';
const VS16 = /️/g;

/**
 * Tên file Twemoji của một emoji (không đuôi): mã các code point viết thường nối bằng `-`. Bỏ U+FE0F trừ khi chuỗi có
 * ZWJ, theo đúng luật đặt tên của Twemoji (`☀️` → `2600`, `1️⃣` → `31-20e3`, `👱‍♂️` → `1f471-200d-2642-fe0f`).
 */
export function twemojiCode(emoji: string): string {
  const text = emoji.includes(ZWJ) ? emoji : emoji.replace(VS16, '');
  return [...text].map((c) => c.codePointAt(0)!.toString(16)).join('-');
}

/** Đường tải một SVG từ bản Twemoji đã ghim. */
export function twemojiUrl(code: string, commit: string = TWEMOJI_COMMIT): string {
  return `https://raw.githubusercontent.com/jdecked/twemoji/${commit}/assets/svg/${code}.svg`;
}

/** Nguồn để liệt kê emoji; mặc định là dữ liệu của gói, test truyền dữ liệu nhỏ. */
export interface EmojiSources {
  decks: Record<Subject, Deck>;
  regions: Record<Subject, Region[]>;
  sentenceDecks: Partial<Record<Subject, SentenceDeck>>;
  alphabets: Partial<Record<Subject, AlphabetFile>>;
  /** Bảng ghép Ghép Bộ Kanji (phase-2 J3). */
  kanjiParts?: KanjiPartsFile;
  /** Đồ trang trí Nhà của Tomo (phase-2 design §7.1). */
  decor?: DecorFile;
}

const defaultSources: EmojiSources = {
  decks,
  regions,
  sentenceDecks,
  alphabets,
  kanjiParts: kanjiPartsFile,
  decor: decorFile,
};

function idsOf(list: readonly Region[], pick: (level: Level) => readonly string[] | undefined): Set<string> {
  return new Set(list.flatMap((r) => r.levels.flatMap((l) => pick(l) ?? [])));
}

/** Giữ id người chơi thấy: có ở vùng đã duyệt, hoặc không nằm trong vùng `draft` nào (cùng luật `playableDeck`). */
function visible(list: readonly Region[], pick: (level: Level) => readonly string[] | undefined) {
  const shown = idsOf(
    list.filter((r) => r.status !== 'draft'),
    pick,
  );
  const draft = idsOf(
    list.filter((r) => r.status === 'draft'),
    pick,
  );
  return (id: string) => shown.has(id) || !draft.has(id);
}

/**
 * Mọi emoji người chơi có thể thấy trong bài học, đã bỏ trùng và sắp xếp: thẻ từ và câu không chỉ thuộc vùng `draft`
 * (không phụ thuộc công tắc xem trước), cùng từ ví dụ của mọi file chữ cái (kể cả bản nháp, sắp phát hành). Đây là danh
 * sách phải có SVG đóng gói; vùng `draft` được duyệt thì danh sách dài thêm và test báo thiếu file.
 */
export function playerEmoji(src: EmojiSources = defaultSources): string[] {
  const out = new Set<string>();
  for (const subject of subjects) {
    const list = src.regions[subject];
    const itemShown = visible(list, (l) => [...(l.items ?? []), ...(l.newWords ?? [])]);
    for (const item of src.decks[subject].items) if (itemShown(item.id)) out.add(item.emoji);
    const sentenceShown = visible(list, (l) => l.sentences);
    for (const s of src.sentenceDecks[subject]?.sentences ?? []) if (s.emoji && sentenceShown(s.id)) out.add(s.emoji);
    for (const letter of src.alphabets[subject]?.letters ?? []) out.add(letter.word.emoji);
  }
  // Bảng ghép kanji chỉ tính khi đã duyệt: còn `draft` thì người chơi không thấy, duyệt xong thì test báo thiếu file
  if ((src.kanjiParts?.status ?? 'reviewed') === 'reviewed')
    for (const k of src.kanjiParts?.kanji ?? []) out.add(k.emoji);
  // Đồ trang trí: Nhà của Tomo chỉ hiện đồ của vùng người chơi thấy (vùng `draft` duyệt xong thì test báo thiếu file)
  const shownRegions = new Set(
    subjects.flatMap((s) => src.regions[s].filter((r) => r.status !== 'draft').map((r) => r.id)),
  );
  // Đồ của tuần (learning-loop việc 9.2) không thuộc vùng nào: hồ sơ nào đạt mục tiêu tuần cũng có thể nhận
  for (const item of src.decor?.items ?? [])
    if (item.regionId === undefined || shownRegions.has(item.regionId)) out.add(item.emoji);
  return [...out].sort();
}

/** Việc cần làm để thư mục SVG khớp danh sách: tải file còn thiếu, xoá file không còn dùng. */
export function planTwemoji(
  needed: readonly string[],
  existing: readonly string[],
): { fetch: string[]; remove: string[] } {
  const want = new Set(needed);
  const have = new Set(existing);
  return {
    fetch: [...want].filter((c) => !have.has(c)).sort(),
    remove: [...have].filter((c) => !want.has(c)).sort(),
  };
}

/**
 * File tải về là dữ liệu không tin cậy: chỉ nhận SVG thuần (không script, không xử lý sự kiện, không tham chiếu ra ngoài,
 * không `foreignObject`). Trả lý do khi không nhận, `null` khi được.
 */
export function svgProblem(text: string): string | null {
  const body = text.trim().replace(/^<\?xml[^>]*\?>\s*/, '');
  if (!body.startsWith('<svg') || !body.endsWith('</svg>')) return 'không phải file SVG';
  // Cả dạng có tiền tố namespace (`<svg:script>`, `<html:script>`) vẫn chạy được trong SVG
  if (/<([\w.-]+:)?script/i.test(body)) return 'có <script>';
  if (/<([\w.-]+:)?foreignObject/i.test(body)) return 'có <foreignObject>';
  if (/\son[a-z]+\s*=/i.test(body)) return 'có thuộc tính sự kiện on…';
  // Chỉ nhận liên kết tới phần tử trong cùng file (`href="#a"`, `url(#a)`), kể cả trong CSS
  if (/href\s*=\s*["'](?!#)/i.test(body)) return 'có liên kết ra ngoài file';
  if (/url\(\s*["']?(?!#)/i.test(body) || /@import/i.test(body)) return 'có liên kết ra ngoài file';
  return null;
}
