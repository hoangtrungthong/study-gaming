import { Chess, type Move, type Square } from 'chess.js';
import type { BoardMove, BoardRules, GameEnd, MoveInfo, Piece, Promotion } from './types.js';

// Lớp bọc chess.js 1.4.0 (BSD-2, design §4.2). Chỉ file này nhập chess.js; đổi thư viện thì chỉ sửa ở đây.

function toBoardMove(m: Move): BoardMove {
  const out: BoardMove = { from: m.from, to: m.to };
  if (m.promotion) out.promotion = m.promotion as Promotion;
  return out;
}

function toMoveInfo(m: Move, check: boolean): MoveInfo {
  const info: MoveInfo = { ...toBoardMove(m), side: m.color, piece: m.piece, check };
  if (m.captured) info.captured = m.captured;
  if (m.isKingsideCastle()) info.castle = 'k';
  if (m.isQueensideCastle()) info.castle = 'q';
  if (m.isEnPassant()) info.enPassant = true;
  return info;
}

class ChessRules implements BoardRules {
  readonly variant = 'chess' as const;
  private readonly game: Chess;
  private readonly played: MoveInfo[] = [];

  constructor(fen?: string) {
    // FEN sai (thiếu Vua, sai số trường…) thì chess.js ném lỗi; để lỗi đi lên cho người nạp dữ liệu thấy
    this.game = fen === undefined ? new Chess() : new Chess(fen);
  }

  fen(): string {
    return this.game.fen();
  }

  turn() {
    return this.game.turn();
  }

  moves(from?: string): BoardMove[] {
    const list =
      from === undefined
        ? this.game.moves({ verbose: true })
        : this.game.moves({ verbose: true, square: from as Square });
    return list.map(toBoardMove);
  }

  play(m: BoardMove): MoveInfo {
    // Tốt tới hàng cuối mà thiếu `promotion` thì chess.js coi là nước sai: bàn cờ phải hỏi quân phong cấp trước (§6.2)
    const done = this.game.move({ from: m.from, to: m.to, promotion: m.promotion });
    // chess.js lặng lẽ bỏ `promotion` ở nước không phong cấp; coi là nước sai để bàn cờ / AI không gửi nhầm mà không biết
    if (m.promotion && !done.promotion) {
      this.game.undo();
      throw new Error(`Nước không phong cấp nhưng có quân phong cấp: ${m.from}${m.to}${m.promotion}`);
    }
    const info = toMoveInfo(done, this.game.inCheck());
    this.played.push(info);
    return info;
  }

  undo(): void {
    if (this.game.undo()) this.played.pop();
  }

  inCheck(): boolean {
    return this.game.inCheck();
  }

  /**
   * Chiếu hết xét trước (chiếu hết đúng nước thứ 100 không ăn quân vẫn là thắng, luật FIDE 9.3). Nhiều kiểu hoà cùng đúng
   * (vd. hết nước đi mà cũng thiếu quân) thì báo theo thứ tự: hết nước, thiếu quân, lặp ba lần, 50 nước.
   */
  end(): GameEnd | null {
    const g = this.game;
    if (g.isCheckmate()) return { kind: 'mate', winner: g.turn() === 'w' ? 'b' : 'w' };
    if (g.isStalemate()) return { kind: 'stalemate' };
    if (g.isInsufficientMaterial()) return { kind: 'material' };
    if (g.isThreefoldRepetition()) return { kind: 'threefold' };
    if (g.isDrawByFiftyMoves()) return { kind: 'fifty' };
    return null;
  }

  pieceAt(sq: string): Piece | null {
    const p = this.game.get(sq as Square);
    return p ? { side: p.color, type: p.type } : null;
  }

  history(): MoveInfo[] {
    return [...this.played];
  }
}

/** Luật cờ vua từ một thế (FEN chuẩn), thiếu `fen` thì thế mở đầu. FEN sai thì ném lỗi. */
export function createChessRules(fen?: string): BoardRules {
  return new ChessRules(fen);
}
