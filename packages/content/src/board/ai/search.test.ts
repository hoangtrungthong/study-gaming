import { describe, expect, it } from 'vitest';
import { createChessRules } from '../rules/chess';
import type { BoardMove, BoardRules, GameEnd, MoveInfo, Piece, PieceCode, Side, Variant } from '../rules/types';
import { moveToUci, uciToMove } from '../rules/uci';
import { MATE_SCORE, QUIESCENCE_DEPTH, search, think, type MoveHint, type SearchOptions } from './search';

// Luật giả: cây ván tự dựng. Mỗi nút là một thế; con là thế sau nước (khoá UCI). Điểm `w` theo Trắng, `evaluate` đổi
// theo bên tới lượt. Không phụ thuộc tốc độ chess.js.

interface TNode {
  /** Điểm tĩnh theo Trắng. */
  w?: number;
  end?: GameEnd;
  /** Nước dẫn tới nút này chiếu bên kia. */
  check?: boolean;
  /** Quân trên bàn ở thế này (để sắp nước ăn và tìm yên tĩnh). */
  pieces?: Record<string, Piece>;
  /** Gợi ý gắn vào nước dẫn tới nút này (`MoveHint`). */
  hint?: { captured?: PieceCode; check?: boolean };
  kids?: Record<string, TNode>;
}

class TreeRules implements BoardRules {
  readonly variant: Variant;
  private readonly path: TNode[];
  private readonly keys: string[] = [];
  private readonly infos: MoveInfo[] = [];
  /** Mọi nước đã `play`, dạng `<ply>:<uci>`. */
  readonly log: string[] = [];
  plays = 0;
  maxPly = 0;

  constructor(
    root: TNode,
    variant: Variant = 'chess',
    private readonly first: Side = 'w',
  ) {
    this.path = [root];
    this.variant = variant;
  }

  private get node(): TNode {
    return this.path[this.path.length - 1]!;
  }

  get ply(): number {
    return this.keys.length;
  }

  fen(): string {
    return `tree:${this.keys.join(' ')}`;
  }

  turn(): Side {
    const other = this.first === 'w' ? 'b' : 'w';
    return this.ply % 2 === 0 ? this.first : other;
  }

  moves(from?: string): BoardMove[] {
    return Object.entries(this.node.kids ?? {})
      .map(([uci, kid]): MoveHint => ({ ...uciToMove(uci), ...kid.hint }))
      .filter((m) => from === undefined || m.from === from);
  }

  play(m: BoardMove): MoveInfo {
    const uci = moveToUci(m);
    const kid = this.node.kids?.[uci];
    if (!kid) throw new Error(`nước sai ${uci}`);
    const info: MoveInfo = { ...m, side: this.turn(), piece: 'p', check: kid.check ?? false };
    this.log.push(`${this.ply}:${uci}`);
    this.plays++;
    this.path.push(kid);
    this.keys.push(uci);
    this.infos.push(info);
    this.maxPly = Math.max(this.maxPly, this.ply);
    return info;
  }

  undo(): void {
    if (this.keys.length === 0) return;
    this.path.pop();
    this.keys.pop();
    this.infos.pop();
  }

  inCheck(): boolean {
    return false;
  }

  end(): GameEnd | null {
    return this.node.end ?? null;
  }

  pieceAt(sq: string): Piece | null {
    return this.node.pieces?.[sq] ?? null;
  }

  history(): MoveInfo[] {
    return [...this.infos];
  }

  rootLog(): string[] {
    return this.log.filter((l) => l.startsWith('0:')).map((l) => l.slice(2));
  }
}

const whiteEval = (r: BoardRules) => {
  const node = (r as unknown as { node: TNode }).node;
  const w = node.w ?? 0;
  return r.turn() === 'w' ? w : -w;
};

const forever = () => 0;

function opts(over: Partial<SearchOptions> = {}): SearchOptions {
  return { depth: 1, quiescence: false, timeMs: 1000, clock: forever, evaluate: whiteEval, ...over };
}

