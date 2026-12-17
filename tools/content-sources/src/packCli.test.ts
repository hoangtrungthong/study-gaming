import { createHash, generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  collectSpeech,
  defaultSubtle,
  parseCatalog,
  parsePackContent,
  parsePackIndex,
  speechKey,
  verifySignature,
  type Deck,
  type Region,
} from '@study/content';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { main, type CliDeps } from './cli';
import { formatJson } from './json';
import { generatePackKey, keyIdOf, publicJwk, readPrivateKey } from './packSign';

let root: string;
let outside: string;
let lines: string[];
let deps: CliDeps;

const dataDir = () => join(root, 'packages', 'content', 'data');
const path = (file: string) => join(dataDir(), file);
const write = (file: string, value: unknown) => {
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(file, typeof value === 'string' ? value : formatJson(value));
};
const read = (file: string) => JSON.parse(readFileSync(file, 'utf8'));
const dist = (...parts: string[]) => join(root, 'dist-packs', ...parts);

const GAMES = ['match', 'listen', 'memory', 'star', 'rain', 'write'] as const;
const word = (n: number, i: number) => `en-w${n}${i}`;
const region = (n: number, status?: 'draft'): Region => ({
  id: `en-r${n}`,
  subject: 'en',
  order: n,
  titleVi: `Vùng ${n}`,
  titleTarget: `Region ${n}`,
  ...(status ? { status } : {}),
  levels: GAMES.map((game, i) => ({
    id: `en-r${n}-l${i + 1}`,
    game,
    items: [word(n, i < 5 ? i : 0)],
    ...(i < 5 ? { newWords: [word(n, i)] } : {}),
  })),
});
const levelIds = (n: number) => GAMES.map((_, i) => `en-r${n}-l${i + 1}`);
const deck: Deck = {
  subject: 'en',
  titleVi: 't',
  titleTarget: 't',
  termLang: 'en',
  items: [1, 2, 3, 4].flatMap((n) =>
    [0, 1, 2, 3, 4].map((i) => ({ id: word(n, i), term: `w${n}${i}`, emoji: '🍎', meaningVi: 'táo' })),
  ),
};
const VOICES = [
  { id: 'vi-a', lang: 'vi', engine: 'vieneu', label: 'Việt' },
  { id: 'en-a', lang: 'en', engine: 'kokoro', label: 'Emma', accent: 'uk' },
  { id: 'en-b', lang: 'en', engine: 'kokoro', label: 'Heart' },
];
const clipName = (key: string) => `${createHash('sha1').update(key).digest('hex').slice(0, 16)}.m4a`;

/** Âm thanh thử: manifest đủ mọi đoạn của bộ từ / vùng cho mọi giọng, mỗi tệp vài byte. */
function writeAudio(dir: string) {
  const regions = [1, 2, 3, 4].map((n) => region(n));
  const segments = collectSpeech([deck], { regions: [{ deck, regions }] });
  const clips: Record<string, Record<string, string>> = {};
  for (const voice of VOICES) {
    clips[voice.id] = {};
    for (const s of segments.filter((x) => x.lang === voice.lang)) {
      const file = `audio/${voice.id}/${clipName(speechKey(s))}`;
      clips[voice.id]![speechKey(s)] = file;
      write(join(dir, file.replace('audio/', '')), `${voice.id}:${speechKey(s)}`);
    }
  }
  write(join(dir, 'manifest.json'), { voices: VOICES, clips });
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'content-pack-'));
  outside = mkdtempSync(join(tmpdir(), 'content-key-'));
  lines = [];
  deps = {
    baseDir: join(root, 'tools', 'content-sources'),
    repoRoot: root,
    today: '2027-01-05',
    log: (line) => lines.push(line),
    fetcher: async () => new Uint8Array(),
    now: () => new Date('2027-01-05T08:00:00.000Z'),
    env: {},
  };
  write(path('en.json'), deck);
  write(path('ja.json'), { subject: 'ja', titleVi: 't', titleTarget: 't', termLang: 'ja', items: [] });
  write(path('mazes.json'), { mazes: [] });
  write(path('kana-strokes.json'), { kana: [{ char: 'か', romaji: 'ka', strokes: [] }] });
  write(path('regions/en/A1.json'), { regions: [region(1), region(2), region(3), region(4, 'draft')] });
  write(path('released-level-ids.json'), { levelIds: [...levelIds(1), ...levelIds(2), ...levelIds(3)] });
  write(join(root, 'tools', 'tts', 'voices.json'), {
    voices: [
      { id: 'vi-a', enabled: true },
      { id: 'en-a', enabled: true },
      { id: 'en-b', enabled: false },
    ],
  });
  writeAudio(join(root, 'apps', 'game', 'public', 'audio'));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  rmSync(outside, { recursive: true, force: true });
});

