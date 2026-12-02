import { describe, expect, it } from 'vitest';
import { normalizeMeaning, sameSyllable, syllableKey } from './vietnamese';

describe('âm tiết tiếng Việt', () => {
  it('không phân biệt hoa thường và vị trí dấu thanh', () => {
    expect(sameSyllable('THỦY', 'thuỷ')).toBe(true);
    expect(sameSyllable('Hòa', 'hoà')).toBe(true);
    expect(syllableKey('Thủy')).toBe('thuy|̉');
  });

  it('khác dấu thanh hoặc khác chữ là khác âm', () => {
    expect(sameSyllable('bản', 'bán')).toBe(false);
    expect(sameSyllable('sơn', 'son')).toBe(false);
    expect(sameSyllable('đạt', 'dạt')).toBe(false);
  });
});

describe('normalizeMeaning', () => {
  it('bỏ loại từ đứng đầu, dấu câu, chữ hoa', () => {
    expect(normalizeMeaning('Con mèo.')).toBe('mèo');
    expect(normalizeMeaning('quả táo')).toBe('táo');
    expect(normalizeMeaning('màu đỏ')).toBe('đỏ');
  });

  it('một chữ hoặc không có loại từ thì giữ nguyên', () => {
    expect(normalizeMeaning('con')).toBe('con');
    expect(normalizeMeaning('xin chào')).toBe('xin chào');
  });
});