const leaf = (w: number, extra: Partial<TNode> = {}): TNode => ({ w, ...extra });
const uci = (m: BoardMove | null) => (m ? moveToUci(m) : null);

describe('search: negamax alpha-beta', () => {
  it('độ sâu 1 chọn nước được điểm cao nhất (ăn quân lớn)', () => {
    const rules = new TreeRules({ kids: { a1a2: leaf(100), b1b2: leaf(900), c1c2: leaf(0) } });
    const r = search(rules, opts());
    expect(uci(r.move)).toBe('b1b2');
    expect(r.score).toBe(900);
    expect(r.depth).toBe(1);
    expect(r.rootScores[0]).toEqual({ move: uciToMove('b1b2'), score: 900 });
    expect(rules.fen()).toBe('tree:');
  });

  it('độ sâu 2 thấy nước đáp trả, bỏ nước ăn quân bị bắt lại', () => {
    const tree: TNode = {
      kids: {
        a1a2: leaf(900, { kids: { a7a6: leaf(-500), b7b6: leaf(900) } }),
        b1b2: leaf(100, { kids: { a7a6: leaf(100), b7b6: leaf(150) } }),
      },
    };
    expect(uci(search(new TreeRules(tree), opts()).move)).toBe('a1a2');
    const r = search(new TreeRules(tree), opts({ depth: 2 }));
    expect(uci(r.move)).toBe('b1b2');
    expect(r.score).toBe(100);
    expect(r.depth).toBe(2);
  });

  it('cắt tỉa: không thăm hết cây khi đã có nước tốt hơn', () => {
    const tree: TNode = {
      kids: {
        a1a2: leaf(0, { kids: { a7a6: leaf(100), b7b6: leaf(120) } }),
        b1b2: leaf(0, { kids: { a7a6: leaf(-50), b7b6: leaf(500), c7c6: leaf(600) } }),
      },
    };
    const rules = new TreeRules(tree);
    const r = search(rules, opts({ depth: 2 }));
    expect(uci(r.move)).toBe('a1a2');
    // vòng 2: b1b2 bị bác ngay ở nước đáp đầu (-50 < 100), không đi c7c6
    expect(rules.log.filter((l) => l === '1:c7c6')).toEqual([]);
  });

  it('điểm gốc đúng cho nước trong biên rootMargin, ngoài biên chỉ là cận trên', () => {
    const tree: TNode = {
      kids: {
        a1a2: leaf(0, { kids: { a7a6: leaf(100) } }),
        b1b2: leaf(0, { kids: { a7a6: leaf(-50), b7b6: leaf(-1000) } }),
      },
    };
    const bound = search(new TreeRules(tree), opts({ depth: 2 }));
    expect(bound.rootScores.map((s) => [uci(s.move), s.score])).toEqual([
      ['a1a2', 100],
      ['b1b2', -50],
    ]);
    // Biên 100 chưa đủ (-50 kém 150 > 100): b1b2 vẫn bị cắt ở nước đáp đầu
    const narrow = search(new TreeRules(tree), opts({ depth: 2, rootMargin: 100 }));
    expect(narrow.rootScores[1]!.score).toBe(-50);
    const exact = search(new TreeRules(tree), opts({ depth: 2, rootMargin: 2000 }));
    expect(exact.rootScores.map((s) => [uci(s.move), s.score])).toEqual([
      ['a1a2', 100],
      ['b1b2', -1000],
    ]);
  });

  it('hết nước ở gốc trả null', () => {
    const r = search(new TreeRules({ end: { kind: 'stalemate' } }), opts());
    expect(r).toEqual({ move: null, score: 0, depth: 0, nodes: 0, rootScores: [] });
  });

  it('nút không có con mà luật không báo hết ván (luật giả, bàn nhỏ) thì coi là lá', () => {
    const tree: TNode = { kids: { a1a2: leaf(30), b1b2: leaf(20, { kids: { a7a6: leaf(10) } }) } };
    const r = search(new TreeRules(tree), opts({ depth: 3 }));
    expect(uci(r.move)).toBe('a1a2');
    expect(r.score).toBe(30);
  });
});

