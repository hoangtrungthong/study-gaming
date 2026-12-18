import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { contentOverlay } from '../contentOverlay.js';
import { deckOf, decks } from '../decks.js';
import { allRegions, findPlayableLevel, regions, regionsOfSubject, sentenceDeckOf, sentenceDecks } from '../regions.js';
import { isLearnItemId } from '../progress/srs.js';
import { effectiveReleasedLevelIds, releasedLevelIds } from '../progress/unlock.js';
import type { LearnItem, Region, Sentence } from '../types.js';
import {
  PACK_MAX_BYTES,
  PACK_MAX_CLIPS,
  PACK_MAX_ITEMS,
  PACK_MAX_LEVELS_PER_REGION,
  PACK_MAX_REGIONS,
  PACK_MAX_SENTENCES,
  PACK_MAX_VOICES,
} from './constants.js';
import {
  defaultSubtle,
  fromBase64,
  jwkThumbprintInput,
  sha256Hex,
  verifySignature,
  verifyTrusted,
  type PackSubtle,
} from './crypto.js';
import { PACK_KEYS } from './keys.js';
import {
  bundledContent,
  effectiveContent,
  installPacks,
  installedPacks,
  mergePacks,
  packBundled,
  subjectOf,
} from './install.js';
import { isKnownGame, packFileAllowed, parseCatalog, parsePackContent, parsePackIndex } from './parse.js';
import { pendingBytes, pendingPacks } from './select.js';
import type { PackContent, PackIndex, PackJwk } from './types.js';
import { appContentKey, packCompatible, validatePack } from './validate.js';

const subtle = defaultSubtle()!;
const enc = (text: string) => new TextEncoder().encode(text);
const SHA = 'a'.repeat(64);

/** Cặp khoá thử (không phải khoá thật), tạo trong test. */
function testKey(): { jwk: PackJwk; privateKey: KeyObject } {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = publicKey.export({ format: 'jwk' }) as PackJwk;
  return { jwk: { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y }, privateKey };
}
const signText = (text: string, key: KeyObject) =>
  sign('sha256', enc(text), { key, dsaEncoding: 'ieee-p1363' }).toString('base64');

const firstDraft = (subject: 'en' | 'ja' | 'it') => regions[subject].find((r) => r.status === 'draft')!;

function index(over: Partial<PackIndex> = {}): PackIndex {
  return {
    format: 1,
    id: '2027-01-en-1',
    seq: 1,
    keyId: 'key-a',
    createdAt: '2027-01-01T00:00:00.000Z',
    subject: 'en',
    requires: [],
    minContent: '0',
    games: ['match'],
    size: 300,
    files: {
      'content.json': { sha256: SHA, size: 100 },
      'audio/en-kokoro-emma/0123456789abcdef.m4a': { sha256: SHA, size: 200, voice: 'en-kokoro-emma' },
    },
    ...over,
  };
}

function packOf(region: Region, over: Partial<PackContent> = {}): PackContent {
  return { regions: [region], items: [], levelIds: region.levels.map((l) => l.id), voices: [], clips: {}, ...over };
}

const newItem = (id: string): LearnItem => ({ id, term: 'zebra', emoji: '🦓', meaningVi: 'ngựa vằn' });

afterEach(() => installPacks([]));

