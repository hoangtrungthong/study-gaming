import type { BoardRules, ChessPieceCode } from '../rules/types.js';

// Hàm đánh giá thế cờ vua cho máy đối thủ (spec `chess` design §5.2): giá quân + bảng điểm vị trí (PST), số nguyên centipawn.
//
// Nguồn số: TỰ SOẠN cho dự án (2026-12-18), không chép bảng của engine nào (GPL hay khác). Giá quân theo thang quen thuộc
// trong sách cờ (Tốt 1, Mã / Tượng ~3, Xe 5, Hậu 9), Tượng nhỉnh hơn Mã một chút. Mỗi bảng PST viết tay từ vài nguyên tắc
// phổ thông ghi ngay trên bảng (quân vào trung tâm, Tốt tiến lên, Xe lên hàng 7, Vua trốn ở trung cuộc và ra giữa ở tàn
// cuộc). Số chỉ là điểm xuất phát; chỉnh khi chơi thử (việc 4.5) thì sửa ở đây.
//
// Hợp đồng với `search.ts` (việc 4.1): `(rules) => number`, điểm theo phía BÊN TỚI LƯỢT (dương là tốt cho bên tới lượt).
// Chỉ chấm quân + vị trí cho thế chưa kết thúc; chiếu hết / hoà do tìm kiếm tự xử. Hàm không đổi thế cờ.

/** Giá quân (centipawn). Vua không tính giá: mất Vua là hết ván, tìm kiếm xử ở điểm chiếu hết. */
export const CHESS_PIECE_VALUES: Readonly<Record<ChessPieceCode, number>> = {
  p: 100,
  n: 310,
  b: 330,
  r: 500,
  q: 900,
  k: 0,
};

// Mọi bảng viết theo phía Trắng, nhìn bàn như sơ đồ: dòng đầu là hàng 8, dòng cuối là hàng 1, cột a → h.
// Quân Đen dùng cùng bảng, lật theo hàng (ô a8 của Đen tra như ô a1 của Trắng).

// Tốt: càng gần hàng phong cấp càng giá; Tốt giữa (d, e) tiến lên được cộng thêm; Tốt d2 / e2 đứng yên bị trừ để mở
// đường cho Tượng.
// prettier-ignore
const PAWN = [
  0, 0, 0, 0, 0, 0, 0, 0,
  60, 60, 60, 60, 60, 60, 60, 60,
  30, 30, 35, 40, 40, 35, 30, 30,
  12, 12, 18, 26, 26, 18, 12, 12,
  4, 6, 10, 22, 22, 10, 6, 4,
  2, 4, 6, 10, 10, 6, 4, 2,
  0, 0, 0, -8, -8, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0,
];

// Mã: ở mép / góc ít nước đi nên bị trừ mạnh, càng vào giữa càng cộng.
// prettier-ignore
const KNIGHT = [
  -40, -25, -20, -20, -20, -20, -25, -40,
  -25, -10, 0, 4, 4, 0, -10, -25,
  -20, 2, 10, 14, 14, 10, 2, -20,
  -18, 4, 14, 20, 20, 14, 4, -18,
  -18, 2, 14, 20, 20, 14, 2, -18,
  -20, 4, 10, 12, 12, 10, 4, -20,
  -25, -10, 0, 4, 4, 0, -10, -25,
  -40, -22, -20, -18, -18, -20, -22, -40,
];

// Tượng: tránh góc và mép, thích đường chéo dài; ô xuất phát bị trừ nhẹ để khuyến khích ra quân.
// prettier-ignore
const BISHOP = [
  -15, -8, -8, -8, -8, -8, -8, -15,
  -8, 0, 2, 2, 2, 2, 0, -8,
  -8, 4, 6, 8, 8, 6, 4, -8,
  -8, 2, 8, 10, 10, 8, 2, -8,
  -8, 6, 8, 10, 10, 8, 6, -8,
  -8, 8, 8, 6, 6, 8, 8, -8,
  -8, 8, 2, 4, 4, 2, 8, -8,
  -15, -8, -10, -8, -8, -10, -8, -15,
];

// Xe: lên hàng 7 (hàng Tốt của đối phương) được cộng; cột giữa ở hàng 1 nhỉnh hơn (sau nhập thành Xe vào d1 / f1).
// prettier-ignore
const ROOK = [
  0, 0, 4, 6, 6, 4, 0, 0,
  12, 15, 15, 15, 15, 15, 15, 12,
  -4, 0, 2, 4, 4, 2, 0, -4,
  -4, 0, 2, 4, 4, 2, 0, -4,
  -4, 0, 2, 4, 4, 2, 0, -4,
  -4, 0, 2, 4, 4, 2, 0, -4,
  -4, 0, 2, 4, 4, 2, 0, -4,
  -2, 0, 4, 8, 8, 4, 0, -2,
];

