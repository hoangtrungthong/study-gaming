import { describe, expect, it } from 'vitest';
import { Xiangqi } from '../../../vendor/xiangqi/xiangqi.js';
import { createRules } from './index';
import type { BoardRules } from './types';
import { moveToUci, uciToMove } from './uci';
import { createXiangqiRules } from './xiangqi';

const START = 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1';

/** Đếm nút perft qua giao diện `BoardRules`: `moves()` / `play` / `undo`, không qua `perft()` sai của thư viện (VENDOR.md). */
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

function playAll(rules: BoardRules, ...ucis: string[]) {
  return ucis.map((u) => rules.play(uciToMove(u)));
}

/** Ô đích của các nước từ `from`, sắp xếp. */
const targets = (rules: BoardRules, from: string) =>
  rules
    .moves(from)
    .map((m) => m.to)
    .sort();

describe('perft (số nút đã công bố, Chess Programming Wiki "Chinese Chess Perft Results")', () => {
  const cases: [string, string, number[]][] = [
    ['thế mở đầu', START, [44, 1920, 79666]],
    ['thế 3', '5a3/3k5/3aR4/9/5r3/5n3/9/3A1A3/5K3/2BC2B2 w - - 0 1', [25, 424, 9850]],
    ['thế 6 (có quân chiếu)', 'C1nNk4/9/9/9/9/9/n1pp5/B3C4/9/3A1K3 w - - 0 1', [28, 222, 6241]],
    ['thế 7', '4ka3/4a4/9/9/4N4/p8/9/4C3c/7n1/2BK5 w - - 0 1', [23, 345, 8124]],
    ['thế 8', '2b1ka3/9/b3N4/4n4/9/9/9/4C4/2p6/2BK5 w - - 0 1', [21, 195, 3883]],
  ];
  // Thế mở đầu độ sâu 3 cỡ 80 000 nút; khi đo độ phủ chạy chậm hơn nhiều lần, nên cho mỗi ca 60 giây
  for (const [name, fen, counts] of cases) {
    it(`${name}: độ sâu 1–3`, { timeout: 60_000 }, () => {
      const rules = createXiangqiRules(fen);
      expect(counts.map((_, i) => perft(rules, i + 1))).toEqual(counts);
      // Đi rồi lùi hết: thế cờ trở lại như cũ
      expect(rules.fen()).toBe(fen);
      expect(rules.history()).toEqual([]);
    });
  }
});

