import type { BugSnippet } from '@study/content';
import { sample, shuffle, type Rng } from '../random';

export type BugChoice = 'correct' | 'wrong' | 'ignored';

/** Săn Bọ theo nhóm tuổi (`BUG_CONFIG`). */
export interface BugConfig {
  /** Số đoạn code mỗi lượt chơi; màn ít đoạn hơn thì chơi hết các đoạn của màn. */
  rounds: number;
}

/**
 * Luật trò Săn Bọ (phase-2 I3): mỗi đề là một đoạn code, chạm vào dòng có lỗi. Dòng đánh số từ 1 như `BugSnippet.bugLine`;
 * dòng trống không chạm được. Chạm sai thì dòng đó bị loại và tính một lỗi, chạm lại tới khi đúng (không khoá màn).
 */
export class BugGame {
  readonly rounds: BugSnippet[];
  index = 0;
  /** Dòng đã bị loại (chạm sai hoặc Đèn Pin) ở đề hiện tại. */
  readonly disabled = new Set<number>();
  solved = false;
  mistakes = 0;
  readonly firstTry: string[] = [];
  readonly wrong: string[] = [];

  constructor(
    snippets: readonly BugSnippet[],
    config: BugConfig,
    private readonly rng: Rng = Math.random,
  ) {
    this.rounds = sample(snippets, config.rounds, rng);
  }

  get snippet(): BugSnippet {
    return this.rounds[this.index]!;
  }

  get done(): boolean {
    return this.solved && this.index === this.rounds.length - 1;
  }

  /** Dòng `n` (từ 1) của đề hiện tại có code để chạm. */
  isLine(n: number): boolean {
    return !!this.snippet.lines[n - 1]?.trim();
  }

  /** Còn ít nhất 2 dòng không lỗi chưa bị loại: Đèn Pin không loại dòng sai cuối cùng (lộ đáp án). */
  get canEliminate(): boolean {
    return !this.solved && this.wrongLeft().length > 1;
  }

  choose(n: number): BugChoice {
    if (this.solved || this.disabled.has(n) || !this.isLine(n)) return 'ignored';
    const id = this.snippet.id;
    if (n === this.snippet.bugLine) {
      this.solved = true;
      // Mỗi đoạn chỉ có ở một đề (không lặp), nên "đúng ngay" là chưa sai lần nào ở đề này
      if (!this.wrong.includes(id)) this.firstTry.push(id);
      return 'correct';
    }
    this.disabled.add(n);
    this.mistakes++;
    if (!this.wrong.includes(id)) this.wrong.push(id);
    return 'wrong';
  }

  /** Sang đề sau; chỉ được khi đề hiện tại đã đúng và chưa phải đề cuối. */
  next(): boolean {
    if (!this.solved || this.done) return false;
    this.index++;
    this.solved = false;
    this.disabled.clear();
    return true;
  }

  /**
   * Đèn Pin của Săn Bọ: loại một nửa (làm tròn xuống) số dòng không lỗi còn lại, không tính lỗi, luôn chừa ít nhất một dòng
   * sai để không lộ đáp án. Trả các dòng bị loại, rỗng khi không loại được.
   */
  eliminateWrong(): number[] {
    if (this.solved) return [];
    const left = this.wrongLeft();
    const out = shuffle(left, this.rng).slice(0, Math.floor(left.length / 2));
    for (const n of out) this.disabled.add(n);
    return out;
  }

  private wrongLeft(): number[] {
    return this.snippet.lines
      .map((_, i) => i + 1)
      .filter((n) => this.isLine(n) && n !== this.snippet.bugLine && !this.disabled.has(n));
  }
}
