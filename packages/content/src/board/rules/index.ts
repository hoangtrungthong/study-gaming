import { createChessRules } from './chess.js';
import type { BoardRules, Variant } from './types.js';
import { createXiangqiRules } from './xiangqi.js';

/** Luật theo loại cờ (design §4.1); thiếu `fen` thì thế mở đầu, FEN sai thì ném lỗi. */
export function createRules(variant: Variant, fen?: string): BoardRules {
  return variant === 'chess' ? createChessRules(fen) : createXiangqiRules(fen);
}