describe('đọc pack.json', () => {
  it('nhận chỉ mục đúng, bỏ trùng requires / games', () => {
    const raw = { ...index(), requires: ['2026-12-en-1', '2026-12-en-1'], games: ['match', 'match'] };
    expect(parsePackIndex(raw)).toEqual({ ...index(), requires: ['2026-12-en-1'], games: ['match'] });
  });

  it('định dạng lạ, số hỏng, thiếu content.json, cỡ không khớp hay vượt trần thì bỏ', () => {
    expect(parsePackIndex(null)).toBeNull();
    expect(parsePackIndex({ ...index(), format: 2 })).toBeNull();
    expect(parsePackIndex({ ...index(), id: '../x' })).toBeNull();
    expect(parsePackIndex({ ...index(), seq: 0 })).toBeNull();
    expect(parsePackIndex({ ...index(), seq: 1.5 })).toBeNull();
    expect(parsePackIndex({ ...index(), keyId: '' })).toBeNull();
    expect(parsePackIndex({ ...index(), createdAt: 'hôm qua' })).toBeNull();
    expect(parsePackIndex({ ...index(), subject: 'fr' })).toBeNull();
    expect(parsePackIndex({ ...index(), requires: ['2027-01-en-1'] })).toBeNull();
    expect(parsePackIndex({ ...index(), requires: 'x' })).toBeNull();
    expect(parsePackIndex({ ...index(), minContent: 'abc' })).toBeNull();
    expect(parsePackIndex({ ...index(), minContent: 3 })).toBeNull();
    expect(parsePackIndex({ ...index(), games: ['toString'] })).toBeNull();
    expect(parsePackIndex({ ...index(), games: 'match' })).toBeNull();
    expect(parsePackIndex({ ...index(), size: -1 })).toBeNull();
    expect(parsePackIndex({ ...index(), size: PACK_MAX_BYTES + 1 })).toBeNull();
    expect(parsePackIndex({ ...index(), files: [] })).toBeNull();
    expect(parsePackIndex({ ...index(), size: 301 })).toBeNull();
    expect(
      parsePackIndex(index({ files: { 'audio/v1/0123456789abcdef.m4a': { sha256: SHA, size: 300, voice: 'v1' } } })),
    ).toBeNull();
  });

  it('đường tệp lạ, băm sai dạng, giọng không khớp thư mục thì bỏ', () => {
    const files = (extra: Record<string, unknown>) => ({
      ...index(),
      files: { 'content.json': { sha256: SHA, size: 300 }, ...extra },
    });
    expect(parsePackIndex(files({}))).toEqual({ ...index(), files: { 'content.json': { sha256: SHA, size: 300 } } });
    expect(parsePackIndex({ ...index(), files: { 'content.json': { sha256: 'xyz', size: 300 } } })).toBeNull();
    expect(parsePackIndex({ ...index(), files: { 'content.json': { sha256: SHA, size: '300' } } })).toBeNull();
    expect(parsePackIndex({ ...index(), files: { 'content.json': 'x' } })).toBeNull();
    expect(
      parsePackIndex({ ...index(), files: { 'content.json': { sha256: SHA, size: 300, voice: 'v' } } }),
    ).toBeNull();
    expect(parsePackIndex(files({ '../app.js': { sha256: SHA, size: 0 } }))).toBeNull();
    expect(
      parsePackIndex(files({ 'audio/v1/0123456789abcdef.m4a': { sha256: SHA, size: 0, voice: 'v2' } })),
    ).toBeNull();
    expect(packFileAllowed('content.json')).toBe(true);
    expect(packFileAllowed('audio/en-kokoro-emma/0123456789abcdef.m4a')).toBe(true);
    expect(packFileAllowed('audio/../0123456789abcdef.m4a')).toBe(false);
    expect(packFileAllowed('index.html')).toBe(false);
    expect(packFileAllowed('audio/v1/0123456789abcdef.js')).toBe(false);
    expect(isKnownGame('match')).toBe(true);
    expect(isKnownGame('__proto__')).toBe(false);
  });
});

describe('đọc catalog.json', () => {
  const catalog = {
    format: 1,
    issuedAt: '2027-01-02T00:00:00.000Z',
    keyId: 'key-a',
    packs: [{ id: '2027-01-en-1', seq: 1, subject: 'en', size: 10, requires: [] }],
    revoked: ['2026-12-en-1', '2026-12-en-1'],
    retiredKeys: ['old', 'old'],
  };

  it('nhận danh mục đúng, bỏ trùng', () => {
    expect(parseCatalog(catalog)).toEqual({ ...catalog, revoked: ['2026-12-en-1'], retiredKeys: ['old'] });
  });

  it('định dạng lạ, mục hỏng, trùng mã hoặc trùng seq thì bỏ', () => {
    expect(parseCatalog('x')).toBeNull();
    expect(parseCatalog({ ...catalog, format: 9 })).toBeNull();
    expect(parseCatalog({ ...catalog, issuedAt: 1 })).toBeNull();
    expect(parseCatalog({ ...catalog, keyId: '' })).toBeNull();
    expect(parseCatalog({ ...catalog, packs: {} })).toBeNull();
    expect(parseCatalog({ ...catalog, revoked: [1] })).toBeNull();
    expect(parseCatalog({ ...catalog, retiredKeys: [1] })).toBeNull();
    expect(parseCatalog({ ...catalog, packs: [null] })).toBeNull();
    expect(parseCatalog({ ...catalog, packs: [{ ...catalog.packs[0], seq: 0 }] })).toBeNull();
    expect(parseCatalog({ ...catalog, packs: [{ ...catalog.packs[0], size: PACK_MAX_BYTES + 1 }] })).toBeNull();
    expect(parseCatalog({ ...catalog, packs: [{ ...catalog.packs[0], requires: ['../x'] }] })).toBeNull();
    const twice = [catalog.packs[0], { ...catalog.packs[0], seq: 2 }];
    expect(parseCatalog({ ...catalog, packs: twice })).toBeNull();
    const sameSeq = [catalog.packs[0], { ...catalog.packs[0], id: '2027-01-en-2' }];
    expect(parseCatalog({ ...catalog, packs: sameSeq })).toBeNull();
  });
});

