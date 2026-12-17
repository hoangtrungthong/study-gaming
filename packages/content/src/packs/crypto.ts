import { SIGNATURE_BYTES } from './constants.js';
import type { PackJwk } from './types.js';

// Chữ ký ECDSA P-256 + SHA-256 qua WebCrypto (engagement design §8.4): có ở trình duyệt, WebView và Node 22, không thêm thư
// viện. Kiểu WebCrypto viết lại tối thiểu ở đây vì bản build cho Node (`tsconfig.build.json`) không có thư viện kiểu DOM.

type Bytes = Uint8Array<ArrayBuffer>;

/** Phần WebCrypto cần dùng (`crypto.subtle`). */
export interface PackSubtle {
  importKey(
    format: 'jwk',
    key: PackJwk & { ext?: boolean },
    algorithm: { name: 'ECDSA'; namedCurve: 'P-256' },
    extractable: false,
    usages: ['verify'],
  ): Promise<unknown>;
  verify(algorithm: { name: 'ECDSA'; hash: 'SHA-256' }, key: unknown, signature: Bytes, data: Bytes): Promise<boolean>;
  digest(algorithm: 'SHA-256', data: Bytes): Promise<ArrayBuffer>;
}

/** `crypto.subtle` của môi trường đang chạy; không có (trang không an toàn, môi trường cũ) thì `undefined`. */
export function defaultSubtle(): PackSubtle | undefined {
  return (globalThis as { crypto?: { subtle?: PackSubtle } }).crypto?.subtle;
}

/** Giải base64 (chuẩn, có hoặc không dấu `=`); chuỗi hỏng thì `null`. */
export function fromBase64(text: string): Bytes | null {
  const clean = text.trim();
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length % 4 === 1) return null;
  // Tự giải (không dùng `atob`): bản build cho Node không có kiểu DOM
  const digits = clean.replace(/=+$/, '');
  const out = new Uint8Array(Math.floor((digits.length * 6) / 8));
  let bits = 0;
  let acc = 0;
  let at = 0;
  for (const ch of digits) {
    acc = ((acc << 6) | BASE64.indexOf(ch)) & 0xffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[at++] = (acc >> bits) & 0xff;
    }
  }
  return out;
}

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Băm SHA-256 thành hex chữ thường (so với `files[path].sha256` của `pack.json`). */
export async function sha256Hex(data: Bytes, subtle: PackSubtle): Promise<string> {
  const hash = new Uint8Array(await subtle.digest('SHA-256', data));
  return [...hash].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Kiểm chữ ký `signature` (base64 của 64 byte r ‖ s) trên đúng byte `data` bằng khoá công khai `jwk`. Khoá hỏng, chữ ký sai
 * dạng hay sai đều là `false`, không ném lỗi.
 */
export async function verifySignature(
  data: Bytes,
  signature: string,
  jwk: PackJwk,
  subtle: PackSubtle,
): Promise<boolean> {
  const sig = fromBase64(signature);
  if (!sig || sig.length !== SIGNATURE_BYTES) return false;
  try {
    const key = await subtle.importKey(
      'jwk',
      { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, ext: true },
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    );
    return await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, sig, data);
  } catch {
    return false;
  }
}

export interface TrustOptions {
  /** Khoá công khai app tin (`PACK_KEYS`). */
  keys: Readonly<Record<string, PackJwk>>;
  /** Khoá đã thôi tin (`retiredKeys` của các danh mục đã nhận). */
  retired: ReadonlySet<string>;
  subtle: PackSubtle;
}

/** Tệp được ký bởi `keyId` mà app tin: khoá có trong `keys`, chưa thôi tin, chữ ký đúng (engagement design §8.4). */
export async function verifyTrusted(
  data: Bytes,
  signature: string,
  keyId: string,
  options: TrustOptions,
): Promise<boolean> {
  if (options.retired.has(keyId) || !Object.hasOwn(options.keys, keyId)) return false;
  return verifySignature(data, signature, options.keys[keyId]!, options.subtle);
}

/**
 * Chuỗi chuẩn để tính JWK thumbprint (RFC 7638) của khoá EC: các trường bắt buộc theo thứ tự chữ cái, không khoảng trắng.
 * `tools/content-sources` băm chuỗi này để ra `keyId`.
 */
export function jwkThumbprintInput(jwk: PackJwk): string {
  return JSON.stringify({ crv: jwk.crv, kty: jwk.kty, x: jwk.x, y: jwk.y });
}
