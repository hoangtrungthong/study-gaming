/**
 * Xuất gói nội dung tải về (engagement design §8.3, §8.5): lên kế hoạch các gói cho một lô vùng đã phát hành, hoặc gói chỉ
 * có âm thanh của một giọng bật thêm (`pack-voice`). Hàm thuần: không đụng file; lệnh ở `packCli.ts` đọc / ghi.
 */
import { createHash } from 'node:crypto';
import {
  PACK_CONTENT_FILE,
  PACK_FORMAT,
  PACK_MAX_BYTES,
  PACKS_DIR,
  cardSegments,
  chunkSegment,
  regionTitleSegments,
  sentenceSegments,
  speechKey,
  termLetters,
  validateBakeryLevels,
  validateDeck,
  validateDialogueLevels,
  validateKanjiLevels,
  validateRegionShape,
  validateRegions,
  validateSentence,
  type AssemblyFile,
  type BugFile,
  type Deck,
  type GameKind,
  type LearnItem,
  type MazeLevel,
  type PackContent,
  type PackFile,
  type PackIndex,
  type PackVoice,
  type PublishedPack,
  type Region,
  type Sentence,
  type SentenceDeck,
  type SpeechLang,
  type SpeechSegment,
  type Subject,
} from '@study/content';
import { formatJson } from './json';

/** Manifest âm thanh do `tools/tts` ghi (`apps/game/public/audio/manifest.json`). */
export interface TtsManifest {
  voices: PackVoice[];
  /** Giọng → `lang|chữ` → `audio/<giọng>/<tệp>`. */
  clips: Record<string, Record<string, string>>;
}

/** Cỡ và băm của một tệp âm thanh (đường như trong manifest); không có tệp thì `undefined`. */
export type ClipInfo = (path: string) => { size: number; sha256: string } | undefined;

export interface AudioInput {
  manifest: TtsManifest;
  /** Mã các giọng `enabled` trong `tools/tts/voices.json` (CP-Q4: gói mang âm thanh mọi giọng đang có). */
  enabled: readonly string[];
  clip: ClipInfo;
}

/** Một tệp âm thanh chép vào gói: từ đường trong manifest sang đường trong gói. */
export interface AudioCopy {
  from: string;
  to: string;
}

export interface PlannedPack {
  index: PackIndex;
  content: PackContent;
  /** Byte đúng của `content.json` sẽ ghi. */
  contentText: string;
  audio: AudioCopy[];
  published: PublishedPack;
}

export interface PackPlan {
  errors: string[];
  packs: PlannedPack[];
}

const sha256 = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
const bytes = (text: string) => Buffer.byteLength(text, 'utf8');
/** Tên tệp âm thanh được phép trong gói (như `PACK_AUDIO_PATTERN`): băm 16 ký tự của `tools/tts` + `.m4a`. */
const AUDIO_NAME = /^[0-9a-f]{16}\.m4a$/;

/** Một phần nội dung cần đưa vào gói: vùng (có thể không có), từ, câu, đoạn đọc. */
interface Unit {
  region?: Region;
  /** Gói gốc của phần (gói giọng). */
  source?: string;
  items: LearnItem[];
  sentences: Sentence[];
  segments: SpeechSegment[];
}

interface Ctx {
  base: string;
  subject: Subject;
  audio: AudioInput;
  voiceIds: readonly string[];
  createdAt: string;
  firstSeq: number;
  minContent: string;
  cap: number;
}

/** Đường tệp âm thanh của mọi giọng (trong `voiceIds`) cho một đoạn; thiếu thì ghi vào `missing`. */
function clipsOf(ctx: Ctx, segment: SpeechSegment, missing: Set<string>): { voice: string; path: string }[] {
  const key = speechKey(segment);
  const out: { voice: string; path: string }[] = [];
  for (const voice of ctx.voiceIds) {
    const info = ctx.audio.manifest.voices.find((v) => v.id === voice);
    if ((info?.lang ?? voiceLang(voice)) !== segment.lang) continue;
    if (!info) {
      missing.add(`${voice}: thiếu giọng trong manifest âm thanh`);
      continue;
    }
    const path = ctx.audio.manifest.clips[voice]?.[key];
    if (!path || !ctx.audio.clip(path)) missing.add(`${voice}: thiếu âm thanh "${key}"`);
    else if (!AUDIO_NAME.test(path.split('/').at(-1)!)) missing.add(`${voice}: tệp âm thanh không phải .m4a (${path})`);
    else out.push({ voice, path });
  }
  return out;
}