describe('search: kết thúc ván', () => {
  const mateW: GameEnd = { kind: 'mate', winner: 'w' };
  const mateB: GameEnd = { kind: 'mate', winner: 'b' };

  it('thấy chiếu hết 1 nước, dừng đào sâu khi đã thấy chiếu hết', () => {
    const tree: TNode = { kids: { a1a2: leaf(500), b1b2: leaf(-200, { end: mateW }) } };
    const r = search(new TreeRules(tree), opts({ depth: 5 }));
    expect(uci(r.move)).toBe('b1b2');
    expect(r.score).toBe(MATE_SCORE - 1);
    expect(r.depth).toBe(1);
  });

  it('thấy chiếu hết 2 nước (3 nửa nước), ưu tiên chiếu hết sớm hơn', () => {
    const tree: TNode = {
      kids: {
        a1a2: leaf(0, { kids: { a7a6: leaf(0, { kids: { a2a3: leaf(0, { end: mateW }) } }) } }),
        b1b2: leaf(800, { kids: { a7a6: leaf(800, { kids: { b2b3: leaf(800) } }) } }),
      },
    };
    expect(uci(search(new TreeRules(tree), opts({ depth: 2 })).move)).toBe('b1b2');
    const r = search(new TreeRules(tree), opts({ depth: 3 }));
    expect(uci(r.move)).toBe('a1a2');
    expect(r.score).toBe(MATE_SCORE - 3);

    const both: TNode = { kids: { ...tree.kids, c1c2: leaf(0, { end: mateW }) } };
    expect(uci(search(new TreeRules(both), opts({ depth: 3 })).move)).toBe('c1c2');
  });

  it('tránh nước để bị chiếu hết; mọi nước đều thua thì điểm âm chiếu hết', () => {
    const tree: TNode = {
      kids: {
        a1a2: leaf(900, { kids: { a7a6: leaf(0, { end: mateB }) } }),
        b1b2: leaf(-100, { kids: { a7a6: leaf(-100) } }),
      },
    };
    expect(uci(search(new TreeRules(tree), opts({ depth: 2 })).move)).toBe('b1b2');
    const lost: TNode = { kids: { a1a2: leaf(0, { kids: { a7a6: leaf(0, { end: mateB }) } }) } };
    expect(search(new TreeRules(lost), opts({ depth: 4 })).score).toBe(-(MATE_SCORE - 2));
  });

  it('hoà = 0; cờ tướng hết nước = thua; thua vì luật cấm AXF', () => {
    const draw: TNode = { kids: { a1a2: leaf(-300), b1b2: leaf(500, { end: { kind: 'threefold' } }) } };
    const r = search(new TreeRules(draw), opts());
    expect(uci(r.move)).toBe('b1b2');
    expect(r.score).toBe(0);

    const xq: TNode = {
      kids: {
        a1a2: leaf(0, { end: { kind: 'no-moves', winner: 'w' } }),
        b1b2: leaf(0, { end: { kind: 'axf-loss', loser: 'w', reason: 'perpetual-check' } }),
        c1c2: leaf(0, { end: { kind: 'axf-loss', loser: 'b', reason: 'perpetual-chase' } }),
      },
    };
    const x = search(new TreeRules(xq, 'xiangqi'), opts({ rootMargin: MATE_SCORE * 3 }));
    expect(x.rootScores.map((s) => [uci(s.move), s.score])).toEqual([
      ['a1a2', MATE_SCORE - 1],
      ['b1b2', -(MATE_SCORE - 1)],
      ['c1c2', MATE_SCORE - 1],
    ]);
  });

  it('bên tới lượt ở gốc là Đen: điểm vẫn theo bên tới lượt', () => {
    const tree: TNode = { kids: { a7a6: leaf(-400), b7b6: leaf(100, { end: { kind: 'mate', winner: 'b' } }) } };
    const r = search(new TreeRules(tree, 'chess', 'b'), opts());
    expect(uci(r.move)).toBe('b7b6');
    expect(r.score).toBe(MATE_SCORE - 1);
  });
});

