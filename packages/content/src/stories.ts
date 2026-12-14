import storiesEn from '../data/stories/en.json' with { type: 'json' };
import { draftRegionsShown } from './regions.js';
import { englishForms, englishItemsInText } from './sentenceWords.js';
import type { Deck, Level, Region, Story, StoryFile, StoryNode, Subject } from './types.js';

/**
 * File truyện của Truyện Nghe Chọn Nhánh (phase-2 E3, P2-Q14). AI soạn nháp, `status: 'draft'` chờ chủ sản phẩm duyệt: người
 * chơi không thấy truyện nào (trừ bản xem trước `VITE_SHOW_DRAFTS=1`), vùng đã duyệt không dùng được (`validateStoryLevels`).
 */
export const storyFile: StoryFile = storiesEn as StoryFile;

/** Tiền tố mã truyện. */
export const STORY_ID_PREFIX = 'en-story-';
/** Truyện có từ vùng 3 (P2-Q14 (a): một truyện mỗi vùng từ vùng 3). */
export const STORY_FIRST_REGION = 3;
/** Số đoạn của một truyện (P2-Q14 (a): 4–6 đoạn). */
export const STORY_NODES = { min: 4, max: 6 } as const;
/** Số lựa chọn ở mỗi chỗ rẽ (P2-Q14 (a)). */
export const STORY_CHOICES = 2;
/** Độ dài tối đa (ký tự) của một đoạn, một lựa chọn, câu hỏi của Tomo: câu đơn, đọc nhanh (đề xuất, chờ chủ sản phẩm chốt). */
export const STORY_LIMITS = { text: 160, choice: 40, ask: 80 } as const;

/**
 * Từ được dùng trong truyện dù không có trong bộ từ (đề xuất, chờ chủ sản phẩm chốt): `is` / `are` / `am` (bộ từ chỉ có `be`,
 * ở vùng 8, mà truyện vùng 3 cần câu "The cat is black.") và tên nhân vật Tomo. Không được có từ của bộ từ (test kiểm).
 */
export const STORY_FREE_WORDS: readonly string[] = ['is', 'are', 'am', 'tomo'];

/** Người chơi thấy truyện của file: file đã duyệt (thiếu `status` là `reviewed`), hoặc đang xem trước bản nháp. */
export function storyShown(file: StoryFile = storyFile): boolean {
  return draftRegionsShown() || (file.status ?? 'reviewed') === 'reviewed';
}

/** Truyện của màn (`level.story`); file `draft` thì không có (trừ xem trước). */
export function levelStory(level: Level, file: StoryFile = storyFile): Story | undefined {
  return storyShown(file) ? file.stories.find((s) => s.id === level.story) : undefined;
}

/** Đoạn là chỗ rẽ (có lựa chọn); không có lựa chọn là đoạn kết. */
export function isStoryFork(node: StoryNode): boolean {
  return !!node.choices?.length;
}

/** Id các từ đã dạy (`newWords`) từ vùng đầu tới hết vùng `regionId` theo thứ tự đảo; vùng không có thì `undefined`. */
export function taughtUpTo(list: readonly Region[], regionId: string): Set<string> | undefined {
  const end = list.findIndex((r) => r.id === regionId);
  if (end < 0) return undefined;
  return new Set(list.slice(0, end + 1).flatMap((r) => r.levels.flatMap((l) => l.newWords ?? [])));
}

