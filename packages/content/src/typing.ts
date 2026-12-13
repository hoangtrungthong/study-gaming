import { decks } from './decks.js';
import { playableRegions, regions } from './regions.js';
import type { Deck, LearnItem, Region } from './types.js';
import type { ProgressDoc } from './progress/types.js';

/** Một bài Luyện gõ (phase-2 design §2.2). Mã `typing-l<n>` ghi vào `doc.levels` như một màn có sao. */
export interface TypingLesson {
  id: `typing-l${number}`;
  /** Phím mới của bài (chữ thường); bài từ không có phím mới. */
  newKeys: string[];
  /** 'keys': gõ từng chữ; 'words': gõ từ chỉ gồm phím đã học. */
  kind: 'keys' | 'words';
  /** Bài từ: độ dài từ (số chữ), thiếu = `WORD_LENGTH`. */
  wordLength?: { min: number; max: number };
}

/** Ngón phụ trách phím (P2-Q5): `L5`…`L2` tay trái út → trỏ, `R2`…`R5` tay phải trỏ → út. Ngón cái chỉ bấm cách. */
export type Finger = 'L5' | 'L4' | 'L3' | 'L2' | 'R2' | 'R3' | 'R4' | 'R5';

/** Thứ tự ngón từ trái sang phải, như khi đặt hai tay lên hàng phím cơ sở. */
export const FINGERS: readonly Finger[] = ['L5', 'L4', 'L3', 'L2', 'R2', 'R3', 'R4', 'R5'];

/** Tên ngón bằng tiếng Việt (nhãn đọc màn hình, lời Tomo "ngón trỏ trái"). */
export const FINGER_NAMES_VI: Readonly<Record<Finger, string>> = {
  L5: 'ngón út trái',
  L4: 'ngón áp út trái',
  L3: 'ngón giữa trái',
  L2: 'ngón trỏ trái',
  R2: 'ngón trỏ phải',
  R3: 'ngón giữa phải',
  R4: 'ngón áp út phải',
  R5: 'ngón út phải',
};

/** Ba hàng chữ của bàn phím QWERTY, từ trên xuống. */
export const QWERTY_ROWS: readonly (readonly string[])[] = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
];

/** Ngón theo vị trí phím trong hàng (cột 0–9), giống nhau ở cả ba hàng chữ của cách gõ mười ngón. */
const FINGER_BY_COLUMN: readonly Finger[] = ['L5', 'L4', 'L3', 'L2', 'L2', 'R2', 'R2', 'R3', 'R4', 'R5'];

/** Ngón phụ trách mỗi phím chữ (P2-Q5). */
export const FINGER_OF: Readonly<Record<string, Finger>> = Object.fromEntries(
  QWERTY_ROWS.flatMap((row) => row.map((key, column): [string, Finger] => [key, FINGER_BY_COLUMN[column]!])),
);

const keys = (newKeys: string): TypingLesson => ({ id: 'typing-l0', newKeys: [...newKeys], kind: 'keys' });
const words = (wordLength?: TypingLesson['wordLength']): TypingLesson => ({
  id: 'typing-l0',
  newKeys: [],
  kind: 'words',
  ...(wordLength ? { wordLength } : {}),
});

/**
 * 18 bài theo bảng của design §2.2 (A-1, chủ sản phẩm chốt 2026-12-11): hàng cơ sở, hàng trên, hàng dưới, mỗi bài tối đa
 * 2 phím mới, sau mỗi hàng một bài từ. Mã bài đã phát hành không được đổi: tiến độ khoá theo mã, bài mới chỉ nối cuối.
 */
export const TYPING_LESSONS: readonly TypingLesson[] = [
  keys('fj'),
  keys('dk'),
  keys('sl'),
  keys('ag'),
  keys('h'),
  words(),
  keys('ei'),
  keys('ru'),
  keys('ty'),
  keys('wo'),
  keys('qp'),
  words(),
  keys('vm'),
  keys('bn'),
  keys('cx'),
  keys('z'),
  words(),
  // Bài tổng hợp: cùng phím với bài 17, từ dài hơn
  words({ min: 5, max: 8 }),
].map((lesson, i) => ({ ...lesson, id: `typing-l${i + 1}` as const }));

/** Bài cuối của chặng QWERTY (A-1): đã có sao thì Mầm dùng QWERTY trong Mưa Chữ, Viết Lại Từ (P2-Q9). */
export const QWERTY_STAGE_LESSON = 'typing-l17';

/** Độ dài từ mặc định của bài từ (design §2.2: 2–6 chữ). */
export const WORD_LENGTH = { min: 2, max: 6 } as const;

/** Bài theo mã. */
export function typingLesson(lessonId: string): TypingLesson | undefined {
  return TYPING_LESSONS.find((l) => l.id === lessonId);
}

/** Phím đã học tính tới hết bài `lessonId` (phím của bài đó và mọi bài trước), theo thứ tự học. Mã lạ: rỗng. */
export function keysUpTo(lessonId: string): string[] {
  const end = TYPING_LESSONS.findIndex((l) => l.id === lessonId);
  return end < 0 ? [] : TYPING_LESSONS.slice(0, end + 1).flatMap((l) => l.newKeys);
}

