import type { BoardMove, Promotion } from './types.js';

const UCI = /^([a-i][0-9])([a-i][0-9])([qrbn])?$/;

/**
 * Nước dạng UCI (`e2e4`, `e7e8q`; cờ tướng `h2e2`, hàng 0–9) → `BoardMove` (design §3.2). Chuỗi sai dạng thì ném lỗi.
 */
export function uciToMove(uci: string): BoardMove {
  const m = UCI.exec(uci);
  if (!m) throw new Error(`Nước UCI không hợp lệ: ${uci}`);
  const move: BoardMove = { from: m[1]!, to: m[2]! };
  if (m[3]) move.promotion = m[3] as Promotion;
  return move;
}

/** `BoardMove` → chuỗi UCI. */
export function moveToUci(m: BoardMove): string {
  return `${m.from}${m.to}${m.promotion ?? ''}`;
}
