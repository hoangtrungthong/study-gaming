// Test riêng cho xiangqi.js chép về (vendor/xiangqi, CH-Q33, design §4.2): bắt lỗi của mã chép trước khi lớp bọc
// `rules/xiangqi.ts` (việc 3.2) dùng nó. Đếm perft bằng `moves()`, vì `perft()` của thư viện đếm sai (VENDOR.md).
import { describe, expect, it } from 'vitest';
import { Xiangqi, type XiangqiInstance } from '../../../vendor/xiangqi/xiangqi.js';

const START = 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1';

function perft(game: XiangqiInstance, depth: number): number {
  if (depth === 0) return 1;
  let nodes = 0;
  for (const move of game.moves({ verbose: true })) {
    game.move(move);
    nodes += perft(game, depth - 1);
    game.undo();
  }
  return nodes;
}

function load(fen: string): XiangqiInstance {
  const game = new Xiangqi();
  expect(game.load(fen)).toBe(true);
  return game;
}

/** Nước của quân ở ô `from`, dạng ô đích, sắp xếp. */
function targets(game: XiangqiInstance, from: string): string[] {
  return game
    .moves({ verbose: true, square: from })
    .map((m) => m.to)
    .sort();
}

describe('xiangqi.js chép về — perft', () => {
  // Số nút độ sâu 1–3, Chess Programming Wiki "Chinese Chess Perft Results" (đổi chữ h → n, e → b cho FEN của thư viện).
  const cases: [string, number[]][] = [
    [START, [44, 1920, 79666]],
    ['r1ba1a3/4kn3/2n1b4/pNp1p1p1p/4c4/6P2/P1P2R2P/1CcC5/9/2BAKAB2 w - - 0 1', [38, 1128, 43929]],
    ['1cbak4/9/n2a5/2p1p3p/5cp2/2n2N3/6PCP/3AB4/2C6/3A1K1N1 w - - 0 1', [7, 281, 8620]],
    ['5a3/3k5/3aR4/9/5r3/5n3/9/3A1A3/5K3/2BC2B2 w - - 0 1', [25, 424, 9850]],
    ['CRN1k1b2/3ca4/4ba3/9/2nr5/9/9/4B4/4A4/4KA3 w - - 0 1', [28, 516, 14808]],
    ['R1N1k1b2/9/3aba3/9/2nr5/2B6/9/4B4/4A4/4KA3 w - - 0 1', [21, 364, 7626]],
    ['C1nNk4/9/9/9/9/9/n1pp5/B3C4/9/3A1K3 w - - 0 1', [28, 222, 6241]],
    ['4ka3/4a4/9/9/4N4/p8/9/4C3c/7n1/2BK5 w - - 0 1', [23, 345, 8124]],
    ['2b1ka3/9/b3N4/4n4/9/9/9/4C4/2p6/2BK5 w - - 0 1', [21, 195, 3883]],
    ['1C2ka3/9/C1Nab1n2/p3p3p/6p2/9/P3P3P/3AB4/3p2c2/c1BAK4 w - - 0 1', [30, 830, 22787]],
    ['CnN1k1b2/c3a4/4ba3/9/2nr5/9/9/4C4/4A4/4KA3 w - - 0 1', [19, 583, 11714]],
  ];

  // Độ sâu 3 của thế mở đầu là 79 666 nút: khoảng 1,5 s, lên tới khoảng 7 s khi đo độ phủ (vượt mặc định 5 s của Vitest).
  it.each(cases)(
    '%s',
    (fen, expected) => {
      const game = load(fen);
      expect([1, 2, 3].map((depth) => perft(game, depth))).toEqual(expected);
      // Đếm xong thế cờ trở lại như cũ (undo đúng)
      expect(game.fen()).toBe(new Xiangqi(fen).fen());
    },
    60_000,
  );
});

