import {
  gameAllowed,
  isCornerGame,
  kanaToRomaji,
  LEVEL_CONTENT,
  PARTS_OF_SPEECH,
  TIERS,
  validateRegionShape,
  type Deck,
  type GameKind,
  type LearnItem,
  type Level,
  type MazeLevel,
  type PartOfSpeech,
  type Region,
  type Subject,
} from '@study/content';
import { parseCsvRecords } from './csv';
import { wallerForms } from './parse/waller';
import { KANJI } from './text';
import type { CefrjEntry, GdptTerm, WallerWord } from './types';

/** Số từ mới mỗi vùng (CS-Q10), số màn dạy, số từ mới tối đa mỗi màn (CK-11). */
export const TIER_SHAPE = { wordsPerRegion: 20, teachLevels: 4, newWordsPerLevel: 5 } as const;

/** Trò dạy từ mới được (`design.md` "Trò dùng được ở mỗi đảo"). */
export const VOCAB_GAMES: GameKind[] = ['match', 'listen', 'memory', 'star', 'rain'];

/** Số từ của màn theo trò (như vùng MVP): từ mới + từ ôn cho đủ. */
export const LEVEL_SIZE: Partial<Record<GameKind, number>> = {
  match: 6,
  listen: 8,
  memory: 8,
  star: 10,
  rain: 10,
  truefalse: 8,
};

/**
 * Trò mới (P2-B) xoay vào vùng `draft` (P2-Q23, phase-2 design §4.4), theo môn, theo thứ tự xoay. Chỉ ghi trò đã có trên
 * `main` và `build-tiers` tự điền được nội dung màn: trò dùng `items` của màn dạy (không có dòng trong `LEVEL_CONTENT`).
 * Trò cần nội dung riêng (`blank` cần câu, `dialog`, `story`, `bakery`, `kanji`, `assemble`…) để ngoài tới khi công cụ soạn
 * được nội dung đó; ghi vào đây cũng bị `newGamesFor` bỏ qua.
 */
export const NEW_GAMES: Record<Subject, GameKind[]> = {
  en: ['truefalse'],
  ja: ['truefalse'],
  it: ['truefalse'],
};

/** Trò `build-tiers` đặt sẵn (5 trò từ vựng + chỗ ôn); trò khác trong vùng là trò mới (P2-Q23). */
const BASE_GAMES: readonly GameKind[] = [...VOCAB_GAMES, 'write', 'sentence', 'kana', 'maze'];

/**
 * Trò mới dùng được cho môn: có trong bảng, hợp môn (`gameAllowed`), không phải trò sẵn có hay trò của góc riêng (chữ cái,
 * Luyện gõ), chỉ cần `items`.
 */
export function newGamesFor(subject: Subject, table: Record<Subject, GameKind[]> = NEW_GAMES): GameKind[] {
  return table[subject].filter(
    (g) => gameAllowed(g, subject) && !BASE_GAMES.includes(g) && !isCornerGame(g) && !Object.hasOwn(LEVEL_CONTENT, g),
  );
}

/**
 * Chọn trò mới và màn dạy bị thay cho vùng số `order` (P2-Q23): trò thứ `order % n` của danh sách (vùng liền nhau nhận trò
 * khác nhau), màn dạy xoay theo `order`; không đặt vào màn đầu khi trùng trò màn cuối vùng trước (CS-Q5). Vùng đã có trò
 * ngoài `BASE_GAMES` (kể cả trò soạn tay, trò đã bỏ khỏi bảng) thì không thêm: tối đa 1 trò mới mỗi vùng, chạy lại không đổi.
 */
export function pickNewGame(
  games: readonly GameKind[],
  teachSlots: readonly number[],
  order: number,
  newGames: readonly GameKind[],
  previous?: GameKind,
): { slot: number; game: GameKind } | undefined {
  if (newGames.length === 0 || games.some((g) => !BASE_GAMES.includes(g))) return undefined;
  const game = newGames[order % newGames.length]!;
  const start = order % Math.max(teachSlots.length, 1);
  const slots = [...teachSlots.slice(start), ...teachSlots.slice(0, start)];
  const slot = slots.find((s) => !(s === 0 && game === previous));
  return slot === undefined ? undefined : { slot, game };
}
const WRITE_SIZE = 8;
const KANA_PER_LEVEL = 5;

