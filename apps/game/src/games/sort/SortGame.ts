import { SORT_MIN_TOPICS, type LearnItem, type Topic } from '@study/content';
import { shuffle, type Rng } from '../random';

/** Dọn Kho Của Byte (I5): cấu hình theo nhóm tuổi (`ageConfig.ts`). */
export interface SortConfig {
  /** Số giỏ (nhóm chủ đề); màn có ít nhóm hơn thì ít giỏ hơn, tối thiểu `SORT_MIN_TOPICS`. */
  bins: number;
  /** Số thẻ một màn (màn ít từ hơn thì chơi hết các từ có nhóm). */
  cards: number;
  /** Thẻ có hình và nghĩa tiếng Việt; tắt thì chỉ còn từ (nhóm Cây). */
  picture: boolean;
}

export type SortDrop = 'correct' | 'wrong' | 'ignored';

/**
 * Luật trò Dọn Kho Của Byte (phase-2 design §4.2, I5): chọn ngẫu nhiên vài nhóm chủ đề (`LearnItem.topic`) của màn làm giỏ,
 * lấy thẻ lần lượt từ từng nhóm cho đều, xáo. Mỗi thẻ thả vào giỏ đúng nhóm thì nằm lại trong giỏ; thả sai thì thẻ ở lại
 * khay, tính một lỗi. Từ không có `topic` không thành thẻ. Màn không đủ `SORT_MIN_TOPICS` nhóm thì không có thẻ nào.
 */
export class SortGame {
  readonly bins: Topic[];
  readonly cards: LearnItem[];
  /** Id thẻ đã vào đúng giỏ, theo thứ tự thả. */
  readonly placed: string[] = [];
  mistakes = 0;
  /** Id thẻ vào đúng giỏ ngay lần đầu, không nhờ Đèn Pin. */
  readonly firstTry: string[] = [];
  /** Id thẻ từng thả sai giỏ. */
  readonly wrong: string[] = [];
  /** Id thẻ được Đèn Pin chỉ giỏ mà chưa từng sai (không vào `firstTry`, cũng không phải sai). */
  readonly hinted: string[] = [];

  constructor(pool: readonly LearnItem[], config: SortConfig, rng: Rng = Math.random) {
    const groups = new Map<Topic, LearnItem[]>();
    const seen = new Set<string>();
    for (const item of pool) {
      if (!item.topic || seen.has(item.id)) continue;
      seen.add(item.id);
      groups.set(item.topic, [...(groups.get(item.topic) ?? []), item]);
    }
    const topics = shuffle([...groups.keys()], rng).slice(0, config.bins);
    if (topics.length < SORT_MIN_TOPICS) {
      this.bins = [];
      this.cards = [];
      return;
    }
    // Lấy lần lượt một thẻ của từng giỏ để giỏ nào cũng có thẻ và số thẻ các giỏ gần bằng nhau.
    const queues = topics.map((t) => shuffle(groups.get(t)!, rng));
    const cards: LearnItem[] = [];
    while (cards.length < config.cards && queues.some((q) => q.length > 0)) {
      for (const q of queues) if (q.length > 0 && cards.length < config.cards) cards.push(q.shift()!);
    }
    this.bins = topics;
    this.cards = shuffle(cards, rng);
  }

  /** Thẻ còn trên khay, theo thứ tự đã xáo. */
  get left(): LearnItem[] {
    return this.cards.filter((c) => !this.placed.includes(c.id));
  }

  /** Mọi thẻ đã vào giỏ (màn không có thẻ nào thì xong luôn). */
  get done(): boolean {
    return this.placed.length === this.cards.length;
  }

  drop(id: string, bin: string): SortDrop {
    const card = this.card(id);
    if (!card || this.placed.includes(id) || !this.bins.includes(bin as Topic)) return 'ignored';
    if (card.topic === bin) {
      this.placed.push(id);
      if (!this.wrong.includes(id) && !this.hinted.includes(id)) this.firstTry.push(id);
      return 'correct';
    }
    this.mistakes++;
    if (!this.wrong.includes(id)) this.wrong.push(id);
    const hinted = this.hinted.indexOf(id);
    if (hinted >= 0) this.hinted.splice(hinted, 1);
    return 'wrong';
  }

  /** Đèn Pin: chỉ giỏ đúng của thẻ còn trên khay (không tính lỗi). Trả giỏ, `null` khi thẻ không còn trên khay. */
  hint(id: string): Topic | null {
    const card = this.card(id);
    if (!card || this.placed.includes(id)) return null;
    if (!this.wrong.includes(id) && !this.hinted.includes(id)) this.hinted.push(id);
    return card.topic!;
  }

  private card(id: string): LearnItem | undefined {
    return this.cards.find((c) => c.id === id);
  }
}