/** Ngôn ngữ đoán từ tiền tố mã giọng (`en-kokoro-emma`) khi manifest chưa có giọng đó. */
const voiceLang = (voice: string): SpeechLang | undefined =>
  (['vi', 'en', 'ja'] as const).find((lang) => voice.startsWith(`${lang}-`));

/** Dựng gói thứ `n` của đợt từ các phần (âm thanh đã kiểm đủ trước khi gọi). */
function build(ctx: Ctx, n: number, units: Unit[], requires: string[]): PlannedPack {
  const missing = new Set<string>();
  const id = `${ctx.base}-${n}`;
  const prefix = `${PACKS_DIR}/${id}/`;
  const regions = units.flatMap((u) => (u.region ? [u.region] : []));
  const items = units.flatMap((u) => u.items);
  const sentences = units.flatMap((u) => u.sentences);
  const clips: Record<string, Record<string, string>> = {};
  const files: Record<string, PackFile> = {};
  const audio: AudioCopy[] = [];
  for (const segment of units.flatMap((u) => u.segments)) {
    for (const { voice, path } of clipsOf(ctx, segment, missing)) {
      const to = `audio/${voice}/${path.split('/').at(-1)}`;
      (clips[voice] ??= {})[speechKey(segment)] = prefix + to;
      if (files[to]) continue;
      const info = ctx.audio.clip(path)!;
      files[to] = { sha256: info.sha256, size: info.size, voice };
      audio.push({ from: path, to });
    }
  }
  const voices = ctx.audio.manifest.voices
    .filter((v) => clips[v.id])
    .map((v) => ({
      id: v.id,
      lang: v.lang,
      engine: v.engine,
      label: v.label,
      ...(v.credit ? { credit: v.credit } : {}),
      ...(v.accent ? { accent: v.accent } : {}),
    }));
  const levelIds = regions.flatMap((r) => r.levels.map((l) => l.id));
  const content: PackContent = {
    regions,
    items,
    ...(sentences.length ? { sentences } : {}),
    levelIds,
    voices,
    clips,
  };
  const contentText = formatJson(content);
  files[PACK_CONTENT_FILE] = { sha256: sha256(contentText), size: bytes(contentText) };
  const size = Object.values(files).reduce((sum, f) => sum + f.size, 0);
  const games = [...new Set(regions.flatMap((r) => r.levels.map((l) => l.game)))] as GameKind[];
  const index: PackIndex = {
    format: PACK_FORMAT,
    id,
    seq: ctx.firstSeq + n - 1,
    keyId: '',
    createdAt: ctx.createdAt,
    subject: ctx.subject,
    requires,
    minContent: ctx.minContent,
    games,
    size,
    files: Object.fromEntries(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))),
  };
  const published: PublishedPack = {
    id,
    seq: index.seq,
    subject: ctx.subject,
    regions: regions.map((r) => r.id),
    levelIds,
    size,
    requires,
  };
  return { index, content, contentText, audio, published };
}

/**
 * Luật tách (CP-Q5): thêm lần lượt từng phần vào gói đang dựng; phần kế tiếp làm gói vượt `cap` thì mở gói mới `<id>-<n+1>`.
 * Đúng bằng `cap` vẫn nhận. Một phần riêng lẻ đã vượt `cap` thì lỗi (không tách theo giọng). Gói sau ghi mọi gói trước của
 * cùng lô (và `requires` sẵn có) vào `requires`.
 */