/** Ghi khoá thử ra tệp ngoài repo và đặt PACK_SIGNING_KEY. */
function useKey() {
  const key = generatePackKey();
  const file = join(outside, 'signing.pem');
  writeFileSync(file, key.privatePem);
  deps.env = { PACK_SIGNING_KEY: file };
  return key;
}

describe('lệnh pack', () => {
  it('sai cách dùng thì báo, mã 1', async () => {
    for (const argv of [
      [],
      ['en', '2'],
      ['fr', '2', '--id', '2027-01-en'],
      ['en', '--id', '2027-01-en'],
      ['en', '2', '--id', 'X Y'],
    ]) {
      expect(await main(['pack', ...argv], deps)).toBe(1);
      expect(lines.at(-1)).toMatch(/^Dùng: pack <môn>/);
    }
  });

  it('xuất gói vào dist-packs, nối packs.json; tệp trên đĩa khớp chỉ mục', async () => {
    expect(await main(['pack', 'en', '2-3', '--id', '2027-01-en'], deps)).toBe(0);
    const index = read(dist('2027-01-en-1', 'pack.json'));
    expect(index).toMatchObject({
      id: '2027-01-en-1',
      seq: 1,
      keyId: '',
      minContent: '6',
      createdAt: '2027-01-05T08:00:00.000Z',
    });
    const content = read(dist('2027-01-en-1', 'content.json'));
    expect(content.regions.map((r: Region) => r.id)).toEqual(['en-r2', 'en-r3']);
    expect(content.items.map((i: { id: string }) => i.id)).toEqual(
      [0, 1, 2, 3, 4].flatMap((i) => word(2, i)).concat([0, 1, 2, 3, 4].map((i) => word(3, i))),
    );
    for (const [file, info] of Object.entries(index.files as Record<string, { size: number; sha256: string }>)) {
      const data = readFileSync(dist('2027-01-en-1', file));
      expect(data.length).toBe(info.size);
      expect(createHash('sha256').update(data).digest('hex')).toBe(info.sha256);
    }
    const parsed = parsePackIndex({ ...index, keyId: 'k' })!;
    expect(parsePackContent(content, parsed)).not.toBeNull();
    expect(read(path('packs.json')).packs).toEqual([
      {
        id: '2027-01-en-1',
        seq: 1,
        subject: 'en',
        regions: ['en-r2', 'en-r3'],
        levelIds: [...levelIds(2), ...levelIds(3)],
        size: index.size,
        requires: [],
      },
    ]);
    expect(existsSync(dist('.tmp-2027-01-en-1'))).toBe(false);
    expect(lines.at(-2)).toMatch(/^2027-01-en-1: seq 1, 2 vùng, 10 từ, \d+ tệp âm thanh, 0\.0 MB$/);
    // Chạy lại cùng mã đợt: không ghi đè
    expect(await main(['pack', 'en', '2-3', '--id', '2027-01-en'], deps)).toBe(1);
    expect(lines).toContain('  ! 2027-01-en: mã đợt đã có trong packs.json');
  });

  it('chặn vùng draft và vùng chưa phát hành; thiếu âm thanh một giọng; không ghi file nào', async () => {
    expect(await main(['pack', 'en', '4', '--id', '2027-01-en'], deps)).toBe(1);
    expect(lines).toContain('  ! en-r4: còn draft, chạy release sau khi duyệt');
    write(path('regions/en/A1.json'), { regions: [region(1), region(2), region(3), region(4)] });
    expect(await main(['pack', 'en', '4', '--id', '2027-01-en'], deps)).toBe(1);
    expect(lines).toContain('  ! en-r4: có màn chưa có mã trong released-level-ids.json');
    const audioDir = join(root, 'apps', 'game', 'public', 'audio');
    rmSync(join(audioDir, 'en-a', clipName('en|Region 2')));
    expect(await main(['pack', 'en', '2', '--id', '2027-01-en'], deps)).toBe(1);
    expect(lines).toContain('  ! en-a: thiếu âm thanh "en|Region 2"');
    expect(lines.at(-1)).toBe('Chưa xuất gói, 1 lỗi; không ghi file nào.');
    expect(existsSync(dist())).toBe(false);
    expect(existsSync(path('packs.json'))).toBe(false);
  });

  it('--audio đọc thư mục âm thanh khác; thư mục gói đã có thì không ghi đè; packs.json hỏng thì dừng', async () => {
    writeAudio(join(outside, 'audio'));
    mkdirSync(dist('2027-01-en-1'), { recursive: true });
    expect(await main(['pack', 'en', '2', '--id', '2027-01-en', '--audio', join(outside, 'audio')], deps)).toBe(1);
    expect(lines).toContain('  ! 2027-01-en-1: đã có thư mục dist-packs/2027-01-en-1, không ghi đè');
    rmSync(dist(), { recursive: true });
    write(path('packs.json'), { packs: [], revoked: ['khong-co'], retiredKeys: [] });
    expect(await main(['pack', 'en', '2', '--id', '2027-01-en', '--audio', join(outside, 'audio')], deps)).toBe(1);
    expect(lines).toContain('  ! revoked khong-co: không có gói này');
    write(path('packs.json'), { packs: [], revoked: [], retiredKeys: [] });
    expect(await main(['pack', 'en', '2', '--id', '2027-01-en', '--audio', join(outside, 'audio')], deps)).toBe(0);
    expect(existsSync(dist('2027-01-en-1', 'content.json'))).toBe(true);
  });
});

