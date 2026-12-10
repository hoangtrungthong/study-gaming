import type { TraceChar } from '@study/content';
import { starsByMistakes } from '../result';
import { strokeMatch, type Point, type StrokeReason } from '../kana/strokeMatch';

export type StrokeResult = 'ok' | 'wrong' | 'charDone' | 'done';

/**
 * Luật tô chữ dùng chung cho Vẽ Kana (J1) và Tô Chữ (alphabet design §7.1): tô lần lượt từng hình, mỗi hình từng nét theo
 * thứ tự; sai thì vẽ lại nét đó, không giới hạn lần.
 */
export class TraceGame<C extends TraceChar = TraceChar> {
  index = 0;
  strokeIndex = 0;
  /** Tổng số nét sai cả lượt (tính sao). */
  mistakes = 0;
  /** Số lần sai liên tiếp ở nét đang phải vẽ (Tô Chữ: sai 2 lần thì nét mẫu nháy). */
  strokeMistakes = 0;
  /** Lý do của lần chấm sai gần nhất. */
  lastReason: StrokeReason | null = null;
  /** Chữ tô đúng hết các nét ngay lần đầu. */
  readonly firstTry: string[] = [];
  /** Chữ từng có nét sai. */
  readonly wrong: string[] = [];
  private charMistakes = new Map<string, number>();

  constructor(
    readonly chars: readonly C[],
    readonly tolerance: number,
  ) {}

  get done(): boolean {
    return this.index >= this.chars.length;
  }

  get current(): C | undefined {
    return this.chars[this.index];
  }

  /** Nét chuẩn đang phải vẽ. */
  get expected(): Point[] | undefined {
    return this.current?.strokes[this.strokeIndex];
  }

  mistakesFor(char: string): number {
    return this.charMistakes.get(char) ?? 0;
  }

  submitStroke(points: readonly Point[]): StrokeResult {
    const char = this.current;
    if (!char) return 'done';
    const check = strokeMatch(points, char.strokes[this.strokeIndex]!, this.tolerance);
    if (!check.ok) {
      this.lastReason = check.reason;
      this.mistakes++;
      this.strokeMistakes++;
      this.charMistakes.set(char.char, this.mistakesFor(char.char) + 1);
      if (!this.wrong.includes(char.char)) this.wrong.push(char.char);
      return 'wrong';
    }
    this.lastReason = null;
    this.strokeMistakes = 0;
    this.strokeIndex++;
    if (this.strokeIndex < char.strokes.length) return 'ok';
    if (this.mistakesFor(char.char) === 0) this.firstTry.push(char.char);
    this.index++;
    this.strokeIndex = 0;
    return this.done ? 'done' : 'charDone';
  }

  /** Đèn Pin: chỉ số nét cần hiện lại nét mẫu (nét đang phải vẽ); `-1` khi đã xong. */
  hint(): number {
    return this.done ? -1 : this.strokeIndex;
  }

  stars(usedHint: boolean): number {
    return starsByMistakes(this.mistakes, this.chars.length, usedHint);
  }
}