describe('search: tìm yên tĩnh', () => {
  const Q: Piece = { side: 'w', type: 'q' };
  const p: Piece = { side: 'b', type: 'p' };

  // Trắng a1a2 ăn Mã (+300) nhưng Tốt đen ở e6 ăn lại Hậu ở d5; b1b2 yên (+50)
  const trap: TNode = {
    kids: {
      a1a2: leaf(300, {
        pieces: { d5: Q, e6: p },
        kids: { e6d5: leaf(-600), h7h6: leaf(300) },
      }),
      b1b2: leaf(50, { pieces: { d5: Q }, kids: { h7h6: leaf(50) } }),
    },
  };

  it('không tìm yên tĩnh thì mắc bẫy, có thì thấy bị ăn lại', () => {
    expect(uci(search(new TreeRules(trap), opts()).move)).toBe('a1a2');
    const r = search(new TreeRules(trap), opts({ quiescence: true }));
    expect(uci(r.move)).toBe('b1b2');
    expect(r.score).toBe(50);
  });

  it('chỉ đi nước ăn quân đối phương (kể cả bắt qua đường theo gợi ý), không đi nước yên', () => {
    const tree: TNode = {
      kids: {
        a1a2: leaf(0, {
          pieces: { d5: Q, e6: p, f6: { side: 'b', type: 'n' } },
          kids: {
            e6d5: leaf(-900),
            h7h6: leaf(-5000),
            f6e6: leaf(-5000), // quân mình
            g4f3: leaf(-100, { hint: { captured: 'p' } }), // qua đường: ô `to` trống
          },
        }),
      },
    };
    const rules = new TreeRules(tree);
    const r = search(rules, opts({ quiescence: true }));
    // Đen ăn lại Hậu; tìm yên tĩnh bỏ qua nước yên h7h6 / f6e6 dù chúng tốt hơn cho Đen
    expect(r.score).toBe(-900);
    expect(rules.log).toEqual(['0:a1a2', '1:e6d5', '1:g4f3']);
  });

  it('sâu tối đa QUIESCENCE_DEPTH nước ăn', () => {
    // Chuỗi ăn qua lại dài: mỗi thế đều có một nước ăn ở ô e4
    const chain = (n: number): TNode =>
      n === 0
        ? leaf(0)
        : leaf(n % 2 === 0 ? 100 : -100, {
            pieces: { e4: { side: n % 2 === 0 ? 'w' : 'b', type: 'p' } },
            kids: { a1e4: chain(n - 1) },
          });
    const rules = new TreeRules({ kids: { a2a3: chain(10) } });
    search(rules, opts({ quiescence: true }));
    expect(rules.maxPly).toBe(1 + QUIESCENCE_DEPTH);
  });
});

