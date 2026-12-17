/**
 * Khoá và chữ ký của gói nội dung (engagement design §8.4, CP-Q2, CP-Q3): ECDSA P-256 + SHA-256 bằng `node:crypto`, chữ ký
 * dạng IEEE P1363 (r ‖ s, 64 byte) để WebCrypto trên app kiểm được. Khoá riêng chỉ nằm trên máy của chủ sản phẩm.
 */
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import {
  KEY_ID_LENGTH,
  PACK_FORMAT,
  jwkThumbprintInput,
  type PackCatalog,
  type PackJwk,
  type PacksFile,
} from '@study/content';

/** Khoá công khai dạng JWK (chỉ các trường WebCrypto cần) của một khoá EC P-256 (khoá riêng hay công khai đều được). */
export function publicJwk(key: KeyObject): PackJwk {
  const jwk = createPublicKey(key).export({ format: 'jwk' });
  if (jwk.kty !== 'EC' || jwk.crv !== 'P-256') throw new Error('Khoá không phải ECDSA P-256.');
  return { kty: 'EC', crv: 'P-256', x: jwk.x!, y: jwk.y! };
}

/** `keyId`: JWK thumbprint (RFC 7638) SHA-256, base64url, cắt còn `KEY_ID_LENGTH` ký tự. */
export function keyIdOf(jwk: PackJwk): string {
  return createHash('sha256').update(jwkThumbprintInput(jwk)).digest('base64url').slice(0, KEY_ID_LENGTH);
}

export interface NewKeyPair {
  /** Khoá riêng PKCS#8 PEM: chỉ ghi ra tệp chủ sản phẩm chọn, ngoài repo. */
  privatePem: string;
  keyId: string;
  jwk: PackJwk;
}

/** Tạo một cặp khoá ký gói mới. */
export function generatePackKey(): NewKeyPair {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = publicJwk(privateKey);
  return { privatePem: privateKey.export({ format: 'pem', type: 'pkcs8' }) as string, keyId: keyIdOf(jwk), jwk };
}

/** Đọc khoá riêng PEM; không phải khoá EC P-256 thì lỗi. */
export function readPrivateKey(pem: string): { key: KeyObject; keyId: string } {
  const key = createPrivateKey(pem);
  return { key, keyId: keyIdOf(publicJwk(key)) };
}

/** Chữ ký (base64 của 64 byte r ‖ s) trên đúng `data`. */
export function signBytes(data: Uint8Array, key: KeyObject): string {
  return sign('sha256', data, { key, dsaEncoding: 'ieee-p1363' }).toString('base64');
}

/** Dựng `catalog.json` từ `data/packs.json`: mọi gói đã phát, gói thu hồi, khoá thôi tin. */
export function buildCatalog(file: PacksFile, keyId: string, issuedAt: string): PackCatalog {
  return {
    format: PACK_FORMAT,
    issuedAt,
    keyId,
    packs: file.packs.map((p) => ({ id: p.id, seq: p.seq, subject: p.subject, size: p.size, requires: p.requires })),
    revoked: file.revoked,
    retiredKeys: file.retiredKeys,
  };
}