describe('đọc content.json', () => {
  const region = { ...firstDraft('en'), status: 'reviewed' as const };
  const path = 'packs/2027-01-en-1/audio/en-kokoro-emma/0123456789abcdef.m4a';
  const voice = { id: 'en-kokoro-emma', lang: 'en', engine: 'kokoro', label: 'Emma', accent: 'uk' };
  const raw = (over: Record<string, unknown> = {}) => ({
    regions: [region],
    items: [newItem('en-zebra-pack')],
    sentences: [{ id: 'en-s-pack', chunks: ['I', 'run'], textVi: 'Tôi chạy' }],
    levelIds: region.levels.map((l) => l.id),
    voices: [voice],
    clips: { 'en-kokoro-emma': { 'en|zebra': path } },
    ...over,
  });

  it('nhận nội dung đúng; vùng thiếu status coi là reviewed', () => {
    const noStatus: Partial<typeof region> = { ...region };
    delete noStatus.status;
    const parsed = parsePackContent(raw({ regions: [noStatus] }), index());
    expect(parsed?.regions[0]?.status).toBe('reviewed');
    expect(parsed?.clips).toEqual({ 'en-kokoro-emma': { 'en|zebra': path } });
    expect(parsePackContent(raw({ sentences: undefined }), index())).not.toHaveProperty('sentences');
  });

  it('chỉ chép các trường đã biết: trường lạ của vùng / màn / từ / câu / giọng bị bỏ', () => {
    const level = { ...region.levels[0]!, extra: 'x' };
    const parsed = parsePackContent(
      raw({
        regions: [{ ...region, levels: [level], extra: 1 }],
        items: [{ ...newItem('en-zebra-pack'), cefr: 'A1', accept: ['zebras'], extra: {} }],
        sentences: [
          {
            id: 'en-s-pack',
            chunks: ['I', 'run'],
            textVi: 'Tôi chạy',
            readings: [null, 'x'],
            accept: [['run', 'I']],
            extra: 1,
          },
        ],
        voices: [{ ...voice, extra: true }],
      }),
      index(),
    );
    expect(parsed?.regions[0]).not.toHaveProperty('extra');
    expect(parsed?.regions[0]?.levels[0]).toEqual(region.levels[0]);
    expect(parsed?.items[0]).toEqual({ ...newItem('en-zebra-pack'), cefr: 'A1', accept: ['zebras'] });
    expect(parsed?.sentences?.[0]).toEqual({
      id: 'en-s-pack',
      chunks: ['I', 'run'],
      textVi: 'Tôi chạy',
      readings: [null, 'x'],
      accept: [['run', 'I']],
    });
    expect(parsed?.voices[0]).toEqual(voice);
    const source = { tatoebaId: 1, author: 'a', license: 'CC0', viFrom: 'ai' };
    expect(
      parsePackContent(raw({ items: [{ ...newItem('en-zebra-pack'), exampleSource: { ...source, x: 1 } }] }), index())
        ?.items[0]?.exampleSource,
    ).toEqual(source);
  });

  it('vùng draft, sai môn, màn hỏng, từ / câu / giọng hỏng thì bỏ', () => {
    const bad = [
      null,
      raw({ regions: {} }),
      raw({ levelIds: [1] }),
      raw({ sentences: [{ id: 's', chunks: [], textVi: '' }] }),
      raw({ sentences: 'x' }),
      raw({ items: [{ id: 'en-x', term: 'x', emoji: '', meaningVi: '' }] }),
      raw({ items: [{ ...newItem('en-x'), reading: 1 }] }),
      raw({ voices: [{ ...voice, lang: 'fr' }] }),
      raw({ voices: [{ ...voice, accent: 'au' }] }),
      raw({ voices: [{ ...voice, credit: 1 }] }),
      raw({ voices: [voice, voice] }),
      raw({ clips: [] }),
      raw({ regions: [{ ...region, status: 'draft' }] }),
      raw({ regions: [{ ...region, subject: 'ja' }] }),
      raw({ regions: [{ ...region, order: -1 }] }),
      raw({ regions: [{ ...region, titleVi: 1 }] }),
      raw({ regions: [{ ...region, tier: '' }] }),
      raw({ regions: [{ ...region, levels: [] }] }),
      raw({ regions: [{ ...region, levels: [{ id: 'x', game: 'eval' }] }] }),
      raw({ regions: [{ ...region, id: '../x' }] }),
      raw({ regions: [{ ...region, levels: [{ id: 'X Y', game: 'match' }] }] }),
      raw({ items: [newItem('en-' + 'a'.repeat(80))] }),
      raw({ sentences: [{ id: 'en s', chunks: ['I'], textVi: 'Tôi' }] }),
      raw({ regions: [{ ...region, levels: [{ ...region.levels[0], items: 'en-x' }] }] }),
      raw({ regions: [{ ...region, levels: [{ ...region.levels[0], sentences: [1] }] }] }),
      raw({ regions: [{ ...region, levels: [{ ...region.levels[0], maze: 1 }] }] }),
      raw({ regions: [{ ...region, levels: [{ ...region.levels[0], kind: 'final' }] }] }),
      raw({ items: [{ ...newItem('en-x'), cefr: 'C2' }] }),
      raw({ items: [{ ...newItem('en-x'), topic: 'toString' }] }),
      raw({
        items: [{ ...newItem('en-x'), exampleSource: { tatoebaId: 1, author: 'a', license: 'MIT', viFrom: 'ai' } }],
      }),
      raw({ items: [{ ...newItem('en-x'), exampleSource: 'x' }] }),
      raw({ sentences: [{ id: 'en-s', chunks: ['I'], textVi: 'Tôi', readings: [1] }] }),
      raw({ sentences: [{ id: 'en-s', chunks: ['I'], textVi: 'Tôi', accept: ['I'] }] }),
      raw({ voices: [{ ...voice, lang: 1 }] }),
      raw({ voices: [{ ...voice, label: 1 }] }),
      raw({ voices: 'x' }),
    ];
    for (const value of bad) expect(parsePackContent(value, index())).toBeNull();
  });

  it('quá trần số vùng / màn / từ / câu / giọng / đoạn âm thanh thì bỏ cả tệp', () => {
    const many = <T>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i));
    const tooMany = [
      raw({ regions: many(PACK_MAX_REGIONS + 1, () => region) }),
      raw({ regions: [{ ...region, levels: many(PACK_MAX_LEVELS_PER_REGION + 1, () => region.levels[0]) }] }),
      raw({ items: many(PACK_MAX_ITEMS + 1, (i) => newItem(`en-z${i}`)) }),
      raw({ sentences: many(PACK_MAX_SENTENCES + 1, (i) => ({ id: `en-s${i}`, chunks: ['I'], textVi: 'Tôi' })) }),
      raw({ voices: many(PACK_MAX_VOICES + 1, (i) => ({ ...voice, id: `en-v${i}` })) }),
      raw({ clips: { 'en-kokoro-emma': Object.fromEntries(many(PACK_MAX_CLIPS + 1, (i) => [`en|w${i}`, path])) } }),
    ];
    for (const value of tooMany) expect(parsePackContent(value, index())).toBeNull();
  });

  it('đoạn âm thanh phải trỏ vào tệp có trong pack.json, đúng giọng, đúng ngôn ngữ', () => {
    const clips = (c: unknown) => parsePackContent(raw({ clips: c }), index());
    expect(clips({ 'en-other': { 'en|zebra': path } })).toBeNull();
    expect(clips({ 'en-kokoro-emma': 'x' })).toBeNull();
    expect(clips({ 'en-kokoro-emma': { 'vi|zebra': path } })).toBeNull();
    expect(clips({ 'en-kokoro-emma': { 'en|zebra': 1 } })).toBeNull();
    expect(clips({ 'en-kokoro-emma': { 'en|zebra': 'audio/en-kokoro-emma/0123456789abcdef.m4a' } })).toBeNull();
    expect(
      clips({ 'en-kokoro-emma': { 'en|zebra': 'packs/2027-01-en-1/audio/en-kokoro-emma/ffffffffffffffff.m4a' } }),
    ).toBeNull();
    const other = { id: 'en-other', lang: 'en', engine: 'kokoro', label: 'Other' };
    expect(
      parsePackContent(raw({ voices: [voice, other], clips: { 'en-other': { 'en|zebra': path } } }), index()),
    ).toBeNull();
  });
});

