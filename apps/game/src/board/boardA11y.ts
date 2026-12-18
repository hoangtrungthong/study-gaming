import { COLOR } from '../theme/tokens';
import {
  parseSquare,
  type BoardPiece,
  type BoardShape,
  type PieceCode,
  type Promotion,
  type Side,
  type Variant,
} from './geometry';

// Trợ năng bàn cờ (design §6.3, CH-Q27 (a)): nhãn đọc màn hình tiếng Việt cho từng ô, câu báo sau mỗi nước cho vùng
// `aria-live`, màu của các dấu trên bàn. Tên ngoại ngữ của quân thuộc phần đọc của trò (việc 7, 8.3), không ở đây.

/** Tên tiếng Việt của quân (design §3.5), dùng cho nhãn đọc màn hình và lời mặc định của bảng phong cấp. */
export const PIECE_NAMES_VI: Record<Variant, Partial<Record<PieceCode, string>>> = {
  chess: { k: 'Vua', q: 'Hậu', r: 'Xe', b: 'Tượng', n: 'Mã', p: 'Tốt' },
  xiangqi: { k: 'Tướng', a: 'Sĩ', b: 'Tượng', r: 'Xe', n: 'Mã', c: 'Pháo', p: 'Tốt' },
};

/** Tên bên: cờ vua Trắng / Đen, cờ tướng Đỏ / Đen. */
export function sideNameVi(variant: Variant, side: Side): string {
  if (side === 'b') return 'đen';
  return variant === 'chess' ? 'trắng' : 'đỏ';
}

/** "Mã trắng", "Pháo đỏ". */
export function pieceNameVi(variant: Variant, piece: BoardPiece): string {
  return `${PIECE_NAMES_VI[variant][piece.type] ?? piece.type} ${sideNameVi(variant, piece.side)}`;
}

/**
 * Tên ô để đọc: cờ vua theo tên ô (`e4`); cờ tướng "hàng 3 cột 2", hàng đếm 1–10 từ phía Đỏ, cột đếm 1–9 từ trái sang
 * (nhìn từ phía Đỏ).
 */
export function squareNameVi(shape: BoardShape, square: string): string {
  if (shape.variant === 'chess') return square;
  const p = parseSquare(shape, square);
  return p ? `hàng ${p.rank + 1} cột ${p.file + 1}` : square;
}

/** Trạng thái của ô mà hình vẽ cho biết; nhãn đọc màn hình nói lại bằng lời. */
export interface CellState {
  selected?: boolean;
  /** Ô quân đang chọn đi tới được; `capture` là ô có quân bị ăn. */
  target?: 'move' | 'capture' | null;
  lastMove?: boolean;
  check?: boolean;
  highlight?: boolean;
}

/** Nhãn `aria-label` của một ô: "e4, trống", "c3, Mã trắng, đang chọn", "hàng 3 cột 2, Pháo đỏ". */
export function cellLabel(
  shape: BoardShape,
  square: string,
  piece: BoardPiece | undefined,
  state: CellState = {},
): string {
  const parts = [squareNameVi(shape, square), piece ? pieceNameVi(shape.variant, piece) : 'trống'];
  if (state.selected) parts.push('đang chọn');
  if (state.target === 'move') parts.push('đi tới được');
  if (state.target === 'capture') parts.push('ăn được');
  if (state.check) parts.push('đang bị chiếu');
  if (state.lastMove) parts.push('nước vừa đi');
  if (state.highlight) parts.push('ô cần chú ý');
  return parts.join(', ');
}

/** Một nước để báo bằng lời. */
export interface MoveNews {
  /** Bé đi hay máy (đối phương) đi. */
  by: 'player' | 'opponent';
  piece: BoardPiece;
  to: string;
  captured?: BoardPiece;
  promotion?: Promotion;
  check?: boolean;
}

/** Câu báo cho vùng `aria-live` sau một nước: "Bạn đi Mã tới c3", "Máy đi Tượng tới f5, ăn Tốt, chiếu". */
export function moveAnnouncement(shape: BoardShape, news: MoveNews): string {
  const names = PIECE_NAMES_VI[shape.variant];
  const who = news.by === 'player' ? 'Bạn' : 'Máy';
  let text = `${who} đi ${names[news.piece.type] ?? news.piece.type} tới ${squareNameVi(shape, news.to)}`;
  if (news.captured) text += `, ăn ${names[news.captured.type] ?? news.captured.type}`;
  if (news.promotion) text += `, phong ${names[news.promotion]}`;
  if (news.check) text += ', chiếu';
  return text;
}

/**
 * Màu của bàn, chọn từ token UI-1 (`theme/tokens.css`). `BoardView` gắn các biến CSS `--board-*` từ bảng này, nên test
 * tương phản (dấu trên bàn ≥ 3:1 với nền ô, design §6.3) kiểm đúng màu đang vẽ.
 */
export const BOARD_TOKENS = {
  /** Ô sáng / ô tối của cờ vua. */
  light: 'sand',
  dark: 'leaf',
  /** Mặt bàn cờ tướng và đường kẻ. */
  xiangqiBg: 'sand',
  line: 'ink',
  /** Chấm, vòng, viền đứt, góc tô sáng. */
  mark: 'ink',
  /** Nền của quân đang chọn. */
  selected: 'sun',
  /** Răng cưa của ô bị chiếu. */
  check: 'berry',
  /** Quân: Trắng thân `surface` viền `ink`; Đen thân `ink` viền `surface`; Đỏ chữ + viền `berry` trên đĩa `surface`. */
  pieceLight: 'surface',
  pieceDark: 'ink',
  pieceRed: 'berry',
} as const satisfies Record<string, keyof typeof COLOR>;

/** Biến CSS tên `--board-<khoá>` trỏ tới token tương ứng. */
export function boardCssVars(): Record<string, string> {
  return Object.fromEntries(
    Object.entries(BOARD_TOKENS).map(([key, token]) => [
      `--board-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`,
      `var(--${token.replace(/([a-z])([A-Z0-9])/g, '$1-$2').toLowerCase()})`,
    ]),
  );
}

/** Tỉ lệ tương phản WCAG giữa hai màu `#rrggbb`. */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}