describe('thế cờ, lượt, quân', () => {
  it('thiếu FEN thì là thế mở đầu, Đỏ đi trước và ghi `w`', () => {
    const rules = createXiangqiRules();
    expect(rules.variant).toBe('xiangqi');
    expect(rules.fen()).toBe(START);
    expect(rules.turn()).toBe('w');
    expect(rules.pieceAt('e0')).toEqual({ side: 'w', type: 'k' });
    expect(rules.pieceAt('h7')).toEqual({ side: 'b', type: 'c' });
    expect(rules.pieceAt('e5')).toBeNull();
    expect(rules.pieceAt('z1')).toBeNull();
  });

  it('nhận FEN ghi Đỏ là `r`, trả lại dạng `w`', () => {
    expect(createXiangqiRules(START.replace(' w ', ' r ')).fen()).toBe(START);
  });

  it('FEN sai thì ném lỗi kèm lý do của thư viện', () => {
    expect(() => createXiangqiRules('9/9/9/9/9/9/9/9/9/9 w - - 0 1')).toThrow(/FEN cờ tướng không hợp lệ: .*king/);
    expect(() => createXiangqiRules('rnbakabnr w')).toThrow(/six space-delimited fields/);
    // FEN rất dài chỉ trích 100 ký tự vào lời báo lỗi
    expect(() => createXiangqiRules('x'.repeat(500))).toThrow(/\(x{100}\)$/);
  });

  it('thế không thể có (bên vừa đi đang bị chiếu, hai Tướng nhìn nhau) thì ném lỗi', () => {
    // Đỏ tới lượt mà Tướng Đen đang bị Xe e1 chiếu: Đỏ sẽ ăn được Tướng
    expect(() => createXiangqiRules('4k4/9/9/9/9/9/9/9/4R4/3K5 w - - 0 1')).toThrow(/bên vừa đi đang bị chiếu/);
    expect(() => createXiangqiRules('4k4/9/9/9/9/9/9/9/9/4K4 w - - 0 1')).toThrow(/bên vừa đi đang bị chiếu/);
    expect(() => createXiangqiRules('4k4/9/9/9/9/9/9/9/9/4K4 b - - 0 1')).toThrow(/bên vừa đi đang bị chiếu/);
    // Cùng thế mà Đen tới lượt thì hợp lệ: Đen đang bị chiếu, phải thoát
    expect(createXiangqiRules('4k4/9/9/9/9/9/9/9/4R4/3K5 b - - 0 1').inCheck()).toBe(true);
  });

  it('FEN sau nước đi: lượt `b` / `w`, đếm nửa nước và số nước', () => {
    const rules = createXiangqiRules();
    playAll(rules, 'h0g2');
    expect(rules.fen()).toBe('rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C4NC1/9/RNBAKAB1R b - - 1 1');
    playAll(rules, 'b7b0');
    // Pháo Đen ăn Mã b0 qua ngòi b2: nửa nước về 0, sang nước 2, lượt Đỏ ghi `w`
    expect(rules.fen()).toBe('rnbakabnr/9/7c1/p1p1p1p1p/9/9/P1P1P1P1P/1C4NC1/9/RcBAKAB1R w - - 0 2');
  });

  it('lọc nước theo ô đi; ô trống hoặc ô lạ không có nước', () => {
    const rules = createXiangqiRules();
    expect(rules.moves()).toHaveLength(44);
    expect(targets(rules, 'b0')).toEqual(['a2', 'c2']);
    expect(rules.moves('e5')).toEqual([]);
    expect(rules.moves('z9')).toEqual([]);
  });

  it('nước sai hoặc có quân phong cấp thì ném lỗi, thế cờ giữ nguyên', () => {
    const rules = createXiangqiRules();
    expect(() => rules.play({ from: 'e0', to: 'e2' })).toThrow(/không hợp lệ: e0e2/);
    expect(() => rules.play({ from: 'e3', to: 'e4', promotion: 'q' })).toThrow(/không có phong cấp/);
    expect(rules.fen()).toBe(START);
    expect(rules.history()).toEqual([]);
  });

  it('ghi lịch sử (mã quân chữ thường cho cả hai bên), đổi lượt, lùi được; hết lịch sử thì lùi không làm gì', () => {
    const rules = createXiangqiRules();
    const [red, black, capture] = playAll(rules, 'h2e2', 'h7e7', 'e2e6');
    // Thư viện viết hoa mã quân theo lượt lúc gọi (VENDOR.md); lớp bọc luôn trả chữ thường
    expect(red).toEqual({ from: 'h2', to: 'e2', side: 'w', piece: 'c', check: false });
    expect(black).toEqual({ from: 'h7', to: 'e7', side: 'b', piece: 'c', check: false });
    // Pháo e2 ăn Tốt e6 qua ngòi Tốt Đỏ e3; đứng ở e6 thì lấy Pháo Đen e7 làm ngòi, chiếu Tướng e9
    expect(capture).toEqual({ from: 'e2', to: 'e6', side: 'w', piece: 'c', captured: 'p', check: true });
    expect(rules.turn()).toBe('b');
    expect(rules.inCheck()).toBe(true);
    expect(rules.history()).toEqual([red, black, capture]);

    rules.undo();
    expect(rules.history()).toEqual([red, black]);
    expect(rules.pieceAt('e6')).toEqual({ side: 'b', type: 'p' });
    rules.undo();
    rules.undo();
    expect(rules.fen()).toBe(START);
    rules.undo();
    expect(rules.fen()).toBe(START);
    expect(rules.history()).toEqual([]);
  });
});

