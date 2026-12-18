// Kiểm dữ liệu ví dụ AXF (việc 3.4): đủ ca, thế cờ hợp lệ, mọi nước đi được trên xiangqi.js chép về, cờ `repeats` khớp
// chuỗi nước. Chưa kiểm kết luận: đó là việc của `rules/axf.ts` (việc 3.5).
import { describe, expect, it } from 'vitest';
import { Xiangqi } from '../../../vendor/xiangqi/xiangqi.js';
import { AXF_CASES, AXF_SOURCE } from './axf.cases';

/** Phần quân + lượt của FEN (bỏ số nước), để so thế lặp. */
const position = (fen: string) => fen.split(' ').slice(0, 2).join(' ');

describe('AXF_CASES', () => {
  it('có đủ 104 hình và 3 hình bổ sung của sách, mã không trùng', () => {
    const ids = AXF_CASES.map((c) => c.id);
    const expected = [...Array.from({ length: 104 }, (_, i) => `D${i + 1}`), 'A1', 'A2', 'A3'];
    expect(ids).toEqual(expected);
    expect(AXF_SOURCE).toMatch(/^https:\/\/asianxiangqi\.org\//);
  });

  it('mục luật: hình có số thuộc mục 6–40 theo thứ tự, hình bổ sung không có mục', () => {
    let last = 0;
    for (const c of AXF_CASES) {
      if (c.id.startsWith('A')) {
        expect(c.rule).toBeNull();
        continue;
      }
      expect(c.rule).not.toBeNull();
      expect(c.rule!).toBeGreaterThanOrEqual(Math.max(6, last));
      expect(c.rule!).toBeLessThanOrEqual(40);
      last = c.rule!;
    }
  });

  it('kết luận và lý do khớp nhau', () => {
    for (const c of AXF_CASES) {
      if (c.verdict === 'draw') expect(c.reason, c.id).toBeNull();
      else expect(c.reason, c.id).not.toBeNull();
    }
  });

  it.each(AXF_CASES.map((c) => [c.id, c] as const))('%s: thế hợp lệ, mọi nước đi được', (_id, c) => {
    const game = new Xiangqi();
    expect(game.validate_fen(c.fen)).toMatchObject({ valid: true });
    expect(game.load(c.fen)).toBe(true);
    // validate_fen không xét chiếu: bên vừa đi xong (không tới lượt) không được đang bị chiếu / lộ mặt tướng
    const [placement, side] = c.fen.split(' ');
    const other = new Xiangqi();
    expect(other.load(`${placement} ${side === 'w' ? 'b' : 'w'} - - 0 1`)).toBe(true);
    expect(other.in_check(), c.id).toBe(false);
    expect(c.moves.length).toBeGreaterThan(0);
    expect(c.movesText.length).toBeGreaterThan(0);

    const seen = new Set([position(game.fen())]);
    let repeated = false;
    for (const uci of c.moves) {
      expect(uci).toMatch(/^[a-i][0-9][a-i][0-9]$/);
      const move = game.move({ from: uci.slice(0, 2), to: uci.slice(2) });
      expect(move, `${c.id} ${uci}`).not.toBeNull();
      const key = position(game.fen());
      if (seen.has(key)) repeated = true;
      seen.add(key);
    }
    expect(repeated).toBe(c.repeats);
  });
});
