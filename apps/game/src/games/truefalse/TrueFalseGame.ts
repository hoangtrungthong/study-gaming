import type { LearnItem } from '@study/content';
import { shuffle, type Rng } from '../random';

export type TrueFalseAnswer = 'correct' | 'wrong' | 'ignored';

/** Một câu "từ = nghĩa": `claim` là chính `item` (câu đúng) hoặc một từ khác nghĩa, khác hình (câu sai). */
export interface TrueFalseRound {
  item: LearnItem;
  claim: LearnItem;
  truth: boolean;
}

/** Kết quả từng từ: sai lần nào là `wrong`; không sai, có lượt đúng không cần Đèn Pin là `first`; còn lại `hinted`. */
type ItemMark = 'first' | 'hinted' | 'wrong';

/**
 * Luật trò Đúng / Sai Siêu Tốc (G7, phase-2 design §4.2): mỗi câu ghép một từ của màn với một nghĩa, người chơi nói câu đúng
 * hay sai.
 *
 * - Không lặp: lượt đầu mỗi từ một câu; màn ít từ hơn số câu thì lượt hai hỏi lại từ (không liền nhau) bằng câu ngược lại
 *   (đã đúng thì lần này sai và ngược lại), nên không câu nào hỏi hai lần. Từ không ghép sai được thì chỉ hỏi một lần.
 * - Tỉ lệ: số câu đúng bằng nửa số câu (lẻ thì hơn / kém một câu, ngẫu nhiên), trừ khi không đủ từ để ghép câu sai.
 * - Chọn sai thì nút đó bị loại, chọn lại (không phạt nặng); Đèn Pin hiện nghĩa thật của từ.
 */
export class TrueFalseGame {
  readonly rounds: TrueFalseRound[];
  index = 0;
  solved = false;
  mistakes = 0;
  /** Câu trả lời đã chọn sai ở câu hiện tại (`true` = đã bấm Đúng), để không chọn lại. */
  ruledOut: boolean | null = null;
  /** Đèn Pin đã hiện nghĩa thật ở câu hiện tại. */
  revealed = false;
  private missed = false;
  private readonly marks = new Map<string, ItemMark>();

  /** `distractorPool`: nơi lấy nghĩa sai khi `pool` không có từ nào ghép sai được (mặc định là chính `pool`). */
  constructor(
    pool: readonly LearnItem[],
    rounds: number,
    rng: Rng = Math.random,
    distractorPool: readonly LearnItem[] = pool,
  ) {
    const items = [...new Map(pool.map((i) => [i.id, i])).values()];
    const claims = new Map(items.map((i) => [i.id, falseClaims(i, items, distractorPool)]));
    const falsable = items.filter((i) => claims.get(i.id)!.length > 0);
    // Một từ thì không hỏi lại được mà không liền nhau.
    const count = Math.min(rounds, items.length + (items.length > 1 ? falsable.length : 0));
    const first = shuffle(items, rng).slice(0, count);
    const again = shuffle(falsable, rng);
    // Từ đầu lượt hai trùng từ cuối lượt một: đẩy xuống cuối; chỉ còn mỗi từ đó thì bỏ (không hỏi liền nhau).
    if (again[0]?.id === first.at(-1)?.id) {
      if (again.length > 1) again.push(again.shift()!);
      else again.shift();
    }
    const second = again.slice(0, count - first.length);
    const truth = assignTruth(first, second, claims, rng);
    this.rounds = [...first, ...second].map((item, i) => {
      const options = claims.get(item.id)!;
      const claim = truth[i] ? item : options[Math.floor(rng() * options.length)]!;
      return { item, claim, truth: truth[i]! };
    });
  }

  get round(): TrueFalseRound {
    return this.rounds[this.index]!;
  }

  get done(): boolean {
    return this.solved && this.index === this.rounds.length - 1;
  }

  /** Id từ trả lời đúng ngay, không cần Đèn Pin. */
  get firstTry(): string[] {
    return this.idsOf('first');
  }

  /** Id từ từng trả lời sai (thẻ ôn tập). */
  get wrong(): string[] {
    return this.idsOf('wrong');
  }

  /** Id từ chỉ trả lời đúng nhờ Đèn Pin. */
  get hinted(): string[] {
    return this.idsOf('hinted');
  }

  /** `said`: người chơi nói câu này đúng (`true`, vuốt phải / nút ✓) hay sai. */
  answer(said: boolean): TrueFalseAnswer {
    if (this.solved || this.ruledOut === said) return 'ignored';
    const id = this.round.item.id;
    if (said === this.round.truth) {
      this.solved = true;
      if (!this.missed) this.mark(id, this.revealed ? 'hinted' : 'first');
      return 'correct';
    }
    this.ruledOut = said;
    this.mistakes++;
    this.missed = true;
    this.mark(id, 'wrong');
    return 'wrong';
  }

