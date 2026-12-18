import { describe, expect, it } from 'vitest';
import { boardKey, pickerKey } from './boardKeys';

describe('phím trên bàn cờ', () => {
  it('mũi tên đi một ô theo hướng trên màn', () => {
    const at = { row: 3, col: 3 };
    expect(boardKey('ArrowUp', at, 8, 8)).toEqual({ kind: 'focus', cell: { row: 2, col: 3 } });
    expect(boardKey('ArrowDown', at, 8, 8)).toEqual({ kind: 'focus', cell: { row: 4, col: 3 } });
    expect(boardKey('ArrowLeft', at, 8, 8)).toEqual({ kind: 'focus', cell: { row: 3, col: 2 } });
    expect(boardKey('ArrowRight', at, 8, 8)).toEqual({ kind: 'focus', cell: { row: 3, col: 4 } });
  });

  it('ở mép bàn thì đứng yên, không vòng sang mép kia', () => {
    expect(boardKey('ArrowUp', { row: 0, col: 0 }, 8, 8)).toEqual({ kind: 'focus', cell: { row: 0, col: 0 } });
    expect(boardKey('ArrowRight', { row: 9, col: 8 }, 10, 9)).toEqual({ kind: 'focus', cell: { row: 9, col: 8 } });
  });

  it('Home / End về đầu / cuối hàng', () => {
    expect(boardKey('Home', { row: 2, col: 5 }, 8, 8)).toEqual({ kind: 'focus', cell: { row: 2, col: 0 } });
    expect(boardKey('End', { row: 2, col: 5 }, 10, 9)).toEqual({ kind: 'focus', cell: { row: 2, col: 8 } });
  });

  it('Enter / Space là chạm ô, Esc bỏ chọn, phím khác bỏ qua', () => {
    const at = { row: 0, col: 0 };
    expect(boardKey('Enter', at, 8, 8)).toEqual({ kind: 'activate' });
    expect(boardKey(' ', at, 8, 8)).toEqual({ kind: 'activate' });
    expect(boardKey('Escape', at, 8, 8)).toEqual({ kind: 'cancel' });
    expect(boardKey('a', at, 8, 8)).toBeNull();
    expect(boardKey('Tab', at, 8, 8)).toBeNull();
  });
});

describe('phím trên bảng phong cấp', () => {
  it('mũi tên đổi nút, vòng quanh hai đầu', () => {
    expect(pickerKey('ArrowRight', 0, 4)).toBe(1);
    expect(pickerKey('ArrowDown', 3, 4)).toBe(0);
    expect(pickerKey('ArrowLeft', 0, 4)).toBe(3);
    expect(pickerKey('ArrowUp', 2, 4)).toBe(1);
  });

  it('bảng 2 cột: lên / xuống nhảy một hàng, vòng quanh', () => {
    expect(pickerKey('ArrowDown', 0, 4, 2)).toBe(2);
    expect(pickerKey('ArrowDown', 3, 4, 2)).toBe(1);
    expect(pickerKey('ArrowUp', 1, 4, 2)).toBe(3);
    expect(pickerKey('ArrowRight', 1, 4, 2)).toBe(2);
  });

  it('Enter / Space chọn, Esc huỷ, phím khác bỏ qua', () => {
    expect(pickerKey('Enter', 1, 4)).toBe('choose');
    expect(pickerKey(' ', 1, 4)).toBe('choose');
    expect(pickerKey('Escape', 1, 4)).toBe('cancel');
    expect(pickerKey('q', 1, 4)).toBeNull();
  });
});
