import type { AssemblyBoard, LearnItem } from '@study/content';
import { sample, shuffle, type Rng } from '../random';

/** Phòng Lắp Máy (I4): cấu hình theo nhóm tuổi (`ageConfig.ts`). */
export interface AssembleConfig {
  /** Số linh kiện phải lắp; hình máy ít ô hơn thì lắp hết. Các ô còn lại lắp sẵn. */
  parts: number;
  /** Ô trống gợi ý bằng gì: `emoji` hình mờ của linh kiện, `meaning` nghĩa tiếng Việt. */
  clue: 'emoji' | 'meaning';
  /** Linh kiện trong khay có emoji; không thì chỉ có chữ (nhóm Cây). */
  partEmoji: boolean;
  /** Số linh kiện nhiễu (của máy khác, không lắp được vào máy này) thêm vào khay. */
  distractors: number;
}

/** Một ô trên hình máy: linh kiện đúng, tâm ô (% khung), ô lắp sẵn hay phải lắp. */
export interface AssembleSlot {
  item: LearnItem;
  x: number;
  y: number;
  preset: boolean;
}

export type AssembleResult = 'correct' | 'wrong' | 'ignored';

/**
 * Luật Phòng Lắp Máy (phase-2 design §4.2, I4): hình máy có các ô, mỗi ô là một linh kiện (thẻ IT). Chọn ngẫu nhiên
 * `parts` ô để trống, còn lại lắp sẵn; khay có linh kiện của ô trống (xáo) cộng linh kiện nhiễu. Kéo (hoặc chạm) linh kiện
 * vào ô: đúng thì ô được lắp, sai thì tính lỗi và linh kiện về khay. Xong khi mọi ô trống được lắp. Linh kiện nhận diện
 * bằng id thẻ (một hình máy không lặp thẻ, `validateAssembly`).
 */
export class AssembleGame {
  readonly slots: AssembleSlot[];
  /** Linh kiện trong khay lúc đầu, đã xáo (cả nhiễu). */
  readonly tray: LearnItem[];
  /** Id linh kiện đã lắp (không tính ô lắp sẵn). */
  readonly placed = new Set<string>();
  mistakes = 0;
  /** Id linh kiện lắp đúng ngay lần đầu, không nhờ Đèn Pin. */
  readonly firstTry: string[] = [];
  /** Id linh kiện từng đặt sai chỗ (cả linh kiện nhiễu). */
  readonly wrong: string[] = [];
  /** Id linh kiện được Đèn Pin lắp hộ. */
  readonly hinted: string[] = [];

  /**
   * `items`: thẻ để tra id của ô (thẻ không có thì bỏ ô đó). `pool`: thẻ có thể làm nhiễu; bỏ thẻ đã có trên máy và thẻ trùng
   * emoji / chữ với linh kiện của máy (gợi ý emoji không được khớp hai linh kiện).
   */
  constructor(
    board: AssemblyBoard,
    items: readonly LearnItem[],
    pool: readonly LearnItem[],
    config: AssembleConfig,
    rng: Rng = Math.random,
  ) {
    const found = board.slots.flatMap((s) => {
      const item = items.find((i) => i.id === s.itemId);
      return item ? [{ item, x: s.x, y: s.y }] : [];
    });
    const open = new Set(sample([...found.keys()], config.parts, rng));
    this.slots = found.map((s, i) => ({ ...s, preset: !open.has(i) }));
    const onBoard = found.map((s) => s.item);
    const clash = (c: LearnItem) =>
      onBoard.some((i) => i.id === c.id || i.emoji === c.emoji || i.term.toLowerCase() === c.term.toLowerCase());
    const unique = pool.filter((c, i) => pool.findIndex((o) => o.id === c.id) === i && !clash(c));
    const distractors = sample(unique, config.distractors, rng);
    this.tray = shuffle([...this.slots.filter((s) => !s.preset).map((s) => s.item), ...distractors], rng);
  }

  /** Số linh kiện phải lắp. */
  get total(): number {
    return this.slots.filter((s) => !s.preset).length;
  }

  /** Ô đã có linh kiện (lắp sẵn hoặc đã lắp). */
  filled(slot: number): boolean {
    const s = this.slots[slot];
    return !!s && (s.preset || this.placed.has(s.item.id));
  }

  /** Linh kiện còn trong khay. */
  inTray(itemId: string): boolean {
    return !this.placed.has(itemId) && this.tray.some((i) => i.id === itemId);
  }

  /** Đã lắp hết các ô trống (máy không có ô nào phải lắp thì xong luôn). */
  get done(): boolean {
    return this.slots.every((_, i) => this.filled(i));
  }

  place(itemId: string, slot: number): AssembleResult {
    const s = this.slots[slot];
    if (!s || this.filled(slot) || !this.inTray(itemId)) return 'ignored';
    if (s.item.id === itemId) {
      this.placed.add(itemId);
      if (!this.wrong.includes(itemId)) this.firstTry.push(itemId);
      return 'correct';
    }
    this.mistakes++;
    if (!this.wrong.includes(itemId)) this.wrong.push(itemId);
    return 'wrong';
  }

  /** Đèn Pin: lắp hộ một ô trống ngẫu nhiên (không tính lỗi, không vào `firstTry`). Trả số ô, `-1` khi đã xong. */
  hint(rng: Rng = Math.random): number {
    const empty = this.slots.flatMap((_, i) => (this.filled(i) ? [] : [i]));
    if (empty.length === 0) return -1;
    const slot = empty[Math.floor(rng() * empty.length)]!;
    const id = this.slots[slot]!.item.id;
    this.placed.add(id);
    this.hinted.push(id);
    return slot;
  }
}