/** Nhóm chủ đề đặc biệt: từ chức năng (CS-Q11), rải vài từ mỗi vùng thay vì gom một vùng. */
export const FUNCTION_TOPIC = 'function';
/**
 * Nhóm `skip` ở `data/topics/<môn>-<tầng>.csv`: không dạy riêng từ này ở tầng (trùng thẻ đã có như たべる / 食べます, dạng
 * khác của một từ như ゆく / いく, hoặc chờ chủ sản phẩm xem có hợp trẻ em không). Xoá dòng thì từ lại vào tầng.
 */
export const SKIP_TOPIC = 'skip';
const FUNCTION_PER_REGION = 4;
/** Từ loại tiếng Anh coi là từ chức năng khi CEFR-J không ghi nhóm chủ đề. */
const FUNCTION_POS = new Set(['determiner', 'pronoun', 'preposition', 'conjunction']);

/**
 * Thứ tự nhóm chủ đề CEFR-J (D-5): nhóm gần trẻ trước. Nhóm không có ở đây xếp sau theo tên; từ chưa có nhóm xếp cuối
 * và được in ra để AI gắn nhóm (CS-Q11, CS-Q12).
 */
export const TOPIC_ORDER = [
  'Colours',
  'Family life',
  'Personal identification',
  'Personal information',
  'Food and drink',
  'Objects and rooms',
  'House and home, environment',
  'Daily life',
  'Clothes',
  'Health and body care',
  'Weather',
  'Education',
  'Hobbies and pastimes',
  'Leisure activities',
  'Free time, entertainment',
  'Hobbies and lifestyles',
  'Things in the town, shops and shopping',
  'Shopping',
  'Places',
  'Ways of travelling',
  'Travel',
  'Travel and services vocab',
  'Services',
  'Holidays',
  'Work and jobs',
  'Relations with other people',
  'Adjectives: personality, description, feelings',
  'Nationalities and countries',
  'Language',
  'Arts',
  'Film',
  'Media',
  'Books and literature',
  'News, lifestyles and current affairs',
];

/** Một từ của tầng, đã chọn cách viết và id. */
export interface TierWord {
  id: string;
  term: string;
  /** Tiếng Nhật viết kanji: cách đọc lấy từ cột かな của Waller (CS-Q16). */
  reading?: string;
  pos?: PartOfSpeech;
  /** Khoá tra nhóm chủ đề AI gắn (`data/topics/<môn>-<tầng>.csv`). */
  key: string;
  topic?: string;
  /** Nhỏ hơn = dễ hơn (tần suất NGSL, lớp GDPT…). */
  rank: number;
  /** Đã có trong bộ từ: giữ id và nội dung. */
  existing: boolean;
}

export interface TierSources {
  cefrj?: CefrjEntry[];
  /** Lemma NGSL viết thường → hạng tần suất. */
  ngslRank?: Map<string, number>;
  /** Từ vựng Waller của đúng cấp tầng (N5). */
  waller?: WallerWord[];
  /** Kanji Waller của cấp tầng (79 kanji N5, CS-Q13). */
  wallerKanji?: string[];
  gdpt?: GdptTerm[];
  /** Nhóm chủ đề AI gắn, theo khoá (`TierWord.key`). */
  topics?: Map<string, string>;
}

/** Lớp GDPT của từng tầng IT (CS-Q14). */
export const IT_TIER_GRADES: Record<string, [number, number]> = { kids: [3, 5], school: [6, 9] };

/**
 * Từ MVP hợp trẻ em đưa vào tầng IT trẻ em ngoài chương trình GDPT (CS-Q14). Từ đám mây (`region`, `instance`,
 * `bucket`, `cloud`) và `function`, `database` để dành cho tầng sau (CK-10).
 */
export const IT_KIDS_EXTRA: Record<string, string> = {
  'it-mouse': 'A',
  'it-screen': 'A',
  'it-internet': 'B',
  'it-wifi': 'B',
  'it-file': 'C',
  'it-folder': 'C',
  'it-password': 'D',
  'it-code': 'F',
  'it-variable': 'F',
};

