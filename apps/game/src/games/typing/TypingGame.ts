import { FINGER_OF, keysUpTo, type Finger, type LearnItem, type TypingLesson } from '@study/content';
import type { Rng } from '../random';
import { starsByMistakes } from '../result';

/** Số lượt của một bài theo nhóm tuổi (A-2: 20 phím / 6 từ, Mầm 12 / 4). Bảng theo tuổi `TYPING_CONFIG` ở `ageConfig.ts`. */
export interface TypingConfig {
  /** Số chữ phải gõ của bài 'keys'. */
  keyTurns: number;
  /** Số từ của bài 'words'. */
  wordTurns: number;
}

/** Một lượt: một chữ (bài phím) hoặc một từ (bài từ). */
export interface TypingTurn {
  text: string;
  /** Bài từ: thẻ của từ (để đọc từ và nghĩa). */
  item?: LearnItem;
  /** Lần đầu gặp phím mới của bài: Tomo nói thêm "Tìm phím…" và ngón phụ trách (design §2.4). */
  firstMeet?: boolean;
}

export type TypingPress = 'ok' | 'wrong';

/** Một phần tử ngẫu nhiên của `pool` khác `avoid`; `pool` không còn phần tử nào khác thì lấy từ `fallback` (khác `avoid`). */
function pick(pool: readonly string[], fallback: readonly string[], rng: Rng, avoid?: string): string {
  const options = pool.filter((k) => k !== avoid);
  const from = options.length > 0 ? options : fallback.filter((k) => k !== avoid);
  return from[Math.floor(rng() * from.length)]!;
}

/**
 * Lượt của bài phím: mỗi phím mới một lượt theo thứ tự (lần gặp đầu), rồi xen kẽ phím mới và phím đã học, không có ba
 * lượt liền cùng một phím. `fresh` rỗng (bài từ không có từ nào) thì chỉ ôn phím đã học.
 */
function keyTurns(fresh: readonly string[], learned: readonly string[], count: number, rng: Rng): TypingTurn[] {
  const turns: TypingTurn[] = fresh.slice(0, count).map((text) => ({ text, firstMeet: true }));
  while (turns.length < count) {
    const pool = fresh.length > 0 && turns.length % 2 === 0 ? fresh : learned;
    const [a, b] = [turns.at(-1)?.text, turns.at(-2)?.text];
    turns.push({ text: pick(pool, learned, rng, a === b ? a : undefined) });
  }
  return turns;
}

/** Lượt của bài từ: `count` từ đầu của `words` (đã xếp từ đã gặp trước), thiếu thì lặp lại từ đầu danh sách. */
function wordTurns(words: readonly LearnItem[], count: number): TypingTurn[] {
  return Array.from({ length: count }, (_, i) => {
    const item = words[i % words.length]!;
    return { text: item.term, item };
  });
}

/**
 * Luật một bài Luyện gõ (phase-2 design §2.4), theo mẫu `RainGame`: không đụng DOM, nhận `rng` để test.
 * Gõ sai không trừ gì, không sang chữ khác (P2-Q8); `mistakes` đếm số chữ sai lần đầu, sao theo `starsByMistakes`.
 */
export class TypingGame {
  readonly turns: TypingTurn[];
  /** Lượt đang gõ; bằng `turns.length` là xong bài. */
  turnIndex = 0;
  /** Chữ đang chờ trong lượt (bài từ). */
  charIndex = 0;
  /** Số chữ có ít nhất một lần gõ sai (mỗi chữ tính một lần). */
  mistakes = 0;
  /** Đã dùng Đèn Pin trong bài: tối đa 2 sao (Yêu cầu 3.2). */
  usedHint = false;
  /** Phím Đèn Pin đang tô sáng; hết khi gõ đúng chữ đó. */
  hinted: string | null = null;
  /** Lúc bấm phím đầu tiên (ms theo `now`): đồng hồ của Chồi không tính lúc Tomo đọc lời hướng dẫn. */
  startedAt: number | null = null;
  /** Lúc gõ đúng chữ cuối. */
  endedAt: number | null = null;

  private wrongHere = false;

  constructor(
    readonly lesson: TypingLesson,
    words: readonly LearnItem[],
    config: TypingConfig,
    rng: Rng = Math.random,
    private readonly now: () => number = Date.now,
  ) {
    const learned = keysUpTo(lesson.id);
    if (lesson.kind === 'words' && words.length > 0) this.turns = wordTurns(words, config.wordTurns);
    // Bài từ chưa có từ nào trong vùng đã duyệt: ôn các phím đã học để bài vẫn chơi được
    else this.turns = keyTurns(lesson.newKeys, learned, config.keyTurns, rng);
  }

  get over(): boolean {
    return this.turnIndex >= this.turns.length;
  }

  /** Lượt đang gõ; xong bài thì `null`. */
  get turn(): TypingTurn | null {
    return this.turns[this.turnIndex] ?? null;
  }

  /** Chữ đang chờ (chữ tiếp theo của từ ở bài từ); xong bài thì `null`. */
  target(): string | null {
    return this.turn?.text[this.charIndex] ?? null;
  }

  /** Ngón phụ trách chữ đang chờ. */
  finger(): Finger | null {
    const key = this.target();
    return key === null ? null : FINGER_OF[key]!;
  }

  /** Tổng số chữ phải gõ của bài (mẫu số khi tính sao). */
  get total(): number {
    return this.turns.reduce((sum, t) => sum + t.text.length, 0);
  }

  /** Phần lượt đã xong, 0–1 (thanh tiến độ). */
  get progress(): number {
    return this.turnIndex / this.turns.length;
  }

  /** Thời gian gõ (ms) từ phím đầu tới chữ cuối; đang gõ thì tới lúc này; chưa bấm phím nào thì 0 (design §2.5). */
  elapsedMs(): number {
    if (this.startedAt === null) return 0;
    return (this.endedAt ?? this.now()) - this.startedAt;
  }

  /** Người chơi bấm một phím. Sai thì giữ nguyên chữ đang chờ. Xong bài thì `null`. */
  press(key: string): TypingPress | null {
    const target = this.target();
    if (target === null) return null;
    this.startedAt ??= this.now();
    if (key.toLowerCase() !== target) {
      if (!this.wrongHere) this.mistakes++;
      this.wrongHere = true;
      return 'wrong';
    }
    this.wrongHere = false;
    this.hinted = null;
    this.charIndex++;
    if (this.charIndex >= this.turn!.text.length) {
      this.turnIndex++;
      this.charIndex = 0;
      if (this.over) this.endedAt = this.now();
    }
    return 'ok';
  }

  /** Đèn Pin (người gọi đã trừ kho bằng `useHint`): tô sáng phím và ngón của chữ đang chờ. Xong bài thì `null`. */
  showHint(): { key: string; finger: Finger } | null {
    const key = this.target();
    if (key === null) return null;
    this.usedHint = true;
    this.hinted = key;
    return { key, finger: FINGER_OF[key]! };
  }

  /** Sao của bài: theo số chữ sai lần đầu trên tổng số chữ, dùng Đèn Pin thì tối đa 2. */
  stars(): number {
    return starsByMistakes(this.mistakes, this.total, this.usedHint);
  }
}
