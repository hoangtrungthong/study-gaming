import { createHash } from 'node:crypto';
import {
  assemblies,
  bugFile,
  collectSpeech,
  decks,
  mazes,
  parsePackContent,
  parsePackIndex,
  regions,
  releasedLevelIds,
  sentenceDecks,
  speechKey,
  type PublishedPack,
  type Region,
} from '@study/content';
import { describe, expect, it } from 'vitest';
import { planPacks, planVoicePacks, type AudioInput, type PackInput, type TtsManifest } from './pack';

// Lô thử trên dữ liệu thật: hai vùng draft đầu của đảo tiếng Anh (có màn Xếp Câu) coi như đã duyệt và đã phát hành.
const batch = regions.en.filter((r) => r.status === 'draft').slice(0, 2);
const island: Region[] = regions.en.map((r) => (batch.includes(r) ? { ...r, status: 'reviewed' } : r));
const released = [...releasedLevelIds, ...batch.flatMap((r) => r.levels.map((l) => l.id))];
const numbers = batch.map((r) => r.order);

const CLIP = 1000;
const name = (key: string) => `${createHash('sha1').update(key).digest('hex').slice(0, 16)}.m4a`;
const VOICES = [
  { id: 'vi-a', lang: 'vi' as const, engine: 'vieneu', label: 'Việt' },
  { id: 'en-a', lang: 'en' as const, engine: 'kokoro', label: 'Emma', accent: 'uk' as const },
  { id: 'en-b', lang: 'en' as const, engine: 'kokoro', label: 'Heart', credit: 'Ghi công' },
];

/** Manifest đủ mọi đoạn của đảo tiếng Anh cho mọi giọng (giọng nào có đoạn cùng ngôn ngữ). */
function audio(
  over: Partial<AudioInput> = {},
  drop: (voice: string, key: string) => boolean = () => false,
): AudioInput {
  const segments = collectSpeech([decks.en], {
    sentenceDecks: [{ deck: decks.en, sentences: sentenceDecks.en! }],
    regions: [{ deck: decks.en, regions: island }],
  });
  const clips: TtsManifest['clips'] = {};
  for (const voice of VOICES) {
    clips[voice.id] = {};
    for (const s of segments) {
      const key = speechKey(s);
      if (s.lang === voice.lang && !drop(voice.id, key)) clips[voice.id]![key] = `audio/${voice.id}/${name(key)}`;
    }
  }
  return {
    manifest: { voices: VOICES, clips },
    enabled: ['vi-a', 'en-a'],
    clip: (path) => ({ size: CLIP, sha256: createHash('sha256').update(path).digest('hex') }),
    ...over,
  };
}

function input(over: Partial<PackInput> = {}): PackInput {
  return {
    subject: 'en',
    numbers,
    id: '2027-01-en',
    island,
    released,
    deck: decks.en,
    sentences: sentenceDecks.en!,
    mazes,
    kanaChars: new Set(),
    ...(assemblies.en ? { assembly: assemblies.en } : {}),
    bugs: bugFile,
    published: [],
    audio: audio(),
    createdAt: '2027-01-05T00:00:00.000Z',
    ...over,
  };
}

