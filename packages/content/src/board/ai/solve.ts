import type { BoardPuzzle } from '../types.js';
import type { BoardMove, BoardRules, GameEnd, MoveInfo, PieceCode, Side, Variant } from '../rules/types.js';
import { moveToUci, uciToMove } from '../rules/uci.js';
import { QUIESCENCE_DEPTH, sameMove } from './search.js';

// Giải câu đố (spec `chess`, design §5.5): tìm vét cạn có cắt tỉa mọi nước của người giải đạt mục tiêu trong số nửa nước
// còn lại, và kiểm lời giải của dữ liệu là duy nhất (§3.6 điểm 4). Dùng cho kiểm nội dung và lệnh `board-verify` (§10.2),
// không chạy trong app khi chơi. Chỉ nói chuyện qua `BoardRules` nên chạy cho cả cờ vua lẫn cờ tướng; đi thử bằng
// `play` / `undo` rồi trả thế cờ như cũ. Không cần hàm đánh giá: chiếu hết xét đúng bằng `end()`, các mục tiêu khác chỉ
// đếm quân (bảng `GOAL_VALUE`).

export type PuzzleGoal = BoardPuzzle['goal'];

/**
 * Giá quân để chấm mục tiêu hơn quân / phong cấp (đơn vị 1/100 Tốt). Chỉ dùng trong `solve`, không phải giá đánh giá của
 * máy (việc 4.2). **Đề xuất**, chờ chốt cùng ngưỡng `DEFAULT_MIN_GAIN`.
 */
export const GOAL_VALUE: Record<Variant, Partial<Record<PieceCode, number>>> = {
  chess: { p: 100, n: 300, b: 300, r: 500, q: 900 },
  xiangqi: { p: 100, a: 200, b: 200, n: 400, c: 450, r: 900 },
};

/** Lãi quân tối thiểu (so với lúc bắt đầu giải) để coi là đạt `win-material` / `promote`. **Đề xuất**: 2 Tốt. */
export const DEFAULT_MIN_GAIN = 200;

export interface SolveOptions {
  /** Ngưỡng lãi quân của `win-material` / `promote`; mặc định `DEFAULT_MIN_GAIN`. */
  minGain?: number;
  /**
   * Trần số nút (thế đã xét, kể cả nước thử ở lá) của **một lần** `solve`; `verifyPuzzle` gọi `solve` mỗi nước của người
   * chơi, mỗi lần một trần riêng. Vượt thì ném `SolveLimitError`. Mặc định `DEFAULT_MAX_NODES`.
   */
  maxNodes?: number;
}

/**
 * Trần số nút mặc định (**đề xuất**): chess.js tốn cỡ vài ms mỗi nút, nên 200.000 nút là vài phút cho một câu. Câu sâu
 * hơn (vd. chiếu hết 4 nước trên thế đông quân) báo "quá sâu" thay vì treo lệnh kiểm nội dung.
 */
export const DEFAULT_MAX_NODES = 200_000;

/** `solve` vượt `maxNodes`. */
export class SolveLimitError extends Error {
  constructor(readonly maxNodes: number) {
    super(`Giải câu đố vượt ${maxNodes} nút`);
    this.name = 'SolveLimitError';
  }
}

/**
 * Nghĩa của từng mục tiêu (**đề xuất**, design chỉ có tên mục tiêu). "Bên giải" là bên tới lượt khi gọi `solve`; đối phương
 * chọn nước tệ nhất cho bên giải. Mọi mục tiêu: bên giải thắng (chiếu hết, cờ tướng hết nước / phạm luật cấm) là đạt, bên
 * giải thua là không đạt.
 * - `mate`: thắng trong số nửa nước còn lại (thắng sớm hơn cũng tính).
 * - `win-material`: hết số nửa nước, sau khi cho hai bên ăn đổi tiếp (chỉ nước ăn / phong cấp, sâu `QUIESCENCE_DEPTH`, mỗi
 *   bên được dừng), lãi quân ≥ `minGain`. Hoà giữa chừng là không đạt.
 * - `promote`: như `win-material`, thêm điều kiện bên giải đã phong cấp trên đường đi.
 * - `escape`: không thua và không mất quân (lãi ≥ 0, cùng cách tính); hoà cũng tính là thoát.
 * - `draw`: ván kết thúc hoà trong số nửa nước còn lại. Chiếu dai chưa lặp đủ ba lần trong số nửa nước thì không thấy.
 * Ở lá của ba mục tiêu đếm quân, đối phương tới lượt mà có nước chiếu hết ngay thì không đạt (đe doạ khác nước ăn không
 * thấy; cờ vua chỉ thử nước chiếu, nên nước không chiếu mà ép hoà ngay — hết nước, lặp ba lần — cũng không thấy).
 */
