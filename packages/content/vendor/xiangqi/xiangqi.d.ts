// Khai báo kiểu cho xiangqi.js chép về (không có sẵn kiểu). Tự viết, chỉ gồm phần API dùng trong repo; thêm hàm thì
// đối chiếu mã nguồn xiangqi.js cùng thư mục. Ô cờ: cột a–i, hàng 0–9 (hàng 0 là hàng cuối của Đỏ).

export type XiangqiColor = 'r' | 'b';
export type XiangqiPieceType = 'p' | 'c' | 'r' | 'n' | 'b' | 'a' | 'k';

export interface XiangqiPiece {
  type: XiangqiPieceType;
  color: XiangqiColor;
}

export interface XiangqiMove {
  color: XiangqiColor;
  from: string;
  to: string;
  /** `n` đi thường, `c` ăn quân. */
  flags: string;
  /** Mã quân; thư viện viết hoa theo lượt **lúc gọi** (không theo bên đi), nên `history({ verbose: true })` sai hoa / thường một bên. */
  piece: string;
  captured?: XiangqiPieceType;
  /** Nước dạng ICCS của thư viện, vd. `h2e2`. */
  iccs: string;
}

export interface XiangqiFenValidation {
  valid: boolean;
  error_number: number;
  error: string;
}

export interface XiangqiInstance {
  load(fen: string): boolean;
  reset(): void;
  fen(): string;
  validate_fen(fen: string): XiangqiFenValidation;
  /** Đỏ là `r` (FEN nạp vào nhận `w`, nhưng `fen()` / `turn()` trả `r`). */
  turn(): XiangqiColor;
  moves(): string[];
  moves(options: { verbose: true; square?: string; legal?: boolean }): XiangqiMove[];
  moves(options: { verbose?: false; square?: string; legal?: boolean }): string[];
  move(move: string | { from: string; to: string }): XiangqiMove | null;
  undo(): XiangqiMove | null;
  in_check(): boolean;
  in_checkmate(): boolean;
  in_stalemate(): boolean;
  in_draw(): boolean;
  in_threefold_repetition(): boolean;
  insufficient_material(): boolean;
  game_over(): boolean;
  get(square: string): XiangqiPiece | null;
  put(piece: XiangqiPiece, square: string): boolean;
  remove(square: string): XiangqiPiece | null;
  board(): (XiangqiPiece | null)[][];
  /** Sai ở thế có quân chiếu (VENDOR.md, "Lỗi đã biết"): đếm perft bằng `moves()`. */
  perft(depth: number): number;
  history(): string[];
  history(options: { verbose: true }): XiangqiMove[];
}

export const Xiangqi: new (fen?: string) => XiangqiInstance;