describe('planPacks', () => {
  it('một gói đủ vùng, từ mới, câu, mã màn, âm thanh mọi giọng bật; chỉ mục đọc lại được', () => {
    const plan = planPacks(input());
    expect(plan.errors).toEqual([]);
    expect(plan.packs).toHaveLength(1);
    const [pack] = plan.packs;
    const { index, content } = pack!;
    expect(index).toMatchObject({
      id: '2027-01-en-1',
      seq: 1,
      keyId: '',
      subject: 'en',
      requires: [],
      minContent: String(releasedLevelIds.length),
    });
    expect(content.regions.map((r) => [r.id, r.status])).toEqual(batch.map((r) => [r.id, 'reviewed']));
    expect(content.levelIds).toEqual(released.slice(releasedLevelIds.length));
    expect(index.games).toEqual([...new Set(batch.flatMap((r) => r.levels.map((l) => l.game)))]);
    expect(content.sentences?.length).toBeGreaterThan(0);
    // Từ của vùng đã phát hành trước lô không phải từ mới
    const before = new Set(
      regions.en
        .filter((r) => r.status !== 'draft')
        .flatMap((r) => r.levels.flatMap((l) => [...(l.items ?? []), ...(l.newWords ?? [])])),
    );
    expect(content.items.length).toBeGreaterThan(0);
    expect(content.items.every((i) => !before.has(i.id))).toBe(true);
    // Chỉ giọng bật; giọng tắt (en-b) không có trong gói
    expect(content.voices.map((v) => v.id)).toEqual(['vi-a', 'en-a']);
    expect(content.voices[1]).toEqual(VOICES[1]);
    expect(Object.keys(content.clips)).toEqual(['vi-a', 'en-a']);
    expect(index.size).toBe(Object.values(index.files).reduce((n, f) => n + f.size, 0));
    expect(index.files['content.json']!.size).toBe(Buffer.byteLength(pack!.contentText));
    expect(pack!.audio.length).toBe(Object.keys(index.files).length - 1);
    const signed = parsePackIndex({ ...index, keyId: 'k' });
    expect(signed).not.toBeNull();
    expect(parsePackContent(JSON.parse(pack!.contentText), signed!)).not.toBeNull();
    expect(pack!.published).toEqual({
      id: '2027-01-en-1',
      seq: 1,
      subject: 'en',
      regions: batch.map((r) => r.id),
      levelIds: content.levelIds,
      size: index.size,
      requires: [],
    });
  });

  it('khối nhiễu của câu cũng có âm thanh trong gói', () => {
    const sentenceId = batch.flatMap((r) => r.levels.flatMap((l) => l.sentences ?? []))[0]!;
    const sentences = {
      ...sentenceDecks.en!,
      sentences: sentenceDecks.en!.sentences.map((s) => (s.id === sentenceId ? { ...s, distractors: ['zebra'] } : s)),
    };
    const extra = audio();
    for (const v of ['en-a', 'en-b']) extra.manifest.clips[v]!['en|zebra'] = `audio/${v}/${name('en|zebra')}`;
    const pack = planPacks(input({ sentences, audio: extra })).packs[0]!;
    expect(pack.content.clips['en-a']!['en|zebra']).toBe(`packs/2027-01-en-1/audio/en-a/${name('en|zebra')}`);
  });

  it('seq tiếp nối packs.json; mã đợt đã có thì lỗi', () => {
    const published: PublishedPack[] = [
      { id: '2026-12-en-1', seq: 4, subject: 'en', regions: [], levelIds: [], size: 1, requires: [] },
    ];
    expect(planPacks(input({ published })).packs[0]!.index.seq).toBe(5);
    expect(planPacks(input({ published, id: '2026-12-en' })).errors).toEqual([
      '2026-12-en: mã đợt đã có trong packs.json',
    ]);
  });

  it('chặn vùng draft, vùng chưa có mã phát hành, vùng không có', () => {
    const draft = regions.en.filter((r) => r.status === 'draft')[2]!;
    expect(planPacks(input({ numbers: [draft.order] })).errors).toEqual([
      `${draft.id}: còn draft, chạy release sau khi duyệt`,
    ]);
    expect(planPacks(input({ released: releasedLevelIds })).errors).toEqual(
      batch.map((r) => `${r.id}: có màn chưa có mã trong released-level-ids.json`),
    );
    expect(planPacks(input({ numbers: [999] })).errors).toEqual(['en-r999: không có vùng này']);
  });

  it('nội dung sai như release (từ, câu, vùng) thì lỗi, không ra gói', () => {
    const level = batch[0]!.levels[0]!;
    const broken = island.map((r) =>
      r.id === batch[0]!.id ? { ...r, levels: [{ ...level, items: ['en-khong-co'] }, ...r.levels.slice(1)] } : r,
    );
    const word = decks.en.items.find((i) => i.id === (level.newWords ?? level.items)![0])!;
    const deck = { ...decks.en, items: decks.en.items.map((i) => (i.id === word.id ? { ...i, meaningVi: ' ' } : i)) };
    const sentenceId = batch.flatMap((r) => r.levels.flatMap((l) => l.sentences ?? []))[0]!;
    const sentences = {
      ...sentenceDecks.en!,
      sentences: sentenceDecks.en!.sentences.map((s) => (s.id === sentenceId ? { ...s, textVi: '' } : s)),
    };
    const errors = planPacks(input({ island: broken, deck, sentences })).errors;
    expect(errors.some((e) => e.includes('"en-khong-co" không tồn tại'))).toBe(true);
    expect(errors.some((e) => e.startsWith(`en/${word.id}`))).toBe(true);
    expect(errors.some((e) => e.includes(sentenceId))).toBe(true);
  });

  it('thiếu âm thanh một giọng, giọng bật mà manifest không có, tệp không phải .m4a: lỗi liệt kê đủ', () => {
    const key = `en|${batch[0]!.titleTarget}`;
    expect(planPacks(input({ audio: audio({}, (v, k) => v === 'en-a' && k === key) })).errors).toEqual([
      `en-a: thiếu âm thanh "${key}"`,
    ]);
    const lost = audio({ clip: (path) => (path.includes('vi-a') ? undefined : { size: 1, sha256: 'x' }) });
    expect(planPacks(input({ audio: lost })).errors.every((e) => e.startsWith('vi-a: thiếu âm thanh'))).toBe(true);
    expect(planPacks(input({ audio: audio({ enabled: ['vi-a', 'en-c'] }) })).errors).toEqual([
      'en-c: thiếu giọng trong manifest âm thanh',
    ]);
    const ogg = audio();
    ogg.manifest.clips['vi-a'] = Object.fromEntries(
      Object.entries(ogg.manifest.clips['vi-a']!).map(([k, p]) => [k, p.replace('.m4a', '.ogg')]),
    );
    expect(planPacks(input({ audio: ogg })).errors[0]).toMatch(/^vi-a: tệp âm thanh không phải \.m4a/);
  });

  it('luật tách 100 MB: đúng bằng trần thì một gói; vượt thì gói mới, gói sau cần gói trước, đoạn chung chỉ ở gói đầu', () => {
    const whole = planPacks(input()).packs[0]!.index.size;
    expect(planPacks(input({ cap: whole })).packs).toHaveLength(1);
    const split = planPacks(input({ cap: whole - 1 }));
    expect(split.errors).toEqual([]);
    expect(split.packs.map((p) => [p.index.id, p.index.seq, p.index.requires])).toEqual([
      ['2027-01-en-1', 1, []],
      ['2027-01-en-2', 2, ['2027-01-en-1']],
    ]);
    const [a, b] = split.packs.map((p) => p.content);
    expect(a!.regions.map((r) => r.id)).toEqual([batch[0]!.id]);
    expect(b!.regions.map((r) => r.id)).toEqual([batch[1]!.id]);
    const keysA = new Set(Object.values(a!.clips).flatMap((c) => Object.keys(c)));
    const keysB = Object.values(b!.clips).flatMap((c) => Object.keys(c));
    expect(keysB.every((k) => !keysA.has(k))).toBe(true);
    expect(split.packs.every((p) => p.index.minContent === String(releasedLevelIds.length))).toBe(true);
  });

  it('một vùng riêng đã vượt trần thì lỗi, không tách theo giọng', () => {
    const errors = planPacks(input({ cap: 10 })).errors;
    expect(errors).toHaveLength(2);
    expect(errors[0]).toMatch(new RegExp(`^${batch[0]!.id}: một mình đã vượt trần 10 byte`));
    const first = planPacks(input({ numbers: [numbers[0]!] })).packs[0]!.index.size;
    // Vùng đầu vừa trần, vùng sau một mình vượt trần (tên vùng sau có tệp âm thanh rất lớn)
    const big = `audio/en-a/${name(`en|${batch[1]!.titleTarget}`)}`;
    const heavy = audio({ clip: (path) => ({ size: path === big ? 10 ** 9 : CLIP, sha256: 'x' }) });
    expect(planPacks(input({ cap: first, audio: heavy })).errors).toEqual([
      expect.stringMatching(new RegExp(`^${batch[1]!.id}: một mình đã vượt trần`)),
    ]);
  });
});