describe('search: sắp nước', () => {
  it('ăn quân theo MVV-LVA, rồi phong cấp, chiếu (gợi ý), cuối cùng nước yên theo thứ tự sinh', () => {
    const tree: TNode = {
      pieces: {
        a1: { side: 'w', type: 'q' },
        b1: { side: 'w', type: 'p' },
        a5: { side: 'b', type: 'p' },
        b5: { side: 'b', type: 'q' },
        c5: { side: 'b', type: 'r' },
      },
      kids: {
        h1h2: leaf(0),
        g1g2: leaf(0, { hint: { check: true } }),
        f7f8q: leaf(0),
        a1a5: leaf(0), // Hậu ăn Tốt
        b1b5: leaf(0), // Tốt ăn Hậu
        a1c5: leaf(0), // Hậu ăn Xe
        e1e2: leaf(0),
      },
    };
    const rules = new TreeRules(tree);
    search(rules, opts());
    expect(rules.rootLog()).toEqual(['b1b5', 'a1c5', 'a1a5', 'f7f8q', 'g1g2', 'h1h2', 'e1e2']);
  });

  it('cờ tướng dùng giá quân cờ tướng (Xe hơn Pháo hơn Sĩ)', () => {
    const tree: TNode = {
      pieces: {
        a0: { side: 'w', type: 'p' },
        a1: { side: 'b', type: 'a' },
        b1: { side: 'b', type: 'r' },
        c1: { side: 'b', type: 'c' },
      },
      kids: { a0a1: leaf(0), a0c1: leaf(0), a0b1: leaf(0) },
    };
    const rules = new TreeRules(tree, 'xiangqi');
    search(rules, opts());
    expect(rules.rootLog()).toEqual(['a0b1', 'a0c1', 'a0a1']);
  });

  it('vòng sau đi trước dòng nước chính của vòng trước (cả ở gốc và tầng dưới)', () => {
    const tree: TNode = {
      kids: {
        a1a2: leaf(0, {
          kids: { a7a6: leaf(0, { kids: { a2a3: leaf(10) } }), b7b6: leaf(0, { kids: { a2a3: leaf(5) } }) },
        }),
        b1b2: leaf(50, {
          kids: {
            a7a6: leaf(60, { kids: { b2b3: leaf(60) } }),
            b7b6: leaf(40, { kids: { b2b3: leaf(40) } }),
          },
        }),
      },
    };
    const rules = new TreeRules(tree);
    const r = search(rules, opts({ depth: 3 }));
    expect(uci(r.move)).toBe('b1b2');
    // Vòng 1: a1a2, b1b2 (b1b2 tốt nhất); vòng 2, 3: b1b2 đi trước
    expect(rules.rootLog()).toEqual(['a1a2', 'b1b2', 'b1b2', 'a1a2', 'b1b2', 'a1a2']);
    // Vòng 2 dòng chính b1b2 b7b6; vòng 3 dưới b1b2 đi b7b6 trước a7a6
    const v3 = rules.log.slice(rules.log.lastIndexOf('0:b1b2'));
    expect(v3.filter((l) => l.startsWith('1:')).slice(0, 2)).toEqual(['1:b7b6', '1:a7a6']);
  });
});

describe('search: đồng hồ', () => {
  const tree: TNode = {
    kids: {
      a1a2: leaf(900, { kids: { a7a6: leaf(-500, { kids: { a2a3: leaf(-500) } }) } }),
      b1b2: leaf(100, { kids: { a7a6: leaf(100, { kids: { b2b3: leaf(-800) } }) } }),
      c1c2: leaf(0, { kids: { a7a6: leaf(0, { kids: { c2c3: leaf(0) } }) } }),
    },
  };

  it('hết giờ giữa vòng 3 thì trả nước của vòng 2 đã xong, thế cờ trả như cũ', () => {
    const probe = new TreeRules(tree);
    search(probe, opts({ depth: 2 }));
    const rules = new TreeRules(tree);
    const r = search(rules, opts({ depth: 3, clock: () => rules.plays, timeMs: probe.plays + 1 }));
    expect(r.depth).toBe(2);
    expect(uci(r.move)).toBe('b1b2');
    expect(r.score).toBe(100);
    expect(rules.fen()).toBe('tree:');
    // Có tìm vòng 3 thì đã chọn c1c2
    expect(uci(search(new TreeRules(tree), opts({ depth: 3 })).move)).toBe('c1c2');
  });

  it('hết giờ ngay vòng 1: nước tốt nhất trong các nước gốc đã xong, chưa xong nước nào thì nước đầu theo thứ tự sắp', () => {
    const rules = new TreeRules(tree);
    const r = search(rules, opts({ clock: () => rules.plays, timeMs: 2 }));
    expect(r.depth).toBe(0);
    expect(uci(r.move)).toBe('a1a2');
    expect(r.rootScores).toEqual([{ move: uciToMove('a1a2'), score: 900 }]);

    const none = search(new TreeRules(tree), opts({ timeMs: 0 }));
    expect(none).toMatchObject({ depth: 0, score: 0, rootScores: [] });
    expect(uci(none.move)).toBe('a1a2');
  });

  it('lỗi khác (không phải hết giờ) đi lên, thế cờ vẫn trả như cũ', () => {
    const rules = new TreeRules(tree);
    const boom = () => {
      throw new Error('đánh giá hỏng');
    };
    expect(() => search(rules, opts({ depth: 2, evaluate: boom }))).toThrow('đánh giá hỏng');
    expect(rules.fen()).toBe('tree:');
  });
});

