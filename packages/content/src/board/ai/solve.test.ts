import { describe, expect, it } from 'vitest';
import { createChessRules } from '../rules/chess';
import type { BoardMove, BoardRules, GameEnd, MoveInfo, Piece, PieceCode, Side, Variant } from '../rules/types';
import { moveToUci, uciToMove } from '../rules/uci';
import { SolveLimitError, solve, verifyPuzzle, type PuzzleGoal, type PuzzleProblem } from './solve';

// Thế cờ vua nhỏ (ít quân) để chess.js chạy nhanh. Luật giả (cây tự dựng) chỉ để thử các nhánh của cờ tướng (hết nước =
// thua, luật cấm AXF) khi lớp bọc cờ tướng chưa có (việc 3.2).

/** Mate in 2 duy nhất: 1. Kf7 Kh7 2. Rh1#. */
const MATE_IN_2 = '7k/8/5K2/8/8/8/8/6R1 w - - 0 1';
/** Mate in 2 có hai lời giải: 1. Kb6 Kb8 2. Rh8# và 1. Kc7 Ka7 2. Ra1#. */
const MATE_IN_2_TWICE = 'k7/8/2K5/8/8/8/8/7R w - - 0 1';
/** Mã chĩa Vua + Hậu: 1. Nd6+ rồi 2. Nxc8 (Tốt a2 để không thành hoà vì thiếu quân). */
const FORK = '2q1k3/8/8/1N6/8/8/P7/4K3 w - - 0 1';

function solveUci(fen: string, goal: PuzzleGoal, plies: number, minGain?: number): string[] {
  const rules = createChessRules(fen);
  const found = solve(rules, goal, plies, minGain === undefined ? {} : { minGain }).map(moveToUci);
  // Thế cờ trả như cũ
  expect(rules.fen()).toBe(fen);
  expect(rules.history()).toHaveLength(0);
  return found.sort();
}