describe('planVoicePacks', () => {
  const published: PublishedPack[] = [
    { id: '2027-01-en-1', seq: 1, subject: 'en', regions: [batch[0]!.id], levelIds: [], size: 1, requires: [] },
    { id: '2027-01-en-2', seq: 2, subject: 'en', regions: [batch[1]!.id], levelIds: [], size: 1, requires: [] },
    { id: '2027-01-ja-1', seq: 3, subject: 'ja', regions: ['ja-r3'], levelIds: [], size: 1, requires: [] },
    { id: '2027-02-voice-x-1', seq: 4, subject: 'en', regions: [], levelIds: [], size: 1, requires: [] },
  ];
  const voiceInput = (over = {}) => ({
    voice: 'en-b',
    id: '2027-03-voice-en-b',
    subject: 'en' as const,
    published,
    island,
    deck: decks.en,
    sentences: sentenceDecks.en!,
    audio: audio(),
    createdAt: '2027-03-01T00:00:00.000Z',
    ...over,
  });

  it('chỉ âm thanh của giọng đó cho các gói đã phát của môn; requires là gói gốc', () => {
    const plan = planVoicePacks(voiceInput());
    expect(plan.errors).toEqual([]);
    expect(plan.packs).toHaveLength(1);
    const { index, content } = plan.packs[0]!;
    expect(index).toMatchObject({ id: '2027-03-voice-en-b-1', seq: 5, games: [], minContent: '0' });
    expect(index.requires).toEqual(['2027-01-en-1', '2027-01-en-2']);
    expect(plan.packs[0]!.published.requires).toEqual(index.requires);
    expect(content).toMatchObject({ regions: [], items: [], levelIds: [] });
    expect(content.voices).toEqual([VOICES[2]]);
    expect(Object.keys(content.clips)).toEqual(['en-b']);
    expect(Object.keys(content.clips['en-b']!).every((k) => k.startsWith('en|'))).toBe(true);
  });

  it('gói đã thu hồi không có gói giọng', () => {
    const plan = planVoicePacks(voiceInput({ revoked: ['2027-01-en-2'] }));
    expect(plan.packs[0]!.index.requires).toEqual(['2027-01-en-1']);
  });

  it('tách theo trần: mỗi gói cần đúng gói gốc của nó và gói giọng trước', () => {
    const whole = planVoicePacks(voiceInput()).packs[0]!.index.size;
    const plan = planVoicePacks(voiceInput({ cap: whole - 1 }));
    expect(plan.packs.map((p) => p.index.requires)).toEqual([
      ['2027-01-en-1'],
      ['2027-01-en-2', '2027-03-voice-en-b-1'],
    ]);
  });

  it('giọng lạ, mã đã có, chưa có gói, vùng đã mất thì lỗi', () => {
    expect(planVoicePacks(voiceInput({ voice: 'en-z' })).errors).toEqual([
      'en-z: không có giọng này trong manifest âm thanh',
    ]);
    expect(planVoicePacks(voiceInput({ id: '2027-01-en' })).errors).toEqual([
      '2027-01-en: mã đợt đã có trong packs.json',
    ]);
    expect(planVoicePacks(voiceInput({ subject: 'it' })).errors).toEqual(['it: chưa có gói nào đã phát để thêm giọng']);
    expect(planVoicePacks(voiceInput({ island: island.filter((r) => r.id !== batch[1]!.id) })).errors).toEqual([
      `2027-01-en-2: không còn vùng ${batch[1]!.id} trong dữ liệu`,
    ]);
  });
});