describe('lệnh pack-voice', () => {
  it('ra gói âm thanh của giọng bật thêm cho gói đã phát, requires là gói gốc', async () => {
    expect(await main(['pack', 'en', '2', '--id', '2027-01-en'], deps)).toBe(0);
    expect(await main(['pack-voice', 'en-b', '--id', '2027-03-voice-en-b'], deps)).toBe(0);
    const index = read(dist('2027-03-voice-en-b-1', 'pack.json'));
    expect(index).toMatchObject({ seq: 2, requires: ['2027-01-en-1'], games: [] });
    expect(Object.keys(read(dist('2027-03-voice-en-b-1', 'content.json')).clips)).toEqual(['en-b']);
    expect(read(path('packs.json')).packs.at(-1)).toMatchObject({
      id: '2027-03-voice-en-b-1',
      regions: [],
      levelIds: [],
    });
  });

  it('sai cách dùng, giọng không rõ môn, --subject', async () => {
    expect(await main(['pack-voice', '--id', '2027-03-v'], deps)).toBe(1);
    expect(lines.at(-1)).toMatch(/^Dùng: pack-voice/);
    expect(await main(['pack-voice', 'vi-a', '--id', '2027-03-v'], deps)).toBe(1);
    expect(lines.at(-1)).toMatch(/^vi-a: không biết môn của giọng/);
    expect(await main(['pack-voice', 'vi-a', '--id', '2027-03-v', '--subject', 'en'], deps)).toBe(1);
    expect(lines).toContain('  ! en: chưa có gói nào đã phát để thêm giọng');
  });
});

