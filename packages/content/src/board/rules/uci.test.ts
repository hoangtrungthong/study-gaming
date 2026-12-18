import { describe, expect, it } from 'vitest';
import { moveToUci, uciToMove } from './uci';

describe('UCI', () => {
  it('đọc nước thường, phong cấp, nước cờ tướng hàng 0', () => {
    expect(uciToMove('e2e4')).toEqual({ from: 'e2', to: 'e4' });
    expect(uciToMove('e7e8q')).toEqual({ from: 'e7', to: 'e8', promotion: 'q' });
    expect(uciToMove('h2e2')).toEqual({ from: 'h2', to: 'e2' });
    expect(uciToMove('i0i9')).toEqual({ from: 'i0', to: 'i9' });
  });

  it('chuỗi sai dạng thì ném lỗi', () => {
    for (const bad of ['', 'e2', 'e2e4k', 'j1j2', 'e2-e4', 'E2E4']) expect(() => uciToMove(bad)).toThrow(bad);
  });

  it('viết lại đúng chuỗi ban đầu', () => {
    for (const uci of ['e2e4', 'a7b8n', 'h9h0']) expect(moveToUci(uciToMove(uci))).toBe(uci);
  });
});