const tokensOf = (text: string) =>
  text
    .toLowerCase()
    .split(/[^a-z0-9'-]+/)
    .filter((t) => /[a-z0-9]/.test(t));

/** Bỏ đuôi sở hữu `'s` (`grandma's` → `grandma`) để từ gốc vẫn được kiểm như từ thường. */
const withoutPossessive = (text: string) => text.replace(/['’]s\b/gi, '');

/**
 * Từ không được dùng trong một câu của truyện (P2-Q14 "chỉ dùng từ đã học"): `untaught` là từ của bộ từ chưa dạy tới vùng
 * (cùng cách tìm từ như luật Xếp Câu, `englishItemsInText`); `unknown` là chữ không phải dạng của từ đã dạy (nguyên dạng,
 * -s / -es / -ies, đuôi sở hữu `'s`) và không có trong `STORY_FREE_WORDS`.
 */
export function storyWordProblems(
  text: string,
  deck: Deck,
  taught: ReadonlySet<string>,
): { untaught: string[]; unknown: string[] } {
  const plain = withoutPossessive(text);
  const hits = englishItemsInText(plain, deck.items);
  const known = new Set(STORY_FREE_WORDS);
  const inTaughtPhrase = new Set<string>();
  for (const item of deck.items) {
    if (!taught.has(item.id)) continue;
    if (item.term.includes(' ')) {
      if (hits.includes(item)) tokensOf(item.term).forEach((t) => inTaughtPhrase.add(t));
    } else englishForms(item.term).forEach((f) => known.add(f));
  }
  inTaughtPhrase.forEach((t) => known.add(t));
  // Chữ lẻ nằm trong cụm đã dạy ("ice" của "ice cream") không tính là dùng từ chưa dạy. Từ chưa dạy trùng dạng -s của từ đã
  // dạy ("news" của "new", "hers" của "her") vẫn bị báo vì là từ riêng của bộ từ
  const untaught = hits.filter(
    (i) => !taught.has(i.id) && (i.term.includes(' ') || !inTaughtPhrase.has(i.term.toLowerCase())),
  );
  // Chữ của từ chưa dạy đã báo ở `untaught`, không báo lại là "ngoài bộ từ"
  for (const item of untaught)
    tokensOf(item.term)
      .flatMap(englishForms)
      .forEach((f) => known.add(f));
  const unknown = [...new Set(tokensOf(plain).filter((t) => !known.has(t)))];
  return { untaught: untaught.map((i) => i.term), unknown };
}

/**
 * Kiểm file truyện (design §4.3, P2-Q14): mã `en-story-…` không trùng; mỗi truyện gắn một vùng có thật của đảo tiếng Anh từ vùng
 * 3, mỗi vùng tối đa một truyện; 4–6 đoạn, đoạn đầu mở truyện; chỗ rẽ có câu hỏi của Tomo và đúng 2 lựa chọn (một đúng, có
 * hình, khác hình nhau), lựa chọn đúng đi tới đoạn khác, lựa chọn sai quay về chính chỗ rẽ; đi theo lựa chọn đúng từ đoạn đầu
 * qua mọi đoạn tới một đoạn kết, không vòng; mọi câu tiếng Anh (tên, đoạn, lựa chọn) chỉ dùng từ đã dạy tới hết vùng của truyện.
 */
export function validateStoryFile(file: StoryFile, deck: Deck, list: readonly Region[]): string[] {
  const errors: string[] = [];
  if (file.status !== undefined && file.status !== 'draft' && file.status !== 'reviewed')
    errors.push('stories: status phải là draft hoặc reviewed');
  const ids = new Set<string>();
  const regionsUsed = new Set<string>();
  for (const story of file.stories) {
    const where = `story/${story.id}`;
    if (!story.id?.startsWith(STORY_ID_PREFIX)) errors.push(`${where}: id phải bắt đầu bằng "${STORY_ID_PREFIX}"`);
    if (ids.has(story.id)) errors.push(`${where}: trùng id`);
    ids.add(story.id);
    const region = list.find((r) => r.id === story.regionId);
    if (!region || region.subject !== 'en') errors.push(`${where}: vùng "${story.regionId}" không có ở đảo tiếng Anh`);
    else if (region.order < STORY_FIRST_REGION) errors.push(`${where}: truyện chỉ có từ vùng ${STORY_FIRST_REGION}`);
    if (regionsUsed.has(story.regionId)) errors.push(`${where}: vùng ${story.regionId} đã có truyện khác`);
    regionsUsed.add(story.regionId);
    if (!story.title?.trim() || !story.titleVi?.trim()) errors.push(`${where}: thiếu tên truyện`);

    const taught = region?.subject === 'en' ? taughtUpTo(list, story.regionId) : undefined;
    const checkWords = (at: string, text: string) => {
      if (!taught) return;
      const { untaught, unknown } = storyWordProblems(text, deck, taught);
      if (untaught.length) errors.push(`${at}: dùng từ chưa dạy tới ${story.regionId}: ${untaught.join(', ')}`);
      if (unknown.length) errors.push(`${at}: từ không có trong bộ từ: ${unknown.join(', ')}`);
    };
    checkWords(`${where}/title`, story.title ?? '');

    const { min, max } = STORY_NODES;
    if (story.nodes.length < min || story.nodes.length > max) errors.push(`${where}: cần ${min}–${max} đoạn`);
    const nodeIds = new Set(story.nodes.map((n) => n.id));
    const seenNodes = new Set<string>();
    for (const node of story.nodes) {
      const at = `${where}/${node.id}`;
      if (!node.id?.trim()) errors.push(`${where}: có đoạn thiếu id`);
      else if (seenNodes.has(node.id)) errors.push(`${at}: trùng id đoạn`);
      seenNodes.add(node.id);
      if (!node.text?.trim() || !node.textVi?.trim()) errors.push(`${at}: thiếu text hoặc textVi`);
      else if (node.text.length > STORY_LIMITS.text) errors.push(`${at}: text dài quá ${STORY_LIMITS.text} ký tự`);
      checkWords(at, node.text ?? '');
      if (!isStoryFork(node)) {
        if (node.askVi !== undefined) errors.push(`${at}: askVi chỉ ở chỗ rẽ`);
        continue;
      }
      if (!node.askVi?.trim()) errors.push(`${at}: chỗ rẽ thiếu askVi`);
      else if (node.askVi.length > STORY_LIMITS.ask) errors.push(`${at}: askVi dài quá ${STORY_LIMITS.ask} ký tự`);
      const choices = node.choices!;
      if (choices.length !== STORY_CHOICES) errors.push(`${at}: chỗ rẽ cần đúng ${STORY_CHOICES} lựa chọn`);
      if (choices.filter((c) => c.correct).length !== 1) errors.push(`${at}: cần đúng 1 lựa chọn đúng`);
      if (new Set(choices.map((c) => c.emoji)).size !== choices.length) errors.push(`${at}: hai lựa chọn trùng hình`);
      choices.forEach((c, i) => {
        const cw = `${at}/${i + 1}`;
        if (!c.text?.trim() || !c.textVi?.trim()) errors.push(`${cw}: lựa chọn thiếu text hoặc textVi`);
        else if (c.text.length > STORY_LIMITS.choice)
          errors.push(`${cw}: lựa chọn dài quá ${STORY_LIMITS.choice} ký tự`);
        // Mầm chọn bằng hình (P2-Q14 (a))
        if (!c.emoji?.trim()) errors.push(`${cw}: lựa chọn thiếu emoji`);
        checkWords(cw, c.text ?? '');
        if (!nodeIds.has(c.next)) errors.push(`${cw}: đoạn "${c.next}" không tồn tại`);
        else if (c.correct && c.next === node.id) errors.push(`${cw}: lựa chọn đúng phải đi tới đoạn khác`);
        else if (!c.correct && c.next !== node.id) errors.push(`${cw}: lựa chọn sai phải quay về chỗ rẽ "${node.id}"`);
      });
    }
    const path = storyPath(story);
    if (!path.end) errors.push(`${where}: đi theo lựa chọn đúng không tới được đoạn kết`);
    else {
      const off = story.nodes.filter((n) => !path.ids.includes(n.id)).map((n) => n.id);
      if (off.length) errors.push(`${where}: đoạn không nằm trên đường truyện: ${off.join(', ')}`);
    }
  }
  return errors;
}

/** Đường truyện: các đoạn đi qua khi luôn chọn đúng, từ đoạn đầu; `end` là tới được đoạn kết (không vòng, không đứt). */
export function storyPath(story: Story): { ids: string[]; end: boolean } {
  const ids: string[] = [];
  let node = story.nodes[0];
  while (node && !ids.includes(node.id)) {
    ids.push(node.id);
    if (!isStoryFork(node)) return { ids, end: true };
    const next = node.choices!.find((c) => c.correct)?.next;
    node = story.nodes.find((n) => n.id === next);
  }
  return { ids, end: false };
}

/**
 * Kiểm màn Truyện của các vùng: `story` chỉ ở màn `story`, màn `story` trỏ tới truyện có thật của chính vùng đó, và vùng đã duyệt
 * không dùng truyện của file còn `draft` (truyện nháp không tới tay người chơi).
 */
export function validateStoryLevels(subject: Subject, list: Region[], file: StoryFile = storyFile): string[] {
  const errors: string[] = [];
  for (const region of list) {
    for (const level of region.levels) {
      const lw = `${subject}/${level.id}`;
      if (level.story !== undefined && level.game !== 'story') errors.push(`${lw}: story chỉ dùng cho màn story`);
      if (level.game !== 'story') continue;
      const story = file.stories.find((s) => s.id === level.story);
      if (!story) errors.push(`${lw}: truyện "${level.story}" không tồn tại`);
      else if (story.regionId !== region.id) errors.push(`${lw}: truyện "${story.id}" thuộc vùng ${story.regionId}`);
      if ((region.status ?? 'reviewed') !== 'draft' && file.status === 'draft')
        errors.push(`${lw}: vùng đã duyệt không được dùng truyện còn draft`);
    }
  }
  return errors;
}