describe('lệnh pack-keygen', () => {
  it('ghi khoá riêng PEM và khoá công khai ngoài repo, in đoạn chép vào PACK_KEYS', async () => {
    const priv = join(outside, 'a.pem');
    const pub = join(outside, 'a.json');
    expect(await main(['pack-keygen', priv, pub], deps)).toBe(0);
    const { key, keyId } = readPrivateKey(readFileSync(priv, 'utf8'));
    expect(read(pub)).toEqual({ keyId, jwk: publicJwk(key) });
    expect(keyId).toHaveLength(16);
    expect(lines.at(-1)).toBe(`  '${keyId}': ${JSON.stringify(publicJwk(key))},`);
  });

  it('từ chối đường trong repo, tệp đã có, thiếu tham số', async () => {
    expect(await main(['pack-keygen', join(root, 'k.pem'), join(outside, 'k.json')], deps)).toBe(1);
    expect(lines.at(-1)).toContain('nằm trong repo');
    expect(await main(['pack-keygen', root, join(outside, 'k.json')], deps)).toBe(1);
    writeFileSync(join(outside, 'k.json'), '{}');
    expect(await main(['pack-keygen', join(outside, 'k.pem'), join(outside, 'k.json')], deps)).toBe(1);
    expect(lines.at(-1)).toContain('đã có, không ghi đè');
    expect(existsSync(join(outside, 'k.pem'))).toBe(false);
    expect(await main(['pack-keygen', join(outside, 'k.pem')], deps)).toBe(1);
    expect(lines.at(-1)).toMatch(/^Dùng: pack-keygen/);
  });

  it('đường đi qua liên kết (junction) trỏ vào repo, kể cả thư mục chưa có, vẫn bị từ chối', async () => {
    const link = join(outside, 'repo-link');
    symlinkSync(root, link, 'junction');
    expect(await main(['pack-keygen', join(link, 'chua-co', 'k.pem'), join(outside, 'k2.json')], deps)).toBe(1);
    expect(lines.at(-1)).toContain('nằm trong repo');
    expect(existsSync(join(root, 'chua-co'))).toBe(false);
  });

  it('keyId là thumbprint RFC 7638; khoá không phải P-256 thì lỗi', () => {
    const key = generatePackKey();
    expect(keyIdOf(key.jwk)).toBe(key.keyId);
    const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
    expect(() => publicJwk(rsa)).toThrow('Khoá không phải ECDSA P-256.');
  });
});

