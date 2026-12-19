// Hình học bàn cờ (spec `chess` design §6.1): ô ↔ toạ độ, lật bàn, đọc phần xếp quân của FEN, cỡ ô theo khổ màn.
// Không phụ thuộc lớp luật (việc 2, 3): bàn chỉ vẽ thế cờ và nước hợp lệ được truyền vào.
// `Variant`, `Side`, `BoardPiece`, `Promotion`, `BoardMove` trùng kiểu của `board/rules/types.ts` (việc 2.1, chưa merge);
// `PieceCode`, `BoardSize` trùng `packages/content/src/board/types.ts` (chưa xuất khỏi `@study/content`, việc 5.1). Khi hai
// việc đó merge thì nhập từ `@study/content`.

export type Variant = 'chess' | 'xiangqi';
/** `w` là Trắng (cờ vua) / Đỏ (cờ tướng), `b` là Đen. */
export type Side = 'w' | 'b';
export type Promotion = 'q' | 'r' | 'b' | 'n';
export type PieceCode = 'k' | 'q' | 'r' | 'b' | 'n' | 'p' | 'a' | 'c';
export type BoardSize = 4 | 5 | 6;

export interface BoardPiece {
  side: Side;
  type: PieceCode;
}

export interface BoardMove {
  from: string;
  to: string;
  promotion?: Promotion;
}

/** Khung bàn: số cột, số hàng; `points` là quân đặt trên giao điểm (cờ tướng), `squares` là quân trong ô. */
export interface BoardShape {
  variant: Variant;
  cols: number;
  rows: number;
  kind: 'squares' | 'points';
  /** Bàn nhỏ 4 × 4…6 × 6 (CH-Q15). */
  small: boolean;
}

/** Ô ở vị trí hiện trên màn: hàng 0 ở trên cùng, cột 0 ở bên trái. */
export interface ViewCell {
  row: number;
  col: number;
}

const FILES = 'abcdefghi';
const CHESS_CODES = 'kqrbnp';
const XIANGQI_CODES = 'kabrncp';

/**
 * Khung bàn theo loại cờ và cỡ. Cờ vua 8 × 8 ô; cờ tướng 9 × 10 giao điểm, hàng đánh số 0–9 như thư viện cờ tướng (design
 * §3.2); bàn nhỏ `size × size` ô quân cờ vua. Bàn mảnh cờ tướng (sông, cung trong bàn nhỏ) chưa có định dạng (việc 3.3)
 * nên `xiangqi` + `size` báo lỗi.
 */
export function boardShape(variant: Variant, size?: BoardSize): BoardShape {
  if (size !== undefined) {
    if (variant === 'xiangqi') throw new Error('Bàn nhỏ cờ tướng chưa có định dạng (việc 3.3)');
    return { variant, cols: size, rows: size, kind: 'squares', small: true };
  }
  if (variant === 'xiangqi') return { variant, cols: 9, rows: 10, kind: 'points', small: false };
  return { variant, cols: 8, rows: 8, kind: 'squares', small: false };
}

/** Hàng đầu tiên: cờ vua đếm từ 1 (`a1`), cờ tướng từ 0 (`a0`). */
function firstRank(shape: BoardShape): number {
  return shape.variant === 'xiangqi' ? 0 : 1;
}

/** Tên ô theo cột / hàng tính từ 0 (hàng 0 là hàng của Trắng / Đỏ). */
export function squareName(shape: BoardShape, file: number, rank: number): string {
  return `${FILES[file]}${rank + firstRank(shape)}`;
}

/** Cột / hàng (tính từ 0) của một ô; ô không nằm trên bàn thì `null`. */
export function parseSquare(shape: BoardShape, square: string): { file: number; rank: number } | null {
  const m = /^([a-i])(\d{1,2})$/.exec(square);
  if (!m) return null;
  const file = FILES.indexOf(m[1]!);
  const rank = Number(m[2]) - firstRank(shape);
  if (file >= shape.cols || rank < 0 || rank >= shape.rows) return null;
  return { file, rank };
}

/** Ô → vị trí trên màn. `orientation` là bên ở dưới; bên Đen ở dưới thì xoay bàn 180° (CH-Q36). */
export function toView(shape: BoardShape, square: string, orientation: Side): ViewCell | null {
  const p = parseSquare(shape, square);
  if (!p) return null;
  if (orientation === 'w') return { row: shape.rows - 1 - p.rank, col: p.file };
  return { row: p.rank, col: shape.cols - 1 - p.file };
}

/** Vị trí trên màn → ô (ngược của `toView`). */
export function fromView(shape: BoardShape, cell: ViewCell, orientation: Side): string {
  if (orientation === 'w') return squareName(shape, cell.col, shape.rows - 1 - cell.row);
  return squareName(shape, shape.cols - 1 - cell.col, cell.row);
}

/** Các ô theo thứ tự vẽ: từng hàng trên màn, trái sang phải. */
export function viewRows(shape: BoardShape, orientation: Side): string[][] {
  return Array.from({ length: shape.rows }, (_, row) =>
    Array.from({ length: shape.cols }, (_, col) => fromView(shape, { row, col }, orientation)),
  );
}