describe('chữ ký ECDSA P-256', () => {
  it('chữ ký đúng thì nhận; sai byte, sai khoá, sai dạng thì không', async () => {
    const a = testKey();
    const b = testKey();
    const sig = signText('{"a":1}', a.privateKey);
    expect(await verifySignature(enc('{"a":1}'), sig, a.jwk, subtle)).toBe(true);
    expect(await verifySignature(enc('{"a":2}'), sig, a.jwk, subtle)).toBe(false);
    expect(await verifySignature(enc('{"a":1}'), sig, b.jwk, subtle)).toBe(false);
    expect(await verifySignature(enc('{"a":1}'), 'không phải base64', a.jwk, subtle)).toBe(false);
    expect(await verifySignature(enc('{"a":1}'), 'AAAA', a.jwk, subtle)).toBe(false);
    expect(await verifySignature(enc('{"a":1}'), sig, { ...a.jwk, x: 'hỏng' }, subtle)).toBe(false);
  });

  it('chỉ tin khoá có trong danh sách và chưa thôi dùng; keyId lạ bị bỏ', async () => {
    const a = testKey();
    const sig = signText('x', a.privateKey);
    const keys = { 'key-a': a.jwk };
    expect(await verifyTrusted(enc('x'), sig, 'key-a', { keys, retired: new Set(), subtle })).toBe(true);
    expect(await verifyTrusted(enc('x'), sig, 'key-b', { keys, retired: new Set(), subtle })).toBe(false);
    expect(await verifyTrusted(enc('x'), sig, 'key-a', { keys, retired: new Set(['key-a']), subtle })).toBe(false);
    expect(await verifyTrusted(enc('x'), sig, 'toString', { keys, retired: new Set(), subtle })).toBe(false);
  });

  it('app chưa có khoá thật nào: không gói nào được tin', async () => {
    expect(PACK_KEYS).toEqual({});
  });

  it('băm SHA-256 hex, base64, chuỗi thumbprint', async () => {
    expect(await sha256Hex(enc('abc'), subtle)).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(fromBase64('aGk=')).toEqual(enc('hi'));
    expect(fromBase64('aGk')).toEqual(enc('hi'));
    expect(fromBase64('a')).toBeNull();
    expect(fromBase64('a$b=')).toBeNull();
    expect(jwkThumbprintInput({ kty: 'EC', crv: 'P-256', x: 'X', y: 'Y' })).toBe(
      '{"crv":"P-256","kty":"EC","x":"X","y":"Y"}',
    );
  });

  it('không có WebCrypto thì defaultSubtle là undefined', () => {
    const saved = globalThis.crypto;
    Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true });
    try {
      expect(defaultSubtle()).toBeUndefined();
    } finally {
      Object.defineProperty(globalThis, 'crypto', { value: saved, configurable: true });
    }
    expect(typeof (defaultSubtle() as PackSubtle).digest).toBe('function');
  });
});