describe('solve — cờ vua', () => {
  it('chiếu hết 1 nước: chỉ nước chiếu hết', () => {
    expect(solveUci('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 'mate', 1)).toEqual(['a1a8']);
  });

  it('chiếu hết 1 nước có hai cách thì trả cả hai', () => {
    expect(solveUci('7k/8/6K1/8/8/8/8/RR6 w - - 0 1', 'mate', 1)).toEqual(['a1a8', 'b1b8']);
  });

  it('chiếu hết 2 nước: nước đầu duy nhất; một nửa nước thì không thấy', () => {
    expect(solveUci(MATE_IN_2, 'mate', 3)).toEqual(['f6f7']);
    expect(solveUci(MATE_IN_2, 'mate', 1)).toEqual([]);
  });

  it('chiếu hết 2 nước có hai lời giải', () => {
    expect(solveUci(MATE_IN_2_TWICE, 'mate', 3)).toEqual(['c6b6', 'c6c7']);
  });

  it('chiếu hết nhanh hơn số nửa nước cũng tính', () => {
    expect(solveUci('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 'mate', 3)).toEqual(['a1a8']);
  });

  it('hơn quân: tính cả nước bắt lại, theo ngưỡng', () => {
    // Ăn Hậu không được bảo vệ
    expect(solveUci('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1', 'win-material', 1)).toEqual(['d1d5']);
    // Ăn Tốt được bảo vệ bằng Hậu: mất Hậu sau nước bắt lại
    expect(solveUci('4k3/2p5/3p4/8/8/8/8/3QK3 w - - 0 1', 'win-material', 1)).toEqual([]);
    expect(solveUci(FORK, 'win-material', 3)).toEqual(['b5d6']);
    expect(solveUci(FORK, 'win-material', 1)).toEqual([]);
    // Đổi Mã lấy Hậu lãi 6 Tốt, ngưỡng 10 Tốt thì chưa đạt
    expect(solveUci(FORK, 'win-material', 3, 1000)).toEqual([]);
  });

  it('hơn quân mà thành hoà vì thiếu quân thì không đạt', () => {
    // Bắt Hậu xong còn Vua + Mã với Vua
    expect(solveUci('2q1k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'win-material', 3)).toEqual([]);
    // Xe ăn Hậu, Vua đen bắt lại: còn hai Vua (hoà xảy ra trong lúc ăn đổi ở lá)
    expect(solveUci('8/8/8/8/8/8/kq6/1R2K3 w - - 0 1', 'win-material', 1)).toEqual([]);
  });

  it('hơn quân mà để đối phương chiếu hết ngay thì không đạt', () => {
    // Xe ăn Hậu thì hàng cuối trống: ...Re1#
    expect(solveUci('4r1k1/5ppp/8/3q4/8/8/5PPP/3R2K1 w - - 0 1', 'win-material', 1)).toEqual([]);
    // Có lỗ thở h2 thì ăn được
    expect(solveUci('4r1k1/5ppp/8/3q4/8/7P/5PP1/3R2K1 w - - 0 1', 'win-material', 1)).toEqual(['d1d5']);
  });

  it('ăn đổi ở lá thấy bắt tốt qua đường', () => {
    const found = solveUci('4k3/8/8/8/3p4/8/4P3/4K3 w - - 0 1', 'escape', 1);
    // e2e4 thì ...dxe3 (qua đường), e2e3 thì ...dxe3
    expect(found).not.toContain('e2e4');
    expect(found).not.toContain('e2e3');
    expect(found).toContain('e1f1');
  });

  it('vượt trần số nút thì ném SolveLimitError, thế cờ giữ nguyên', () => {
    const rules = createChessRules(MATE_IN_2);
    expect(() => solve(rules, 'mate', 3, { maxNodes: 10 })).toThrow(SolveLimitError);
    expect(rules.fen()).toBe(MATE_IN_2);
  });

  it('phong cấp: phải phong và giữ được quân; phong Tượng / Mã thành hoà thiếu quân', () => {
    expect(solveUci('8/P7/8/8/8/8/k7/4K3 w - - 0 1', 'promote', 1)).toEqual(['a7a8q', 'a7a8r']);
    // Ô phong cấp bị Vua đen giữ: phong là mất quân
    expect(solveUci('1k6/P7/8/8/8/8/8/4K3 w - - 0 1', 'promote', 1)).toEqual([]);
    // Ăn quân mà không phong cấp thì không phải mục tiêu này
    expect(solveUci('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1', 'promote', 1)).toEqual([]);
  });

  it('thoát: không mất quân', () => {
    const found = solveUci('4k3/8/8/8/3b4/8/7P/R3K3 w - - 0 1', 'escape', 1);
    expect(found).toContain('a1a2');
    // Xe đi vào đường chéo của Tượng, hoặc Vua đi bỏ Xe lại (Tốt h2 để mất Xe không thành hoà thiếu quân)
    expect(found).not.toContain('a1a7');
    expect(found).not.toContain('e1e2');
  });

  it('thoát chiếu: hoà (hết nước) cũng tính là thoát', () => {
    expect(solveUci('4k3/8/8/8/8/8/3q4/4K3 w - - 0 1', 'escape', 1)).toEqual(['e1d2', 'e1f1']);
  });

  it('hoà: ăn quân cuối thành thiếu quân', () => {
    expect(solveUci('k7/8/8/8/8/8/1p6/K7 w - - 0 1', 'draw', 1)).toEqual(['a1b2']);
  });

  it('ván đã kết thúc thì rỗng; số nửa nước sai thì ném lỗi', () => {
    expect(solveUci('k7/8/1QK5/8/8/8/8/8 b - - 0 1', 'draw', 1)).toEqual([]);
    const rules = createChessRules(MATE_IN_2);
    expect(() => solve(rules, 'mate', 0)).toThrow(RangeError);
    expect(() => solve(rules, 'mate', 1.5)).toThrow(RangeError);
  });
});

describe('verifyPuzzle — cờ vua', () => {
  function verify(fen: string, moves: string[], goal: PuzzleGoal, opponentFirst = false) {
    const rules = createChessRules(fen);
    const problems = verifyPuzzle(rules, { moves, goal, opponentFirst });
    expect(rules.fen()).toBe(fen);
    // Thứ tự nước theo thư viện, không phải điều cần kiểm
    return problems.map((p) => ('solutions' in p ? { ...p, solutions: [...p.solutions].sort() } : p));
  }

  it('câu đúng: chiếu hết 1 và 2 nước, hơn quân', () => {
    expect(verify('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', ['a1a8'], 'mate')).toEqual([]);
    expect(verify(MATE_IN_2, ['f6f7', 'h8h7', 'g1h1'], 'mate')).toEqual([]);
    expect(verify(FORK, ['b5d6', 'e8d7', 'd6c8'], 'win-material')).toEqual([]);
  });

  it('dạng Lichess: đối phương đi trước', () => {
    expect(verify('6k1/8/5K2/8/8/8/8/6R1 b - - 0 1', ['g8h8', 'f6f7', 'h8h7', 'g1h1'], 'mate', true)).toEqual([]);
  });

  it('nước cuối chiếu hết có nhiều cách: vẫn đúng', () => {
    expect(verify('7k/8/6K1/8/8/8/8/RR6 w - - 0 1', ['b1b8'], 'mate')).toEqual([]);
  });

  it('lời giải không duy nhất bị loại', () => {
    expect(verify(MATE_IN_2_TWICE, ['c6b6', 'a8b8', 'h1h8'], 'mate')).toEqual([
      { kind: 'not-unique', ply: 0, uci: 'c6b6', solutions: ['c6b6', 'c6c7'] },
    ]);
    // Không phải chiếu hết: nước cuối cũng phải duy nhất (phong Xe cũng đạt)
    expect(verify('8/P7/8/8/8/8/k7/4K3 w - - 0 1', ['a7a8q'], 'promote')).toEqual([
      { kind: 'not-unique', ply: 0, uci: 'a7a8q', solutions: ['a7a8q', 'a7a8r'] },
    ]);
  });

  it('lời giải sai bị loại, kèm các nước đạt', () => {
    // Xe g7 là hết nước (hoà), không chiếu hết
    expect(verify(MATE_IN_2, ['g1g7', 'h8h7', 'g7g8'], 'mate')).toEqual([
      { kind: 'not-reached', ply: 0, uci: 'g1g7', solutions: ['f6f7'] },
      { kind: 'illegal', ply: 1, uci: 'h8h7' },
    ]);
    // Nước cuối không chiếu hết
    expect(verify(MATE_IN_2, ['f6f7', 'h8h7', 'g1g2'], 'mate')).toEqual([
      { kind: 'not-reached', ply: 2, uci: 'g1g2', solutions: ['g1h1'] },
    ]);
    expect(verify(FORK, ['b5c7', 'e8d8', 'c7a8'], 'win-material')).toContainEqual({
      kind: 'not-reached',
      ply: 0,
      uci: 'b5c7',
      solutions: ['b5d6'],
    });
  });

  it('câu quá sâu so với trần số nút: báo too-deep, không báo sai', () => {
    const rules = createChessRules(MATE_IN_2);
    const problems: PuzzleProblem[] = verifyPuzzle(
      rules,
      { moves: ['f6f7', 'h8h7', 'g1h1'], goal: 'mate', opponentFirst: false },
      { maxNodes: 10 },
    );
    // Nước đầu quá sâu (không kèm lỗi sai / không duy nhất); nước cuối có trần riêng, nước không chiếu bị cắt nên vừa đủ
    expect(problems).toEqual([{ kind: 'too-deep', ply: 0, uci: 'f6f7' }]);
    expect(rules.fen()).toBe(MATE_IN_2);
  });

  it('nước sai dạng / không hợp lệ, không có nước của người chơi', () => {
    expect(verify(MATE_IN_2, ['xx'], 'mate')).toEqual([{ kind: 'illegal', ply: 0, uci: 'xx' }]);
    expect(verify(MATE_IN_2, ['g1g9'], 'mate')).toEqual([{ kind: 'illegal', ply: 0, uci: 'g1g9' }]);
    expect(verify(MATE_IN_2, ['g1h2'], 'mate')).toEqual([{ kind: 'illegal', ply: 0, uci: 'g1h2' }]);
    expect(verify(MATE_IN_2, [], 'mate')).toEqual([{ kind: 'no-player-move' }]);
    expect(verify('6k1/8/5K2/8/8/8/8/6R1 b - - 0 1', ['g8h8'], 'mate', true)).toEqual([{ kind: 'no-player-move' }]);
  });
});

// Luật giả: mỗi nút là một thế, con là thế sau nước (khoá UCI).
interface TNode {
  end?: GameEnd;
  check?: boolean;
  captured?: PieceCode;
  kids?: Record<string, TNode>;
}

class TreeRules implements BoardRules {
  private readonly path: TNode[];
  private readonly infos: MoveInfo[] = [];

  constructor(
    root: TNode,
    readonly variant: Variant,
  ) {
    this.path = [root];
  }

  private get node(): TNode {
    return this.path[this.path.length - 1]!;
  }

  fen(): string {
    return `tree:${this.infos.map(moveToUci).join(' ')}`;
  }

  turn(): Side {
    return this.infos.length % 2 === 0 ? 'w' : 'b';
  }

  moves(): BoardMove[] {
    return Object.keys(this.node.kids ?? {}).map(uciToMove);
  }

  play(m: BoardMove): MoveInfo {
    const kid = this.node.kids![moveToUci(m)]!;
    const info: MoveInfo = { ...m, side: this.turn(), piece: 'r', check: kid.check ?? false };
    if (kid.captured) info.captured = kid.captured;
    this.path.push(kid);
    this.infos.push(info);
    return info;
  }

  undo(): void {
    this.path.pop();
    this.infos.pop();
  }

  inCheck(): boolean {
    return false;
  }

  end(): GameEnd | null {
    return this.node.end ?? null;
  }

  pieceAt(): Piece | null {
    return null;
  }

  history(): MoveInfo[] {
    return [...this.infos];
  }
}

describe('solve — luật giả (nhánh cờ tướng)', () => {
  it('cờ tướng: hết nước mà không bị chiếu cũng là thắng, không bỏ qua nước không chiếu', () => {
    const tree: TNode = {
      kids: {
        a0a1: { end: { kind: 'no-moves', winner: 'w' } },
        b0b1: { end: { kind: 'no-moves', winner: 'b' } },
        c0c1: {},
      },
    };
    expect(solve(new TreeRules(tree, 'xiangqi'), 'mate', 1).map(moveToUci)).toEqual(['a0a1']);
  });

  it('cờ tướng: đối phương phạm luật cấm là thắng, bên giải phạm là thua', () => {
    const tree: TNode = {
      kids: {
        a0a1: { kids: { a9a8: { end: { kind: 'axf-loss', loser: 'b', reason: 'perpetual-check' } } } },
        b0b1: { kids: { a9a8: { end: { kind: 'axf-loss', loser: 'w', reason: 'perpetual-chase' } } } },
      },
    };
    expect(solve(new TreeRules(tree, 'xiangqi'), 'mate', 2).map(moveToUci)).toEqual(['a0a1']);
  });

  it('cờ tướng: ở lá đối phương thắng ngay (hết nước, luật cấm) thì không đạt', () => {
    const tree: TNode = {
      kids: {
        a0a1: { captured: 'r', kids: { a9a8: { end: { kind: 'no-moves', winner: 'b' } } } },
        b0b1: { captured: 'r', kids: { a9a8: { end: { kind: 'axf-loss', loser: 'w', reason: 'perpetual-check' } } } },
        c0c1: { captured: 'r', kids: { a9a8: { end: { kind: 'axf-draw' } } } },
      },
    };
    expect(solve(new TreeRules(tree, 'xiangqi'), 'win-material', 1).map(moveToUci)).toEqual(['c0c1']);
  });

  it('hơn quân theo bảng giá cờ tướng', () => {
    const tree: TNode = {
      kids: {
        // ăn Xe (900)
        a0a1: { captured: 'r', kids: { a9a8: {} } },
        // ăn Sĩ (200), dưới ngưỡng 300
        b0b1: { captured: 'a', kids: { a9a8: {} } },
      },
    };
    expect(solve(new TreeRules(tree, 'xiangqi'), 'win-material', 2, { minGain: 300 }).map(moveToUci)).toEqual(['a0a1']);
  });

  it('lỗi khác của luật đi lên người gọi, thế cờ vẫn trả như cũ', () => {
    class BoomRules extends TreeRules {
      override end(): GameEnd | null {
        if (this.history().length > 0) throw new Error('boom');
        return null;
      }
    }
    const rules = new BoomRules({ kids: { a0a1: {} } }, 'xiangqi');
    expect(() => verifyPuzzle(rules, { moves: ['a0a1'], goal: 'mate', opponentFirst: false })).toThrow('boom');
    expect(rules.history()).toHaveLength(0);
  });
});
