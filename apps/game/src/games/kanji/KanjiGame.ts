import type { KanjiPart } from '@study/content';
import { sample, shuffle, type Rng } from '../random';

/** Ghép Bộ Kanji (J3): cấu hình theo nhóm tuổi (`ageConfig.ts`). */
export interface KanjiConfig {
  /** Số chữ một màn (màn ít chữ hơn thì chơi hết các chữ có). */
  rounds: number;
  /** Số ô bộ phận nhiễu thêm vào các ô đúng. */
  extra: number;
  /** Hiện chữ cần ghép (mờ) từ đầu; tắt thì chỉ có âm Hán Việt, nghĩa và emoji, ghép xong mới hiện chữ. */
  showKanji: boolean;
}

/** Một ô bộ phận; `id` phân biệt hai ô cùng chữ (木 + 木). */
export interface KanjiTile {
  id: number;
  part: string;
}

export interface KanjiRound {
  entry: KanjiPart;
  /** Các ô đã xáo: mỗi bộ phận của chữ một ô, cộng ô nhiễu. */
  tiles: KanjiTile[];
}

/** `part`: đặt đúng một bộ phận, chưa đủ; `solved`: đủ bộ phận, chữ ghép xong. */
export type KanjiPick = 'part' | 'solved' | 'wrong' | 'ignored';

/**
 * Luật trò Ghép Bộ Kanji (phase-2 design §4.2, P2-Q16): mỗi lượt một chữ kanji của màn, chạm các ô bộ phận để ghép (thứ tự
 * nào cũng được); ô nhiễu là bộ phận của chữ khác trong màn trước, rồi bộ phận khác của bảng ghép, không trùng bộ phận của chữ
 * đang ghép. Chạm ô nhiễu là sai: ô bị loại, tính một lỗi.
 */
export class KanjiGame {
  readonly rounds: KanjiRound[];
  index = 0;
  /** Id các ô đã đặt đúng ở lượt hiện tại, theo thứ tự chạm. */
  readonly placed: number[] = [];
  /** Id các ô đã bị loại (chạm sai hoặc Đèn Pin) ở lượt hiện tại. */
  readonly disabled = new Set<number>();
  solved = false;
  mistakes = 0;
  /** Chữ ghép đúng ngay, không sai, không dùng Đèn Pin. */
  readonly firstTry: string[] = [];
  /** Chữ từng chạm sai. */
  readonly wrong: string[] = [];
  private missed = false;

  /**
   * `pool`: các chữ của màn. `allParts`: mọi bộ phận của bảng ghép, lấy làm ô nhiễu khi các chữ của màn không đủ bộ phận khác.
   */
  constructor(
    pool: readonly KanjiPart[],
    config: KanjiConfig,
    allParts: readonly string[] = [],
    rng: Rng = Math.random,
  ) {
    const levelParts = [...new Set(pool.flatMap((e) => e.parts))];
    this.rounds = sample(pool, config.rounds, rng).map((entry) => {
      const own = new Set(entry.parts);
      const candidates = [...new Set([...shuffle(levelParts, rng), ...shuffle(allParts, rng)])].filter(
        (p) => !own.has(p),
      );
      const parts = shuffle([...entry.parts, ...candidates.slice(0, config.extra)], rng);
      return { entry, tiles: parts.map((part, id) => ({ id, part })) };
    });
  }

  get round(): KanjiRound | undefined {
    return this.rounds[this.index];
  }

  /** Đã ghép xong chữ cuối (màn không có chữ nào thì xong luôn). */
  get done(): boolean {
    return this.rounds.length === 0 || (this.solved && this.index === this.rounds.length - 1);
  }

  /**
   * Ô đã đặt vào từng chỗ của phép ghép (theo thứ tự `entry.parts`), `null` khi chỗ còn trống. Ô cùng chữ vào chỗ trống đầu
   * tiên của chữ đó.
   */
  get slots(): (number | null)[] {
    const r = this.round;
    if (!r) return [];
    const out: (number | null)[] = r.entry.parts.map(() => null);
    for (const id of this.placed) {
      const part = r.tiles[id]!.part;
      const at = r.entry.parts.findIndex((p, i) => p === part && out[i] === null);
      out[at] = id;
    }
    return out;
  }

  /** Còn ô nhiễu chưa bị loại để Đèn Pin loại bớt. */
  get canEliminate(): boolean {
    return !this.solved && this.wrongLeft().length > 0;
  }

  pick(id: number): KanjiPick {
    const r = this.round;
    const tile = r?.tiles[id];
    if (!r || !tile || this.solved || this.disabled.has(id) || this.placed.includes(id)) return 'ignored';
    const kanji = r.entry.kanji;
    if (r.entry.parts.includes(tile.part)) {
      this.placed.push(id);
      if (this.placed.length < r.entry.parts.length) return 'part';
      this.solved = true;
      // Chữ lặp lại (Chơi tự do gộp màn) chỉ tính "đúng ngay" một lần và khi chưa từng sai.
      if (!this.missed && !this.wrong.includes(kanji) && !this.firstTry.includes(kanji)) this.firstTry.push(kanji);
      return 'solved';
    }
    this.disabled.add(id);
    this.mistakes++;
    this.missed = true;
    if (!this.wrong.includes(kanji)) this.wrong.push(kanji);
    const earlier = this.firstTry.indexOf(kanji);
    if (earlier >= 0) this.firstTry.splice(earlier, 1);
    return 'wrong';
  }

  /** Sang chữ sau; chỉ được khi chữ hiện tại đã ghép xong và chưa phải chữ cuối. */
  next(): boolean {
    if (!this.solved || this.done) return false;
    this.index++;
    this.solved = false;
    this.missed = false;
    this.placed.length = 0;
    this.disabled.clear();
    return true;
  }

  /**
   * Đèn Pin: loại một ô nhiễu (không tính lỗi, nhưng chữ này không còn "đúng ngay"). Trả id ô bị loại, `null` khi không còn
   * gì để loại.
   */
  eliminateWrong(rng: Rng = Math.random): number | null {
    const left = this.wrongLeft();
    if (this.solved || left.length === 0) return null;
    const id = left[Math.floor(rng() * left.length)]!.id;
    this.disabled.add(id);
    this.missed = true;
    return id;
  }

  private wrongLeft(): KanjiTile[] {
    const r = this.round;
    return r ? r.tiles.filter((t) => !r.entry.parts.includes(t.part) && !this.disabled.has(t.id)) : [];
  }
}
