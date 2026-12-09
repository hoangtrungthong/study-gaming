import { describe, expect, it } from 'vitest';
import { buildVietQrPayload, crc16Ccitt } from './vietqr';

describe('crc16Ccitt', () => {
  it('khớp giá trị kiểm chuẩn của CRC-16/CCITT-FALSE ("123456789" → 29B1)', () => {
    expect(crc16Ccitt('123456789')).toBe('29B1');
  });

  it('giữ đủ 4 ký tự hex khi CRC nhỏ', () => {
    expect(crc16Ccitt('')).toBe('FFFF');
    expect(crc16Ccitt('\u0084¸')).toMatch(/^[0-9A-F]{4}$/);
  });
});

describe('buildVietQrPayload', () => {
  it('QR tĩnh trùng chuỗi mẫu công khai của vietqr_gen (Techcombank 970407 / 9602091996)', () => {
    // Nguồn: https://pub.dev/documentation/vietqr_gen/latest/ — CRC 34A0 đã đối chiếu bằng CRC-16/CCITT-FALSE.
    expect(buildVietQrPayload({ bin: '970407', accountNo: '9602091996' })).toBe(
      '00020101021138540010A00000072701240006970407011096020919960208QRIBFTTA53037045802VN630434A0',
    );
  });

  it('QR động có số tiền và nội dung theo đúng thứ tự thẻ EMVCo', () => {
    const payload = buildVietQrPayload({
      bin: '970422',
      accountNo: '0962091996',
      amount: 150000,
      content: 'Thanh toan don hang',
    });
    expect(payload).toBe(
      '000201' +
        '010212' +
        '3854' +
        '0010A000000727' +
        '0124' +
        '0006970422' +
        '01100962091996' +
        '0208QRIBFTTA' +
        '5303704' +
        '5406150000' +
        '5802VN' +
        '62230819Thanh toan don hang' +
        '6304FD58',
    );
  });

  it('nội dung là mã đơn, CRC tính trên cả "6304"', () => {
    const payload = buildVietQrPayload({
      bin: '970422',
      accountNo: '0962091996',
      amount: 39000,
      content: 'TOMO7K3QXP',
    });
    expect(payload).toContain('540539000');
    expect(payload).toContain('62140810TOMO7K3QXP');
    expect(payload.slice(-8, -4)).toBe('6304');
    expect(payload.slice(-4)).toBe(crc16Ccitt(payload.slice(0, -4)));
  });

  it('chấp nhận nội dung dài đúng 25 ký tự và số tài khoản 19 ký tự', () => {
    const payload = buildVietQrPayload({
      bin: '970422',
      accountNo: '1234567890123456789',
      amount: 1,
      content: 'A'.repeat(25),
    });
    expect(payload).toContain('0119' + '1234567890123456789');
    expect(payload).toContain('62290825' + 'A'.repeat(25));
  });

  it.each([
    [{ bin: '97042', accountNo: '1' }, 'BIN'],
    [{ bin: '97042a', accountNo: '1' }, 'BIN'],
    [{ bin: '970422', accountNo: '' }, 'tài khoản'],
    [{ bin: '970422', accountNo: '1234-5678' }, 'tài khoản'],
    [{ bin: '970422', accountNo: '1'.repeat(20) }, 'tài khoản'],
    [{ bin: '970422', accountNo: '1', amount: 0 }, 'Số tiền'],
    [{ bin: '970422', accountNo: '1', amount: -5 }, 'Số tiền'],
    [{ bin: '970422', accountNo: '1', amount: 1.5 }, 'Số tiền'],
    [{ bin: '970422', accountNo: '1', amount: 10_000_000_000_000 }, 'Số tiền'],
    [{ bin: '970422', accountNo: '1', content: '' }, 'Nội dung'],
    [{ bin: '970422', accountNo: '1', content: 'Thanh toán' }, 'Nội dung'],
    [{ bin: '970422', accountNo: '1', content: 'TOMO7K3QXP.' }, 'Nội dung'],
    [{ bin: '970422', accountNo: '1', content: 'A'.repeat(26) }, 'Nội dung'],
  ])('từ chối đầu vào sai %o', (input, message) => {
    expect(() => buildVietQrPayload(input)).toThrow(RangeError);
    expect(() => buildVietQrPayload(input)).toThrow(message);
  });
});

describe('crc16Ccitt — chữ ngoài ASCII', () => {
  it('mã hoá UTF-8 giống TextEncoder (1–4 byte mỗi ký tự)', () => {
    const viaEncoder = (text: string) => {
      let crc = 0xffff;
      for (const byte of new TextEncoder().encode(text)) {
        crc ^= byte << 8;
        for (let bit = 0; bit < 8; bit++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
      }
      return crc.toString(16).toUpperCase().padStart(4, '0');
    };
    for (const text of ['é', 'Việt Nam', '日本', '😀 Tomo']) expect(crc16Ccitt(text)).toBe(viaEncoder(text));
  });
});
