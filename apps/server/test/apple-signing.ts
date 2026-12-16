import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto';

/**
 * Chuỗi chứng chỉ giả kiểu App Store (gốc → trung gian → lá, ECDSA P-256) dựng bằng `node:crypto` + bộ mã DER nhỏ, để test
 * `SignedDataVerifier` thật mà không cần khoá riêng nằm trong repo. Trung gian và lá mang phần mở rộng đánh dấu của Apple
 * (`1.2.840.113635.100.6.2.1`, `1.2.840.113635.100.6.11.1`) như thư viện đòi.
 */

const tlv = (tag: number, body: Buffer): Buffer => {
  const n = body.length;
  const len = n < 0x80 ? Buffer.from([n]) : n < 0x100 ? Buffer.from([0x81, n]) : Buffer.from([0x82, n >> 8, n & 0xff]);
  return Buffer.concat([Buffer.from([tag]), len, body]);
};
const seq = (...parts: Buffer[]) => tlv(0x30, Buffer.concat(parts));
const set = (...parts: Buffer[]) => tlv(0x31, Buffer.concat(parts));
const int = (value: number) => tlv(0x02, Buffer.from([value]));
const utf8 = (text: string) => tlv(0x0c, Buffer.from(text, 'utf8'));
const utc = (text: string) => tlv(0x17, Buffer.from(text, 'ascii'));
const octets = (body: Buffer) => tlv(0x04, body);
const bits = (body: Buffer) => tlv(0x03, Buffer.concat([Buffer.from([0]), body]));
const explicit = (n: number, body: Buffer) => tlv(0xa0 + n, body);
const TRUE = tlv(0x01, Buffer.from([0xff]));
const NULL = Buffer.from([0x05, 0x00]);

function oid(dotted: string): Buffer {
  const [a, b, ...rest] = dotted.split('.').map(Number);
  const bytes = [a! * 40 + b!];
  for (const value of rest) {
    const chunk = [value & 0x7f];
    for (let v = value >> 7; v > 0; v >>= 7) chunk.unshift((v & 0x7f) | 0x80);
    bytes.push(...chunk);
  }
  return tlv(0x06, Buffer.from(bytes));
}

const ECDSA_SHA256 = seq(oid('1.2.840.10045.4.3.2'));
const name = (cn: string) => seq(set(seq(oid('2.5.4.3'), utf8(cn))));
const extension = (id: string, value: Buffer, critical = false) =>
  seq(oid(id), ...(critical ? [TRUE] : []), octets(value));

interface Cert {
  der: Buffer;
  key: KeyObject;
  cn: string;
}

let serial = 1;

function certificate(cn: string, issuer: Cert | null, extensions: Buffer[]): Cert {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const tbs = seq(
    explicit(0, int(2)),
    int(serial++ % 120),
    ECDSA_SHA256,
    name(issuer?.cn ?? cn),
    seq(utc('200101000000Z'), utc('491231235959Z')),
    name(cn),
    publicKey.export({ type: 'spki', format: 'der' }),
    explicit(3, seq(...extensions)),
  );
  const signature = sign('sha256', tbs, issuer?.key ?? privateKey);
  return { der: seq(tbs, ECDSA_SHA256, bits(signature)), key: privateKey, cn };
}

const b64url = (data: string | Buffer) => Buffer.from(data).toString('base64url');

/** Một "App Store" giả: chứng chỉ gốc để máy chủ tin, và hàm ký JWS ES256 có `x5c` như Apple. */
export class AppleSigner {
  private readonly root: Cert;
  private readonly intermediate: Cert;
  private readonly leaf: Cert;

  constructor() {
    const ca = extension('2.5.29.19', seq(TRUE), true);
    this.root = certificate('Tomo Test Root', null, [ca]);
    this.intermediate = certificate('Tomo Test Intermediate', this.root, [
      ca,
      extension('1.2.840.113635.100.6.2.1', NULL),
    ]);
    this.leaf = certificate('Tomo Test Leaf', this.intermediate, [
      extension('2.5.29.19', seq()),
      extension('1.2.840.113635.100.6.11.1', NULL),
    ]);
  }

  /** Chứng chỉ gốc (DER) đưa vào `createAppStoreClient`. */
  get rootDer(): Buffer {
    return this.root.der;
  }

  sign(payload: object, chain: Buffer[] = [this.leaf.der, this.intermediate.der, this.root.der]): string {
    const header = b64url(JSON.stringify({ alg: 'ES256', x5c: chain.map((c) => c.toString('base64')) }));
    const body = b64url(JSON.stringify(payload));
    const signature = sign('sha256', Buffer.from(`${header}.${body}`), {
      key: this.leaf.key,
      dsaEncoding: 'ieee-p1363',
    });
    return `${header}.${body}.${b64url(signature)}`;
  }

  /** Chuỗi chỉ có 2 chứng chỉ (thư viện đòi đúng 3). */
  signShortChain(payload: object): string {
    return this.sign(payload, [this.leaf.der, this.intermediate.der]);
  }
}