// Hậu: chênh lệch nhỏ (Hậu đi xa ở đâu cũng mạnh), chỉ tránh góc.
// prettier-ignore
const QUEEN = [
  -16, -8, -6, -4, -4, -6, -8, -16,
  -8, 0, 2, 2, 2, 2, 0, -8,
  -6, 2, 4, 4, 4, 4, 2, -6,
  -4, 2, 4, 5, 5, 4, 2, -4,
  -4, 2, 4, 5, 5, 4, 2, -4,
  -6, 2, 4, 4, 4, 4, 2, -6,
  -8, 0, 2, 0, 0, 2, 0, -8,
  -16, -8, -6, -2, -2, -6, -8, -16,
];

// Vua ở trung cuộc: ở hàng 1, sau nhập thành (g1, b1) là chỗ an toàn nhất; ra giữa bàn bị trừ nặng.
// prettier-ignore
const KING_MIDDLE = [
  -50, -50, -50, -50, -50, -50, -50, -50,
  -45, -45, -45, -45, -45, -45, -45, -45,
  -40, -40, -40, -45, -45, -40, -40, -40,
  -35, -35, -40, -45, -45, -40, -35, -35,
  -30, -30, -35, -40, -40, -35, -30, -30,
  -20, -20, -25, -30, -30, -25, -20, -20,
  4, 4, -6, -14, -14, -6, 4, 4,
  16, 24, 8, -6, 0, 6, 26, 18,
];

// Vua ở tàn cuộc: ít quân thì Vua là quân đánh, càng gần giữa bàn càng tốt.
// prettier-ignore
const KING_END = [
  -40, -26, -18, -12, -12, -18, -26, -40,
  -24, -10, 0, 6, 6, 0, -10, -24,
  -18, 0, 14, 20, 20, 14, 0, -18,
  -14, 4, 20, 28, 28, 20, 4, -14,
  -14, 4, 20, 28, 28, 20, 4, -14,
  -18, 0, 14, 20, 20, 14, 0, -18,
  -24, -10, 0, 6, 6, 0, -10, -24,
  -40, -26, -18, -12, -12, -18, -26, -40,
];

const TABLES: Readonly<Record<Exclude<ChessPieceCode, 'k'>, readonly number[]>> = {
  p: PAWN,
  n: KNIGHT,
  b: BISHOP,
  r: ROOK,
  q: QUEEN,
};

/** Điểm "độ trung cuộc" của mỗi quân (Mã / Tượng 1, Xe 2, Hậu 4); đủ quân hai bên là 24. */
const PHASE_WEIGHT: Readonly<Record<ChessPieceCode, number>> = { p: 0, n: 1, b: 1, r: 2, q: 4, k: 0 };
const PHASE_FULL = 24;

/**
 * Điểm thế cờ vua (centipawn) theo phía bên tới lượt: dương là tốt cho bên tới lượt. Bảng Vua trộn giữa trung cuộc và tàn
 * cuộc theo lượng quân lớn còn trên bàn. Chỉ dùng cho `variant === 'chess'`; loại cờ khác thì ném lỗi.
 */
export function evalChess(rules: BoardRules): number {
  if (rules.variant !== 'chess') throw new Error(`evalChess chỉ chấm cờ vua, nhận: ${rules.variant}`);
  // Đọc cả bàn từ phần xếp quân của FEN: một lần gọi, nhanh hơn 64 lần `pieceAt` qua lớp bọc thư viện
  const placement = rules.fen().split(' ')[0]!;
  let base = 0; // giá quân + PST trừ Vua, phía Trắng
  let kingMiddle = 0;
  let kingEnd = 0;
  let phase = 0;
  let index = 0; // 0 = a8, 63 = h1, khớp thứ tự dòng của bảng
  for (const ch of placement) {
    if (ch === '/') continue;
    if (ch >= '1' && ch <= '8') {
      index += Number(ch);
      continue;
    }
    const type = ch.toLowerCase() as ChessPieceCode;
    const white = ch !== type;
    // Đen lật theo hàng: ô (hàng r, cột f) tra ở (7 − r, f)
    const at = white ? index : (7 - (index >> 3)) * 8 + (index & 7);
    const sign = white ? 1 : -1;
    phase += PHASE_WEIGHT[type];
    if (type === 'k') {
      kingMiddle += sign * KING_MIDDLE[at]!;
      kingEnd += sign * KING_END[at]!;
    } else {
      base += sign * (CHESS_PIECE_VALUES[type] + TABLES[type][at]!);
    }
    index += 1;
  }
  // Phong cấp làm lượng quân vượt mức đủ: vẫn coi là trung cuộc đầy đủ
  const mid = Math.min(phase, PHASE_FULL);
  const king = (kingMiddle * mid + kingEnd * (PHASE_FULL - mid)) / PHASE_FULL;
  // Làm tròn đối xứng quanh 0 (`Math.round` đẩy .5 lên phía dương): thế và thế lật màu phải ra cùng điểm
  const white = base + Math.sign(king) * Math.round(Math.abs(king));
  // `|| 0` bỏ số −0 (đổi dấu của 0), để thế cân bằng luôn trả đúng 0
  return (rules.turn() === 'w' ? white : -white) || 0;
}