function shuffled<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export interface TypingWordsOptions {
  /** Độ dài từ; thiếu = `WORD_LENGTH`. */
  length?: { min: number; max: number };
  /** Vùng của đảo tiếng Anh (test truyền vùng mẫu). */
  regions?: Region[];
}

/**
 * Từ cho bài 'words' (P2-Q7): từ tiếng Anh nằm trong màn của vùng người chơi thấy (đã duyệt, `playableRegions`), mọi chữ
 * thuộc `keys`, chỉ chữ thường a–z (chữ hoa cần Shift, chưa dạy), độ dài theo `length`. Không trùng chữ. Từ người chơi đã
 * gặp (`seen`, id thẻ) đứng trước, mỗi phần xáo bằng `rng`.
 */
export function typingWords(
  keys: readonly string[],
  deck: Deck = decks.en,
  seen: ReadonlySet<string> = new Set(),
  rng: () => number = Math.random,
  options: TypingWordsOptions = {},
): LearnItem[] {
  const { min, max } = options.length ?? WORD_LENGTH;
  const allowed = new Set(keys);
  const shown = new Set(
    playableRegions('en', options.regions ?? regions.en).flatMap((r) =>
      r.levels.flatMap((l) => [...(l.items ?? []), ...(l.newWords ?? [])]),
    ),
  );
  const fit = deck.items.filter(
    (item) =>
      shown.has(item.id) &&
      /^[a-z]+$/.test(item.term) &&
      item.term.length >= min &&
      item.term.length <= max &&
      [...item.term].every((c) => allowed.has(c)),
  );
  const ordered = [
    ...shuffled(
      fit.filter((i) => seen.has(i.id)),
      rng,
    ),
    ...shuffled(
      fit.filter((i) => !seen.has(i.id)),
      rng,
    ),
  ];
  // Bỏ chữ trùng sau khi xếp: hai thẻ cùng chữ thì giữ thẻ đã gặp
  const terms = new Set<string>();
  return ordered.filter((i) => !terms.has(i.term) && Boolean(terms.add(i.term)));
}

/** Từ cho một bài 'words': phím đã học tới hết bài, độ dài theo bài (bài tổng hợp dài hơn). Bài phím: rỗng. */
export function lessonWords(
  lesson: TypingLesson,
  deck: Deck = decks.en,
  seen: ReadonlySet<string> = new Set(),
  rng: () => number = Math.random,
  list: Region[] = regions.en,
): LearnItem[] {
  if (lesson.kind !== 'words') return [];
  return typingWords(keysUpTo(lesson.id), deck, seen, rng, { regions: list, length: lesson.wordLength ?? WORD_LENGTH });
}

/** Đã xong chặng QWERTY (P2-Q9, A-1): bài 17 (bài từ của cả ba hàng) có sao. */
export function qwertyDone(doc: Pick<ProgressDoc, 'levels'>): boolean {
  return doc.levels[QWERTY_STAGE_LESSON] !== undefined;
}

/**
 * Phím đã học của hồ sơ: phím mới của mọi bài đã có sao, theo thứ tự học. Thử thách tốc độ của Cây dùng từ của các phím này
 * (phase-2 design §2.5); chưa xong bài nào thì rỗng.
 */
export function learnedTypingKeys(doc: Pick<ProgressDoc, 'levels'>): string[] {
  return TYPING_LESSONS.filter((l) => doc.levels[l.id] !== undefined).flatMap((l) => l.newKeys);
}

/** Trạng thái một bài ở góc Luyện Gõ. */
export type TypingLessonState = 'done' | 'open' | 'locked';

export interface TypingLessonInfo {
  lesson: TypingLesson;
  state: TypingLessonState;
  /** Sao tốt nhất, 0 khi chưa xong. */
  stars: number;
}

/**
 * Trạng thái các bài theo thứ tự (Yêu cầu 1.2): bài có sao là xong; bài đầu luôn mở, bài sau mở khi bài ngay trước đã xong;
 * còn lại khoá. Không có cổng nào khác: bài đã xong luôn chơi lại được.
 */
export function typingStates(doc: Pick<ProgressDoc, 'levels'>): TypingLessonInfo[] {
  return TYPING_LESSONS.map((lesson, i) => {
    const stars = doc.levels[lesson.id]?.bestStars ?? 0;
    const prevDone = i === 0 || doc.levels[TYPING_LESSONS[i - 1]!.id] !== undefined;
    const state: TypingLessonState = stars > 0 ? 'done' : prevDone ? 'open' : 'locked';
    return { lesson, state, stars };
  });
}

/** Bài kế tiếp để học: bài mở đầu tiên chưa xong; xong hết thì `null`. */
export function nextTypingLesson(doc: Pick<ProgressDoc, 'levels'>): string | null {
  return typingStates(doc).find((s) => s.state === 'open')?.lesson.id ?? null;
}

/** Bài ngay sau `lessonId` theo thứ tự ("Màn tiếp" sau khi xong bài); bài cuối hoặc mã lạ thì `null`. */
export function typingLessonAfter(lessonId: string): string | null {
  const i = TYPING_LESSONS.findIndex((l) => l.id === lessonId);
  return i < 0 ? null : (TYPING_LESSONS[i + 1]?.id ?? null);
}
