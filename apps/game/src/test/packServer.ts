import { createHash, generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import {
  regions,
  type CatalogEntry,
  type PackContent,
  type PackIndex,
  type PackJwk,
  type Region,
} from '@study/content';

const enc = (text: string) => new TextEncoder().encode(text);
const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

export const PACK_VOICE = {
  id: 'en-kokoro-emma',
  lang: 'en' as const,
  engine: 'kokoro',
  label: 'Emma',
  accent: 'uk' as const,
};
export const AUDIO_FILE = 'audio/en-kokoro-emma/0123456789abcdef.m4a';

/** Cặp khoá thử (không phải khoá thật), tạo trong test. */
export function testKey(keyId = 'test-key'): { keyId: string; jwk: PackJwk; privateKey: KeyObject } {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = publicKey.export({ format: 'jwk' }) as PackJwk;
  return { keyId, jwk: { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y }, privateKey };
}

/** Vùng `draft` thứ `n` (đếm từ 0) của đảo tiếng Anh trong dữ liệu đóng gói, dạng gói mang về (đã duyệt). */
export function draftRegion(n = 0): Region {
  return { ...regions.en.filter((r) => r.status === 'draft')[n]!, status: 'reviewed' };
}

export interface BuiltPack {
  id: string;
  index: PackIndex;
  content: PackContent;
  entry: CatalogEntry;
  /** Đường tệp (tương đối với `/packs/`) → byte. */
  files: Record<string, Uint8Array>;
}

/** Dựng một gói thử có chữ ký: vùng `region`, một tệp âm thanh. */
export function buildPack(
  key: { keyId: string; privateKey: KeyObject },
  opts: {
    id: string;
    seq: number;
    region?: Region;
    requires?: string[];
    audio?: Uint8Array;
    keyId?: string;
    minContent?: string;
    /** Số tệp âm thanh thêm (ngoài `AUDIO_FILE`). */
    extraAudio?: number;
  },
): BuiltPack {
  const region = opts.region ?? draftRegion();
  const audio = opts.audio ?? enc('âm thanh thử');
  const extra = Array.from({ length: opts.extraAudio ?? 0 }, (_, i) => ({
    path: `audio/${PACK_VOICE.id}/${(i + 1).toString(16).padStart(16, '0')}.m4a`,
    bytes: enc(`âm thanh thêm ${i}`),
  }));
  const content: PackContent = {
    regions: [region],
    items: [],
    levelIds: region.levels.map((l) => l.id),
    voices: [PACK_VOICE],
    clips: {
      [PACK_VOICE.id]: {
        [`en|${region.titleTarget}`]: `packs/${opts.id}/${AUDIO_FILE}`,
        ...Object.fromEntries(extra.map((e, i) => [`en|extra ${i}`, `packs/${opts.id}/${e.path}`])),
      },
    },
  };
  const contentBytes = enc(JSON.stringify(content));
  const index: PackIndex = {
    format: 1,
    id: opts.id,
    seq: opts.seq,
    keyId: opts.keyId ?? key.keyId,
    createdAt: '2027-01-01T00:00:00.000Z',
    subject: 'en',
    requires: opts.requires ?? [],
    minContent: opts.minContent ?? '0',
    games: [...new Set(region.levels.map((l) => l.game))],
    size: contentBytes.length + audio.length + extra.reduce((sum, e) => sum + e.bytes.length, 0),
    files: {
      'content.json': { sha256: sha(contentBytes), size: contentBytes.length },
      [AUDIO_FILE]: { sha256: sha(audio), size: audio.length, voice: PACK_VOICE.id },
      ...Object.fromEntries(
        extra.map((e) => [e.path, { sha256: sha(e.bytes), size: e.bytes.length, voice: PACK_VOICE.id }]),
      ),
    },
  };
  const indexBytes = enc(JSON.stringify(index));
  return {
    id: opts.id,
    index,
    content,
    entry: { id: opts.id, seq: opts.seq, subject: 'en', size: index.size, requires: index.requires },
    files: {
      [`${opts.id}/pack.json`]: indexBytes,
      [`${opts.id}/pack.json.sig`]: enc(signBytes(indexBytes, key.privateKey)),
      [`${opts.id}/content.json`]: contentBytes,
      [`${opts.id}/${AUDIO_FILE}`]: audio,
      ...Object.fromEntries(extra.map((e) => [`${opts.id}/${e.path}`, e.bytes])),
    },
  };
}

/** Đổi chỉ mục của gói rồi ký lại (thử gói ký đúng mà chỉ mục sai / không hợp với app). */
export function resignPack(
  pack: BuiltPack,
  key: { privateKey: KeyObject },
  change: (index: Record<string, unknown>) => void,
): BuiltPack {
  const index = JSON.parse(JSON.stringify(pack.index)) as Record<string, unknown>;
  change(index);
  const indexBytes = enc(JSON.stringify(index));
  return {
    ...pack,
    files: {
      ...pack.files,
      [`${pack.id}/pack.json`]: indexBytes,
      [`${pack.id}/pack.json.sig`]: enc(signBytes(indexBytes, key.privateKey)),
    },
  };
}

export function signBytes(bytes: Uint8Array, key: KeyObject): string {
  return sign('sha256', bytes, { key, dsaEncoding: 'ieee-p1363' }).toString('base64');
}

/** `catalog.json` + chữ ký cho các gói. */
export function buildCatalog(
  key: { keyId: string; privateKey: KeyObject },
  packs: BuiltPack[],
  over: { revoked?: string[]; retiredKeys?: string[]; issuedAt?: string; keyId?: string } = {},
): Record<string, Uint8Array> {
  const catalog = {
    format: 1,
    issuedAt: over.issuedAt ?? '2027-01-02T00:00:00.000Z',
    keyId: over.keyId ?? key.keyId,
    packs: packs.map((p) => p.entry),
    revoked: over.revoked ?? [],
    retiredKeys: over.retiredKeys ?? [],
  };
  const bytes = enc(JSON.stringify(catalog));
  return { 'catalog.json': bytes, 'catalog.json.sig': enc(signBytes(bytes, key.privateKey)) };
}