describe('installPacks và mergePacks', () => {
  it('không có gói: nội dung như dữ liệu đóng gói', () => {
    expect(contentOverlay()).toBeNull();
    expect(deckOf('en')).toBe(decks.en);
    expect(regionsOfSubject('en')).toBe(regions.en);
    expect(allRegions()).toBe(regions);
    expect(sentenceDeckOf('en')).toBe(sentenceDecks.en);
    expect(effectiveReleasedLevelIds()).toBe(releasedLevelIds);
    expect(effectiveContent()).toEqual(bundledContent());
    expect(installedPacks()).toEqual([]);
  });

  it('vùng của gói thay vùng draft cùng id, mở được, mã màn thành phát hành', () => {
    const draft = firstDraft('en');
    const pack = packOf({ ...draft, status: 'reviewed', titleVi: 'Bản đã duyệt' });
    expect(findPlayableLevel(draft.levels[0]!.id)).toBeUndefined();
    installPacks([pack]);
    const after = regionsOfSubject('en');
    expect(after).toHaveLength(regions.en.length);
    expect(after.find((r) => r.id === draft.id)).toMatchObject({ status: 'reviewed', titleVi: 'Bản đã duyệt' });
    expect(after.findIndex((r) => r.id === draft.id)).toBe(regions.en.findIndex((r) => r.id === draft.id));
    expect(findPlayableLevel(draft.levels[0]!.id)?.region.id).toBe(draft.id);
    expect(effectiveReleasedLevelIds().slice(-draft.levels.length)).toEqual(draft.levels.map((l) => l.id));
    expect(installedPacks()).toEqual([pack]);
  });

  it('vùng cùng id đã duyệt trong app thì giữ bản trong app', () => {
    const reviewed = regions.en.find((r) => r.status !== 'draft')!;
    installPacks([packOf({ ...reviewed, titleVi: 'Bản của gói' })]);
    expect(regionsOfSubject('en').find((r) => r.id === reviewed.id)).toBe(reviewed);
    expect(effectiveReleasedLevelIds()).toEqual(releasedLevelIds);
  });

  it('vùng id mới nối vào cuối tầng theo order; gói sau cùng id vùng thắng', () => {
    const last = regions.it.at(-1)!;
    const fresh = (order: number, title: string): Region => ({
      ...last,
      id: `it-r${order}`,
      order,
      status: 'reviewed',
      titleVi: title,
      levels: last.levels.map((l, i) => ({ ...l, id: `it-r${order}-l${i + 1}` })),
    });
    const later = fresh(last.order + 2, 'sau');
    const sooner = fresh(last.order + 1, 'trước');
    installPacks([packOf(later), packOf(sooner), packOf({ ...later, titleVi: 'sau, bản sửa' })]);
    const ids = regionsOfSubject('it').map((r) => r.id);
    expect(ids.slice(-2)).toEqual([sooner.id, later.id]);
    expect(regionsOfSubject('it').at(-1)?.titleVi).toBe('sau, bản sửa');
    // Mã màn theo thứ tự gói (seq), không trùng
    expect(effectiveReleasedLevelIds().slice(releasedLevelIds.length)).toEqual([
      ...later.levels.map((l) => l.id),
      ...sooner.levels.map((l) => l.id),
    ]);
  });

  it('vùng của tầng chưa có vùng nào thì đứng sau các tầng trước', () => {
    const base = bundledContent();
    const list: Region[] = [{ ...regions.en[0]!, id: 'en-r1', tier: 'A1' }];
    const merged = mergePacks({ ...base, regions: { ...base.regions, en: list } }, [
      packOf({ ...regions.en[0]!, id: 'en-r90', order: 90, tier: 'A1' }),
      packOf({ ...regions.en[0]!, id: 'en-r0', order: 0, tier: 'A1' }),
    ]);
    expect(merged.regions.en.map((r) => r.id)).toEqual(['en-r0', 'en-r1', 'en-r90']);
  });

  it('từ, câu: chỉ thêm id chưa có; id đã có giữ bản của app; bộ câu chưa có thì tạo', () => {
    const existing = decks.en.items[0]!;
    const sentence: Sentence = { id: 'it-s-pack', chunks: ['CPU'], textVi: 'CPU' };
    installPacks([
      packOf(firstDraft('en'), {
        items: [{ ...existing, meaningVi: 'nghĩa của gói' }, newItem('en-zebra-pack'), newItem('xx-none')],
        sentences: [sentence, { ...sentenceDecks.en!.sentences[0]!, textVi: 'gói' }, { ...sentence, id: 'zz-x' }],
      }),
      packOf(firstDraft('ja'), { items: [newItem('en-zebra-pack')], sentences: [sentence] }),
    ]);
    expect(deckOf('en').items.find((i) => i.id === existing.id)).toBe(existing);
    expect(deckOf('en').items.filter((i) => i.id === 'en-zebra-pack')).toHaveLength(1);
    expect(deckOf('en').items).toHaveLength(decks.en.items.length + 1);
    expect(sentenceDeckOf('it')?.sentences).toEqual([sentence]);
    expect(sentenceDeckOf('en')?.sentences[0]).toBe(sentenceDecks.en!.sentences[0]);
    expect(isLearnItemId('en-zebra-pack')).toBe(true);
    installPacks([]);
    expect(isLearnItemId('en-zebra-pack')).toBe(false);
    expect(isLearnItemId(existing.id)).toBe(true);
  });

  it('từ của gói thay từ trong app chỉ vùng draft dùng (hoặc không vùng nào dùng); vùng đã duyệt dùng thì giữ (2026-12-17)', () => {
    const reviewedUse = new Set(
      regions.en
        .filter((r) => r.status !== 'draft')
        .flatMap((r) => r.levels.flatMap((l) => [...(l.items ?? []), ...(l.newWords ?? [])])),
    );
    const draftOnly = decks.en.items.find((i) => !reviewedUse.has(i.id))!;
    const kept = decks.en.items.find((i) => reviewedUse.has(i.id))!;
    const fixed = { ...draftOnly, meaningVi: 'nghĩa đã duyệt' };
    installPacks([
      packOf(firstDraft('en'), { items: [fixed, { ...kept, meaningVi: 'không thay' }] }),
      packOf(firstDraft('ja'), { items: [{ ...draftOnly, meaningVi: 'gói sau không thay' }] }),
    ]);
    expect(deckOf('en').items.find((i) => i.id === draftOnly.id)).toEqual(fixed);
    expect(deckOf('en').items.find((i) => i.id === kept.id)).toBe(kept);
    expect(deckOf('en').items).toHaveLength(decks.en.items.length);
    // Cùng `base` thì tính tập từ đã dùng một lần (gộp lần hai vẫn đúng)
    const base = bundledContent();
    expect(mergePacks(base, [packOf(firstDraft('en'), { items: [fixed] })]).decks.en.items).toContainEqual(fixed);
    expect(mergePacks(base, [packOf(firstDraft('en'), { items: [fixed] })]).decks.en.items).toContainEqual(fixed);
  });

  it('từ một gói trước đã thêm thì gói sau không thay, kể cả khi nội dung khác (CP-Q8)', () => {
    const first = newItem('en-zebra-pack');
    installPacks([
      packOf(firstDraft('en'), { items: [first] }),
      packOf(firstDraft('ja'), { items: [{ ...first, term: 'zebras', meaningVi: 'gói sau' }] }),
    ]);
    expect(deckOf('en').items.find((i) => i.id === first.id)).toEqual(first);
  });

  it('subjectOf đọc tiền tố môn', () => {
    expect(subjectOf('ja-mizu')).toBe('ja');
    expect(subjectOf('mizu')).toBeUndefined();
    // Đảo cờ không có bộ từ (spec `chess` CH-Q8)
    expect(subjectOf('chess-r1-l1')).toBeUndefined();
  });

  it('packBundled: mọi vùng đã duyệt trong dữ liệu đóng gói thì xoá được tệp gói', () => {
    const reviewed = regions.en.find((r) => r.status !== 'draft')!;
    expect(packBundled(packOf(reviewed))).toBe(true);
    expect(packBundled(packOf(firstDraft('en')))).toBe(false);
    expect(packBundled(packOf({ ...reviewed, id: 'en-r999' }))).toBe(false);
    expect(packBundled({ ...packOf(reviewed), regions: [] })).toBe(false);
  });
});

