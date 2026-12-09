import { describe, expect, it } from 'vitest';
import { ORDER_CODE_ALPHABET, ORDER_CODE_PREFIX, generateOrderCode, parseOrderCodes } from './orderCode';

describe('generateOrderCode', () => {
  it('ghép tiền tố TOMO với 6 ký tự lấy theo số ngẫu nhiên', () => {
    const picks = [7, 19, 3, 23, 29, 22];
    const asked: number[] = [];
    const code = generateOrderCode((max) => {
      asked.push(max);
      return picks.shift()!;
    });
    expect(code).toBe('TOMO7K3QXP');
    expect(asked).toEqual([32, 32, 32, 32, 32, 32]);
  });

  it('nhận tiền tố khác và chỉ dùng chữ Crockford', () => {
    expect(generateOrderCode(() => 31, 'TEST')).toBe('TESTZZZZZZ');
    expect(ORDER_CODE_ALPHABET).toHaveLength(32);
    expect(ORDER_CODE_ALPHABET).not.toMatch(/[ILOU]/);
    expect(ORDER_CODE_PREFIX).toBe('TOMO');
  });

  it('mã vừa tạo luôn đọc lại được bằng parseOrderCodes', () => {
    let n = 0;
    const code = generateOrderCode(() => (n++ * 5) % 32);
    expect(parseOrderCodes(code)).toEqual([code]);
  });
});

describe('parseOrderCodes', () => {
  it('tìm mã đúng nguyên dạng', () => {
    expect(parseOrderCodes('TOMO7K3QXP')).toEqual(['TOMO7K3QXP']);
  });

  it('không phân biệt hoa thường', () => {
    expect(parseOrderCodes('tomo7k3qxp')).toEqual(['TOMO7K3QXP']);
    expect(parseOrderCodes('Tomo7K3qXp')).toEqual(['TOMO7K3QXP']);
  });

  it('bỏ khoảng trắng, dấu câu và ký tự lạ ngân hàng chèn vào', () => {
    expect(parseOrderCodes('MBVCB.1234567.TOMO 7K3-QXP.CT tu 0123')).toEqual(['TOMO7K3QXP']);
    expect(parseOrderCodes('TOMO_7K3/QXP')).toEqual(['TOMO7K3QXP']);
  });

  it('bỏ dấu tiếng Việt', () => {
    expect(parseOrderCodes('Chuyển tiền TÔMÔ7K3QXP')).toEqual(['TOMO7K3QXP']);
    expect(parseOrderCodes('đơn tomo7k3qxp')).toEqual(['TOMO7K3QXP']);
  });

  it('đọc phần đuôi theo Crockford: O thành 0, I và L thành 1', () => {
    expect(parseOrderCodes('TOMOO1ILAB')).toEqual(['TOMO0111AB']);
    expect(parseOrderCodes('tomoolilab')).toEqual(['TOMO0111AB']);
  });

  it('bỏ qua đuôi có chữ U hoặc quá ngắn', () => {
    expect(parseOrderCodes('TOMO7K3QXU')).toEqual([]);
    expect(parseOrderCodes('TOMO7K3')).toEqual([]);
    expect(parseOrderCodes('chuyen tien an trua')).toEqual([]);
    expect(parseOrderCodes('')).toEqual([]);
  });

  it('trả mọi mã khác nhau theo thứ tự xuất hiện, không lặp', () => {
    expect(parseOrderCodes('TOMO7K3QXP va TOMOABCDEF, lai TOMO7K3QXP')).toEqual(['TOMO7K3QXP', 'TOMOABCDEF']);
  });

  it('xét cả vị trí chồng nhau khi tiền tố dính vào chữ khác', () => {
    expect(parseOrderCodes('TOMO TOMO7K3QXP')).toEqual(['TOMOT0M07K', 'TOMO7K3QXP']);
  });

  it('nhận tiền tố khác, cũng không phân biệt hoa thường', () => {
    expect(parseOrderCodes('test7k3qxp TOMO7K3QXP', 'Test')).toEqual(['TEST7K3QXP']);
  });
});
