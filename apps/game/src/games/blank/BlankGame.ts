import type { Sentence } from '@study/content';
import { sample, shuffle, type Rng } from '../random';

/** Điền Chỗ Trống (G8): cấu hình theo nhóm tuổi (`ageConfig.ts`). */
export interface BlankConfig {
  /** Số câu một màn (màn ít câu hơn thì chơi hết các câu có). */
  rounds: number;
  /** Số lựa chọn tối đa, kể cả khối đúng. */
  options: number;
  /** Lấy khối nhiễu soạn sẵn của câu (`Sentence.distractors`) làm lựa chọn trước (nhóm Cây). */
  distractors: boolean;
}

/** Một lựa chọn: chữ của khối và cách đọc かな (tiếng Nhật, khối có kanji), `null` khi không có. */
export interface BlankOption {
  text: string;
  reading: string | null;
}

export interface BlankRound {
  sentence: Sentence;
  /** Chỉ số khối bị che trong câu. */
  blank: number;
  /** Các lựa chọn đã xáo; khối đúng là lựa chọn có `text` bằng `sentence.chunks[blank]`. */
  options: BlankOption[];
}

export type BlankChoice = 'correct' | 'wrong' | 'ignored';

/**
 * Chữ dùng để so trùng: hai khối cùng chữ (không phân biệt hoa thường: "The woman" / "the woman") hoặc cùng cách đọc
 * (本を / ほんを) coi là một.
 */
const keysOf = (o: BlankOption) => [o.text, o.reading ?? o.text].map((k) => k.toLocaleLowerCase());

/**
 * Luật trò Điền Chỗ Trống (phase-2 design §4.2): câu Xếp Câu có sẵn, che một khối; chọn khối đúng trong các lựa chọn. Nhiễu
 * là khối của câu khác trong màn (ưu tiên khối cùng vị trí), nhóm Cây lấy khối nhiễu soạn sẵn của câu trước. Nhiễu không
 * trùng nhau, không trùng khối đúng và không trùng khối nào đang hiện trong câu. Lựa chọn được nhận diện bằng chữ (`text`).
 */
export class BlankGame {
  readonly rounds: BlankRound[];
  index = 0;
  /** Lựa chọn đã bị loại (chọn sai hoặc Đèn Pin) ở câu hiện tại, theo `text`. */
  readonly disabled = new Set<string>();
  solved = false;
  mistakes = 0;
  /** Id câu làm đúng ngay lần đầu, không dùng Đèn Pin. */
  readonly firstTry: string[] = [];
  /** Id câu từng chọn sai. */
  readonly wrong: string[] = [];
  private missed = false;

  constructor(pool: readonly Sentence[], config: BlankConfig, rng: Rng = Math.random) {
    // Câu một khối thì che xong không còn gì để đoán; màn chỉ có câu như vậy thì vẫn chơi, không để màn trống.
    const fit = pool.filter((s) => s.chunks.length >= 2);
    const chosen = sample(fit.length > 0 ? fit : pool, config.rounds, rng);
    this.rounds = chosen.map((sentence) => {
      const blank = Math.floor(rng() * sentence.chunks.length);
      const answer = optionOf(sentence, blank);
      const distractors = pickDistractors(sentence, blank, pool, config, rng);
      return { sentence, blank, options: shuffle([answer, ...distractors], rng) };
    });
  }

  get round(): BlankRound | undefined {
    return this.rounds[this.index];
  }

  /** Chữ của khối đúng ở câu hiện tại. */
  get answer(): string | undefined {
    const r = this.round;
    return r?.sentence.chunks[r.blank];
  }

  /** Đã làm đúng câu cuối (màn không có câu nào thì xong luôn). */
  get done(): boolean {
    return this.rounds.length === 0 || (this.solved && this.index === this.rounds.length - 1);
  }

  /** Còn lựa chọn sai chưa bị loại để Đèn Pin loại bớt. */
  get canEliminate(): boolean {
    return !this.solved && this.wrongLeft().length > 0;
  }

