import { starsByMistakes } from '../result';
import { shuffle, type Rng } from '../random';

export type LetterChoice = 'correct' | 'wrong' | 'ignored';

export interface LetterRound {
  /** Chữ hoa cần chọn ('B'). */
  answer: string;
  /** Các lựa chọn (chữ hoa), có `answer`, không trùng. */
  options: string[];
}

export interface LetterChoiceOptions {
  maxOptions: number;
  timesEach: number;
}

/**
 * Luật chung của Tìm Chữ và Chữ và Hình (alphabet design §7.2, §7.3): mỗi chữ của màn hỏi `timesEach` lượt, xáo thứ tự,
 * hai lượt liền nhau không cùng chữ; lựa chọn = chữ đúng + chữ nhiễu lấy từ chữ đã học. Đúng → lượt sau; sai → giữ lượt;
 * sai lần 2 ở một lượt → `revealed` (chữ đúng sáng lên, AB-Q5 (a): không Đèn Pin). Không đồng hồ.
 */
export class LetterChoiceGame {
  readonly rounds: LetterRound[];
  index = 0;
  /** Lựa chọn đã chọn sai ở lượt hiện tại. */
  readonly disabled = new Set<string>();
  solved = false;
  revealed = false;
  mistakes = 0;
  /** Chữ (hoa) đúng ngay lần đầu ở mọi lượt hỏi nó; chữ từng sai. */
  readonly firstTry: string[] = [];
  readonly wrong: string[] = [];
  private roundMistakes = 0;

  constructor(
    letters: readonly string[],
    learned: readonly string[],
    config: LetterChoiceOptions,
    rng: Rng = Math.random,
  ) {
    const pool = [...new Set([...letters, ...learned])];
    const count = Math.max(1, Math.min(config.maxOptions, pool.length));
    this.rounds = pickAnswers(letters, config.timesEach, rng).map((answer) => ({
      answer,
      options: shuffle(
        [
          answer,
          ...shuffle(
            pool.filter((l) => l !== answer),
            rng,
          ).slice(0, count - 1),
        ],
        rng,
      ),
    }));
  }

  get round(): LetterRound {
    return this.rounds[this.index]!;
  }

  get done(): boolean {
    return this.solved && this.index === this.rounds.length - 1;
  }

  choose(letter: string): LetterChoice {
    if (this.solved || this.disabled.has(letter) || !this.round.options.includes(letter)) return 'ignored';
    const answer = this.round.answer;
    if (letter === answer) {
      this.solved = true;
      if (this.roundMistakes === 0 && !this.wrong.includes(answer) && !this.firstTry.includes(answer))
        this.firstTry.push(answer);
      return 'correct';
    }
    this.disabled.add(letter);
    this.mistakes++;
    this.roundMistakes++;
    if (this.roundMistakes >= 2) this.revealed = true;
    if (!this.wrong.includes(answer)) this.wrong.push(answer);
    const earlier = this.firstTry.indexOf(answer);
    if (earlier >= 0) this.firstTry.splice(earlier, 1);
    return 'wrong';
  }

  /** Sang lượt sau; chỉ được khi lượt hiện tại đã đúng và chưa phải lượt cuối. */
  next(): boolean {
    if (!this.solved || this.done) return false;
    this.index++;
    this.solved = false;
    this.revealed = false;
    this.roundMistakes = 0;
    this.disabled.clear();
    return true;
  }

  stars(): number {
    return starsByMistakes(this.mistakes, this.rounds.length);
  }
}

/** Mỗi chữ `times` lượt, xáo theo từng đợt; hai lượt liền nhau không cùng chữ (khi màn có hơn một chữ). */
function pickAnswers(letters: readonly string[], times: number, rng: Rng): string[] {
  const out: string[] = [];
  for (let t = 0; t < times; t++) {
    const batch = shuffle(letters, rng);
    if (batch.length > 1 && batch[0] === out.at(-1)) batch.push(batch.shift()!);
    out.push(...batch);
  }
  return out;
}