class Solver {
  private readonly values: Partial<Record<PieceCode, number>>;
  private nodes = 0;

  constructor(
    private readonly rules: BoardRules,
    private readonly goal: PuzzleGoal,
    private readonly solver: Side,
    private readonly minGain: number,
    private readonly maxNodes: number,
  ) {
    this.values = GOAL_VALUE[rules.variant];
  }

  private value(p: PieceCode): number {
    return this.values[p] ?? 0;
  }

  /** Lãi quân của nước vừa đi, theo bên giải. */
  private delta(info: MoveInfo): number {
    let d = 0;
    if (info.captured) d += this.value(info.captured);
    if (info.promotion) d += this.value(info.promotion) - this.value('p');
    return info.side === this.solver ? d : -d;
  }

  private endReached(end: GameEnd): boolean {
    switch (end.kind) {
      case 'mate':
      case 'no-moves':
        return end.winner === this.solver;
      case 'axf-loss':
        return end.loser !== this.solver;
      default:
        return this.goal === 'draw' || this.goal === 'escape';
    }
  }

  private tick(): void {
    if (++this.nodes > this.maxNodes) throw new SolveLimitError(this.maxNodes);
  }

  private isCapture(m: BoardMove): boolean {
    const victim = this.rules.pieceAt(m.to);
    if (victim) return victim.side !== this.rules.turn();
    // Cờ vua: Tốt đi chéo vào ô trống là bắt tốt qua đường (Tốt cờ tướng đi ngang mà không ăn)
    return this.rules.variant === 'chess' && m.from[0] !== m.to[0] && this.rules.pieceAt(m.from)?.type === 'p';
  }

  /** Nước ăn / phong cấp lên trước (thứ tự ổn định): bên giải thấy nước đạt sớm, đối phương thấy nước bác sớm. */
  private order(list: BoardMove[]): BoardMove[] {
    const forcing = list.filter((m) => m.promotion || this.isCapture(m));
    return forcing.length === 0 ? list : [...forcing, ...list.filter((m) => !forcing.includes(m))];
  }

  /**
   * Ăn đổi ở lá chỉ với nước ăn / phong cấp; mỗi bên được dừng (đứng yên). Trả lãi cuối của bên giải có ≥ `target` không.
   * Nước ăn làm ván kết thúc (chiếu hết, hoà thiếu quân…) thì chấm theo `end()`. Bên bị chiếu cũng được dừng (đơn giản hoá
   * như tìm yên tĩnh của `search.ts`).
   */
  private keeps(gain: number, target: number, left: number): boolean {
    this.tick();
    const mine = this.rules.turn() === this.solver;
    // Bên giải dừng được khi đã đủ; đối phương dừng được khi bên giải chưa đủ
    if (mine ? gain >= target : gain < target) return mine;
    // Hết độ sâu: coi như không còn nước ăn, bên tới lượt phải dừng (`some` rỗng là thiếu, `every` rỗng là đủ)
    const forcing = left === 0 ? [] : this.rules.moves().filter((m) => m.promotion || this.isCapture(m));
    const sub = (m: BoardMove) => {
      const info = this.rules.play(m);
      try {
        const end = this.rules.end();
        return end ? this.endReached(end) : this.keeps(gain + this.delta(info), target, left - 1);
      } finally {
        this.rules.undo();
      }
    };
    return mine ? forcing.some(sub) : forcing.every(sub);
  }

