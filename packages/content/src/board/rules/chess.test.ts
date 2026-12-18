import { describe, expect, it } from 'vitest';
import { createChessRules } from './chess';
import type { BoardRules } from './types';
import { moveToUci, uciToMove } from './uci';

/** Đếm nút perft qua chính giao diện `BoardRules` (moves / play / undo), để kiểm cả lớp bọc. */
function perft(rules: BoardRules, depth: number): number {
  const moves = rules.moves();
  if (depth === 1) return moves.length;
  let nodes = 0;
  for (const m of moves) {
    rules.play(m);
    nodes += perft(rules, depth - 1);
    rules.undo();
  }
  return nodes;
}

/** Đi lần lượt các nước UCI. */
function playAll(rules: BoardRules, ...ucis: string[]) {
  return ucis.map((u) => rules.play(uciToMove(u)));
}

const sorted = (rules: BoardRules, from?: string) => rules.moves(from).map(moveToUci).sort();

describe('perft (số nút đã biết, chessprogramming.org/Perft_Results)', () => {
  const cases: [string, string, number[]][] = [
    ['thế mở đầu', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', [20, 400, 8902]],
    ['Kiwipete', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
    ['thế 3 (qua đường, chiếu ngang)', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812]],
    [
      'thế 4 (phong cấp, nhập thành)',
      'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1',
      [6, 264, 9467],
    ],
    ['thế 5', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
  ];
  // `moves()` của lớp bọc dùng nước dạng đầy đủ của chess.js (mỗi nước tính sẵn FEN sau nước), chậm hơn perft gốc của
  // thư viện khoảng 30 lần: Kiwipete độ sâu 3 mất cỡ 10 giây, nên cho mỗi ca 60 giây
  for (const [name, fen, counts] of cases) {
    it(`${name}: độ sâu 1–3`, { timeout: 60_000 }, () => {
      const rules = createChessRules(fen);
      expect(counts.map((_, i) => perft(rules, i + 1))).toEqual(counts);
      // perft đi rồi lùi hết: thế cờ trở lại như cũ
      expect(rules.fen()).toBe(fen);
      expect(rules.history()).toEqual([]);
    });
  }
});

describe('thế cờ, lượt, quân', () => {
  it('thiếu FEN thì là thế mở đầu, Trắng đi trước', () => {
    const rules = createChessRules();
    expect(rules.variant).toBe('chess');
    expect(rules.fen()).toBe('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    expect(rules.turn()).toBe('w');
    expect(rules.pieceAt('e1')).toEqual({ side: 'w', type: 'k' });
    expect(rules.pieceAt('d8')).toEqual({ side: 'b', type: 'q' });
    expect(rules.pieceAt('e4')).toBeNull();
  });

  it('FEN sai thì ném lỗi', () => {
    expect(() => createChessRules('8/8/8/8/8/8/8/8 w - - 0 1')).toThrow();
  });

  it('lọc nước theo ô đi; ô trống hoặc ô lạ không có nước', () => {
    const rules = createChessRules();
    expect(sorted(rules, 'g1')).toEqual(['g1f3', 'g1h3']);
    expect(rules.moves('e4')).toEqual([]);
    expect(rules.moves('z9')).toEqual([]);
  });

  it('nước sai thì ném lỗi, thế cờ giữ nguyên', () => {
    const rules = createChessRules();
    const before = rules.fen();
    expect(() => rules.play({ from: 'e2', to: 'e5' })).toThrow();
    expect(rules.fen()).toBe(before);
    expect(rules.history()).toEqual([]);
  });

  it('ghi lịch sử, đổi lượt, lùi được; lùi khi hết lịch sử thì không làm gì', () => {
    const rules = createChessRules();
    const [e4, d5, exd5] = playAll(rules, 'e2e4', 'd7d5', 'e4d5');
    expect(e4).toEqual({ from: 'e2', to: 'e4', side: 'w', piece: 'p', check: false });
    expect(d5!.side).toBe('b');
    expect(exd5).toEqual({ from: 'e4', to: 'd5', side: 'w', piece: 'p', captured: 'p', check: false });
    expect(rules.turn()).toBe('b');
    expect(rules.history().map(moveToUci)).toEqual(['e2e4', 'd7d5', 'e4d5']);
    // history() trả bản sao: sửa bản sao không đổi lịch sử
    rules.history().pop();
    expect(rules.history()).toHaveLength(3);
    rules.undo();
    rules.undo();
    rules.undo();
    rules.undo();
    expect(rules.history()).toEqual([]);
    expect(rules.fen()).toBe(createChessRules().fen());
  });

  it('chiếu: nước chiếu có `check`, bên bị chiếu `inCheck`, chỉ còn nước thoát chiếu', () => {
    const rules = createChessRules('4k3/8/8/8/8/8/8/R3K3 w - - 0 1');
    expect(rules.inCheck()).toBe(false);
    const [check] = playAll(rules, 'a1a8');
    expect(check!.check).toBe(true);
    expect(rules.inCheck()).toBe(true);
    expect(sorted(rules)).toEqual(['e8d7', 'e8e7', 'e8f7']);
    expect(rules.end()).toBeNull();
  });
});

describe('nhập thành', () => {
  const FEN = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';

  it('hai cánh, cả Xe cùng dời; lùi thì về chỗ cũ', () => {
    const rules = createChessRules(FEN);
    expect(sorted(rules, 'e1')).toEqual(expect.arrayContaining(['e1c1', 'e1g1']));
    const [short] = playAll(rules, 'e1g1');
    expect(short).toMatchObject({ piece: 'k', castle: 'k' });
    expect(rules.pieceAt('f1')).toEqual({ side: 'w', type: 'r' });
    expect(rules.pieceAt('h1')).toBeNull();
    const [long] = playAll(rules, 'e8c8');
    expect(long).toMatchObject({ side: 'b', castle: 'q' });
    expect(rules.pieceAt('d8')).toEqual({ side: 'b', type: 'r' });
    rules.undo();
    rules.undo();
    expect(rules.fen()).toBe(FEN);
  });

  it('không nhập thành qua ô bị khống chế, khi đang bị chiếu, hoặc khi Vua đã đi', () => {
    // Xe Đen ở f8 khống chế f1: cánh Vua bị cấm, cánh Hậu vẫn được
    const through = createChessRules('4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1');
    expect(sorted(through, 'e1')).toContain('e1c1');
    expect(sorted(through, 'e1')).not.toContain('e1g1');
    // Xe Đen ở e8 chiếu Vua Trắng
    const checked = createChessRules('4r1k1/8/8/8/8/8/8/R3K2R w KQ - 0 1');
    expect(sorted(checked, 'e1')).not.toContain('e1g1');
    expect(sorted(checked, 'e1')).not.toContain('e1c1');
    // Vua đi rồi về: mất quyền nhập thành
    const moved = createChessRules(FEN);
    playAll(moved, 'e1f1', 'e8f8', 'f1e1', 'f8e8');
    expect(sorted(moved, 'e1')).not.toContain('e1g1');
    expect(sorted(moved, 'e1')).not.toContain('e1c1');
  });
});

describe('bắt tốt qua đường', () => {
  it('chỉ ngay sau nước tốt đi hai ô; quân bị ăn không nằm ở ô đến', () => {
    const rules = createChessRules('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1');
    playAll(rules, 'd7d5');
    expect(sorted(rules, 'e5')).toEqual(['e5d6', 'e5e6']);
    const [ep] = playAll(rules, 'e5d6');
    expect(ep).toEqual({ from: 'e5', to: 'd6', side: 'w', piece: 'p', captured: 'p', check: false, enPassant: true });
    expect(rules.pieceAt('d5')).toBeNull();
    expect(rules.pieceAt('d6')).toEqual({ side: 'w', type: 'p' });
  });

  it('để một nước trôi qua thì mất quyền bắt', () => {
    const rules = createChessRules('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1');
    playAll(rules, 'd7d5', 'e1e2', 'e8e7');
    expect(sorted(rules, 'e5')).toEqual(['e5e6']);
  });
});

describe('phong cấp', () => {
  const FEN = '1r2k3/P7/8/8/8/8/8/4K3 w - - 0 1';

  it('mỗi ô đến có đủ 4 quân phong cấp, kể cả khi ăn quân', () => {
    const rules = createChessRules(FEN);
    expect(sorted(rules, 'a7')).toEqual(['a7a8b', 'a7a8n', 'a7a8q', 'a7a8r', 'a7b8b', 'a7b8n', 'a7b8q', 'a7b8r']);
  });

  it('phong Mã khi ăn quân; thiếu quân phong cấp thì là nước sai', () => {
    const rules = createChessRules(FEN);
    expect(() => rules.play({ from: 'a7', to: 'a8' })).toThrow();
    // Có quân phong cấp ở nước không phong cấp cũng là nước sai, thế cờ giữ nguyên
    expect(() => rules.play({ from: 'e1', to: 'e2', promotion: 'q' })).toThrow('e1e2q');
    expect(rules.fen()).toBe(FEN);
    const [promo] = playAll(rules, 'a7b8n');
    expect(promo).toEqual({ from: 'a7', to: 'b8', promotion: 'n', side: 'w', piece: 'p', captured: 'r', check: false });
    expect(rules.pieceAt('b8')).toEqual({ side: 'w', type: 'n' });
    rules.undo();
    expect(rules.pieceAt('a7')).toEqual({ side: 'w', type: 'p' });
  });

  it('phong Hậu chiếu', () => {
    const rules = createChessRules('4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
    expect(rules.play(uciToMove('a7a8q')).check).toBe(true);
  });
});

describe('kết thúc ván', () => {
  it('chiếu hết: bên vừa đi thắng', () => {
    const rules = createChessRules();
    playAll(rules, 'f2f3', 'e7e5', 'g2g4', 'd8h4');
    expect(rules.end()).toEqual({ kind: 'mate', winner: 'b' });
    expect(rules.moves()).toEqual([]);
    const white = createChessRules('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1');
    playAll(white, 'a1a8');
    expect(white.end()).toEqual({ kind: 'mate', winner: 'w' });
  });

  it('chiếu hết đúng nước thứ 100 không ăn quân vẫn là thắng, không phải hoà 50 nước', () => {
    const rules = createChessRules('7k/8/6K1/8/8/8/8/R7 w - - 99 80');
    playAll(rules, 'a1a8');
    expect(rules.end()).toEqual({ kind: 'mate', winner: 'w' });
  });

  it('hoà vì hết nước đi (không bị chiếu)', () => {
    const rules = createChessRules('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    expect(rules.inCheck()).toBe(false);
    expect(rules.end()).toEqual({ kind: 'stalemate' });
  });

  it('hoà vì thiếu quân chiếu hết (Vua với Vua, Vua + Tượng với Vua); Vua + Xe thì chưa', () => {
    expect(createChessRules('8/8/8/8/8/8/8/k6K w - - 0 1').end()).toEqual({ kind: 'material' });
    expect(createChessRules('8/8/8/8/8/8/8/k5BK w - - 0 1').end()).toEqual({ kind: 'material' });
    // Ăn quân cuối cùng của đối phương thì thành thiếu quân
    const rules = createChessRules('8/8/8/8/8/8/6r1/k6K w - - 0 1');
    expect(rules.end()).toBeNull();
    playAll(rules, 'h1g2');
    expect(rules.end()).toEqual({ kind: 'material' });
    const kr = createChessRules('k7/8/8/8/8/8/8/6RK w - - 0 1');
    expect(kr.end()).toBeNull();
  });

  it('hoà vì lặp thế ba lần (thế mở đầu lặp lại sau hai vòng Mã đi về)', () => {
    const rules = createChessRules();
    playAll(rules, 'g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1');
    expect(rules.end()).toBeNull();
    playAll(rules, 'f6g8');
    expect(rules.end()).toEqual({ kind: 'threefold' });
    rules.undo();
    expect(rules.end()).toBeNull();
  });

  it('hoà 50 nước: 100 nửa nước không ăn quân, không đi tốt', () => {
    const rules = createChessRules('4k3/8/8/8/8/8/8/R3K3 w - - 98 60');
    playAll(rules, 'a1a2');
    expect(rules.end()).toBeNull();
    playAll(rules, 'e8e7');
    expect(rules.end()).toEqual({ kind: 'fifty' });
  });

  it('ván đang tiếp thì `end()` là null', () => {
    expect(createChessRules().end()).toBeNull();
  });
});