  choose(text: string): BlankChoice {
    const r = this.round;
    if (!r || this.solved || this.disabled.has(text) || !r.options.some((o) => o.text === text)) return 'ignored';
    const id = r.sentence.id;
    if (text === this.answer) {
      this.solved = true;
      // Câu lặp lại (Chơi tự do gộp màn) chỉ tính "đúng ngay" một lần và khi chưa từng sai.
      if (!this.missed && !this.wrong.includes(id) && !this.firstTry.includes(id)) this.firstTry.push(id);
      return 'correct';
    }
    this.disabled.add(text);
    this.mistakes++;
    this.missed = true;
    if (!this.wrong.includes(id)) this.wrong.push(id);
    const earlier = this.firstTry.indexOf(id);
    if (earlier >= 0) this.firstTry.splice(earlier, 1);
    return 'wrong';
  }

  /** Sang câu sau; chỉ được khi câu hiện tại đã đúng và chưa phải câu cuối. */
  next(): boolean {
    if (!this.solved || this.done) return false;
    this.index++;
    this.solved = false;
    this.missed = false;
    this.disabled.clear();
    return true;
  }

  /**
   * Đèn Pin: loại một lựa chọn sai (không tính lỗi, nhưng câu này không còn "đúng ngay"). Trả chữ bị loại, `null` khi
   * không còn gì để loại.
   */
  eliminateWrong(rng: Rng = Math.random): string | null {
    const left = this.wrongLeft();
    if (this.solved || left.length === 0) return null;
    const text = left[Math.floor(rng() * left.length)]!.text;
    this.disabled.add(text);
    this.missed = true;
    return text;
  }

  private wrongLeft(): BlankOption[] {
    const r = this.round;
    return r ? r.options.filter((o) => o.text !== this.answer && !this.disabled.has(o.text)) : [];
  }
}

function optionOf(s: Sentence, chunk: number): BlankOption {
  return { text: s.chunks[chunk]!, reading: s.readings?.[chunk] ?? null };
}

/**
 * Chọn `config.options - 1` khối nhiễu theo thứ tự ưu tiên: khối nhiễu soạn sẵn (nhóm Cây), khối cùng vị trí của câu khác,
 * rồi mọi khối của câu khác. Mỗi nhóm được xáo riêng. Bỏ khối trùng chữ / cách đọc với khối đúng, với các khối đang hiện
 * của câu và với nhiễu đã chọn. Không đủ thì ít lựa chọn hơn.
 */
function pickDistractors(
  s: Sentence,
  blank: number,
  pool: readonly Sentence[],
  config: BlankConfig,
  rng: Rng,
): BlankOption[] {
  const others = pool.filter((o) => o.id !== s.id);
  const own: BlankOption[] = config.distractors ? (s.distractors ?? []).map((text) => ({ text, reading: null })) : [];
  const samePlace = others.flatMap((o) => (o.chunks.length > blank ? [optionOf(o, blank)] : []));
  const any = others.flatMap((o) => o.chunks.map((_, i) => optionOf(o, i)));
  const taken = new Set(s.chunks.flatMap((_, i) => keysOf(optionOf(s, i))));
  // Điền nhiễu vào chỗ trống mà thành đúng một câu khác của màn thì nhiễu đó cũng là đáp án đúng (ẩn tiếng Việt thì không
  // có nghĩa để phân biệt): bỏ.
  const sentences = new Set(others.map((o) => o.chunks.join('\u0000').toLocaleLowerCase()));
  const makesOther = (o: BlankOption) =>
    sentences.has(
      s.chunks
        .map((c, i) => (i === blank ? o.text : c))
        .join('\u0000')
        .toLocaleLowerCase(),
    );
  const out: BlankOption[] = [];
  for (const candidate of [...shuffle(own, rng), ...shuffle(samePlace, rng), ...shuffle(any, rng)]) {
    if (out.length >= config.options - 1) break;
    if (keysOf(candidate).some((k) => taken.has(k)) || makesOther(candidate)) continue;
    keysOf(candidate).forEach((k) => taken.add(k));
    out.push(candidate);
  }
  return out;
}
