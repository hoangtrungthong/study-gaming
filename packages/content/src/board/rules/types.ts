// Giao diện luật chung cho cờ vua và cờ tướng (spec `chess`, design §4.1). Phần phụ thuộc thư viện chỉ nằm ở lớp bọc
// (`chess.ts`, `xiangqi.ts`); AI, trò và bàn cờ chỉ nói chuyện qua `BoardRules`, tạo bằng `createRules` (`index.ts`).

/** Loại cờ. */
export type Variant = 'chess' | 'xiangqi';

/** Bên: `w` là Trắng (cờ vua) hoặc Đỏ (cờ tướng), `b` là Đen. */
export type Side = 'w' | 'b';

/**
 * Mã quân, chữ thường. Cờ vua `k q r b n p`; cờ tướng `k a b r n c p` (khớp thư viện cờ tướng, design §3.2).
 * Tạm đặt ở đây vì `board/types.ts` (việc 1.1) chưa có; khi việc 1.1 merge thì chuyển sang đó và nhập lại.
 */
export type ChessPieceCode = 'k' | 'q' | 'r' | 'b' | 'n' | 'p';
export type XiangqiPieceCode = 'k' | 'a' | 'b' | 'r' | 'n' | 'c' | 'p';
export type PieceCode = ChessPieceCode | XiangqiPieceCode;

/** Cỡ bàn nhỏ (design §3.2, §4.3). Tạm đặt ở đây như `PieceCode`, chuyển sang `board/types.ts` khi việc 1.1 merge. */
export type BoardSize = 4 | 5 | 6;

/** Quân trên một ô. */
export interface Piece {
  side: Side;
  type: PieceCode;
}

/** Quân phong cấp của cờ vua. */
export type Promotion = 'q' | 'r' | 'b' | 'n';

/** Một nước đi; ô theo tên (`e2`), đổi sang / từ UCI ở `moveToUci` / `uciToMove`. */
export interface BoardMove {
  from: string;
  to: string;
  promotion?: Promotion;
}

/** Kết quả một nước đã đi: ai đi, quân gì, ăn quân gì, có chiếu không, phong cấp… */
export interface MoveInfo extends BoardMove {
  side: Side;
  piece: PieceCode;
  captured?: PieceCode;
  /** Nước này làm bên kia bị chiếu. */
  check: boolean;
  /** Cờ vua: nhập thành cánh Vua (`k`) hay cánh Hậu (`q`); bàn cờ cần biết để dời cả Xe. */
  castle?: 'k' | 'q';
  /** Cờ vua: bắt tốt qua đường (quân bị ăn không nằm ở ô `to`). */
  enPassant?: boolean;
}

/** Ván kết thúc thế nào (`end()`); `null` là ván còn tiếp. */
export type GameEnd =
  | { kind: 'mate'; winner: Side }
  // cờ tướng: hết nước đi = thua (CH-Q13)
  | { kind: 'no-moves'; winner: Side }
  // cờ vua hoà
  | { kind: 'stalemate' }
  | { kind: 'threefold' }
  | { kind: 'fifty' }
  | { kind: 'material' }
  // luật châu Á (§4.4)
  | { kind: 'axf-draw' }
  | { kind: 'axf-loss'; loser: Side; reason: 'perpetual-check' | 'perpetual-chase' };

export interface BoardRules {
  readonly variant: Variant;
  fen(): string;
  /** Bên tới lượt ('w' = Trắng / Đỏ). */
  turn(): Side;
  /** Nước hợp lệ của bên tới lượt, lọc theo ô đi nếu có `from` (đã trừ nước bị luật cấm AXF chặn, §4.4). */
  moves(from?: string): BoardMove[];
  /** Đi một nước; nước không hợp lệ thì ném lỗi, thế cờ giữ nguyên. */
  play(m: BoardMove): MoveInfo;
  /** Lùi nước vừa đi; không còn nước nào trong lịch sử thì không làm gì. */
  undo(): void;
  inCheck(): boolean;
  end(): GameEnd | null;
  pieceAt(sq: string): Piece | null;
  /** Các nước đã đi từ thế nạp vào (mới nhất ở cuối). */
  history(): MoveInfo[];
}
