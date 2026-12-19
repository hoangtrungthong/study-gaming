import { describe, expect, it } from 'vitest';
import { createChessRules } from '../rules/chess';
import type { BoardMove, BoardRules } from '../rules/types';
import { moveToUci } from '../rules/uci';
import { CHESS_PIECE_VALUES, evalChess } from './evalChess';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const MATE = 100_000;

/**
 * Negamax alpha-beta tối giản, CHỈ dùng trong file test này để thấy hàm đánh giá + tìm nông chọn đúng nước. Tìm kiếm thật
 * là `search.ts` (việc 4.1); helper này cố ý không có đào sâu dần / tìm yên tĩnh / sắp nước. Hết nước: bị chiếu là thua
 * (trừ `ply` để ưu tiên chiếu hết sớm), không bị chiếu là hoà.
 */
function negamax(
  rules: BoardRules,
  depth: number,
  alpha = -Infinity,
  beta = Infinity,
  ply = 0,
): { score: number; move?: BoardMove } {
  const moves = rules.moves();
  if (moves.length === 0) return { score: rules.inCheck() ? -MATE + ply : 0 };
  if (depth === 0) return { score: evalChess(rules) };
  let best: { score: number; move?: BoardMove } = { score: -Infinity };
  for (const m of moves) {
    rules.play(m);
    const score = -negamax(rules, depth - 1, -beta, -alpha, ply + 1).score;
    rules.undo();
    if (score > best.score) best = { score, move: m };
    alpha = Math.max(alpha, score);
    if (alpha >= beta) break;
  }
  return best;
}

const bestUci = (fen: string, depth: number) => {
  const found = negamax(createChessRules(fen), depth);
  return { uci: moveToUci(found.move!), score: found.score };
};

describe('evalChess: điểm tĩnh', () => {
  it('thế mở đầu cân bằng, cả hai lượt đều 0', () => {
    expect(evalChess(createChessRules(START))).toBe(0);
    expect(evalChess(createChessRules(START.replace(' w ', ' b ')))).toBe(0);
  });

  it('điểm theo phía bên tới lượt: đổi lượt thì đổi dấu', () => {
    // Trắng hơn một Hậu
    const fen = '4k3/8/8/8/8/8/8/3QK3';
    const white = evalChess(createChessRules(`${fen} w - - 0 1`));
    expect(white).toBeGreaterThan(CHESS_PIECE_VALUES.q - 100);
    expect(evalChess(createChessRules(`${fen} b - - 0 1`))).toBe(-white);
  });

  it('đối xứng màu: lật bàn và đổi màu quân thì điểm cho bên tới lượt giữ nguyên', () => {
    const white = createChessRules('r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4');
    const black = createChessRules('rnbqk2r/pppp1ppp/5n2/2b1p3/4P3/2N2N2/PPPP1PPP/R1BQKB1R b KQkq - 4 4');
    expect(evalChess(black)).toBe(evalChess(white));
    // Vua lệch cột, phần trộn Vua ra số lẻ .5: làm tròn phải đối xứng
    const odd = createChessRules('3qk2r/K7/8/8/8/8/8/3Q3R w - - 0 1');
    const oddMirror = createChessRules('3q3r/8/8/8/8/8/k7/3QK2R b - - 0 1');
    expect(evalChess(oddMirror)).toBe(evalChess(odd));
  });

  it('Mã ở giữa bàn hơn Mã ở góc', () => {
    const center = evalChess(createChessRules('4k3/8/8/8/3N4/8/8/4K3 w - - 0 1'));
    const corner = evalChess(createChessRules('4k3/8/8/8/8/8/8/N3K3 w - - 0 1'));
    expect(center - corner).toBeGreaterThanOrEqual(50);
  });

  it('Tốt gần hàng phong cấp giá hơn Tốt ở hàng 2', () => {
    const far = evalChess(createChessRules('4k3/P7/8/8/8/8/8/4K3 w - - 0 1'));
    const near = evalChess(createChessRules('4k3/8/8/8/8/8/P7/4K3 w - - 0 1'));
    expect(far).toBeGreaterThan(near + 40);
  });

  it('Vua: trung cuộc thích nấp ở g1, tàn cuộc thích ra giữa bàn', () => {
    // Đủ quân lớn: Vua ở g1 hơn Vua ở e4
    const midG1 = evalChess(createChessRules('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQ1RK1 w kq - 0 1'));
    const midE4 = evalChess(createChessRules('rnbqkbnr/pppppppp/8/8/4K3/8/PPPPPPPP/RNBQ1R2 w kq - 0 1'));
    expect(midG1).toBeGreaterThan(midE4 + 40);
    // Chỉ còn Vua + Tốt: Vua ở e4 hơn Vua ở g1
    const endG1 = evalChess(createChessRules('4k3/pppp4/8/8/8/8/PPPP4/6K1 w - - 0 1'));
    const endE4 = evalChess(createChessRules('4k3/pppp4/8/8/4K3/8/PPPP4/8 w - - 0 1'));
    expect(endE4).toBeGreaterThan(endG1 + 30);
  });

  it('thừa quân lớn sau phong cấp (độ trung cuộc > 24) vẫn chỉ dùng bảng Vua trung cuộc', () => {
    // Trắng có thêm Hậu a2 nên độ trung cuộc là 26; Vua e1 → g1 phải cộng đúng chênh lệch của bảng trung cuộc (0 → 26)
    const e1 = evalChess(createChessRules('rnbqkbnr/pppppppp/8/8/8/8/QPPPPPPP/RNBQK2R w kq - 0 1'));
    const g1 = evalChess(createChessRules('rnbqkbnr/pppppppp/8/8/8/8/QPPPPPPP/RNBQ1RK1 w kq - 0 1'));
    const rookShift = 4 - -2; // Xe h1 → f1 theo bảng Xe
    expect(g1 - e1).toBe(26 + rookShift);
    expect(Number.isInteger(g1)).toBe(true);
  });

  it('không chấm loại cờ khác', () => {
    const fake = { ...createChessRules(), variant: 'xiangqi' } as BoardRules;
    expect(() => evalChess(fake)).toThrow(/chỉ chấm cờ vua/);
  });

  it('không đổi thế cờ', () => {
    const rules = createChessRules(START);
    evalChess(rules);
    expect(rules.fen()).toBe(START);
  });
});

