import { describe, expect, it } from 'vitest';
import { parseSmallFen, playSmall, smallFen, smallMoves, type SmallBoard } from './small';
import type { BoardSize, ChessPieceCode } from './types';

const SIZES: BoardSize[] = [4, 5, 6];

/** Bàn chỉ có một quân ở `sq` (chữ hoa = Trắng). */
function lone(size: BoardSize, sq: string, ch: string): SmallBoard {
  const board = parseSmallFen(Array(size).fill(String(size)).join('/'), size);
  board.pieces.set(sq, { side: ch === ch.toLowerCase() ? 'b' : 'w', type: ch.toLowerCase() as ChessPieceCode });
  return board;
}

const movesOf = (board: SmallBoard, sq: string) => smallMoves(board, sq).sort();

describe('FEN bàn nhỏ', () => {
  it('đọc quân hai bên, a1 ở góc dưới trái', () => {
    const board = parseSmallFen('k3/1R2/4/3p', 4);
    expect(board.size).toBe(4);
    expect([...board.pieces.entries()].sort()).toEqual([
      ['a4', { side: 'b', type: 'k' }],
      ['b3', { side: 'w', type: 'r' }],
      ['d1', { side: 'b', type: 'p' }],
    ]);
  });

  it('viết lại đúng FEN ban đầu trên mọi cỡ', () => {
    for (const [fen, size] of [
      ['k3/1R2/4/3p', 4],
      ['5/2Q2/5/5/N3b', 5],
      ['KQRBNP/6/6/6/6/kqrbnp', 6],
      ['4/4/4/4', 4],
    ] as const) {
      expect(smallFen(parseSmallFen(fen, size))).toBe(fen);
    }
  });

  it('FEN sai thì ném lỗi', () => {
    expect(() => parseSmallFen('4/4/4', 4)).toThrow('4 hàng');
    expect(() => parseSmallFen('4/4/4/3', 4)).toThrow('đủ 4 ô');
    expect(() => parseSmallFen('4/4/4/32', 4)).toThrow('đủ 4 ô');
    expect(() => parseSmallFen('4/4/4/4R', 4)).toThrow('dài quá');
    expect(() => parseSmallFen('4/4/4/3x', 4)).toThrow('Quân lạ');
    expect(() => parseSmallFen('4/4/4/0K3', 4)).toThrow('Số ô trống');
    expect(() => parseSmallFen('5/5/5/5/6', 5)).toThrow('Số ô trống');
  });
});

describe('cách đi từng quân trên bàn trống', () => {
  it('Xe đi hết hàng và cột', () => {
    expect(movesOf(lone(4, 'a1', 'R'), 'a1')).toEqual(['a2', 'a3', 'a4', 'b1', 'c1', 'd1']);
    expect(movesOf(lone(5, 'c3', 'R'), 'c3')).toEqual(['a3', 'b3', 'c1', 'c2', 'c4', 'c5', 'd3', 'e3']);
    expect(movesOf(lone(6, 'f6', 'r'), 'f6')).toEqual(['a6', 'b6', 'c6', 'd6', 'e6', 'f1', 'f2', 'f3', 'f4', 'f5']);
  });

  it('Tượng đi hết đường chéo', () => {
    expect(movesOf(lone(4, 'b2', 'B'), 'b2')).toEqual(['a1', 'a3', 'c1', 'c3', 'd4']);
    expect(movesOf(lone(5, 'c3', 'B'), 'c3')).toEqual(['a1', 'a5', 'b2', 'b4', 'd2', 'd4', 'e1', 'e5']);
    expect(movesOf(lone(6, 'a1', 'B'), 'a1')).toEqual(['b2', 'c3', 'd4', 'e5', 'f6']);
  });

  it('Hậu = Xe + Tượng', () => {
    expect(movesOf(lone(4, 'a1', 'Q'), 'a1')).toEqual(['a2', 'a3', 'a4', 'b1', 'b2', 'c1', 'c3', 'd1', 'd4']);
    for (const size of SIZES) {
      const at = size === 4 ? 'b2' : 'c3';
      const q = movesOf(lone(size, at, 'Q'), at);
      expect(q).toEqual([...movesOf(lone(size, at, 'R'), at), ...movesOf(lone(size, at, 'B'), at)].sort());
    }
  });

  it('Vua đi một ô mọi hướng, ở góc chỉ còn 3 ô', () => {
    expect(movesOf(lone(4, 'a1', 'K'), 'a1')).toEqual(['a2', 'b1', 'b2']);
    expect(movesOf(lone(5, 'c3', 'K'), 'c3')).toEqual(['b2', 'b3', 'b4', 'c2', 'c4', 'd2', 'd3', 'd4']);
    expect(movesOf(lone(6, 'f6', 'k'), 'f6')).toEqual(['e5', 'e6', 'f5']);
  });

  it('Mã nhảy chữ L, không ra ngoài bàn', () => {
    expect(movesOf(lone(4, 'a1', 'N'), 'a1')).toEqual(['b3', 'c2']);
    expect(movesOf(lone(5, 'c3', 'N'), 'c3')).toEqual(['a2', 'a4', 'b1', 'b5', 'd1', 'd5', 'e2', 'e4']);
    expect(movesOf(lone(6, 'b2', 'n'), 'b2')).toEqual(['a4', 'c4', 'd1', 'd3']);
  });

  it('Tốt Trắng đi lên một ô, Tốt Đen đi xuống; ở hàng cuối thì đứng yên', () => {
    expect(movesOf(lone(4, 'b2', 'P'), 'b2')).toEqual(['b3']);
    expect(movesOf(lone(5, 'c3', 'p'), 'c3')).toEqual(['c2']);
    expect(movesOf(lone(6, 'a1', 'P'), 'a1')).toEqual(['a2']);
    expect(movesOf(lone(4, 'b4', 'P'), 'b4')).toEqual([]);
    expect(movesOf(lone(6, 'f1', 'p'), 'f1')).toEqual([]);
  });

  it('ô không có quân thì không có nước', () => {
    for (const size of SIZES) expect(smallMoves(lone(size, 'a1', 'R'), 'b2')).toEqual([]);
  });

  it('bàn dựng tay có ô viết sai thì quân ở đó không có nước (không quét mãi)', () => {
    for (const sq of ['a', 'ax', 'z1', 'a9']) expect(smallMoves(lone(4, sq, 'R'), sq)).toEqual([]);
  });
});

