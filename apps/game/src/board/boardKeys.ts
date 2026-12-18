import type { ViewCell } from './geometry';

// Bàn phím trên bàn cờ (design §6.3): mũi tên đi giữa các ô theo vị trí trên màn (đã lật bàn thì "lên" vẫn là lên),
// Enter / Space là chạm ô, Esc bỏ chọn. Hàm thuần để test; `BoardView` gắn vào `keydown` của lưới.

export type BoardKeyAction = { kind: 'focus'; cell: ViewCell } | { kind: 'activate' } | { kind: 'cancel' };

const STEP: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

/** Việc cần làm cho một phím trên lưới `rows × cols`; phím khác thì `null` (để trang xử lý như thường). */
export function boardKey(key: string, cell: ViewCell, rows: number, cols: number): BoardKeyAction | null {
  const step = STEP[key];
  if (step) {
    const row = Math.min(rows - 1, Math.max(0, cell.row + step[0]));
    const col = Math.min(cols - 1, Math.max(0, cell.col + step[1]));
    return { kind: 'focus', cell: { row, col } };
  }
  if (key === 'Home') return { kind: 'focus', cell: { row: cell.row, col: 0 } };
  if (key === 'End') return { kind: 'focus', cell: { row: cell.row, col: cols - 1 } };
  if (key === 'Enter' || key === ' ') return { kind: 'activate' };
  if (key === 'Escape') return { kind: 'cancel' };
  return null;
}

/**
 * Phím trên bảng phong cấp (`count` nút xếp `cols` cột): trái / phải đổi một nút, lên / xuống đổi một hàng, vòng quanh hai
 * đầu; Enter / Space chọn; Esc huỷ. Trả chỉ số nút mới, `'choose'`, `'cancel'` hoặc `null`.
 */
export function pickerKey(key: string, index: number, count: number, cols = 1): number | 'choose' | 'cancel' | null {
  const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[key];
  if (step !== undefined) return (index + step + count) % count;
  if (key === 'Enter' || key === ' ') return 'choose';
  if (key === 'Escape') return 'cancel';
  return null;
}
