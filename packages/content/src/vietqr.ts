/** Thông tin để dựng chuỗi VietQR chuyển tới tài khoản (CC-4). */
export interface VietQrInput {
  /** Mã BIN ngân hàng nhận, 6 chữ số (vd `970422`). */
  bin: string;
  /** Số tài khoản nhận: chữ và số, tối đa 19 ký tự. */
  accountNo: string;
  /** Số tiền VND, số nguyên dương. Bỏ trống thì là QR tĩnh (người chuyển tự nhập tiền). */
  amount?: number;
  /** Nội dung chuyển khoản: chữ Latin không dấu, số, khoảng trắng; tối đa 25 ký tự. */
  content?: string;
}

/** GUID của NAPAS trong thẻ 38 (Merchant Account Information). */
export const NAPAS_GUID = 'A000000727';
/** Mã dịch vụ NAPAS: chuyển nhanh tới tài khoản. */
export const NAPAS_SERVICE_TO_ACCOUNT = 'QRIBFTTA';

const MAX_CONTENT_LENGTH = 25;
const MAX_ACCOUNT_LENGTH = 19;
// Thẻ 54 của EMVCo dài tối đa 13 ký tự.
const MAX_AMOUNT_LENGTH = 13;

/** Một trường EMVCo: mã thẻ 2 chữ số + độ dài 2 chữ số + giá trị. */
function field(tag: string, value: string): string {
  return tag + String(value.length).padStart(2, '0') + value;
}

/**
 * Các byte UTF-8 của chuỗi. Tự mã hoá thay cho `TextEncoder` vì bản build cho máy chủ (`tsconfig.build.json`) không có thư
 * viện kiểu DOM.
 */
function utf8(text: string): number[] {
  const bytes: number[] = [];
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    if (c < 0x80) bytes.push(c);
    else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    else if (c < 0x10000) bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    else bytes.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 0x3f), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
  }
  return bytes;
}

/** CRC-16/CCITT-FALSE (khởi tạo 0xFFFF, đa thức 0x1021), 4 ký tự hex viết hoa như EMVCo yêu cầu. */
export function crc16Ccitt(text: string): string {
  let crc = 0xffff;
  for (const byte of utf8(text)) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Dựng chuỗi VietQR theo EMVCo MPM + NAPAS. Có số tiền thì là QR động (`01`=`12`), không có thì QR tĩnh (`11`).
 * Sai định dạng đầu vào thì ném `RangeError`: chuỗi sai sẽ làm app ngân hàng từ chối hoặc chuyển nhầm.
 */
export function buildVietQrPayload(input: VietQrInput): string {
  const { bin, accountNo, amount, content } = input;
  if (!/^\d{6}$/.test(bin)) throw new RangeError('BIN ngân hàng phải gồm 6 chữ số');
  if (!new RegExp(`^[0-9A-Za-z]{1,${MAX_ACCOUNT_LENGTH}}$`).test(accountNo)) {
    throw new RangeError(`Số tài khoản chỉ gồm chữ và số, tối đa ${MAX_ACCOUNT_LENGTH} ký tự`);
  }
  if (
    amount !== undefined &&
    (!Number.isSafeInteger(amount) || amount <= 0 || String(amount).length > MAX_AMOUNT_LENGTH)
  ) {
    throw new RangeError('Số tiền phải là số nguyên dương');
  }
  if (content !== undefined && !new RegExp(`^[0-9A-Za-z ]{1,${MAX_CONTENT_LENGTH}}$`).test(content)) {
    throw new RangeError(`Nội dung chỉ gồm chữ không dấu, số, khoảng trắng; tối đa ${MAX_CONTENT_LENGTH} ký tự`);
  }

  const beneficiary = field('00', bin) + field('01', accountNo);
  const merchant = field('00', NAPAS_GUID) + field('01', beneficiary) + field('02', NAPAS_SERVICE_TO_ACCOUNT);
  let payload =
    field('00', '01') +
    field('01', amount === undefined ? '11' : '12') +
    field('38', merchant) +
    field('53', '704') +
    (amount === undefined ? '' : field('54', String(amount))) +
    field('58', 'VN') +
    (content === undefined ? '' : field('62', field('08', content)));
  payload += '6304';
  return payload + crc16Ccitt(payload);
}
