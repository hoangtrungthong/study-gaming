import { LIBRARY_MIN_TOPICS, libraryItems, type LearnItem, type Topic } from '@study/content';
import { shuffle, type Rng } from '../random';

/** Cấu hình Thư Viện Bay theo nhóm tuổi (`LIBRARY_CONFIG`). */
export interface LibraryConfig {
  rounds: number;
  /** Số sách bay trong một lượt (gồm sách đúng nhóm và sách nhiễu). */
  books: number;
  /** Số sách đúng nhóm mỗi lượt; nhóm ít từ hơn thì ít hơn. */
  targets: number;
  /** Cả màn tìm một nhóm (Mầm) thay vì mỗi lượt một nhóm. */
  oneTopic: boolean;
  /** Số giây một cuốn sách bay hết chiều ngang thư viện. */
  crossSeconds: number;
  /** Bìa sách: `picture` chỉ hình, `both` hình + từ, `text` chỉ từ (như Nghe Chọn). */
  mode: 'picture' | 'both' | 'text';
}

export interface LibraryBook {
  item: LearnItem;
  /** Sách thuộc nhóm cần tìm của lượt. */
  target: boolean;
}

export interface LibraryRound {
  topic: Topic;
  books: LibraryBook[];
}

export type LibraryTap = 'correct' | 'wrong' | 'ignored';

/** Kết quả từng từ: chạm nhầm lần nào là `wrong`; tìm ra không cần Đèn Pin là `first`; còn lại `hinted`. */
type ItemMark = 'first' | 'hinted' | 'wrong';

/**
 * Luật trò Thư Viện Bay (E1, phase-2 design §4.2): sách bay ngang, mỗi cuốn mang một từ; người chơi chạm mọi cuốn thuộc nhóm
 * chủ đề Tomo đọc (`LearnItem.topic`).
 *
 * - Chỉ dùng từ có nhóm (`libraryItems`); dưới `LIBRARY_MIN_TOPICS` nhóm thì không có lượt nào (màn tự về lại).
 * - Mầm (`oneTopic`): cả màn một nhóm, là nhóm nhiều từ nhất. Nhóm khác: mỗi lượt một nhóm, không lặp liền nhau, nhóm ít được
 *   hỏi nhất được chọn trước.
 * - Sách đúng nhóm lấy lần lượt hết từ của nhóm rồi mới lặp lại; trong một lượt không có hai sách cùng từ. Sách nhiễu là từ của
 *   nhóm khác.
 * - Chạm nhầm thì sách đó bị loại (không chạm lại được), không phạt gì thêm; sách không bao giờ bay mất. Đèn Pin tô sáng một
 *   cuốn đúng còn lại.
 */
export class LibraryGame {
  readonly rounds: LibraryRound[];
  index = 0;
  mistakes = 0;
  /** Id từ của sách đúng đã tìm ra ở lượt hiện tại. */
  readonly found = new Set<string>();
  /** Id từ của sách đã chạm nhầm ở lượt hiện tại. */
  readonly out = new Set<string>();
  /** Sách Đèn Pin đang tô sáng ở lượt hiện tại. */
  lit: string | null = null;
  private readonly marks = new Map<string, ItemMark>();

  constructor(pool: readonly LearnItem[], config: LibraryConfig, rng: Rng = Math.random) {
    const items = libraryItems([...new Map(pool.map((i) => [i.id, i])).values()]);
    const byTopic = new Map<Topic, LearnItem[]>();
    for (const item of items) byTopic.set(item.topic!, [...(byTopic.get(item.topic!) ?? []), item]);
    if (byTopic.size < LIBRARY_MIN_TOPICS) {
      this.rounds = [];
      return;
    }
    const queues = new Map<Topic, LearnItem[]>();
    this.rounds = pickTopics(byTopic, config, rng).map((topic) => {
      const own = byTopic.get(topic)!;
      const targets = takeTargets(queues, topic, own, Math.min(config.targets, own.length, config.books - 1), rng);
      const others = shuffle(
        items.filter((i) => i.topic !== topic),
        rng,
      ).slice(0, config.books - targets.length);
      const books = [
        ...targets.map((item) => ({ item, target: true })),
        ...others.map((item) => ({ item, target: false })),
      ];
      return { topic, books: shuffle(books, rng) };
    });
  }

  get round(): LibraryRound {
    return this.rounds[this.index]!;
  }