describe('think: theo mức', () => {
  // Ba nước cùng an toàn, điểm sát nhau: nhiễu đổi được lựa chọn
  const close: TNode = { kids: { a1a2: leaf(10), b1b2: leaf(0), c1c2: leaf(5) } };
  const whiteScore: Record<string, number> = { a1a2: 10, b1b2: 0, c1c2: 5 };

  it('mức 6 (không nhiễu, không sơ ý) chọn đúng nước tốt nhất', () => {
    const r = think(new TreeRules(close), { level: 6, seed: 1, clock: forever, evaluate: whiteEval });
    expect(uci(r.move)).toBe('a1a2');
    expect(r.blunder).toBe(false);
  });

  it('cùng thế + mức + hạt giống → cùng nước', () => {
    const run = (seed: number) => think(new TreeRules(close), { level: 2, seed, clock: forever, evaluate: whiteEval });
    for (let seed = 0; seed < 20; seed++) expect(run(seed)).toEqual(run(seed));
  });

  it('nhiễu (mức 5: ±20, không sơ ý) làm đổi nước theo hạt giống giữa các nước sát điểm', () => {
    const picks = new Set<string | null>();
    for (let seed = 0; seed < 100; seed++) {
      const r = think(new TreeRules(close), { level: 5, seed, clock: forever, evaluate: whiteEval });
      expect(r.blunder).toBe(false);
      // điểm trả về là điểm đúng của nước chọn, không cộng nhiễu
      expect(r.score).toBe(whiteScore[uci(r.move)!]);
      picks.add(uci(r.move));
    }
    expect(picks.size).toBe(3);
  });

  it('bước sơ ý tính vào ngân sách thời gian của nước', () => {
    const mated: GameEnd = { kind: 'mate', winner: 'b' };
    const doomed = (w: number): TNode => leaf(w, { kids: { a7a6: leaf(w, { check: true, end: mated }) } });
    const tree: TNode = { kids: { a1a2: doomed(0), b1b2: doomed(0), c1c2: doomed(0) } };
    // tìm hạt giống rơi vào sơ ý (rồi không có nước an toàn): bước sơ ý đi 2 nước mỗi ứng viên
    for (let seed = 0; seed < 50; seed++) {
      const rules = new TreeRules(tree);
      const r = think(rules, { level: 1, seed, clock: () => rules.plays, evaluate: whiteEval, timeMs: 6 });
      // Bước sơ ý đi thử ứng viên rồi nước đáp (nửa nước 1); tìm kiếm vòng 1 chỉ đi nước gốc
      if (rules.log[1]?.startsWith('1:')) {
        // sơ ý đã tiêu hết 6 lượt đi thử (3 ứng viên × 2): tìm hết giờ ngay, không vượt ngân sách
        expect(r.depth).toBe(0);
        // tìm kiếm chỉ kịp đi thử một nước gốc rồi thấy hết giờ (không có ngân sách thì lẽ ra đi tiếp cả vòng)
        expect(rules.plays).toBe(7);
        return;
      }
    }
    throw new Error('không hạt giống nào rơi vào sơ ý');
  });

  it('nhiễu không lật được chênh lệch lớn hơn biên nhiễu', () => {
    const wide: TNode = { kids: { a1a2: leaf(0), b1b2: leaf(1000), c1c2: leaf(-1000) } };
    for (let seed = 0; seed < 100; seed++) {
      const r = think(new TreeRules(wide), { level: 4, seed, clock: forever, evaluate: whiteEval });
      if (!r.blunder) expect(uci(r.move)).toBe('b1b2');
    }
  });

  it('mức 1 sơ ý đúng tỉ lệ 35 % ± 5 % trên 1.000 hạt giống', () => {
    let n = 0;
    for (let seed = 0; seed < 1000; seed++) {
      const r = think(new TreeRules(close), { level: 1, seed, clock: forever, evaluate: whiteEval });
      if (r.blunder) {
        n++;
        expect(r).toMatchObject({ depth: 0, nodes: 0, rootScores: [] });
      }
    }
    expect(Math.abs(n / 1000 - 0.35)).toBeLessThanOrEqual(0.05);
  });

  it('sơ ý không chọn nước để bị chiếu hết ngay', () => {
    const mated: GameEnd = { kind: 'mate', winner: 'b' };
    const tree: TNode = {
      kids: {
        a1a2: leaf(0, { kids: { a7a6: leaf(0), b7b6: leaf(0, { check: true, end: mated }) } }),
        b1b2: leaf(-50, { kids: { a7a6: leaf(-50) } }),
      },
    };
    let blunders = 0;
    for (let seed = 0; seed < 200; seed++) {
      const r = think(new TreeRules(tree), { level: 1, seed, clock: forever, evaluate: whiteEval });
      if (r.blunder) {
        blunders++;
        expect(uci(r.move)).toBe('b1b2');
      }
    }
    expect(blunders).toBeGreaterThan(0);
  });

  it('cờ tướng: hết nước mà không bị chiếu cũng là thua ngay; cờ vua thì không', () => {
    const stuck: GameEnd = { kind: 'no-moves', winner: 'b' };
    const tree: TNode = {
      kids: {
        a1a2: leaf(0, { kids: { a7a6: leaf(0, { end: stuck }) } }),
        b1b2: leaf(-50, { kids: { a7a6: leaf(-50) } }),
      },
    };
    const blunderPicks = (variant: Variant) => {
      const picks = new Set<string | null>();
      for (let seed = 0; seed < 200; seed++) {
        const r = think(new TreeRules(tree, variant), { level: 1, seed, clock: forever, evaluate: whiteEval });
        if (r.blunder) picks.add(uci(r.move));
      }
      return [...picks].sort();
    };
    expect(blunderPicks('xiangqi')).toEqual(['b1b2']);
    // cờ vua: nước đáp không chiếu thì không xét `end()` (cờ vua chỉ thua khi bị chiếu hết)
    expect(blunderPicks('chess')).toEqual(['a1a2', 'b1b2']);
  });

  it('mọi nước đều thua ngay thì không sơ ý, đi nước tìm như thường', () => {
    const mated: GameEnd = { kind: 'mate', winner: 'b' };
    const doomed = (w: number): TNode => leaf(w, { kids: { a7a6: leaf(w, { check: true, end: mated }) } });
    const tree: TNode = { kids: { a1a2: doomed(0), b1b2: doomed(0) } };
    for (let seed = 0; seed < 30; seed++) {
      const r = think(new TreeRules(tree), { level: 1, seed, clock: forever, evaluate: whiteEval });
      expect(r.blunder).toBe(false);
      expect(r.move).not.toBeNull();
    }
  });

  it('hết giờ trước khi xong nước gốc nào: không cộng nhiễu, trả nước đầu theo thứ tự sắp', () => {
    const r = think(new TreeRules(close), { level: 5, seed: 3, clock: forever, evaluate: whiteEval, timeMs: 0 });
    expect(r).toMatchObject({ depth: 0, rootScores: [], blunder: false });
    expect(uci(r.move)).toBe('a1a2');
  });

  it('ván đã hết: không có nước', () => {
    const r = think(new TreeRules({ end: { kind: 'stalemate' } }), {
      level: 1,
      seed: 5,
      clock: forever,
      evaluate: whiteEval,
    });
    expect(r.move).toBeNull();
  });
});

describe('search trên luật cờ vua thật (thế nhỏ)', () => {
  it('thấy chiếu hết ở hàng cuối bằng Xe, thế cờ trả như cũ', () => {
    const fen = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1';
    const rules = createChessRules(fen);
    const r = search(rules, opts({ evaluate: () => 0 }));
    expect(uci(r.move)).toBe('a1a8');
    expect(r.score).toBe(MATE_SCORE - 1);
    expect(rules.fen()).toBe(fen);
  });
});