function split(ctx: Ctx, units: Unit[], label: (u: Unit) => string): PackPlan & { members: Unit[][] } {
  const errors: string[] = [];
  const missing = new Set<string>();
  // Kiểm âm thanh của mọi đoạn trước: báo đủ đoạn thiếu một lần
  for (const segment of units.flatMap((u) => u.segments)) clipsOf(ctx, segment, missing);
  if (missing.size) return { errors: [...missing].sort(), packs: [], members: [] };
  const packs: PlannedPack[] = [];
  const members: Unit[][] = [];
  let current: Unit[] = [];
  const requires = () => packs.map((p) => p.index.id);
  const close = () => {
    packs.push(build(ctx, packs.length + 1, current, requires()));
    members.push(current);
    current = [];
  };
  for (const unit of units) {
    if (build(ctx, packs.length + 1, [...current, unit], requires()).index.size <= ctx.cap) {
      current = [...current, unit];
      continue;
    }
    if (current.length > 0) close();
    const alone = build(ctx, packs.length + 1, [unit], requires());
    if (alone.index.size > ctx.cap)
      errors.push(`${label(unit)}: một mình đã vượt trần ${ctx.cap} byte (${alone.index.size}); không tách theo giọng`);
    else current = [unit];
  }
  if (current.length) close();
  return errors.length ? { errors, packs: [], members: [] } : { errors, packs, members };
}

export interface PackInput {
  subject: Subject;
  /** Số vùng (`<môn>-r<số>`) của lô. */
  numbers: readonly number[];
  /** Mã gốc của đợt (`2027-01-en`); gói ra `<id>-1`, `<id>-2`… */
  id: string;
  /** Vùng của cả đảo (mọi tầng, theo thứ tự `TIERS`). */
  island: Region[];
  released: readonly string[];
  deck: Deck;
  sentences?: SentenceDeck;
  mazes: MazeLevel[];
  kanaChars: Set<string>;
  assembly?: AssemblyFile;
  bugs?: BugFile;
  /** `data/packs.json` hiện có. */
  published: readonly PublishedPack[];
  audio: AudioInput;
  createdAt: string;
  /** Trần cỡ một gói (mặc định `PACK_MAX_BYTES`; test đặt nhỏ). */
  cap?: number;
}

/** Mã (vùng hoặc màn) của một dòng lỗi dạng `<môn>/<mã>: …`; không đúng dạng thì chuỗi rỗng. */
const idOfError = (error: string) => /^[a-z]+\/([^:\s]+):/.exec(error)?.[1] ?? '';

const usedIds = (list: readonly Region[], pick: (l: Region['levels'][number]) => string[] | undefined) =>
  new Set(list.flatMap((r) => r.levels.flatMap((l) => pick(l) ?? [])));
const wordIds = (l: Region['levels'][number]) => [...(l.items ?? []), ...(l.newWords ?? [])];

/** Seq đầu tiên cho gói mới: lớn hơn mọi seq đã ghi. */
const nextSeq = (published: readonly PublishedPack[]) => Math.max(0, ...published.map((p) => p.seq)) + 1;

/**
 * `pack <môn> <vùng…> --id <mã>` (design §8.5): chỉ nhận vùng đã `reviewed` có đủ mã màn trong `released-level-ids.json`;
 * kiểm nội dung như `release`; từ mới là từ của lô chưa dùng ở vùng nào đã phát hành trước lô; âm thanh mọi giọng bật.
 */