  /** Đối phương tới lượt và có nước thắng ngay (cờ vua chỉ cần xét nước chiếu). */
  private opponentWinsNow(): boolean {
    if (this.rules.turn() === this.solver) return false;
    return this.rules.moves().some((m) => {
      this.tick();
      const info = this.rules.play(m);
      try {
        if (this.rules.variant === 'chess' && !info.check) return false;
        const end = this.rules.end();
        return (
          end !== null &&
          (('winner' in end && end.winner !== this.solver) || (end.kind === 'axf-loss' && end.loser === this.solver))
        );
      } finally {
        this.rules.undo();
      }
    });
  }

  private leafReached(gain: number, promoted: boolean): boolean {
    switch (this.goal) {
      case 'win-material':
        // Ăn đổi rẻ hơn và thường dừng ngay, xét trước
        return this.keeps(gain, this.minGain, QUIESCENCE_DEPTH) && !this.opponentWinsNow();
      case 'promote':
        return promoted && this.keeps(gain, this.minGain, QUIESCENCE_DEPTH) && !this.opponentWinsNow();
      case 'escape':
        return this.keeps(gain, 0, QUIESCENCE_DEPTH) && !this.opponentWinsNow();
      default:
        // `mate`, `draw`: hết số nửa nước mà ván chưa kết thúc là chưa đạt
        return false;
    }
  }

  /**
   * Sau nước cuối của bên giải: ở lá, ván chưa kết thúc và lãi chắc chắn thiếu thì khỏi gọi `end()` / ăn đổi (đắt với
   * chess.js). Chỉ dùng cho cờ vua, nơi thắng ngay phải là nước chiếu; cờ tướng hết nước mà không bị chiếu cũng thua.
   */
  private hopeless(info: MoveInfo, gain: number, promoted: boolean): boolean {
    if (this.rules.variant !== 'chess' || info.check) return false;
    switch (this.goal) {
      case 'mate':
        return true;
      case 'win-material':
        // Đối phương được dừng ở lá nên lãi cuối không vượt lãi lúc này
        return gain < this.minGain;
      case 'promote':
        return !promoted || gain < this.minGain;
      default:
        // `escape` cần ăn đổi, `draw` có thể là hết nước (không chiếu)
        return false;
    }
  }

  /** Đi `m` (còn `left` nửa nước kể cả `m`), xét thế sau đó rồi lùi. */
  child(m: BoardMove, left: number, gain: number, promoted: boolean): boolean {
    const info = this.rules.play(m);
    try {
      const nextGain = gain + this.delta(info);
      const nextPromoted = promoted || (info.side === this.solver && info.promotion !== undefined);
      if (left === 1 && info.side === this.solver && this.hopeless(info, nextGain, nextPromoted)) return false;
      return this.reached(left - 1, nextGain, nextPromoted);
    } finally {
      this.rules.undo();
    }
  }

  /**
   * Bên giải đạt mục tiêu từ thế này trong `left` nửa nước được không. Bên giải cần một nước đạt, đối phương phải mọi nước
   * đều đạt; luật giả không báo `end()` khi hết nước thì `some` / `every` trên danh sách rỗng tự cho không đạt / đạt.
   */
  private reached(left: number, gain: number, promoted: boolean): boolean {
    this.tick();
    const end = this.rules.end();
    if (end) return this.endReached(end);
    if (left === 0) return this.leafReached(gain, promoted);
    const list = this.order(this.rules.moves());
    const sub = (m: BoardMove) => this.child(m, left, gain, promoted);
    return this.rules.turn() === this.solver ? list.some(sub) : list.every(sub);
  }
}

/**
 * Mọi nước của bên tới lượt đạt `goal` trong `plies` nửa nước (tính cả nước đầu), theo thứ tự của `moves()`. Ván đã kết
 * thúc thì rỗng. Vượt `maxNodes` thì ném `SolveLimitError`. Thế cờ được trả như cũ (kể cả khi ném lỗi).
 */
