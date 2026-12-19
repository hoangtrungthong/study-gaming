import { describe, expect, it } from 'vitest';
import {
  BOARD_MAX_WIDTH,
  boardShape,
  CELL_MIN,
  cellSize,
  fromView,
  isLightSquare,
  movesFrom,
  parsePlacement,
  parseSquare,
  puzzleSide,
  sideToMove,
  SMALL_CELL_MAX,
  squareName,
  toView,
  viewRows,
} from './geometry';
import { pieceGlyph, RIVER_TEXT } from './glyphs';

const CHESS_START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const XIANGQI_START = 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1';

const chess = boardShape('chess');
const xiangqi = boardShape('xiangqi');

describe('khung bàn', () => {
  it('cờ vua 8 × 8 ô, cờ tướng 9 × 10 giao điểm, bàn nhỏ size × size ô', () => {
    expect(chess).toEqual({ variant: 'chess', cols: 8, rows: 8, kind: 'squares', small: false });
    expect(xiangqi).toEqual({ variant: 'xiangqi', cols: 9, rows: 10, kind: 'points', small: false });
    expect(boardShape('chess', 5)).toEqual({ variant: 'chess', cols: 5, rows: 5, kind: 'squares', small: true });
  });

  it('bàn mảnh cờ tướng chưa có định dạng thì báo lỗi', () => {
    expect(() => boardShape('xiangqi', 4)).toThrow(/3\.3/);
  });
});

describe('tên ô', () => {
  it('cờ vua đếm hàng từ 1, cờ tướng từ 0', () => {
    expect(squareName(chess, 0, 0)).toBe('a1');
    expect(squareName(chess, 4, 3)).toBe('e4');
    expect(squareName(xiangqi, 0, 0)).toBe('a0');
    expect(squareName(xiangqi, 8, 9)).toBe('i9');
  });

  it('đọc ô; ô ngoài bàn hoặc viết sai là null', () => {
    expect(parseSquare(chess, 'e4')).toEqual({ file: 4, rank: 3 });
    expect(parseSquare(xiangqi, 'i9')).toEqual({ file: 8, rank: 9 });
    expect(parseSquare(chess, 'i1')).toBeNull();
    expect(parseSquare(chess, 'a9')).toBeNull();
    expect(parseSquare(chess, 'a0')).toBeNull();
    expect(parseSquare(xiangqi, 'a10')).toBeNull();
    expect(parseSquare(chess, 'z1')).toBeNull();
    expect(parseSquare(boardShape('chess', 4), 'e1')).toBeNull();
  });
});

describe('ô ↔ vị trí trên màn, lật bàn', () => {
  it('Trắng ở dưới: a1 góc dưới trái, h8 góc trên phải', () => {
    expect(toView(chess, 'a1', 'w')).toEqual({ row: 7, col: 0 });
    expect(toView(chess, 'h8', 'w')).toEqual({ row: 0, col: 7 });
  });

  it('Đen ở dưới: bàn xoay 180°, a1 góc trên phải, h8 góc dưới trái (CH-Q36)', () => {
    expect(toView(chess, 'a1', 'b')).toEqual({ row: 0, col: 7 });
    expect(toView(chess, 'h8', 'b')).toEqual({ row: 7, col: 0 });
  });

  it('fromView là ngược của toView ở mọi ô, cả hai hướng, cả cờ tướng', () => {
    for (const shape of [chess, xiangqi, boardShape('chess', 4)]) {
      for (const side of ['w', 'b'] as const) {
        for (const row of viewRows(shape, side)) {
          for (const sq of row) expect(fromView(shape, toView(shape, sq, side)!, side)).toBe(sq);
        }
      }
    }
  });

  it('ô sai thì toView là null', () => {
    expect(toView(chess, 'x9', 'w')).toBeNull();
  });

  it('viewRows vẽ từ hàng trên cùng, trái sang phải', () => {
    const rows = viewRows(boardShape('chess', 4), 'w');
    expect(rows[0]).toEqual(['a4', 'b4', 'c4', 'd4']);
    expect(rows[3]).toEqual(['a1', 'b1', 'c1', 'd1']);
    expect(viewRows(xiangqi, 'w')[9]![0]).toBe('a0');
    expect(viewRows(boardShape('chess', 4), 'b')[0]).toEqual(['d1', 'c1', 'b1', 'a1']);
  });

  it('a1 là ô tối, h1 là ô sáng', () => {
    expect(isLightSquare(chess, 'a1')).toBe(false);
    expect(isLightSquare(chess, 'h1')).toBe(true);
    expect(isLightSquare(chess, 'x1')).toBe(false);
  });
});