export function planPacks(input: PackInput): PackPlan {
  const { subject } = input;
  const errors: string[] = [];
  const byId = new Map(input.island.map((r) => [r.id, r]));
  const position = new Map(input.released.map((id, i) => [id, i]));
  if (input.published.some((p) => p.id === input.id || p.id.startsWith(`${input.id}-`)))
    errors.push(`${input.id}: mã đợt đã có trong packs.json`);
  const batch: Region[] = [];
  for (const n of input.numbers) {
    const id = `${subject}-r${n}`;
    const region = byId.get(id);
    if (!region) errors.push(`${id}: không có vùng này`);
    else if ((region.status ?? 'reviewed') !== 'reviewed') errors.push(`${id}: còn draft, chạy release sau khi duyệt`);
    else if (region.levels.some((l) => !position.has(l.id)))
      errors.push(`${id}: có màn chưa có mã trong released-level-ids.json`);
    else batch.push(region);
  }
  batch.sort((a, b) => a.order - b.order);
  const batchIds = new Set(batch.map((r) => r.id));
  const levelIds = batch.flatMap((r) => r.levels.map((l) => l.id)).sort((a, b) => position.get(a)! - position.get(b)!);
  const start = levelIds.length ? position.get(levelIds[0]!)! : 0;

  const content = {
    decks: { [subject]: input.deck } as Record<Subject, Deck>,
    sentenceDecks: input.sentences ? { [subject]: input.sentences } : {},
    mazes: input.mazes,
    kanaChars: input.kanaChars,
    ...(input.assembly ? { assembly: input.assembly } : {}),
    ...(input.bugs ? { bugs: input.bugs } : {}),
  };
  const regionErrors = [
    ...validateRegions(subject, input.island, content),
    ...validateRegionShape(subject, input.island),
    ...validateDialogueLevels(subject, input.island),
    ...validateKanjiLevels(subject, input.island),
    ...validateBakeryLevels(subject, input.island),
  ];
  const batchLevels = new Set(levelIds);
  errors.push(
    ...regionErrors.filter((e) => {
      const id = idOfError(e);
      return batchIds.has(id) || batchIds.has(id.replace(/-l\d+$/, '')) || batchLevels.has(id);
    }),
  );

  // Vùng đã phát hành trước lô (đóng gói trong app hoặc ở gói trước): từ của chúng không phải từ mới
  const before = input.island.filter(
    (r) =>
      !batchIds.has(r.id) && r.levels.length > 0 && r.levels.every((l) => (position.get(l.id) ?? Infinity) < start),
  );
  const old = usedIds(before, wordIds);
  const cards = input.deck.items.filter((i) => usedIds(batch, wordIds).has(i.id));
  errors.push(...validateDeck({ ...input.deck, items: cards }).filter((e) => e.startsWith(`${subject}/`)));
  const batchSentences = usedIds(batch, (l) => l.sentences);
  for (const s of input.sentences?.sentences ?? []) {
    if (batchSentences.has(s.id)) errors.push(...validateSentence(subject, s));
  }
  if (errors.length) return { errors, packs: [] };

  const oldLetters = new Set(termLetters({ ...input.deck, items: input.deck.items.filter((i) => old.has(i.id)) }));
  const takenItems = new Set(old);
  const takenSentences = new Set<string>();
  const units: Unit[] = batch.map((region) => {
    const items = input.deck.items.filter((i) => usedIds([region], wordIds).has(i.id) && !takenItems.has(i.id));
    items.forEach((i) => takenItems.add(i.id));
    const sentenceIds = usedIds([region], (l) => l.sentences);
    const sentences = (input.sentences?.sentences ?? []).filter(
      (s) => sentenceIds.has(s.id) && !takenSentences.has(s.id),
    );
    sentences.forEach((s) => takenSentences.add(s.id));
    const letters = termLetters({ ...input.deck, items }).filter((c) => !oldLetters.has(c));
    letters.forEach((c) => oldLetters.add(c));
    const segments = [
      ...regionTitleSegments(input.deck, region),
      ...items.flatMap((i) => cardSegments(input.deck, i)),
      ...letters.map((text) => ({ lang: input.deck.termLang, text })),
      ...sentences.flatMap((s) => sentenceSpeech(input.deck, s)),
    ];
    return { region: { ...region, status: 'reviewed' as const }, items, sentences, segments };
  });
  dedupeSegments(units);
  const ctx: Ctx = {
    base: input.id,
    subject,
    audio: input.audio,
    voiceIds: input.audio.enabled,
    createdAt: input.createdAt,
    firstSeq: nextSeq(input.published),
    minContent: String(start),
    cap: input.cap ?? PACK_MAX_BYTES,
  };
  const { errors: splitErrors, packs } = split(ctx, units, (u) => u.region!.id);
  return { errors: splitErrors, packs };
}

/** Mọi đoạn đọc của một câu (như `collectSpeech`): câu, dòng dịch, từng khối, khối nhiễu. */
function sentenceSpeech(deck: Deck, s: Sentence): SpeechSegment[] {
  return [
    ...sentenceSegments(deck, s),
    ...s.chunks.map((_, i) => chunkSegment(deck, s, i)),
    ...(s.distractors ?? []).map((text) => ({ lang: deck.termLang, text })),
  ];
}

