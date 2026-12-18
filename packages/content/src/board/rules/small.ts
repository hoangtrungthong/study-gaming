import type { BoardSize, ChessPieceCode, Piece, Side } from './types.js';

// Bàn nhỏ 4 × 4…6 × 6 cho Tập đi quân / Nhận mặt quân của Hạt / Mầm (design §4.3, CH-Q15). Thư viện không hỗ trợ bàn
// này nên tự viết. Chỉ có cách đi của từng quân: không chiếu, không lượt, không nhập thành, không qua đường, không phong
// cấp. Quân cùng bên chặn đường; quân khác bên ăn được (ô sao "có quân") và chặn ô phía sau.
// Quân cờ tướng và bàn mảnh 9 × 10 làm ở việc 3.3.

export interface SmallBoard {
  size: BoardSize;
  /** Ô (`a1` ở góc dưới trái, Trắng ở dưới) → quân. */
  pieces: Map<string, Piece>;
}

const FILES = 'abcdef';
const CHESS_CODES: readonly string[] = ['k', 'q', 'r', 'b', 'n', 'p'];

/** Tên ô theo cột / hàng tính từ 0; ra ngoài bàn thì `null`. */
function square(size: number, file: number, rank: number): string | null {
  // Ô viết sai (hàng không phải số) cho `NaN`: phải chặn, không thì vòng quét của Xe / Tượng / Hậu không dừng
  if (!Number.isInteger(file) || !Number.isInteger(rank)) return null;
  if (file < 0 || rank < 0 || file >= size || rank >= size) return null;
  return `${FILES[file]}${rank + 1}`;
}

/**
 * FEN rút gọn của bàn nhỏ (design §3.2): chỉ phần xếp quân như FEN chuẩn, hàng trên cùng trước, các hàng cách bằng `/`,
 * số là số ô trống, chữ hoa là quân Trắng, chữ thường là quân Đen. Vd. bàn 4 × 4 có Xe Trắng ở b3: `4/1R2/4/4`.
 * Sai số hàng, sai độ dài hàng hoặc chữ lạ thì ném lỗi.
 */
export function parseSmallFen(fen: string, size: BoardSize): SmallBoard {
  const rows = fen.split('/');
  if (rows.length !== size) throw new Error(`FEN bàn nhỏ cần ${size} hàng: ${fen}`);
  const pieces = new Map<string, Piece>();
  rows.forEach((row, i) => {
    const rank = size - 1 - i;
    let file = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) {
        if (ch === '0' || Number(ch) > size)
          throw new Error(`Số ô trống "${ch}" sai trên bàn ${size} × ${size}: ${fen}`);
        file += Number(ch);
        continue;
      }
      const lower = ch.toLowerCase();
      if (!CHESS_CODES.includes(lower)) throw new Error(`Quân lạ "${ch}" trong FEN bàn nhỏ: ${fen}`);
      const sq = square(size, file, rank);
      if (!sq) throw new Error(`Hàng ${i + 1} dài quá ${size} ô: ${fen}`);
      pieces.set(sq, { side: ch === lower ? 'b' : 'w', type: lower as ChessPieceCode });
      file += 1;
    }
    if (file !== size) throw new Error(`Hàng ${i + 1} phải đủ ${size} ô: ${fen}`);
  });
  return { size, pieces };
}

/** Bàn nhỏ → FEN rút gọn (ngược của `parseSmallFen`). */
export function smallFen(board: SmallBoard): string {
  const rows: string[] = [];
  for (let rank = board.size - 1; rank >= 0; rank--) {
    let row = '';
    let empty = 0;
    for (let file = 0; file < board.size; file++) {
      const p = board.pieces.get(square(board.size, file, rank)!);
      if (!p) {
        empty += 1;
        continue;
      }
      if (empty) row += String(empty);
      empty = 0;
      row += p.side === 'w' ? p.type.toUpperCase() : p.type;
    }
    rows.push(empty ? row + String(empty) : row);
  }
  return rows.join('/');
}

const ROOK_DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;
const BISHOP_DIRS = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;
const KNIGHT_JUMPS = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
] as const;

/**
 * Các ô quân ở `from` đi tới được trong một nước (ô trống hoặc ô có quân khác bên). Ô không có quân thì danh sách rỗng.
 * Thứ tự ô theo hướng quét, không có ý nghĩa; so sánh thì sắp xếp trước.
 */
export function smallMoves(board: SmallBoard, from: string): string[] {
  const piece = board.pieces.get(from);
  if (!piece) return [];
  const file = FILES.indexOf(from[0]!);
  const rank = Number(from.slice(1)) - 1;
  if (!square(board.size, file, rank)) return [];
  const out: string[] = [];
  const at = (df: number, dr: number) => square(board.size, file + df, rank + dr);
  const enemy = (sq: string) => board.pieces.get(sq)?.side === other(piece.side);

  const slide = (dirs: readonly (readonly [number, number])[]) => {
    for (const [df, dr] of dirs) {
      for (let k = 1; ; k++) {
        const sq = at(df * k, dr * k);
        if (!sq) break;
        const hit = board.pieces.get(sq);
        if (!hit || hit.side !== piece.side) out.push(sq);
        if (hit) break;
      }
    }
  };
  const step = (offsets: readonly (readonly [number, number])[]) => {
    for (const [df, dr] of offsets) {
      const sq = at(df, dr);
      if (sq && board.pieces.get(sq)?.side !== piece.side) out.push(sq);
    }
  };

  switch (piece.type) {
    case 'r':
      slide(ROOK_DIRS);
      break;
    case 'b':
      slide(BISHOP_DIRS);
      break;
    case 'q':
      slide([...ROOK_DIRS, ...BISHOP_DIRS]);
      break;
    case 'k':
      step([...ROOK_DIRS, ...BISHOP_DIRS]);
      break;
    case 'n':
      step(KNIGHT_JUMPS);
      break;
    default: {
      // Tốt: đi thẳng một ô vào ô trống, ăn chéo một ô vào ô có quân khác bên. Trắng đi lên, Đen đi xuống
      const dir = piece.side === 'w' ? 1 : -1;
      const ahead = at(0, dir);
      if (ahead && !board.pieces.has(ahead)) out.push(ahead);
      for (const df of [-1, 1]) {
        const sq = at(df, dir);
        if (sq && enemy(sq)) out.push(sq);
      }
    }
  }
  return out;
}

/** Đi một nước trên bàn nhỏ, trả bàn mới (không sửa bàn cũ). Nước không có trong `smallMoves` thì ném lỗi. */
export function playSmall(board: SmallBoard, from: string, to: string): SmallBoard {
  if (!smallMoves(board, from).includes(to)) throw new Error(`Nước không hợp lệ trên bàn nhỏ: ${from}${to}`);
  const pieces = new Map(board.pieces);
  pieces.set(to, pieces.get(from)!);
  pieces.delete(from);
  return { size: board.size, pieces };
}

function other(side: Side): Side {
  return side === 'w' ? 'b' : 'w';
}