describe('lệnh pack-sign và catalog-sign', () => {
  const subtle = defaultSubtle()!;
  const verify = (file: string, jwk: ReturnType<typeof generatePackKey>['jwk']) =>
    verifySignature(new Uint8Array(readFileSync(file)), readFileSync(`${file}.sig`, 'utf8'), jwk, subtle);

  it('ký pack.json bằng khoá ở PACK_SIGNING_KEY; WebCrypto của app kiểm được', async () => {
    expect(await main(['pack', 'en', '2', '--id', '2027-01-en'], deps)).toBe(0);
    const key = useKey();
    expect(await main(['pack-sign', '2027-01-en-1'], deps)).toBe(0);
    const file = dist('2027-01-en-1', 'pack.json');
    expect(read(file).keyId).toBe(key.keyId);
    expect(parsePackIndex(read(file))).not.toBeNull();
    expect(await verify(file, key.jwk)).toBe(true);
    expect(await verify(file, generatePackKey().jwk)).toBe(false);
    expect(lines.at(-1)).toBe(`2027-01-en-1: đã ký bằng khoá ${key.keyId} (pack.json.sig).`);
  });

  it('thiếu biến / khoá hỏng / gói chưa xuất / tệp lệch chỉ mục thì không ký', async () => {
    expect(await main(['pack-sign'], deps)).toBe(1);
    expect(lines.at(-1)).toMatch(/^Dùng: pack-sign/);
    expect(await main(['pack-sign', '2027-01-en-1'], deps)).toBe(1);
    expect(lines.at(-1)).toMatch(/^Không có dist-packs\/2027-01-en-1\/pack.json/);
    expect(await main(['pack', 'en', '2', '--id', '2027-01-en'], deps)).toBe(0);
    expect(await main(['pack-sign', '2027-01-en-1'], deps)).toBe(1);
    expect(lines.at(-1)).toBe('Thiếu biến PACK_SIGNING_KEY (đường tệp khoá riêng, docs/deploy.md).');
    deps.env = { PACK_SIGNING_KEY: join(outside, 'khong-co.pem') };
    expect(await main(['pack-sign', '2027-01-en-1'], deps)).toBe(1);
    expect(lines.at(-1)).toBe('PACK_SIGNING_KEY: không đọc được khoá riêng ECDSA P-256 ở tệp đã chỉ.');
    useKey();
    writeFileSync(dist('2027-01-en-1', 'content.json'), 'sửa tay');
    const index = read(dist('2027-01-en-1', 'pack.json'));
    const audio = Object.keys(index.files).find((f) => f.startsWith('audio/'))!;
    rmSync(dist('2027-01-en-1', audio));
    expect(await main(['pack-sign', '2027-01-en-1'], deps)).toBe(1);
    expect(lines).toContain('  ! content.json: cỡ hoặc SHA-256 không khớp pack.json');
    expect(lines).toContain(`  ! ${audio}: thiếu tệp`);
    expect(existsSync(dist('2027-01-en-1', 'pack.json.sig'))).toBe(false);
    // Chỉ mục sai định dạng (vd. sửa tay format) cũng không ký
    write(dist('2027-01-en-1', 'pack.json'), { ...index, files: {}, format: 9 });
    expect(await main(['pack-sign', '2027-01-en-1'], deps)).toBe(1);
    expect(lines).toContain('  ! pack.json: sai định dạng gói');
  });

  it('catalog-sign dựng danh mục từ packs.json, ký; app đọc và kiểm được', async () => {
    expect(await main(['pack', 'en', '2', '--id', '2027-01-en'], deps)).toBe(0);
    const packs = read(path('packs.json'));
    write(path('packs.json'), { ...packs, revoked: ['2027-01-en-1'], retiredKeys: ['khoa-cu'] });
    expect(await main(['catalog-sign'], deps)).toBe(1);
    const key = useKey();
    expect(await main(['catalog-sign'], deps)).toBe(0);
    const file = dist('catalog.json');
    expect(parseCatalog(read(file))).toEqual({
      format: 1,
      issuedAt: '2027-01-05T08:00:00.000Z',
      keyId: key.keyId,
      packs: [{ id: '2027-01-en-1', seq: 1, subject: 'en', size: packs.packs[0].size, requires: [] }],
      revoked: ['2027-01-en-1'],
      retiredKeys: ['khoa-cu'],
    });
    expect(await verify(file, key.jwk)).toBe(true);
    expect(lines.at(-1)).toBe(`Đã ký dist-packs/catalog.json: 1 gói, thu hồi 1, khoá ${key.keyId}.`);
  });

  it('khoá ký đã nằm trong retiredKeys của packs.json thì pack-sign và catalog-sign không ký', async () => {
    expect(await main(['pack', 'en', '2', '--id', '2027-01-en'], deps)).toBe(0);
    const key = useKey();
    const packs = read(path('packs.json'));
    write(path('packs.json'), { ...packs, retiredKeys: [key.keyId] });
    const refused = `Khoá ${key.keyId} đã thôi dùng (retiredKeys trong data/packs.json): app không tin chữ ký của khoá này, không ký.`;
    expect(await main(['pack-sign', '2027-01-en-1'], deps)).toBe(1);
    expect(lines.at(-1)).toBe(refused);
    expect(existsSync(dist('2027-01-en-1', 'pack.json.sig'))).toBe(false);
    expect(await main(['catalog-sign'], deps)).toBe(1);
    expect(lines.at(-1)).toBe(refused);
    expect(existsSync(dist('catalog.json'))).toBe(false);
  });

  it('catalog-sign: chưa có packs.json thì danh mục rỗng; packs.json sai hoặc danh mục sai dạng thì không ký', async () => {
    useKey();
    expect(await main(['catalog-sign'], deps)).toBe(0);
    expect(read(dist('catalog.json')).packs).toEqual([]);
    write(path('packs.json'), { packs: [], revoked: ['khong-co'], retiredKeys: [] });
    expect(await main(['catalog-sign'], deps)).toBe(1);
    expect(lines).toContain('  ! revoked khong-co: không có gói này');
    write(path('packs.json'), { packs: [], revoked: [], retiredKeys: [1] });
    expect(await main(['catalog-sign'], deps)).toBe(1);
    expect(lines).toContain('  ! catalog.json: sai định dạng danh mục');
  });
});