/** Ô sáng của bàn cờ vua (`a1` tối như bàn thật). */
export function isLightSquare(shape: BoardShape, square: string): boolean {
  const p = parseSquare(shape, square);
  return p !== null && (p.file + p.rank) % 2 === 1;
}

/**
 * Đọc phần xếp quân (trường đầu) của FEN: hàng trên cùng trước, cách bằng `/`, số là số ô trống, chữ hoa là Trắng / Đỏ, chữ
 * thường là Đen. Dùng cho FEN đầy đủ của cả hai loại cờ và FEN rút gọn của bàn nhỏ (design §3.2). Sai thì ném lỗi.
 */
export function parsePlacement(shape: BoardShape, fen: string): Map<string, BoardPiece> {
  const rows = (fen.trim().split(/\s+/)[0] ?? '').split('/');
  if (rows.length !== shape.rows) throw new Error(`FEN cần ${shape.rows} hàng: ${fen}`);
  const codes = shape.variant === 'xiangqi' ? XIANGQI_CODES : CHESS_CODES;
  const pieces = new Map<string, BoardPiece>();
  rows.forEach((row, i) => {
    const rank = shape.rows - 1 - i;
    let file = 0;
    for (const ch of row.match(/\d+|./g) ?? []) {
      if (/^\d+$/.test(ch)) {
        file += Number(ch);
        continue;
      }
      const lower = ch.toLowerCase();
      if (!codes.includes(lower)) throw new Error(`Quân lạ "${ch}" trong FEN: ${fen}`);
      if (file >= shape.cols) throw new Error(`Hàng ${i + 1} dài quá ${shape.cols} ô: ${fen}`);
      pieces.set(squareName(shape, file, rank), { side: ch === lower ? 'b' : 'w', type: lower as PieceCode });
      file += 1;
    }
    if (file !== shape.cols) throw new Error(`Hàng ${i + 1} phải đủ ${shape.cols} ô: ${fen}`);
  });
  return pieces;
}

/** Bên tới lượt theo trường thứ hai của FEN; FEN rút gọn (không có trường này) coi như Trắng / Đỏ. */
export function sideToMove(fen: string): Side {
  const field = fen.trim().split(/\s+/)[1];
  // Thư viện cờ tướng ghi Đỏ là `w` (cũng có nơi ghi `r`)
  return field === 'b' ? 'b' : 'w';
}

/**
 * Bên của bé ở câu đố (CH-Q36: bên giải ở dưới). Câu đố dạng Lichess (`opponentFirst`) ghi thế trước nước của đối phương, nên
 * bên giải là bên không tới lượt trong FEN.
 */
export function puzzleSide(fen: string, opponentFirst: boolean): Side {
  const toMove = sideToMove(fen);
  if (!opponentFirst) return toMove;
  return toMove === 'w' ? 'b' : 'w';
}

/** Lề hai bên bàn trên điện thoại (px, tổng hai bên). */
export const BOARD_MARGIN = 16;
/** Bàn đầy đủ rộng tối đa 560 px trên máy tính (design §6.1). */
export const BOARD_MAX_WIDTH = 560;
/** Ô bàn nhỏ tối đa (px): bàn nhỏ to hơn vùng chạm UI-7 của Hạt / Mầm nhưng không chiếm hết màn máy tính. */
export const SMALL_CELL_MAX = 100;
/** Ô nhỏ nhất (px) khi khung quá hẹp; bàn vẫn hiện đủ, không tràn. */
export const CELL_MIN = 24;

/**
 * Cỡ ô (px) cho khung `width × height`, trừ `reserve` px chiều cao cho thanh trên / dưới bàn. Bàn rộng hết chiều ngang điện
 * thoại dọc (ngoại lệ UI-7, CH-Q15), không cao quá phần còn lại; bàn đầy đủ tối đa `BOARD_MAX_WIDTH`, bàn nhỏ ô tối đa
 * `SMALL_CELL_MAX`.
 */
export function cellSize(shape: BoardShape, width: number, height: number, reserve: number): number {
  const fit = Math.min((width - BOARD_MARGIN) / shape.cols, (height - reserve) / shape.rows);
  const cap = shape.small ? SMALL_CELL_MAX : BOARD_MAX_WIDTH / shape.cols;
  return Math.max(CELL_MIN, Math.floor(Math.min(fit, cap)));
}

/** Các nước hợp lệ đi từ `from`. */
export function movesFrom(moves: readonly BoardMove[], from: string): BoardMove[] {
  return moves.filter((m) => m.from === from);
}

/** Ô cung (cờ tướng): cột d–f, hàng 0–2 và 7–9; dùng để vẽ đường chéo cung. */
export const PALACE = { files: [3, 5], ranks: [[0, 2] as const, [7, 9] as const] } as const;

/** Sông cờ tướng nằm giữa hàng 4 và hàng 5. */
export const RIVER_RANK = 4;
