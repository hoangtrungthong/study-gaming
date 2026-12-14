import type { Dialogue, DialogueChoice } from '@study/content';
import { shuffle, type Rng } from '../random';

export type DialogChoose = 'correct' | 'wrong' | 'ignored';

export interface DialogConfig {
  /** Số lời thoại tối đa mỗi lượt; màn ít lời thoại hơn thì chơi hết, không lặp. */
  rounds: number;
  /** Số câu đáp hiện ra (câu đúng + câu sai lấy ngẫu nhiên); lời thoại ít câu đáp hơn thì hiện hết. */
  choices: number;
  /** `picture` chỉ hình (Mầm chọn bằng hình), `both` hình + chữ, `text` chỉ chữ. */
  mode: 'picture' | 'both' | 'text';
}

export interface DialogRound {
  dialogue: Dialogue;
  /** Câu đáp đã xáo; vị trí trong mảng là mã của câu đáp ở lượt này. */
  choices: DialogueChoice[];
  /** Vị trí câu đáp đúng trong `choices`. */
  answer: number;
}

/** Luật trò Ai Nói Gì (G6, phase-2 design §4.2): nhân vật nói một câu, chọn câu đáp hợp; sai thì nghe lại và chọn tiếp. */
export class DialogGame {
  readonly rounds: DialogRound[];
  index = 0;
  /** Câu đáp đã bị loại (chọn sai hoặc Đèn Pin) ở lượt hiện tại. */
  readonly disabled = new Set<number>();
  solved = false;
  mistakes = 0;
  /** Id lời thoại trả lời đúng ngay lần đầu / từng trả lời sai. */
  readonly firstTry: string[] = [];
  readonly wrong: string[] = [];
  private missed = false;

  constructor(
    dialogues: readonly Dialogue[],
    config: Pick<DialogConfig, 'rounds' | 'choices'>,
    private readonly rng: Rng = Math.random,
  ) {
    this.rounds = shuffle(dialogues, rng)
      .slice(0, config.rounds)
      .map((dialogue) => {
        const right = dialogue.choices.find((c) => c.correct)!;
        const others = shuffle(
          dialogue.choices.filter((c) => c !== right),
          rng,
        ).slice(0, Math.max(1, config.choices - 1));
        const choices = shuffle([right, ...others], rng);
        return { dialogue, choices, answer: choices.indexOf(right) };
      });
  }

  get round(): DialogRound {
    return this.rounds[this.index]!;
  }

  get done(): boolean {
    return this.solved && this.index === this.rounds.length - 1;
  }

  /** Còn câu đáp sai chưa bị loại để Đèn Pin loại bớt. */
  get canEliminate(): boolean {
    return !this.solved && this.wrongLeft().length > 0;
  }

  choose(i: number): DialogChoose {
    if (this.solved || this.disabled.has(i) || i < 0 || i >= this.round.choices.length) return 'ignored';
    const id = this.round.dialogue.id;
    if (i === this.round.answer) {
      this.solved = true;
      if (!this.missed) this.firstTry.push(id);
      return 'correct';
    }
    this.disabled.add(i);
    this.mistakes++;
    if (!this.missed) this.wrong.push(id);
    this.missed = true;
    return 'wrong';
  }

  /** Sang lời thoại sau; chỉ được khi lượt hiện tại đã đúng và chưa phải lượt cuối. */
  next(): boolean {
    if (!this.solved || this.done) return false;
    this.index++;
    this.solved = false;
    this.missed = false;
    this.disabled.clear();
    return true;
  }

  /** Đèn Pin: loại 1 câu đáp sai (không tính lỗi). Trả vị trí bị loại, `null` khi không còn gì để loại. */
  eliminateWrong(): number | null {
    if (this.solved) return null;
    const left = this.wrongLeft();
    if (left.length === 0) return null;
    const i = left[Math.floor(this.rng() * left.length)]!;
    this.disabled.add(i);
    return i;
  }

  private wrongLeft(): number[] {
    return this.round.choices.map((_, i) => i).filter((i) => i !== this.round.answer && !this.disabled.has(i));
  }
}
