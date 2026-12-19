import { describe, expect, it } from 'vitest';
import {
  CHESS_PIECES,
  CHESS_PIECE_NAMES,
  XIANGQI_FOREIGN_NAMES_STATUS,
  XIANGQI_PIECES,
  XIANGQI_PIECE_NAMES,
  isPieceOf,
  pieceLabel,
  pieceName,
  pieceReading,
  piecesOf,
  xiangqiGlyph,
} from './pieces';

describe('tên quân (design §3.5)', () => {
  it('mỗi loại cờ có đủ quân, bảng tên khớp danh sách quân', () => {
    expect(piecesOf('chess')).toBe(CHESS_PIECES);
    expect(piecesOf('xiangqi')).toBe(XIANGQI_PIECES);
    expect(Object.keys(CHESS_PIECE_NAMES)).toEqual([...CHESS_PIECES]);
    expect(Object.keys(XIANGQI_PIECE_NAMES)).toEqual([...XIANGQI_PIECES]);
    expect(isPieceOf('chess', 'q')).toBe(true);
    expect(isPieceOf('chess', 'c')).toBe(false);
    expect(isPieceOf('xiangqi', 'q')).toBe(false);
    expect(isPieceOf('xiangqi', 'a')).toBe(true);
  });

  it('cờ vua: tiếng Anh, katakana (CH-Q5), tiếng Việt chỉ cho lời giải thích', () => {
    expect(CHESS_PIECES.map((p) => pieceName('chess', p, 'en'))).toEqual([
      'King',
      'Queen',
      'Rook',
      'Bishop',
      'Knight',
      'Pawn',
    ]);
    expect(CHESS_PIECES.map((p) => pieceName('chess', p, 'ja', 'b'))).toEqual([
      'キング',
      'クイーン',
      'ルーク',
      'ビショップ',
      'ナイト',
      'ポーン',
    ]);
    expect(pieceName('chess', 'r', 'vi')).toBe('Xe');
    expect(pieceReading('chess', 'n', 'ja')).toBe('ナイト');
    expect(pieceReading('chess', 'n', 'en')).toBe('Knight');
    // CH-4: tên đọc của quân cờ vua là ngoại ngữ
    expect(pieceLabel('chess', 'r', 'en')).toBe('Rook');
    expect(pieceLabel('chess', 'r', 'ja')).toBe('ルーク');
  });

  it('cờ tướng: tên ngoại ngữ còn nháp; tiếng Nhật và chữ mặt quân theo bên', () => {
    expect(XIANGQI_FOREIGN_NAMES_STATUS).toBe('draft');
    expect(pieceName('xiangqi', 'r', 'vi')).toBe('Xe');
    expect(pieceName('xiangqi', 'r', 'en')).toBe('Chariot');
    expect(pieceName('xiangqi', 'k', 'ja')).toBe('帥');
    expect(pieceName('xiangqi', 'k', 'ja', 'b')).toBe('将');
    expect(pieceReading('xiangqi', 'k', 'ja', 'b')).toBe('しょう');
    expect(pieceReading('xiangqi', 'p', 'ja')).toBe('へい');
    expect(pieceReading('xiangqi', 'p', 'ja', 'b')).toBe('そつ');
    expect(xiangqiGlyph('k', 'w')).toBe('帥');
    expect(xiangqiGlyph('k', 'b')).toBe('將');
    expect(XIANGQI_PIECES.map((p) => xiangqiGlyph(p, 'w')).join('')).toBe('帥仕相俥傌炮兵');
    expect(XIANGQI_PIECES.map((p) => xiangqiGlyph(p, 'b')).join('')).toBe('將士象車馬砲卒');
    // CH-Q6: cờ tướng đọc "Xe – Chariot"
    expect(pieceLabel('xiangqi', 'r', 'en')).toBe('Xe – Chariot');
    expect(pieceLabel('xiangqi', 'p', 'ja', 'b')).toBe('Tốt – 卒');
  });

  it('mã quân không thuộc loại cờ thì báo lỗi', () => {
    expect(() => pieceName('xiangqi', 'q', 'en')).toThrow('Quân "q" không có ở xiangqi');
    expect(() => pieceReading('chess', 'c', 'ja')).toThrow('Quân "c" không có ở chess');
  });
});