describe('quân chặn và ăn', () => {
  it('Xe, Tượng, Hậu dừng trước quân cùng bên, ăn quân khác bên rồi dừng', () => {
    // Xe a1: b1 là quân mình (chặn), a3 là quân Đen (ăn được, chặn a4)
    const board = parseSmallFen('4/p3/4/RN2', 4);
    expect(movesOf(board, 'a1')).toEqual(['a2', 'a3']);
    const blocked = parseSmallFen('5/3n1/5/1P3/B4', 5);
    expect(movesOf(blocked, 'a1')).toEqual([]);
    const bishop = parseSmallFen('5/3n1/5/5/B4', 5);
    expect(movesOf(bishop, 'a1')).toEqual(['b2', 'c3', 'd4']);
    const queen = parseSmallFen('6/6/3r2/6/6/Q1K3', 6);
    expect(movesOf(queen, 'a1')).toEqual(['a2', 'a3', 'a4', 'a5', 'a6', 'b1', 'b2', 'c3', 'd4']);
  });

  it('Vua, Mã không đi vào ô quân mình, ăn được quân khác bên', () => {
    const king = parseSmallFen('4/4/Pp2/K3', 4);
    expect(movesOf(king, 'a1')).toEqual(['b1', 'b2']);
    const knight = parseSmallFen('5/5/1P1p1/5/2N2', 5);
    expect(movesOf(knight, 'c1')).toEqual(['a2', 'd3', 'e2']);
  });

  it('Tốt không đi thẳng vào ô có quân, chỉ ăn chéo quân khác bên', () => {
    const board = parseSmallFen('6/6/6/1pP3/1P4/6', 6);
    // b2: ô trước b3 có quân Đen (không đi thẳng được), c3 là quân Trắng (không ăn), a3 trống (không đi chéo)
    expect(movesOf(board, 'b2')).toEqual([]);
    // Tốt Đen b3: b2 có quân nên không đi thẳng, a2 và c2 trống nên không ăn chéo
    expect(movesOf(board, 'b3')).toEqual([]);
    const capture = parseSmallFen('4/p1p1/1P2/4', 4);
    expect(movesOf(capture, 'b2')).toEqual(['a3', 'b3', 'c3']);
    expect(movesOf(capture, 'a3')).toEqual(['a2', 'b2']);
  });
});

describe('đi một nước', () => {
  it('trả bàn mới, không sửa bàn cũ; ăn quân thì quân bị ăn mất', () => {
    const board = parseSmallFen('4/p3/4/R3', 4);
    const next = playSmall(board, 'a1', 'a3');
    expect(smallFen(next)).toBe('4/R3/4/4');
    expect(smallFen(board)).toBe('4/p3/4/R3');
  });

  it('nước không hợp lệ thì ném lỗi', () => {
    const board = parseSmallFen('4/4/4/R3', 4);
    expect(() => playSmall(board, 'a1', 'b2')).toThrow('a1b2');
    expect(() => playSmall(board, 'c3', 'c4')).toThrow();
  });
});
