/** Tiền tố mặc định của mã đơn (CC-5). Máy chủ đọc `ORDER_CODE_PREFIX`, phải trùng với tiền tố khai ở SePay. */
export const ORDER_CODE_PREFIX = 'TOMO';

/** Bảng chữ Crockford Base32: bỏ I, L, O, U để đọc và gõ tay không nhầm. */
export const ORDER_CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** Số ký tự sau tiền tố: 32^6 ≈ 1,07 tỷ tổ hợp. */
export const ORDER_CODE_LENGTH = 6;

/** Ký tự người gõ hay nhầm, đọc lại theo Crockford. */
const CROCKFORD_ALIASES: Record<string, string> = { O: '0', I: '1', L: '1' };

/**
 * Tạo mã đơn `PREFIX` + 6 ký tự Crockford, vd `TOMO7K3QXP`.
 * `randomInt(max)` trả số nguyên ngẫu nhiên trong `[0, max)`; máy chủ truyền `crypto.randomInt`
 * (hàm này dùng chung với trình duyệt nên không tự gọi `node:crypto`). Trùng mã thì máy chủ tạo lại.
 */
export function generateOrderCode(randomInt: (max: number) => number, prefix = ORDER_CODE_PREFIX): string {
  let tail = '';
  for (let i = 0; i < ORDER_CODE_LENGTH; i++) {
    tail += ORDER_CODE_ALPHABET[randomInt(ORDER_CODE_ALPHABET.length)];
  }
  return prefix + tail;
}

/** Bỏ dấu tiếng Việt, viết hoa, chỉ giữ chữ Latin và số (ngân hàng hay đổi hoa thường, chèn hay cắt ký tự đặc biệt). */
function normalizeTransferText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[đĐ]/g, 'D')
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '');
}

/**
 * Tìm mọi mã đơn trong nội dung chuyển khoản (CC-5): không phân biệt hoa thường, bỏ dấu, khoảng trắng và ký tự lạ;
 * phần đuôi đọc theo Crockford (`O` → `0`, `I`/`L` → `1`). Trả mã đã chuẩn hoá, không trùng, theo thứ tự xuất hiện.
 * Xét cả các vị trí chồng nhau, vì bỏ ký tự lạ có thể dính tiền tố vào chữ khác (vd `TOMO TOMO7K3QXP`).
 */
export function parseOrderCodes(text: string, prefix = ORDER_CODE_PREFIX): string[] {
  const source = normalizeTransferText(text);
  const head = normalizeTransferText(prefix);
  const codes: string[] = [];
  let at = source.indexOf(head);
  while (at !== -1) {
    const code = readTail(source.slice(at + head.length, at + head.length + ORDER_CODE_LENGTH));
    if (code !== null && !codes.includes(head + code)) codes.push(head + code);
    at = source.indexOf(head, at + 1);
  }
  return codes;
}

function readTail(raw: string): string | null {
  if (raw.length < ORDER_CODE_LENGTH) return null;
  let tail = '';
  for (const ch of raw) {
    const mapped = CROCKFORD_ALIASES[ch] ?? ch;
    if (!ORDER_CODE_ALPHABET.includes(mapped)) return null;
    tail += mapped;
  }
  return tail;
}