describe('luật đi từng quân', () => {
  it('cản mã: quân đứng sát Mã chặn hai nước về phía đó', () => {
    // Mã e4 giữa bàn trống: đủ 8 nước
    expect(targets(createXiangqiRules('4k4/9/9/9/9/4N4/9/9/9/3K5 w - - 0 1'), 'e4')).toEqual(
      ['c3', 'c5', 'd2', 'd6', 'f2', 'f6', 'g3', 'g5'].sort(),
    );
    // Tốt Đen e5 cản chân phía trên: mất d6, f6
    expect(targets(createXiangqiRules('4k4/9/9/9/4p4/4N4/9/9/9/3K5 w - - 0 1'), 'e4')).toEqual(
      ['c3', 'c5', 'd2', 'f2', 'g3', 'g5'].sort(),
    );
    // Mã Đen bị cản chân thì không chiếu được: Mã d2 nhắm e0 qua chân d1; có Xe d1 cản → Đỏ không bị chiếu
    expect(createXiangqiRules('3k5/9/9/9/9/9/9/3n5/9/4K4 w - - 0 1').inCheck()).toBe(true);
    expect(createXiangqiRules('3k5/9/9/9/9/9/9/3n5/3R5/4K4 w - - 0 1').inCheck()).toBe(false);
  });

  it('ngòi pháo: đi như Xe, ăn phải nhảy qua đúng một quân', () => {
    const start = createXiangqiRules();
    // h2 ăn Mã h9 qua ngòi Pháo h7; không ăn h7 (không ngòi), không đi tới h8 (Pháo không nhảy khi không ăn)
    expect(targets(start, 'h2')).toContain('h9');
    expect(targets(start, 'h2')).not.toContain('h7');
    expect(targets(start, 'h2')).not.toContain('h8');
    // Pháo e0 nhìn lên cột e: Tượng e7 làm ngòi để ăn Sĩ e8; hai ngòi (e7, e8) thì không ăn được Tướng e9
    const screens = targets(createXiangqiRules('4k4/4a4/4b4/9/9/9/9/9/9/3KC4 w - - 0 1'), 'e0');
    expect(screens).toContain('e8');
    expect(screens).not.toContain('e7');
    expect(screens).not.toContain('e9');
  });

  it('Tượng không qua sông, bị cản mắt', () => {
    // Tượng c4 đứng bờ sông: không sang a6 / e6
    expect(targets(createXiangqiRules('4k4/9/9/9/9/2B6/9/9/9/3K5 w - - 0 1'), 'c4')).toEqual(['a2', 'e2']);
    // Tốt Đen d1 cản mắt nước c0 → e2
    expect(targets(createXiangqiRules('5k3/9/9/9/9/9/9/9/3p5/2B1K4 w - - 0 1'), 'c0')).toEqual(['a2']);
  });

  it('Tốt chưa qua sông chỉ tiến; qua sông đi ngang được, không lùi', () => {
    expect(targets(createXiangqiRules(), 'e3')).toEqual(['e4']);
    expect(targets(createXiangqiRules('3k5/9/9/9/4P4/9/9/9/9/5K3 w - - 0 1'), 'e5')).toEqual(['d5', 'e6', 'f5']);
  });

  it('cung: Tướng và Sĩ không ra khỏi cung', () => {
    expect(targets(createXiangqiRules('5k3/9/9/9/9/9/9/9/9/3AK4 w - - 0 1'), 'd0')).toEqual(['e1']);
    // Tướng d0 không sang c0; Tướng d2 (góc trên cung) không lên d3, không sang c2
    expect(targets(createXiangqiRules('5k3/9/9/9/9/9/9/9/9/3K5 w - - 0 1'), 'd0')).toEqual(['d1', 'e0']);
    expect(targets(createXiangqiRules('5k3/9/9/9/9/9/9/3K5/9/9 w - - 0 1'), 'd2')).toEqual(['d1', 'e2']);
  });

  it('lộ mặt tướng: không được để hai Tướng nhìn nhau trên cột trống', () => {
    // Tướng Đen e9 không sang d9 (đối mặt Tướng Đỏ d0)
    expect(targets(createXiangqiRules('4k4/9/9/9/9/9/9/9/9/3K5 b - - 0 1'), 'e9')).toEqual(['e8', 'f9']);
    // Sĩ e8 là quân duy nhất giữa hai Tướng: mọi nước của nó đều rời cột e nên không đi được
    expect(targets(createXiangqiRules('4k4/4a4/9/9/9/9/9/9/9/4K4 b - - 0 1'), 'e8')).toEqual([]);
  });
});