  /** Sách đúng còn chưa tìm ra ở lượt hiện tại. */
  get left(): LibraryBook[] {
    return this.round.books.filter((b) => b.target && !this.found.has(b.item.id));
  }

  get solved(): boolean {
    return this.left.length === 0;
  }

  get done(): boolean {
    return this.solved && this.index === this.rounds.length - 1;
  }

  /** Tổng số sách đúng của cả màn (để tính sao). */
  get totalTargets(): number {
    return this.rounds.reduce((n, r) => n + r.books.filter((b) => b.target).length, 0);
  }

  /** Id từ tìm ra ngay, không cần Đèn Pin. */
  get firstTry(): string[] {
    return this.idsOf('first');
  }

  /** Id từ từng chạm nhầm (thẻ ôn tập). */
  get wrong(): string[] {
    return this.idsOf('wrong');
  }

  /** Id từ chỉ tìm ra nhờ Đèn Pin. */
  get hinted(): string[] {
    return this.idsOf('hinted');
  }

  tap(id: string): LibraryTap {
    const book = this.round.books.find((b) => b.item.id === id);
    if (!book || this.solved || this.found.has(id) || this.out.has(id)) return 'ignored';
    if (book.target) {
      this.found.add(id);
      this.mark(id, this.lit === id ? 'hinted' : 'first');
      if (this.lit === id) this.lit = null;
      return 'correct';
    }
    this.out.add(id);
    this.mistakes++;
    this.mark(id, 'wrong');
    return 'wrong';
  }

  /** Đèn Pin: tô sáng một sách đúng còn lại. `null` khi lượt đã xong hoặc đang có sách được tô. */
  hint(): string | null {
    if (this.solved || this.lit !== null) return null;
    this.lit = this.left[0]!.item.id;
    return this.lit;
  }

  /** Sang lượt sau; chỉ được khi lượt hiện tại đã xong và chưa phải lượt cuối. */
  next(): boolean {
    if (!this.solved || this.done) return false;
    this.index++;
    this.found.clear();
    this.out.clear();
    this.lit = null;
    return true;
  }

  private mark(id: string, mark: ItemMark): void {
    const had = this.marks.get(id);
    // Sai thắng mọi thứ; tìm ra ngay thắng "nhờ Đèn Pin".
    if (had === 'wrong' || (had === 'first' && mark !== 'wrong')) return;
    this.marks.delete(id);
    this.marks.set(id, mark);
  }

  private idsOf(mark: ItemMark): string[] {
    return [...this.marks].filter(([, m]) => m === mark).map(([id]) => id);
  }
}

/** Nhóm cần tìm của từng lượt. */
function pickTopics(byTopic: ReadonlyMap<Topic, LearnItem[]>, config: LibraryConfig, rng: Rng): Topic[] {
  const topics = shuffle([...byTopic.keys()], rng);
  if (config.oneTopic) {
    // Nhóm nhiều từ nhất (bằng nhau thì theo thứ tự đã xáo): đủ sách đúng cho mọi lượt mà ít lặp từ.
    const best = topics.reduce((a, b) => (byTopic.get(b)!.length > byTopic.get(a)!.length ? b : a));
    return Array.from({ length: config.rounds }, () => best);
  }
  const used = new Map<Topic, number>(topics.map((t) => [t, 0]));
  const out: Topic[] = [];
  for (let r = 0; r < config.rounds; r++) {
    const free = topics.filter((t) => t !== out.at(-1));
    const least = Math.min(...free.map((t) => used.get(t)!));
    const pick = free.filter((t) => used.get(t) === least)[0]!;
    used.set(pick, least + 1);
    out.push(pick);
  }
  return out;
}

/** Lấy `count` từ khác nhau của nhóm theo hàng chờ: hết hàng thì xáo lại cả nhóm (bỏ từ đã lấy trong lượt này). */
function takeTargets(
  queues: Map<Topic, LearnItem[]>,
  topic: Topic,
  own: readonly LearnItem[],
  count: number,
  rng: Rng,
): LearnItem[] {
  const picked: LearnItem[] = [];
  while (picked.length < count) {
    let queue = queues.get(topic) ?? [];
    if (queue.length === 0) queue = shuffle(own, rng).filter((i) => !picked.includes(i));
    picked.push(queue.shift()!);
    queues.set(topic, queue);
  }
  return picked;
}
