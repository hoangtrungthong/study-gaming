import type { BoardIsland, PieceLang, RegionStatus } from '../types.js';
import type { PieceCode } from './types.js';

/**
 * Tên quân của hai loại cờ (spec `chess` design §3.5). Tên tiếng Việt của cờ vua chỉ dùng trong lời giải thích; tên đọc
 * riêng của quân cờ vua là ngoại ngữ (CH-4). Cờ tướng đọc "Xe – Chariot" (CH-Q6, `pieceLabel`).
 */

/** Mã quân cờ vua. */
export type ChessPiece = Extract<PieceCode, 'k' | 'q' | 'r' | 'b' | 'n' | 'p'>;
/** Mã quân cờ tướng (khớp thư viện cờ tướng). */
export type XiangqiPiece = Extract<PieceCode, 'k' | 'a' | 'b' | 'r' | 'n' | 'c' | 'p'>;
/** Bên của quân: `w` là Trắng (cờ vua) / Đỏ (cờ tướng), `b` là Đen, cùng quy ước FEN. */
export type PieceSide = 'w' | 'b';

/** Tên tiếng Nhật: chữ hiện trên màn hình và cách đọc bằng kana (giọng đọc dùng `reading`). */
export interface JaPieceName {
  text: string;
  reading: string;
}

/** Tên một quân; tiếng Nhật theo bên vì Tướng, Tốt cờ tướng có tên khác nhau ở hai bên. */
export interface PieceName {
  vi: string;
  en: string;
  ja: Record<PieceSide, JaPieceName>;
}

/** Tên quân cờ tướng kèm chữ Hán trên mặt quân (chữ phồn thể, Đỏ / Đen). */
export interface XiangqiPieceName extends PieceName {
  glyph: Record<PieceSide, string>;
}

/** Các quân theo thứ tự giới thiệu ở bảng tên (design §3.5). */
export const CHESS_PIECES: readonly ChessPiece[] = ['k', 'q', 'r', 'b', 'n', 'p'];
export const XIANGQI_PIECES: readonly XiangqiPiece[] = ['k', 'a', 'b', 'r', 'n', 'c', 'p'];

const ja = (w: string, wReading: string, b = w, bReading = wReading): Record<PieceSide, JaPieceName> => ({
  w: { text: w, reading: wReading },
  b: { text: b, reading: bReading },
});

/** Tên quân cờ vua: tiếng Nhật katakana do chủ sản phẩm chốt (CH-Q5). */
export const CHESS_PIECE_NAMES: Readonly<Record<ChessPiece, PieceName>> = {
  k: { vi: 'Vua', en: 'King', ja: ja('キング', 'キング') },
  q: { vi: 'Hậu', en: 'Queen', ja: ja('クイーン', 'クイーン') },
  r: { vi: 'Xe', en: 'Rook', ja: ja('ルーク', 'ルーク') },
  b: { vi: 'Tượng', en: 'Bishop', ja: ja('ビショップ', 'ビショップ') },
  n: { vi: 'Mã', en: 'Knight', ja: ja('ナイト', 'ナイト') },
  p: { vi: 'Tốt', en: 'Pawn', ja: ja('ポーン', 'ポーン') },
};

/**
 * Tên quân cờ tướng. Tên tiếng Anh và tiếng Nhật là **nháp** (`XIANGQI_FOREIGN_NAMES_STATUS`), chờ chủ sản phẩm duyệt và người
 * biết tiếng Nhật kiểm (việc 5.3); tên tiếng Việt và chữ trên mặt quân theo design §3.5.
 */
export const XIANGQI_PIECE_NAMES: Readonly<Record<XiangqiPiece, XiangqiPieceName>> = {
  k: { vi: 'Tướng', en: 'General', ja: ja('帥', 'すい', '将', 'しょう'), glyph: { w: '帥', b: '將' } },
  a: { vi: 'Sĩ', en: 'Advisor', ja: ja('士', 'し'), glyph: { w: '仕', b: '士' } },
  b: { vi: 'Tượng', en: 'Elephant', ja: ja('象', 'しょう'), glyph: { w: '相', b: '象' } },
  r: { vi: 'Xe', en: 'Chariot', ja: ja('車', 'しゃ'), glyph: { w: '俥', b: '車' } },
  n: { vi: 'Mã', en: 'Horse', ja: ja('馬', 'ま'), glyph: { w: '傌', b: '馬' } },
  c: { vi: 'Pháo', en: 'Cannon', ja: ja('砲', 'ほう'), glyph: { w: '炮', b: '砲' } },
  p: { vi: 'Tốt', en: 'Soldier', ja: ja('兵', 'へい', '卒', 'そつ'), glyph: { w: '兵', b: '卒' } },
};

/** Trạng thái tên tiếng Anh / tiếng Nhật của quân cờ tướng: còn `draft` tới khi chủ sản phẩm duyệt (việc 5.3). */
export const XIANGQI_FOREIGN_NAMES_STATUS: RegionStatus = 'draft';

/** Các quân của một loại cờ. */
export function piecesOf(island: BoardIsland): readonly PieceCode[] {
  return island === 'chess' ? CHESS_PIECES : XIANGQI_PIECES;
}

/** Mã quân có ở loại cờ này (cờ vua không có `a`, `c`; cờ tướng không có `q`). */
export function isPieceOf(island: BoardIsland, code: PieceCode): boolean {
  return piecesOf(island).includes(code);
}

function namesOf(island: BoardIsland, code: PieceCode): PieceName {
  if (!isPieceOf(island, code)) throw new Error(`Quân "${code}" không có ở ${island}`);
  return island === 'chess' ? CHESS_PIECE_NAMES[code as ChessPiece] : XIANGQI_PIECE_NAMES[code as XiangqiPiece];
}

/** Tên hiện của quân theo ngôn ngữ (tiếng Nhật lấy chữ, không lấy kana). Mã quân không thuộc loại cờ thì báo lỗi. */
export function pieceName(island: BoardIsland, code: PieceCode, lang: PieceLang | 'vi', side: PieceSide = 'w'): string {
  const names = namesOf(island, code);
  return lang === 'ja' ? names.ja[side].text : names[lang];
}

/** Cách đọc tên quân bằng ngoại ngữ cho giọng đọc: tiếng Nhật đọc theo kana. */
export function pieceReading(island: BoardIsland, code: PieceCode, lang: PieceLang, side: PieceSide = 'w'): string {
  const names = namesOf(island, code);
  return lang === 'ja' ? names.ja[side].reading : names.en;
}

/** Tên quân đọc cho bé: cờ vua chỉ tên ngoại ngữ (CH-4); cờ tướng ghép tên Việt với tên ngoại ngữ, "Xe – Chariot" (CH-Q6). */
export function pieceLabel(island: BoardIsland, code: PieceCode, lang: PieceLang, side: PieceSide = 'w'): string {
  const foreign = pieceName(island, code, lang, side);
  return island === 'chess' ? foreign : `${pieceName(island, code, 'vi')} – ${foreign}`;
}

/** Chữ Hán trên mặt quân cờ tướng. */
export function xiangqiGlyph(code: XiangqiPiece, side: PieceSide): string {
  return XIANGQI_PIECE_NAMES[code].glyph[side];
}