/** Slug tiếng Anh cho id: chữ thường, ký tự khác chữ / số thành `-`. */
export function slug(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Đọc `data/topics/<môn>-<tầng>.csv` (`key,topic`): nhóm chủ đề AI gắn cho từ nguồn không ghi nhóm. */
export function parseTopics(csv: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const row of parseCsvRecords(csv)) if (row['key'] && row['topic']) map.set(row['key'], row['topic']);
  return map;
}

const lower = (s: string) => s.trim().toLowerCase();

const isPartOfSpeech = (pos: string): pos is PartOfSpeech => (PARTS_OF_SPEECH as readonly string[]).includes(pos);

/** Chọn id không trùng: id gốc, thêm `-2`, `-3`… khi đã có. */
function uniqueId(base: string, taken: Set<string>): string {
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  taken.add(id);
  return id;
}

/** Từ tiếng Anh của tầng (CEFR-J, mỗi chữ một mục; từ loại theo mục đầu hoặc theo từ đã có, CS-18). */
function englishWords(tier: string, deck: Deck, sources: TierSources): TierWord[] {
  const byTerm = new Map(deck.items.map((i) => [lower(i.term), i]));
  const taken = new Set(deck.items.map((i) => i.id));
  const groups = new Map<string, CefrjEntry[]>();
  for (const e of sources.cefrj ?? []) {
    if (e.cefr !== tier) continue;
    const key = lower(e.forms[0] ?? e.headword);
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  return [...groups].map(([key, entries]) => {
    const item =
      byTerm.get(key) ??
      entries
        .flatMap((e) => e.forms)
        .map((f) => byTerm.get(lower(f)))
        .find(Boolean);
    // Từ loại CEFR-J ngoài `PARTS_OF_SPEECH` (be-verb, modal auxiliary, infinitive-to…) không ghi được vào thẻ: chọn mục
    // có từ loại hợp lệ nếu có (to → preposition), không thì thẻ không có `pos`.
    const entry = entries.find((e) => e.pos === item?.pos) ?? entries.find((e) => isPartOfSpeech(e.pos)) ?? entries[0]!;
    const term = item?.term ?? entry.forms[0]!;
    const topic =
      entries.flatMap((e) => e.topics)[0] ??
      sources.topics?.get(key) ??
      (FUNCTION_POS.has(entry.pos) ? FUNCTION_TOPIC : undefined);
    const word: TierWord = {
      id: item?.id ?? uniqueId(`en-${slug(term)}`, taken),
      term,
      key,
      rank: sources.ngslRank?.get(key) ?? 10_000 + term.length,
      existing: Boolean(item),
    };
    if (isPartOfSpeech(entry.pos)) word.pos = entry.pos;
    if (topic) word.topic = topic;
    return word;
  });
}

/** Từ tiếng Nhật của tầng (Waller): viết kanji chỉ khi mọi chữ kanji thuộc kanji của cấp (CS-Q13), không thì かな. */
function japaneseWords(deck: Deck, sources: TierSources): TierWord[] {
  const allowed = new Set(sources.wallerKanji ?? []);
  const taken = new Set(deck.items.map((i) => i.id));
  const byReading = new Map(deck.items.map((i) => [i.reading ?? i.term, i]));
  const seen = new Set<string>();
  const words: TierWord[] = [];
  (sources.waller ?? []).forEach((w, index) => {
    const kana = wallerForms(w.kana)[0];
    if (!kana || seen.has(kana)) return;
    seen.add(kana);
    const kanji = wallerForms(w.kanji)[0] ?? '';
    const useKanji = kanji !== '' && [...kanji].filter((c) => KANJI.test(c)).every((c) => allowed.has(c));
    const item = byReading.get(kana) ?? (useKanji ? byReading.get(kanji) : undefined);
    const term = item?.term ?? (useKanji ? kanji : kana);
    const word: TierWord = {
      id: item?.id ?? uniqueId(`ja-${slug(kanaToRomaji(kana))}`, taken),
      term,
      key: kana,
      rank: index,
      existing: Boolean(item),
    };
    const reading = item ? item.reading : useKanji ? kana : undefined;
    if (reading) word.reading = reading;
    const topic = sources.topics?.get(kana);
    if (topic) word.topic = topic;
    words.push(word);
  });
  return words;
}

/** Thuật ngữ IT của tầng: chương trình GDPT theo lớp (CS-Q14) + từ MVP hợp tầng; nhóm chủ đề = mạch nội dung. */
function itWords(tier: string, deck: Deck, sources: TierSources): TierWord[] {
  const [from, to] = IT_TIER_GRADES[tier] ?? [0, -1];
  const byTerm = new Map(deck.items.map((i) => [lower(i.term), i]));
  const taken = new Set(deck.items.map((i) => i.id));
  const seen = new Set<string>();
  const words: TierWord[] = [];
  (sources.gdpt ?? []).forEach((t, index) => {
    const key = lower(t.english);
    if (t.grade < from || t.grade > to || !key || seen.has(key)) return;
    seen.add(key);
    const item = byTerm.get(key);
    const term = item?.term ?? t.english;
    words.push({
      id: item?.id ?? uniqueId(`it-${slug(term)}`, taken),
      term,
      key,
      topic: t.strand,
      rank: t.grade * 1000 + index,
      existing: Boolean(item),
    });
  });
  if (tier === 'kids') {
    for (const [id, letter] of Object.entries(IT_KIDS_EXTRA)) {
      const item = deck.items.find((i) => i.id === id);
      if (!item || seen.has(lower(item.term))) continue;
      seen.add(lower(item.term));
      const topic = sources.gdpt?.find((t) => t.strand.startsWith(`${letter}.`))?.strand ?? letter;
      words.push({ id, term: item.term, key: lower(item.term), topic, rank: 9_000, existing: true });
    }
  }
  return words;
}

/** Mọi từ của một tầng, chưa lọc từ đã dạy; bỏ từ gắn nhóm `skip`. */
export function tierWords(subject: Subject, tier: string, deck: Deck, sources: TierSources): TierWord[] {
  const words =
    subject === 'en'
      ? englishWords(tier, deck, sources)
      : subject === 'ja'
        ? japaneseWords(deck, sources)
        : itWords(tier, deck, sources);
  return words.filter((w) => sources.topics?.get(w.key) !== SKIP_TOPIC);
}

const topicIndex = (topic: string | undefined) => {
  if (topic === undefined) return Number.MAX_SAFE_INTEGER;
  const i = TOPIC_ORDER.indexOf(topic);
  return i >= 0 ? i : TOPIC_ORDER.length;
};

/**
 * Chia từ thành các vùng ≈ 20 từ (CS-Q10): gom theo nhóm chủ đề (D-5), từ chức năng rải vài từ mỗi vùng (CS-Q11), trong
 * vùng xếp từ dễ trước. IT: nhóm là mạch nội dung của chương trình GDPT (A, B, …), trong mạch theo lớp.
 */
export function groupWords(words: TierWord[]): TierWord[][] {
  if (words.length === 0) return [];
  const byRank = (a: TierWord, b: TierWord) => a.rank - b.rank;
  const fn = words.filter((w) => w.topic === FUNCTION_TOPIC).sort(byRank);
  const content = words
    .filter((w) => w.topic !== FUNCTION_TOPIC)
    .sort(
      (a, b) =>
        topicIndex(a.topic) - topicIndex(b.topic) || (a.topic ?? '').localeCompare(b.topic ?? '') || byRank(a, b),
    );
  const count = Math.ceil(words.length / TIER_SHAPE.wordsPerRegion);
  const groups: TierWord[][] = [];
  let c = 0;
  let f = 0;
  for (let r = 0; r < count; r++) {
    const size = Math.floor(words.length / count) + (r < words.length % count ? 1 : 0);
    const left = count - r;
    const takeFn = Math.min(fn.length - f, Math.max(Math.ceil((fn.length - f) / left), FUNCTION_PER_REGION), size);
    const group = [...fn.slice(f, f + takeFn), ...content.slice(c, c + size - takeFn)];
    f += takeFn;
    c += size - takeFn;
    groups.push(group.sort(byRank));
  }
  return groups;
}

export interface GamePlanInput {
  subject: Subject;
  order: number;
  /** Trò màn cuối của vùng trước (CS-Q5). */
  previous?: GameKind;
  /** Còn chữ kana chưa vào màn (CS-Q9). */
  kanaLeft: boolean;
  /** Trò mới thay một màn dạy (P2-Q23, `newGamesFor`); không có thì chỉ 5 trò từ vựng. */
  newGames?: GameKind[];
}

/**
 * Trò của 6 màn (QĐ-2, `design.md` "Cách build-tiers chọn trò"): 4 màn dạy lấy 4 trò từ vựng xoay vòng điểm bắt đầu theo
 * số vùng, màn đầu khác màn cuối vùng trước; chỗ ôn: en Xếp Câu + Viết Lại Từ, ja Vẽ Kana (khi còn chữ) + Xếp Câu hoặc Viết
 * Lại Từ, it mê cung + Viết Lại Từ hoặc trò từ vựng còn lại. Viết Lại Từ chỉ ở màn 5–6 (CS-Q6), không màn trùm (CS-Q7).
 * Có `newGames` thì một màn dạy đổi sang trò mới (`pickNewGame`, P2-Q23).
 */
export function planGames(input: GamePlanInput): GameKind[] {
  const games = baseGames(input);
  const teachSlots = games.flatMap((g, i) => (VOCAB_GAMES.includes(g) ? [i] : [])).slice(0, TIER_SHAPE.teachLevels);
  const pick = pickNewGame(games, teachSlots, input.order, input.newGames ?? [], input.previous);
  if (pick) games[pick.slot] = pick.game;
  return games;
}

function baseGames({ subject, order, previous, kanaLeft }: GamePlanInput): GameKind[] {
  let start = order % VOCAB_GAMES.length;
  if (VOCAB_GAMES[start] === previous) start = (start + 1) % VOCAB_GAMES.length;
  const rotated = [...VOCAB_GAMES.slice(start), ...VOCAB_GAMES.slice(0, start)];
  const [t1, t2, t3, t4, spare] = rotated as [GameKind, GameKind, GameKind, GameKind, GameKind];
  const even = order % 2 === 0;
  if (subject === 'it') return [t1, t2, 'maze', t3, t4, even ? 'write' : spare];
  if (subject === 'ja' && kanaLeft) return [t1, 'kana', t2, t3, t4, even ? 'sentence' : 'write'];
  return [t1, t2, t3, t4, ...((even ? ['sentence', 'write'] : ['write', 'sentence']) as GameKind[])];
}

/**
 * Vùng đã có nhận trò mới (P2-Q23): chỉ vùng `draft` chưa có mã màn nào trong `released-level-ids.json`; một màn dạy (màn có
 * từ mới, trò từ vựng) đổi `game`, giữ mã màn, `items`, `newWords`. Vùng khác trả lại đúng object cũ (không đổi byte).
 */
export function withNewGame(
  region: Region,
  newGames: readonly GameKind[],
  previous: GameKind | undefined,
  released: ReadonlySet<string> = new Set(),
): Region {
  if (region.status !== 'draft' || region.levels.some((l) => released.has(l.id))) return region;
  const games = region.levels.map((l) => l.game);
  // Không thay màn cuối: màn đầu vùng sau so với nó (CS-Q5)
  const teachSlots = region.levels
    .slice(0, -1)
    .flatMap((l, i) => (l.newWords?.length && VOCAB_GAMES.includes(l.game) ? [i] : []))
    .slice(0, TIER_SHAPE.teachLevels);
  const pick = pickNewGame(games, teachSlots, region.order, newGames, previous);
  if (!pick) return region;
  return { ...region, levels: region.levels.map((l, i) => (i === pick.slot ? { ...l, game: pick.game } : l)) };
}

/** Chia đều các từ của vùng vào 4 màn dạy, mỗi màn ≤ 5 từ. */
function splitTeach(ids: string[]): string[][] {
  const n = TIER_SHAPE.teachLevels;
  return Array.from({ length: n }, (_, i) => {
    const from = Math.floor((ids.length * i) / n);
    return ids.slice(from, Math.floor((ids.length * (i + 1)) / n));
  });
}

/** Lấy đều `count` phần tử của danh sách (cho Viết Lại Từ ôn cả vùng). */
function spread<T>(list: T[], count: number): T[] {
  if (list.length <= count) return [...list];
  return Array.from({ length: count }, (_, i) => list[Math.floor((i * list.length) / count)]!);
}

export interface BuildInput {
  subject: Subject;
  tier: string;
  deck: Deck;
  /** Mọi vùng của đảo (mọi tầng theo `TIERS`), kể cả vùng của tầng đang dựng. */
  island: Region[];
  /** Vùng hiện có trong file của tầng (giữ nguyên, chỉ nối thêm). */
  tierRegions: Region[];
  mazes: MazeLevel[];
  /** Chữ kana có nét theo thứ tự (`kana-strokes.json`). */
  kanaChars: string[];
  sources: TierSources;
  /** Chỉ dựng tối đa chừng này vùng mới (soạn theo lô). */
  maxRegions?: number;
  /** Trò mới xoay vào vùng draft (mặc định `newGamesFor(subject)`, P2-Q23). */
  newGames?: GameKind[];
  /** Mã màn đã phát hành (`released-level-ids.json`): vùng có mã trong này không đổi trò. */
  released?: ReadonlySet<string>;
}

export interface BuildResult {
  /** Nội dung mới của file tầng. */
  tierRegions: Region[];
  deck: Deck;
  added: Region[];
  /** Việc còn phải soạn (thẻ từ, câu, mê cung, tên vùng, nhóm chủ đề). */
  todo: string[];
  /** Vùng mới vi phạm khuôn (không nên xảy ra; in để sửa công cụ). */
  shapeErrors: string[];
  /** Số từ của tầng còn chưa vào vùng nào sau lần dựng này. */
  remaining: number;
  /** Màn của vùng draft đã có đổi sang trò mới, dạng `en-r3-l4: listen → truefalse` (P2-Q23). */
  newGameChanges: string[];
}

const LEVEL_FIELD: Record<Subject, 'cefr' | 'jlpt' | 'itLevel'> = { en: 'cefr', ja: 'jlpt', it: 'itLevel' };

/**
 * Dựng khung vùng `draft` cho một tầng (việc 8): chọn từ chưa dạy của tầng, chia vùng, chọn trò từng màn, thêm thẻ từ
 * trống cho từ chưa có (AI soạn tiếp, D-4). Vùng đã có giữ từ, mã màn và nội dung; chạy lại chỉ nối vùng mới. Riêng vùng
 * `draft` chưa phát hành của tầng nhận trò mới (`withNewGame`, P2-Q23); vùng `reviewed` giữ nguyên từng byte.
 */
export function buildTier(input: BuildInput): BuildResult {
  const { subject, tier, mazes, kanaChars } = input;
  const newGames = input.newGames ?? newGamesFor(subject);
  // Vùng draft của tầng đang dựng nhận trò mới trước, theo thứ tự đảo (màn đầu so với màn cuối vùng trước đã đổi)
  const ownIds = new Set(input.tierRegions.map((r) => r.id));
  const updated = new Map<string, Region>();
  const newGameChanges: string[] = [];
  let before: GameKind | undefined;
  const island = input.island.map((r) => {
    const next = ownIds.has(r.id) ? withNewGame(r, newGames, before, input.released) : r;
    if (next !== r) {
      updated.set(r.id, next);
      next.levels.forEach((l, i) => {
        if (l.game !== r.levels[i]!.game) newGameChanges.push(`${l.id}: ${r.levels[i]!.game} → ${l.game}`);
      });
    }
    before = next.levels.at(-1)?.game;
    return next;
  });
  const deck: Deck = { ...input.deck, items: input.deck.items.map((i) => ({ ...i })) };
  const taught = new Set(island.flatMap((r) => r.levels.flatMap((l) => l.newWords ?? [])));
  const words = tierWords(subject, tier, deck, input.sources).filter((w) => !taught.has(w.id));
  const groups = groupWords(words);
  const picked = groups.slice(0, input.maxRegions ?? groups.length);

  const usedKana = new Set(island.flatMap((r) => r.levels.flatMap((l) => l.kana ?? [])));
  const freeKana = kanaChars.filter((k) => !usedKana.has(k));
  const usedMazes = new Set(island.flatMap((r) => r.levels.flatMap((l) => (l.maze ? [l.maze] : []))));
  const freeMazes = mazes.map((m) => m.id).filter((id) => !usedMazes.has(id));
  // Từ đã dạy theo thứ tự, mới nhất cuối: để lấy từ ôn bù cho đủ số từ của màn.
  const history = island.flatMap((r) => r.levels.flatMap((l) => l.newWords ?? []));
  let order = Math.max(0, ...island.map((r) => r.order));
  let previous = island.at(-1)?.levels.at(-1)?.game;
  const todo: string[] = [];
  const added: Region[] = [];

  for (const group of picked) {
    order++;
    const id = `${subject}-r${order}`;
    const games = planGames({ subject, order, previous, kanaLeft: freeKana.length > 0, newGames });
    const teach = splitTeach(group.map((w) => w.id));
    const regionWords: string[] = [];
    let t = 0;
    const levels: Level[] = games.map((game, i) => {
      const level: Level = { id: `${id}-l${i + 1}`, game };
      if (game === 'kana') level.kana = freeKana.splice(0, KANA_PER_LEVEL);
      else if (game === 'maze') {
        level.maze = freeMazes.shift() ?? '';
        if (!level.maze) todo.push(`${level.id}: soạn mê cung mới (mazes.json, CS-Q9) rồi ghi id vào màn`);
      } else if (game === 'sentence') {
        level.sentences = [];
        todo.push(`${level.id}: soạn ≈ 10 câu Xếp Câu chỉ dùng từ đã dạy tới màn này`);
      } else if (game === 'write') {
        level.items = spread(regionWords, WRITE_SIZE);
      } else if (t < teach.length) {
        const fresh = teach[t++]!;
        const size = Math.max(LEVEL_SIZE[game] ?? fresh.length, fresh.length);
        const review = [...history, ...regionWords].reverse().filter((w, j, all) => all.indexOf(w) === j);
        level.items = [...fresh, ...review.filter((w) => !fresh.includes(w)).slice(0, size - fresh.length)];
        if (fresh.length > 0) level.newWords = fresh;
        regionWords.push(...fresh);
      } else {
        // Trò từ vựng ở chỗ ôn (đảo IT): ôn từ của vùng.
        level.items = spread(regionWords, LEVEL_SIZE[game] ?? WRITE_SIZE);
      }
      if (!gameAllowed(game, subject)) throw new Error(`${level.id}: trò ${game} không dùng cho ${subject}`);
      return level;
    });
    history.push(...regionWords);
    const region: Region = { id, subject, order, titleVi: '', titleTarget: '', status: 'draft', levels };
    if (tier !== TIERS[subject][0]) region.tier = tier;
    added.push(region);
    todo.push(
      `${id}: đặt tên vùng (titleVi, titleTarget) — chủ đề: ${[...new Set(group.map((w) => w.topic ?? '?'))].join(', ')}`,
    );
    previous = levels.at(-1)!.game;

    for (const w of group) {
      const existing = deck.items.find((i) => i.id === w.id);
      if (existing) {
        if (!existing[LEVEL_FIELD[subject]]) Object.assign(existing, { [LEVEL_FIELD[subject]]: tier });
        continue;
      }
      const stub: LearnItem = { id: w.id, term: w.term, emoji: '', meaningVi: '' };
      if (w.reading) stub.reading = w.reading;
      if (subject === 'en' && w.pos) stub.pos = w.pos;
      Object.assign(stub, { [LEVEL_FIELD[subject]]: tier });
      deck.items.push(stub);
      const kanji = subject === 'ja' && KANJI.test(w.term) ? ', hanViet' : '';
      todo.push(`${w.id} (${w.term}): soạn emoji, meaningVi, example + exampleVi, explainVi${kanji}`);
    }
  }
  const untagged = words.filter((w) => w.topic === undefined).map((w) => w.key);
  if (untagged.length > 0) {
    todo.push(`${untagged.length} từ chưa có nhóm chủ đề (data/topics/${subject}-${tier}.csv): ${untagged.join(', ')}`);
  }
  const tierRegions = [...input.tierRegions.map((r) => updated.get(r.id) ?? r), ...added];
  const shapeErrors = validateRegionShape(subject, [...island, ...added]);
  return {
    tierRegions,
    deck,
    added,
    todo,
    shapeErrors,
    remaining: groups.slice(picked.length).reduce((n, g) => n + g.length, 0),
    newGameChanges,
  };
}