describe('validatePack', () => {
  const draft = firstDraft('en');
  const games = [...new Set(draft.levels.map((l) => l.game))];
  const ok = () => ({ active: [] as PackContent[], installed: new Set<string>() });

  it('vùng draft đã duyệt của app hợp lệ', () => {
    expect(validatePack(index({ games }), packOf({ ...draft, status: 'reviewed' }), ok())).toEqual([]);
  });

  it('thiếu gói requires, minContent lớn hơn, trò không cho môn', () => {
    const errors = validatePack(
      index({ games: [...games, 'kana'], requires: ['2026-12-en-1'], minContent: '9999' }),
      packOf(draft),
      ok(),
    );
    expect(errors).toEqual([
      '2027-01-en-1: thiếu gói 2026-12-en-1',
      '2027-01-en-1: cần nội dung mới hơn (minContent 9999)',
      '2027-01-en-1: trò kana không dùng cho môn en',
    ]);
    expect(
      validatePack(index({ games, requires: ['2026-12-en-1'] }), packOf(draft), {
        ...ok(),
        installed: new Set(['2026-12-en-1']),
      }),
    ).toEqual([]);
  });

  it('levelIds lệch với màn của vùng, trò thiếu trong games, tầng app chưa có', () => {
    const ids = draft.levels.map((l) => l.id);
    expect(validatePack(index({ games }), packOf(draft, { levelIds: [...ids, ids[0]!] }), ok())).toContain(
      '2027-01-en-1: levelIds có mã trùng',
    );
    expect(validatePack(index({ games }), packOf(draft, { levelIds: ids.slice(1) }), ok())).toContain(
      '2027-01-en-1: levelIds phải đúng các màn của vùng trong gói',
    );
    expect(validatePack(index({ games }), packOf(draft, { levelIds: ['x', ...ids.slice(1)] }), ok())).toContain(
      '2027-01-en-1: levelIds phải đúng các màn của vùng trong gói',
    );
    const missing = validatePack(index({ games: games.slice(1) }), packOf(draft), ok());
    expect(missing.some((e) => e.endsWith(`trò ${games[0]} không có trong games`))).toBe(true);
    expect(validatePack(index({ games }), packOf({ ...draft, tier: 'B2' }), ok())).toContain(
      `en/${draft.id}: tầng "B2" app chưa có`,
    );
  });

  it('từ / câu sai môn hoặc sai luật; màn trỏ từ không có', () => {
    const level = { ...draft.levels[0]!, items: ['en-khong-co'] };
    const errors = validatePack(
      index({ games }),
      packOf(
        { ...draft, levels: [level, ...draft.levels.slice(1)] },
        {
          items: [newItem('ja-zebra'), { ...newItem('en-bad'), meaningVi: ' ' }],
          sentences: [{ id: 'ja-s', chunks: ['x'], textVi: '' }],
        },
      ),
      ok(),
    );
    expect(errors).toContain('2027-01-en-1: từ ja-zebra không thuộc môn en');
    expect(errors).toContain('2027-01-en-1: câu ja-s không thuộc môn en');
    expect(errors.some((e) => e.startsWith('en/en-bad'))).toBe(true);
    expect(errors.some((e) => e.startsWith(`en/${level.id}: từ "en-khong-co"`))).toBe(true);
  });

  it('gói IT kiểm cả đoạn code Săn Bọ; gói giọng không có vùng thì hợp lệ', () => {
    const it = firstDraft('it');
    const itGames = [...new Set(it.levels.map((l) => l.game))];
    expect(validatePack(index({ subject: 'it', games: itGames }), packOf(it), ok())).toEqual([]);
    expect(validatePack(index({ games: [] }), { ...packOf(draft), regions: [], levelIds: [] }, ok())).toEqual([]);
  });

  it('gộp thử như installPacks: gói đang bật cấp từ mà màn của gói mới dùng; minContent tính cả mã màn của gói đang bật', () => {
    const item = newItem('en-zebra-pack');
    const level = { ...draft.levels[0]!, items: [...(draft.levels[0]!.items ?? []), item.id] };
    const next = packOf({ ...draft, levels: [level, ...draft.levels.slice(1)] });
    expect(validatePack(index({ games }), next, ok()).some((e) => e.includes('en-zebra-pack'))).toBe(true);
    const earlier = packOf(firstDraft('ja'), { items: [item], regions: [], levelIds: ['x-1', 'x-2'] });
    expect(validatePack(index({ games }), next, { ...ok(), active: [earlier] })).toEqual([]);
    const min = String(releasedLevelIds.length + 2);
    expect(packCompatible(index({ games, minContent: min }), ok())).toEqual([
      `2027-01-en-1: cần nội dung mới hơn (minContent ${min})`,
    ]);
    expect(packCompatible(index({ games, minContent: min }), { ...ok(), active: [earlier] })).toEqual([]);
    expect(packCompatible(index({ games }), { ...ok(), bundled: bundledContent() })).toEqual([]);
  });

  it('gộp thử xếp theo seq như lúc bật: gói đang bật seq lớn hơn cùng id vùng thì thắng gói đang kiểm', () => {
    const item = newItem('en-zebra-pack');
    const level = { ...draft.levels[0]!, items: [...(draft.levels[0]!.items ?? []), item.id] };
    const next = packOf({ ...draft, levels: [level, ...draft.levels.slice(1)] });
    const later = packOf(draft);
    const zebra = (errors: string[]) => errors.some((e) => e.includes('en-zebra-pack'));
    expect(zebra(validatePack(index({ games }), next, { ...ok(), active: [later] }))).toBe(true);
    expect(zebra(validatePack(index({ games }), next, { ...ok(), active: [later], activeSeqs: [5] }))).toBe(false);
  });

  it('appContentKey đổi khi bản app có thêm mã màn phát hành', () => {
    const base = bundledContent();
    expect(appContentKey()).toBe(appContentKey(base));
    expect(appContentKey({ ...base, releasedLevelIds: [...base.releasedLevelIds, 'x'] })).not.toBe(appContentKey());
    expect(appContentKey()).toContain('match');
  });

  it('lỗi của vùng ngoài gói không chặn gói (id vùng của gói đặt sai thì lỗi thuộc gói)', () => {
    const wrong = { ...draft, id: 'en-r999' };
    const errors = validatePack(index({ games }), packOf(wrong), ok());
    expect(errors.some((e) => e.startsWith('en/en-r999:'))).toBe(true);
    expect(errors.every((e) => !e.startsWith('en/en-r1:'))).toBe(true);
  });
});