describe('đọc FEN', () => {
  it('thế mở đầu cờ vua đủ 32 quân đúng chỗ', () => {
    const p = parsePlacement(chess, CHESS_START);
    expect(p.size).toBe(32);
    expect(p.get('e1')).toEqual({ side: 'w', type: 'k' });
    expect(p.get('d8')).toEqual({ side: 'b', type: 'q' });
    expect(p.get('e4')).toBeUndefined();
  });

  it('thế mở đầu cờ tướng đủ 32 quân, Đỏ ở hàng 0', () => {
    const p = parsePlacement(xiangqi, XIANGQI_START);
    expect(p.size).toBe(32);
    expect(p.get('e0')).toEqual({ side: 'w', type: 'k' });
    expect(p.get('b2')).toEqual({ side: 'w', type: 'c' });
    expect(p.get('e9')).toEqual({ side: 'b', type: 'k' });
    expect(p.get('a6')).toEqual({ side: 'b', type: 'p' });
  });

  it('FEN rút gọn của bàn nhỏ (chỉ phần xếp quân)', () => {
    const p = parsePlacement(boardShape('chess', 4), '4/1R2/4/3p');
    expect([...p]).toEqual([
      ['b3', { side: 'w', type: 'r' }],
      ['d1', { side: 'b', type: 'p' }],
    ]);
  });

  it('FEN sai thì báo lỗi: thiếu hàng, hàng dài / ngắn, quân lạ', () => {
    expect(() => parsePlacement(chess, '8/8')).toThrow(/8 hàng/);
    expect(() => parsePlacement(chess, '9/8/8/8/8/8/8/8')).toThrow(/đủ 8 ô/);
    expect(() => parsePlacement(chess, 'ppppppppp/8/8/8/8/8/8/8')).toThrow(/dài quá/);
    expect(() => parsePlacement(chess, '7/8/8/8/8/8/8/8')).toThrow(/đủ 8 ô/);
    expect(() => parsePlacement(chess, 'c7/8/8/8/8/8/8/8')).toThrow(/Quân lạ/);
    expect(() => parsePlacement(xiangqi, 'q8/9/9/9/9/9/9/9/9/9')).toThrow(/Quân lạ/);
  });

  it('bên tới lượt; FEN rút gọn coi như Trắng', () => {
    expect(sideToMove(CHESS_START)).toBe('w');
    expect(sideToMove('8/8/8/8/8/8/8/8 b - - 0 1')).toBe('b');
    expect(sideToMove('4/4/4/4')).toBe('w');
  });

  it('bên giải câu đố ở dưới: Lichess (đối phương đi trước) thì là bên không tới lượt (CH-Q36)', () => {
    expect(puzzleSide('8/8/8/8/8/8/8/8 w - - 0 1', true)).toBe('b');
    expect(puzzleSide('8/8/8/8/8/8/8/8 b - - 0 1', true)).toBe('w');
    expect(puzzleSide('8/8/8/8/8/8/8/8 b - - 0 1', false)).toBe('b');
  });
});

describe('cỡ ô theo khổ màn (ngoại lệ UI-7)', () => {
  it('điện thoại dọc 390 × 844: bàn rộng hết chiều ngang, ô cờ vua 44–50 px', () => {
    const c = cellSize(chess, 390, 844, 220);
    expect(c).toBeGreaterThanOrEqual(44);
    expect(c).toBeLessThanOrEqual(50);
    expect(c * 8).toBeLessThanOrEqual(390);
  });

  it('máy tính: bàn đầy đủ rộng tối đa 560 px, không cao quá phần còn lại', () => {
    expect(cellSize(chess, 1280, 2000, 220) * 8).toBeLessThanOrEqual(BOARD_MAX_WIDTH);
    expect(cellSize(chess, 1280, 800, 220) * 8).toBeLessThanOrEqual(800 - 220);
    expect(cellSize(xiangqi, 1280, 800, 220) * 10).toBeLessThanOrEqual(800 - 220);
  });

  it('bàn nhỏ ô ≥ 80 px khi đủ chỗ, tối đa SMALL_CELL_MAX', () => {
    expect(cellSize(boardShape('chess', 4), 390, 844, 220)).toBeGreaterThanOrEqual(80);
    expect(cellSize(boardShape('chess', 4), 1280, 1200, 220)).toBe(SMALL_CELL_MAX);
  });

  it('khung quá hẹp thì ô không nhỏ hơn CELL_MIN', () => {
    expect(cellSize(chess, 100, 100, 220)).toBe(CELL_MIN);
  });
});

describe('nước đi, mặt quân', () => {
  it('lọc nước theo ô đi', () => {
    const moves = [
      { from: 'e2', to: 'e4' },
      { from: 'g1', to: 'f3' },
      { from: 'e2', to: 'e3' },
    ];
    expect(movesFrom(moves, 'e2').map((m) => m.to)).toEqual(['e4', 'e3']);
  });

  it('cờ vua: cùng một ký hiệu đặc cho hai bên, kèm ký tự chọn kiểu chữ (không thành emoji)', () => {
    expect(pieceGlyph('chess', 'w', 'n')).toBe('♞︎');
    expect(pieceGlyph('chess', 'b', 'n')).toBe('♞︎');
    expect(pieceGlyph('chess', 'w', 'p')).toBe('♟︎');
  });

  it('cờ tướng: chữ Hán bộ truyền thống, Đỏ và Đen khác chữ (CH-Q32)', () => {
    expect(['k', 'a', 'b', 'r', 'n', 'c', 'p'].map((t) => pieceGlyph('xiangqi', 'w', t as never)).join('')).toBe(
      '帥仕相俥傌炮兵',
    );
    expect(['k', 'a', 'b', 'r', 'n', 'c', 'p'].map((t) => pieceGlyph('xiangqi', 'b', t as never)).join('')).toBe(
      '將士象車馬砲卒',
    );
    expect(RIVER_TEXT.join('')).toBe('楚河漢界');
  });

  it('quân không có ở loại cờ đó thì báo lỗi', () => {
    expect(() => pieceGlyph('chess', 'w', 'c')).toThrow();
    expect(() => pieceGlyph('xiangqi', 'w', 'q')).toThrow();
  });
});