describe('xiangqi.js chép về — luật đi', () => {
  it('Mã bị cản chân', () => {
    expect(targets(load(START), 'b0')).toEqual(['a2', 'c2']);
    // Quân ở b1 cản cả hai nước lên
    expect(targets(load('rnbakabnr/9/1c5c1/2p1p1p1p/9/9/P1P1P1P1P/1C5C1/1p7/RNBAKABNR w - - 0 1'), 'b0')).toEqual([]);
  });

  it('Pháo ăn phải có đúng một ngòi', () => {
    const game = load(START);
    // h2 → h9 qua ngòi h7 (Pháo Đen) ăn Mã Đen; không ăn được h7 vì không có ngòi
    expect(targets(game, 'h2')).toContain('h9');
    expect(targets(game, 'h2')).not.toContain('h7');
    // Hai ngòi thì không ăn
    expect(targets(load('4k4/4a4/4b4/9/9/9/9/9/9/3KC4 w - - 0 1'), 'e0')).not.toContain('e9');
  });

  it('Tượng không qua sông, bị cản mắt', () => {
    // Tượng Đỏ c4 (bờ sông) không sang a6 / e6
    expect(targets(load('4k4/9/9/9/9/2B6/9/9/9/3K5 w - - 0 1'), 'c4')).toEqual(['a2', 'e2']);
    // Quân ở d1 cản mắt nước c0 → e2
    expect(targets(load('5k3/9/9/9/9/9/9/9/3p5/2B1K4 w - - 0 1'), 'c0')).toEqual(['a2']);
  });

  it('Sĩ và Tướng không ra khỏi cung', () => {
    expect(targets(load('5k3/9/9/9/9/9/9/9/9/3AK4 w - - 0 1'), 'd0')).toEqual(['e1']);
    expect(targets(load('5k3/9/9/9/9/9/9/9/9/3K5 w - - 0 1'), 'd0')).toEqual(['d1', 'e0']);
  });

  it('Tốt chưa qua sông chỉ tiến, qua sông đi ngang được, không lùi', () => {
    expect(targets(load(START), 'e3')).toEqual(['e4']);
    expect(targets(load('3k5/9/9/9/4P4/9/9/9/9/5K3 w - - 0 1'), 'e5')).toEqual(['d5', 'e6', 'f5']);
  });

  it('Không được lộ mặt tướng', () => {
    // Tướng Đen e9 không sang d9 (đối mặt Tướng Đỏ d0 trên cột trống)
    expect(targets(load('4k4/9/9/9/9/9/9/9/9/3K5 b - - 0 1'), 'e9')).toEqual(['e8', 'f9']);
    // Sĩ Đen e8 là quân duy nhất giữa hai tướng: mọi nước của nó đều rời cột e nên không đi được
    expect(targets(load('4k4/4a4/9/9/9/9/9/9/9/4K4 b - - 0 1'), 'e8')).toEqual([]);
  });

  it('Chiếu, chiếu hết', () => {
    const check = load('4k4/9/9/9/9/9/9/9/9/3KR4 b - - 0 1');
    expect(check.in_check()).toBe(true);
    expect(check.in_checkmate()).toBe(false);
    // Hai Xe khoá hàng 9 và hàng 8
    const mate = load('R3k4/1R7/9/9/9/9/9/9/9/3K5 b - - 0 1');
    expect(mate.in_check()).toBe(true);
    expect(mate.in_checkmate()).toBe(true);
    expect(mate.moves()).toEqual([]);
  });

  it('Hết nước đi mà không bị chiếu', () => {
    // d9 lộ mặt tướng, f9 bị Xe f0, hàng 8 bị Xe a8 → Đen hết nước (cờ tướng xử thua, CH-Q13)
    const game = load('4k4/R8/9/9/9/9/9/9/9/3K1R3 b - - 0 1');
    expect(game.in_check()).toBe(false);
    expect(game.moves()).toEqual([]);
    expect(game.in_stalemate()).toBe(true);
  });

  it('Đi, ăn quân, lùi lại', () => {
    const game = load(START);
    const move = game.move({ from: 'h2', to: 'h9' });
    expect(move).toMatchObject({ from: 'h2', to: 'h9', captured: 'n', flags: 'c', iccs: 'h2h9' });
    expect(game.turn()).toBe('b');
    expect(game.get('h9')).toEqual({ type: 'c', color: 'r' });
    game.undo();
    expect(game.fen()).toBe(new Xiangqi(START).fen());
    // Nước không hợp lệ trả null, thế không đổi
    expect(game.move({ from: 'e0', to: 'e2' })).toBeNull();
  });

  it('Nước dạng chuỗi ICCS, đặt / bỏ quân, bàn, lịch sử', () => {
    const game = load(START);
    expect(game.move('h2e2')).toMatchObject({ from: 'h2', to: 'e2', iccs: 'h2e2' });
    expect(game.move('h9g7')).toMatchObject({ from: 'h9', to: 'g7' });
    expect(game.history()).toEqual(['h2e2', 'h9g7']);
    expect(game.history({ verbose: true }).map((m) => m.iccs)).toEqual(['h2e2', 'h9g7']);
    expect(game.board()[9]?.[4]).toEqual({ type: 'k', color: 'r' });
    expect(game.remove('a3')).toEqual({ type: 'p', color: 'r' });
    expect(game.get('a3')).toBeNull();
    expect(game.put({ type: 'p', color: 'r' }, 'a3')).toBe(true);
    expect(game.get('a3')).toEqual({ type: 'p', color: 'r' });
  });

  it('Kiểm FEN', () => {
    expect(new Xiangqi().validate_fen(START).valid).toBe(true);
    expect(new Xiangqi().validate_fen('rnbakabnr/9/9 w - - 0 1').valid).toBe(false);
  });
});