describe('pendingPacks', () => {
  const entry = (id: string, seq: number, requires: string[] = []) => ({
    id,
    seq,
    subject: 'en' as const,
    size: seq * 10,
    requires,
  });
  const catalog = (packs: ReturnType<typeof entry>[], revoked: string[] = []) => ({
    format: 1 as const,
    issuedAt: '2027-01-01T00:00:00Z',
    keyId: 'k',
    packs,
    revoked,
    retiredKeys: [],
  });

  it('chọn gói chưa có theo seq, requires đủ, bỏ gói thu hồi / đã tắt', () => {
    const list = pendingPacks(
      catalog(
        [
          entry('p-3', 3, ['p-2']),
          entry('p-1', 1),
          entry('p-2', 2, ['p-1']),
          entry('p-4', 4),
          entry('p-5', 5, ['p-9']),
          entry('p-6', 6),
        ],
        ['p-4'],
      ),
      { installed: new Set(), disabled: new Set(['p-6']) },
    );
    expect(list.map((p) => p.id)).toEqual(['p-1', 'p-2', 'p-3']);
    expect(pendingBytes(list)).toBe(60);
    expect(
      pendingPacks(catalog([entry('p-1', 1), entry('p-2', 2, ['p-1'])]), {
        installed: new Set(['p-1']),
        disabled: new Set(),
      }),
    ).toEqual([entry('p-2', 2, ['p-1'])]);
    // Gói máy đã từ chối: bỏ, gói requires nó cũng không chọn
    expect(
      pendingPacks(catalog([entry('p-1', 1), entry('p-2', 2, ['p-1']), entry('p-3', 3)]), {
        installed: new Set(),
        disabled: new Set(),
        rejected: new Set(['p-1']),
      }).map((p) => p.id),
    ).toEqual(['p-3']);
  });
});