describe('kết thúc ván', () => {
  it('ván đang tiếp thì `end()` là null', () => {
    expect(createXiangqiRules().end()).toBeNull();
  });

  it('chiếu hết: nước chiếu có `check`, bên vừa đi thắng', () => {
    const rules = createXiangqiRules('4k4/1R7/9/9/9/9/9/9/9/R2K5 w - - 0 1');
    const [mate] = playAll(rules, 'a0a9');
    expect(mate!.check).toBe(true);
    expect(rules.inCheck()).toBe(true);
    expect(rules.moves()).toEqual([]);
    expect(rules.end()).toEqual({ kind: 'mate', winner: 'w' });
    // Thế đối xứng: Đen chiếu hết, Đen thắng
    const black = createXiangqiRules('r2k5/9/9/9/9/9/9/9/1r7/4K4 b - - 0 1');
    expect(playAll(black, 'a9a0')[0]!.check).toBe(true);
    expect(black.end()).toEqual({ kind: 'mate', winner: 'b' });
  });

  it('hết nước đi mà không bị chiếu là thua (không hoà như cờ vua), cả hai bên', () => {
    // d9 lộ mặt tướng, f9 bị Xe f0, hàng 8 bị Xe a8 → Đen hết nước
    const black = createXiangqiRules('4k4/R8/9/9/9/9/9/9/9/3K1R3 b - - 0 1');
    expect(black.inCheck()).toBe(false);
    expect(black.end()).toEqual({ kind: 'no-moves', winner: 'w' });
    // Thế đối xứng: Đỏ hết nước
    const red = createXiangqiRules('3k1r3/9/9/9/9/9/9/9/r8/4K4 w - - 0 1');
    expect(red.inCheck()).toBe(false);
    expect(red.end()).toEqual({ kind: 'no-moves', winner: 'b' });
  });

  it('luật lặp thế và số nước của thư viện đã tắt (để cho luật châu Á, việc 3.5)', () => {
    const rules = createXiangqiRules();
    // Thế mở đầu lặp lại 3 lần: thư viện coi là hoà, lớp bọc thì ván vẫn tiếp
    const lib = new Xiangqi();
    for (let i = 0; i < 2; i++) {
      playAll(rules, 'b0c2', 'b9c7', 'c2b0', 'c7b9');
      for (const m of ['b0c2', 'b9c7', 'c2b0', 'c7b9']) lib.move(m);
    }
    expect(lib.in_threefold_repetition()).toBe(true);
    expect(rules.end()).toBeNull();
    // Đủ 120 nửa nước không ăn quân: thư viện coi là hoà, lớp bọc thì ván vẫn tiếp
    const fen120 = START.replace(' 0 1', ' 120 61');
    expect(new Xiangqi(fen120).in_draw()).toBe(true);
    expect(createXiangqiRules(fen120).end()).toBeNull();
  });
});

describe('UCI', () => {
  it('đọc và ghi nước có hàng 0 (hàng cuối của Đỏ)', () => {
    const rules = createXiangqiRules();
    const [horse, reply] = playAll(rules, 'h0g2', 'b9c7');
    expect(horse).toMatchObject({ from: 'h0', to: 'g2', piece: 'n' });
    expect(reply).toMatchObject({ from: 'b9', to: 'c7', piece: 'n', side: 'b' });
    expect(rules.history().map(moveToUci)).toEqual(['h0g2', 'b9c7']);
    expect(rules.moves('i0').map(moveToUci).sort()).toEqual(['i0h0', 'i0i1', 'i0i2']);
  });
});

describe('createRules', () => {
  it('tạo luật theo loại cờ, có hoặc không có FEN', () => {
    expect(createRules('xiangqi').fen()).toBe(START);
    expect(createRules('xiangqi', START.replace(' w ', ' b ')).turn()).toBe('b');
    const chess = createRules('chess');
    expect(chess.variant).toBe('chess');
    expect(chess.fen()).toBe('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    expect(createRules('chess', '4k3/8/8/8/8/8/8/4K3 b - - 0 1').turn()).toBe('b');
  });
});