  /** Sang câu sau; chỉ được khi câu hiện tại đã đúng và chưa phải câu cuối. */
  next(): boolean {
    if (!this.solved || this.done) return false;
    this.index++;
    this.solved = false;
    this.missed = false;
    this.revealed = false;
    this.ruledOut = null;
    return true;
  }

  /** Đèn Pin: hiện nghĩa thật của từ. `false` khi đã hiện hoặc câu đã xong. */
  reveal(): boolean {
    if (this.solved || this.revealed) return false;
    this.revealed = true;
    return true;
  }

  private mark(id: string, mark: ItemMark): void {
    const had = this.marks.get(id);
    // Sai thắng mọi thứ; đúng ngay thắng "nhờ Đèn Pin".
    if (had === 'wrong' || (had === 'first' && mark !== 'wrong')) return;
    // Xoá rồi đặt lại để danh sách theo thứ tự lần đổi cuối.
    this.marks.delete(id);
    this.marks.set(id, mark);
  }

  private idsOf(mark: ItemMark): string[] {
    return [...this.marks].filter(([, m]) => m === mark).map(([id]) => id);
  }
}

/**
 * Nghĩa ghép sai được với `item`: nghĩa không gần nhau (`overlaps`), khác hình (Mầm nhìn hình), khác chữ. Ưu tiên từ cùng màn; không có thì lấy từ
 * `fallback` (cả đảo).
 */
function falseClaims(item: LearnItem, pool: readonly LearnItem[], fallback: readonly LearnItem[]): LearnItem[] {
  const mine = meaningParts(item.meaningVi);
  const ok = (c: LearnItem) =>
    c.id !== item.id && c.emoji !== item.emoji && c.term !== item.term && !overlaps(mine, meaningParts(c.meaningVi));
  const near = pool.filter(ok);
  return near.length > 0 ? near : fallback.filter(ok);
}

/**
 * Các ý của một nghĩa: bỏ phần trong ngoặc, tách theo dấu phẩy / chấm phẩy / gạch chéo / "hoặc". Vd. "mẹ, cách gọi của người
 * Mỹ" → ["mẹ", "cách gọi của người mỹ"].
 */
export function meaningParts(meaningVi: string): string[] {
  return meaningVi
    .toLocaleLowerCase('vi')
    .replace(/\([^)]*\)/g, ' ')
    .split(/[,;/]| hoặc /)
    .map((p) => p.trim().replace(/\s+/g, ' '))
    .filter((p) => p !== '');
}

/**
 * Hai nghĩa gần nhau (từ đồng nghĩa trong bộ từ, vd. `mother` "mẹ" và `mom` "mẹ, cách gọi của người Mỹ"): có ý trùng nhau
 * hoặc ý này là đầu của ý kia ("mẹ" / "mẹ ruột"). Ghép như vậy thì câu "sai" thật ra đúng, nên không dùng làm câu sai.
 */
function overlaps(a: readonly string[], b: readonly string[]): boolean {
  const near = (p: string, q: string) => p === q || q.startsWith(`${p} `) || p.startsWith(`${q} `);
  return a.some((p) => b.some((q) => near(p, q)));
}

/**
 * Câu nào đúng: từ hỏi hai lần có một câu đúng, một câu sai; từ hỏi một lần chia sao cho tổng số câu đúng là nửa số câu. Từ
 * không ghép sai được luôn là câu đúng.
 */
function assignTruth(
  first: readonly LearnItem[],
  second: readonly LearnItem[],
  claims: ReadonlyMap<string, readonly LearnItem[]>,
  rng: Rng,
): boolean[] {
  const total = first.length + second.length;
  const target = Math.floor(total / 2) + (total % 2 === 1 && rng() < 0.5 ? 1 : 0);
  const twice = new Set(second.map((i) => i.id));
  const singles = first.filter((i) => !twice.has(i.id));
  const forced = singles.filter((i) => claims.get(i.id)!.length === 0);
  const free = shuffle(
    singles.filter((i) => claims.get(i.id)!.length > 0),
    rng,
  );
  const wantTrue = Math.max(0, Math.min(free.length, target - twice.size - forced.length));
  const trueSingles = new Set([...forced, ...free.slice(0, wantTrue)].map((i) => i.id));
  const firstTrue = new Map(second.map((i) => [i.id, rng() < 0.5]));
  return [
    ...first.map((i) => (twice.has(i.id) ? firstTrue.get(i.id)! : trueSingles.has(i.id))),
    ...second.map((i) => !firstTrue.get(i.id)!),
  ];
}
