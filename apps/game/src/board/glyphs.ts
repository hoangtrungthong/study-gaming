import type { PieceCode, Side, Variant } from './geometry';

// Mặt quân (design §6.1). Cờ vua dùng một bộ ký hiệu đặc ♚♛♜♝♞♟ cho cả hai bên (CH-Q14, CH-Q27): hai bên cùng hình, khác
// màu thân và màu viền. Cờ tướng dùng chữ Hán bộ truyền thống (CH-Q32). Phông thật (Noto Sans Symbols 2, phần cắt Noto Sans
// TC) thêm ở việc 6.4.

/** Ký tự chọn kiểu chữ (U+FE0E): không cho máy vẽ ♟ thành emoji màu. */
const TEXT_STYLE = '︎';

const CHESS: Record<string, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };

const XIANGQI: Record<Side, Record<string, string>> = {
  w: { k: '帥', a: '仕', b: '相', r: '俥', n: '傌', c: '炮', p: '兵' },
  b: { k: '將', a: '士', b: '象', r: '車', n: '馬', c: '砲', p: '卒' },
};

/** Chữ vẽ một quân; mã quân không có ở loại cờ này thì ném lỗi. */
export function pieceGlyph(variant: Variant, side: Side, type: PieceCode): string {
  const glyph = variant === 'chess' ? CHESS[type] : XIANGQI[side][type];
  if (!glyph) throw new Error(`Không có quân "${type}" trong ${variant}`);
  return variant === 'chess' ? glyph + TEXT_STYLE : glyph;
}

/** Chữ của sông cờ tướng, nửa trái và nửa phải. */
export const RIVER_TEXT = ['楚河', '漢界'] as const;