export function solve(rules: BoardRules, goal: PuzzleGoal, plies: number, opts: SolveOptions = {}): BoardMove[] {
  if (!Number.isInteger(plies) || plies < 1) throw new RangeError(`Số nửa nước phải là số nguyên ≥ 1: ${plies}`);
  if (rules.end()) return [];
  const s = new Solver(rules, goal, rules.turn(), opts.minGain ?? DEFAULT_MIN_GAIN, opts.maxNodes ?? DEFAULT_MAX_NODES);
  return rules.moves().filter((m) => s.child(m, plies, 0, false));
}

/** `solve`, vượt trần số nút thì `null`. */
function solveOrLimit(rules: BoardRules, goal: PuzzleGoal, plies: number, opts: SolveOptions): BoardMove[] | null {
  try {
    return solve(rules, goal, plies, opts);
  } catch (e) {
    if (e instanceof SolveLimitError) return null;
    throw e;
  }
}

/** Lỗi của một câu đố; `ply` là chỉ số nước trong `moves`, nước dạng UCI. */
export type PuzzleProblem =
  /** Nước sai dạng UCI hoặc không hợp lệ ở thế đó; dừng kiểm từ nước này. */
  | { kind: 'illegal'; ply: number; uci: string }
  /** Nước của người chơi không đạt mục tiêu trong số nửa nước còn lại; `solutions` là các nước đạt (gợi ý cho người soạn). */
  | { kind: 'not-reached'; ply: number; uci: string; solutions: string[] }
  /** Còn nước khác cũng đạt mục tiêu: lời giải không duy nhất. */
  | { kind: 'not-unique'; ply: number; uci: string; solutions: string[] }
  /** Không có nước nào của người chơi. */
  | { kind: 'no-player-move' }
  /** Tìm ở nước này vượt trần số nút (`maxNodes`): câu quá sâu để kiểm, chưa biết đúng sai. */
  | { kind: 'too-deep'; ply: number; uci: string };

/**
 * Kiểm câu đố từ thế `rules` (thế `fen` của câu đố, chưa đi nước nào): mọi nước hợp lệ theo thứ tự, và **mỗi nước của người
 * chơi là nước duy nhất đạt mục tiêu** trong số nửa nước còn lại (design §3.6 điểm 4). Riêng `goal: 'mate'` ở nước cuối của
 * người chơi, mọi nước chiếu hết đều đúng (design §7.2) nên không đòi duy nhất. Trả danh sách lỗi (rỗng là đạt); thế cờ được
 * trả như cũ.
 */
export function verifyPuzzle(
  rules: BoardRules,
  puzzle: Pick<BoardPuzzle, 'moves' | 'opponentFirst' | 'goal'>,
  opts: SolveOptions = {},
): PuzzleProblem[] {
  const { moves, opponentFirst, goal } = puzzle;
  const problems: PuzzleProblem[] = [];
  const firstPlayer = opponentFirst ? 1 : 0;
  if (moves.length <= firstPlayer) problems.push({ kind: 'no-player-move' });
  let played = 0;
  try {
    for (const [ply, uci] of moves.entries()) {
      let move: BoardMove;
      try {
        move = uciToMove(uci);
        if (!rules.moves(move.from).some((m) => sameMove(m, move))) throw new Error(uci);
      } catch {
        problems.push({ kind: 'illegal', ply, uci });
        break;
      }
      if ((ply - firstPlayer) % 2 === 0) {
        const found = solveOrLimit(rules, goal, moves.length - ply, opts);
        const solutions = found?.map(moveToUci) ?? [];
        const lastPlayerMove = ply + 2 >= moves.length;
        if (!found) problems.push({ kind: 'too-deep', ply, uci });
        else if (!found.some((m) => sameMove(m, move))) problems.push({ kind: 'not-reached', ply, uci, solutions });
        else if (found.length > 1 && !(goal === 'mate' && lastPlayerMove)) {
          problems.push({ kind: 'not-unique', ply, uci, solutions });
        }
      }
      rules.play(move);
      played++;
    }
  } finally {
    for (; played > 0; played--) rules.undo();
  }
  return problems;
}