/** Đoạn đọc chỉ nằm ở phần đầu tiên có nó (từ / câu dùng chung chỉ ở gói đầu tiên). */
function dedupeSegments(units: Unit[]): void {
  const seen = new Set<string>();
  for (const unit of units) {
    unit.segments = unit.segments.filter((s) => {
      const key = speechKey(s);
      if (s.text.trim() === '' || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
}

export interface VoicePackInput {
  /** Giọng bật thêm sau khi gói đã phát. */
  voice: string;
  id: string;
  subject: Subject;
  /** Gói đã phát của môn (gói có vùng), theo thứ tự `packs.json`. */
  published: readonly PublishedPack[];
  /** Gói đã thu hồi (`packs.json` `revoked`): không làm gói giọng cho chúng. */
  revoked?: readonly string[];
  island: Region[];
  deck: Deck;
  sentences?: SentenceDeck;
  audio: AudioInput;
  createdAt: string;
  cap?: number;
}

/**
 * `pack-voice <giọng> --id <mã>` (design §8.5): gói chỉ có âm thanh của một giọng cho mọi gói đã phát của môn giọng đó (cùng
 * luật tách), `requires` là các gói gốc. Đoạn đọc tính lại từ vùng của gói trong dữ liệu repo.
 */
export function planVoicePacks(input: VoicePackInput): PackPlan {
  const errors: string[] = [];
  const info = input.audio.manifest.voices.find((v) => v.id === input.voice);
  if (!info) errors.push(`${input.voice}: không có giọng này trong manifest âm thanh`);
  if (input.published.some((p) => p.id === input.id || p.id.startsWith(`${input.id}-`)))
    errors.push(`${input.id}: mã đợt đã có trong packs.json`);
  const revoked = new Set(input.revoked ?? []);
  const sources = input.published.filter(
    (p) => p.subject === input.subject && p.regions.length > 0 && !revoked.has(p.id),
  );
  if (sources.length === 0) errors.push(`${input.subject}: chưa có gói nào đã phát để thêm giọng`);
  const byId = new Map(input.island.map((r) => [r.id, r]));
  for (const p of sources) {
    for (const id of p.regions) if (!byId.has(id)) errors.push(`${p.id}: không còn vùng ${id} trong dữ liệu`);
  }
  if (errors.length) return { errors, packs: [] };
  const regionsOf = (p: PublishedPack) => p.regions.map((id) => byId.get(id)!);
  const units: Unit[] = sources.map((p) => {
    const regions = regionsOf(p);
    const items = input.deck.items.filter((i) => usedIds(regions, wordIds).has(i.id));
    const sentenceIds = usedIds(regions, (l) => l.sentences);
    const sentences = (input.sentences?.sentences ?? []).filter((s) => sentenceIds.has(s.id));
    const segments = [
      ...regions.flatMap((r) => regionTitleSegments(input.deck, r)),
      ...items.flatMap((i) => cardSegments(input.deck, i)),
      ...sentences.flatMap((s) => sentenceSpeech(input.deck, s)),
    ].filter((s) => s.lang === info!.lang);
    return { items: [], sentences: [], segments, source: p.id };
  });
  dedupeSegments(units);
  const ctx: Ctx = {
    base: input.id,
    subject: input.subject,
    audio: input.audio,
    voiceIds: [input.voice],
    createdAt: input.createdAt,
    firstSeq: nextSeq(input.published),
    minContent: '0',
    cap: input.cap ?? PACK_MAX_BYTES,
  };
  const plan = split(ctx, units, (u) => u.source!);
  // Gói giọng cần đúng các gói gốc nó mang âm thanh cho, rồi các gói giọng trước của cùng đợt
  plan.packs.forEach((pack, i) => {
    pack.index.requires = [...plan.members[i]!.map((u) => u.source!), ...pack.index.requires];
    pack.published.requires = pack.index.requires;
  });
  return { errors: plan.errors, packs: plan.packs };
}