describe('evalChess + tìm nông (negamax trong file test)', () => {
  it('ra quân ở nước đầu: Tốt giữa hoặc Mã vào giữa, không đi quân ra mép', () => {
    expect(['e2e4', 'd2d4', 'b1c3', 'g1f3']).toContain(bestUci(START, 1).uci);
  });

  it('chiếu hết 1 nước (hàng cuối), cả hai bên', () => {
    expect(bestUci('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 1)).toEqual({ uci: 'a1a8', score: MATE - 1 });
    expect(bestUci('r5k1/8/8/8/8/8/5PPP/6K1 b - - 0 1', 1)).toEqual({ uci: 'a8a1', score: MATE - 1 });
  });

  it('chiếu hết 2 nước (hai Xe dồn Vua), độ sâu 3', () => {
    const fen = '4k3/8/8/8/8/8/1R6/R6K w - - 0 1';
    // Không có chiếu hết 1 nước: độ sâu 1 không thấy điểm chiếu hết
    expect(bestUci(fen, 1).score).toBeLessThan(MATE - 100);
    const found = bestUci(fen, 3);
    expect(found.score).toBe(MATE - 3);
    expect(['a1a7', 'b2b7']).toContain(found.uci);
  });

  it('ăn quân treo', () => {
    expect(bestUci('4k3/8/8/3n4/8/8/8/3QK3 w - - 0 1', 2).uci).toBe('d1d5');
  });

  it('không ăn Tốt có bảo vệ bằng Xe khi nhìn đủ 2 nửa nước', () => {
    const fen = '4k3/8/2p5/3p4/8/8/8/3RK3 w - - 0 1';
    // Một nửa nước: chỉ thấy được Tốt
    expect(bestUci(fen, 1).uci).toBe('d1d5');
    expect(bestUci(fen, 2).uci).not.toBe('d1d5');
  });
});
