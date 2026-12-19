import { Xiangqi, type XiangqiInstance, type XiangqiMove } from '../../../vendor/xiangqi/xiangqi.js';
import type { BoardMove, BoardRules, GameEnd, MoveInfo, Piece, Side, XiangqiPieceCode } from './types.js';

// Lớp bọc xiangqi.js chép về (vendor/xiangqi, BSD-2, design §4.2). Chỉ file này nhập thư viện cờ tướng; đổi thư viện thì
// chỉ sửa ở đây. Lỗi đã biết của thư viện và cách né: vendor/xiangqi/VENDOR.md.
//
// Chỉ dùng thư viện để sinh nước, đi / lùi, xét chiếu. Không gọi `in_draw`, `in_threefold_repetition`,
// `insufficient_material`, `game_over`: lặp thế và số nước của cờ tướng xử theo luật châu Á (`axf.ts`, việc 3.5).
// Không dùng `perft()` (đếm sai) và phần PGN (regex chậm).

/** Thư viện ghi Đỏ là `r`, `BoardRules` ghi `w`. */
const toSide = (c: 'r' | 'b'): Side => (c === 'r' ? 'w' : 'b');
const other = (s: Side): Side => (s === 'w' ? 'b' : 'w');

function toMoveInfo(m: XiangqiMove, check: boolean): MoveInfo {
  // `piece` của thư viện viết hoa theo lượt lúc gọi (VENDOR.md), nên luôn đưa về chữ thường
  const info: MoveInfo = {
    from: m.from,
    to: m.to,
    side: toSide(m.color),
    piece: m.piece.toLowerCase() as XiangqiPieceCode,
    check,
  };
  if (m.captured) info.captured = m.captured;
  return info;
}

class XiangqiRules implements BoardRules {
  readonly variant = 'xiangqi' as const;
  private readonly game: XiangqiInstance = new Xiangqi();
  private readonly played: MoveInfo[] = [];

  constructor(fen?: string) {
    // Thư viện nạp FEN sai thì lặng lẽ giữ thế cũ; ném lỗi để người nạp dữ liệu thấy, như lớp bọc cờ vua
    if (fen === undefined) return;
    // Chỉ trích 100 ký tự đầu của FEN vào lời báo lỗi, để chuỗi dài bất thường không đi theo lỗi ra log
    const shown = fen.slice(0, 100);
    if (!this.game.load(fen)) {
      throw new Error(`FEN cờ tướng không hợp lệ: ${this.game.validate_fen(fen).error} (${shown})`);
    }
    // `validate_fen` chỉ kiểm số quân và ô đứng. Bên vừa đi mà đang bị chiếu (kể cả hai Tướng nhìn nhau) thì bên tới lượt
    // ăn được Tướng: thế không thể có, phải chặn để AI / trò không đi nước ăn Tướng
    const fields = this.game.fen().split(' ');
    fields[1] = fields[1] === 'b' ? 'r' : 'b';
    if (new Xiangqi(fields.join(' ')).in_check()) {
      throw new Error(`FEN cờ tướng không hợp lệ: bên vừa đi đang bị chiếu (${shown})`);
    }
  }

  fen(): string {
    // Trường thứ hai (lượt) đổi `r` → `w` cho khớp FEN chuẩn và `turn()`; số nửa nước / số nước giữ như thư viện ghi
    const fields = this.game.fen().split(' ');
    fields[1] = this.turn();
    return fields.join(' ');
  }

  turn(): Side {
    return toSide(this.game.turn());
  }

  moves(from?: string): BoardMove[] {
    const list =
      from === undefined ? this.game.moves({ verbose: true }) : this.game.moves({ verbose: true, square: from });
    // Việc 3.5: bỏ ở đây các nước mà `axf.ts` xử là phạm luật cấm (chỉ cho máy, design §4.4 mục 4)
    return list.map((m) => ({ from: m.from, to: m.to }));
  }

  play(m: BoardMove): MoveInfo {
    if (m.promotion) throw new Error(`Cờ tướng không có phong cấp: ${m.from}${m.to}${m.promotion}`);
    const done = this.game.move({ from: m.from, to: m.to });
    if (!done) throw new Error(`Nước cờ tướng không hợp lệ: ${m.from}${m.to}`);
    const info = toMoveInfo(done, this.game.in_check());
    this.played.push(info);
    return info;
  }

  undo(): void {
    if (this.game.undo()) this.played.pop();
  }

  inCheck(): boolean {
    return this.game.in_check();
  }

  /**
   * Hết nước đi là thua, dù có bị chiếu hay không (cờ tướng không có hoà vì hết nước, CH-Q13): bị chiếu là `mate`, không
   * bị chiếu là `no-moves`. Còn nước thì chỉ luật châu Á (lặp thế) kết thúc được ván.
   */
  end(): GameEnd | null {
    if (this.game.moves().length > 0) return this.repetitionEnd();
    const winner = other(this.turn());
    return this.game.in_check() ? { kind: 'mate', winner } : { kind: 'no-moves', winner };
  }

  /**
   * Chỗ nối luật châu Á (việc 3.5, `axf.ts`, design §4.4): xét lịch sử nước, trả `axf-draw` / `axf-loss`. Chưa có thì
   * ván không bao giờ kết thúc vì lặp thế hay số nước (luật của thư viện đã tắt).
   */
  private repetitionEnd(): GameEnd | null {
    return null;
  }

  pieceAt(sq: string): Piece | null {
    const p = this.game.get(sq);
    return p ? { side: toSide(p.color), type: p.type } : null;
  }

  history(): MoveInfo[] {
    return [...this.played];
  }
}

/** Luật cờ tướng từ một thế (FEN, lượt `w` hoặc `r` là Đỏ), thiếu `fen` thì thế mở đầu. FEN sai thì ném lỗi. */
export function createXiangqiRules(fen?: string): BoardRules {
  return new XiangqiRules(fen);
}
