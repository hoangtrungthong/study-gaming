import { gameNamesVi } from '../speech.js';
import {
  CEFR_LEVELS,
  IT_LEVELS,
  JLPT_LEVELS,
  PARTS_OF_SPEECH,
  TATOEBA_LICENSES,
  TOPICS,
  type GameKind,
  type LearnItem,
  type Level,
  type Region,
  type Sentence,
  type SpeechLang,
  type Subject,
} from '../types.js';
import {
  CONTENT_ID_PATTERN,
  PACK_AUDIO_PATTERN,
  PACK_CONTENT_FILE,
  PACK_FORMAT,
  PACK_ID_PATTERN,
  PACK_MAX_BYTES,
  PACK_MAX_CLIPS,
  PACK_MAX_ITEMS,
  PACK_MAX_LEVELS_PER_REGION,
  PACK_MAX_REGIONS,
  PACK_MAX_SENTENCES,
  PACK_MAX_VOICES,
  PACKS_DIR,
  VOICE_ID_PATTERN,
} from './constants.js';
import type { CatalogEntry, PackCatalog, PackContent, PackFile, PackIndex, PackVoice } from './types.js';

// Đọc tệp của gói (dữ liệu từ mạng, chưa tin): viết tay, không thêm thư viện. Sai một chỗ là bỏ cả tệp (`null`); không ném lỗi.
// Chỉ chép các trường đã biết (`pick`): trường lạ của gói không lọt vào nội dung của app.

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNonEmpty = (v: unknown): v is string => isStr(v) && v.length > 0;
const isContentId = (v: unknown): v is string => isStr(v) && CONTENT_ID_PATTERN.test(v);
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const isStrList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isStr);
const SUBJECTS: readonly string[] = ['en', 'ja', 'it'] satisfies Subject[];
const LANGS: readonly string[] = ['vi', 'en', 'ja'] satisfies SpeechLang[];
const isSubject = (v: unknown): v is Subject => isStr(v) && SUBJECTS.includes(v);
const isPackId = (v: unknown): v is string => isStr(v) && PACK_ID_PATTERN.test(v);
const isIdList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isPackId);
/** Mã trò app biết (mọi trò có tên tiếng Việt); `Object.hasOwn` để `toString` không lọt qua. */
export const isKnownGame = (v: unknown): v is GameKind => isStr(v) && Object.hasOwn(gameNamesVi, v);
const isIso = (v: unknown): v is string => isStr(v) && !Number.isNaN(Date.parse(v));
const SHA256_HEX = /^[0-9a-f]{64}$/;
const DIGITS = /^\d{1,9}$/;

/** Đường tệp được phép trong gói: `content.json` hoặc âm thanh `audio/<giọng>/<băm>.m4a` (không `..`, không đường tuyệt đối). */
export function packFileAllowed(path: string): boolean {
  return path === PACK_CONTENT_FILE || PACK_AUDIO_PATTERN.test(path);
}

function readFile(path: string, raw: unknown): PackFile | null {
  if (!packFileAllowed(path) || !isObj(raw) || !isStr(raw.sha256) || !SHA256_HEX.test(raw.sha256)) return null;
  if (!isCount(raw.size)) return null;
  const voice = PACK_AUDIO_PATTERN.exec(path)?.[1];
  // Tệp âm thanh ghi đúng giọng của thư mục chứa nó; `content.json` không có giọng
  if ((raw.voice ?? undefined) !== voice) return null;
  return voice ? { sha256: raw.sha256, size: raw.size, voice } : { sha256: raw.sha256, size: raw.size };
}

/**
 * Đọc `pack.json` (engagement design §8.3). `null` khi định dạng lạ (`format` khác `PACK_FORMAT`), số hỏng, thiếu
 * `content.json`, đường tệp lạ, tổng cỡ không khớp hoặc vượt `PACK_MAX_BYTES`.
 */
export function parsePackIndex(raw: unknown): PackIndex | null {
  if (!isObj(raw) || raw.format !== PACK_FORMAT) return null;
  const { id, seq, keyId, createdAt, subject, requires, minContent, games, size, files } = raw;
  if (!isPackId(id) || !isCount(seq) || seq === 0 || !isNonEmpty(keyId) || !isIso(createdAt) || !isSubject(subject))
    return null;
  if (!isIdList(requires) || requires.includes(id) || !isStr(minContent) || !DIGITS.test(minContent)) return null;
  if (!Array.isArray(games) || !games.every(isKnownGame) || !isCount(size) || size > PACK_MAX_BYTES || !isObj(files))
    return null;
  const parsed: Record<string, PackFile> = {};
  let total = 0;
  for (const [path, value] of Object.entries(files)) {
    const file = readFile(path, value);
    if (!file) return null;
    parsed[path] = file;
    total += file.size;
  }
  if (!parsed[PACK_CONTENT_FILE] || total !== size) return null;
  return {
    format: PACK_FORMAT,
    id,
    seq,
    keyId,
    createdAt,
    subject,
    requires: [...new Set(requires)],
    minContent,
    games: [...new Set(games)],
    size,
    files: parsed,
  };
}

function readEntry(raw: unknown): CatalogEntry | null {
  if (!isObj(raw)) return null;
  const { id, seq, subject, size, requires } = raw;
  if (!isPackId(id) || !isCount(seq) || seq === 0 || !isSubject(subject) || !isCount(size) || size > PACK_MAX_BYTES)
    return null;
  if (!isIdList(requires)) return null;
  return { id, seq, subject, size, requires: [...new Set(requires)] };
}

/** Đọc `catalog.json`. `null` khi định dạng lạ, số hỏng, trùng mã gói hoặc trùng `seq`. */
export function parseCatalog(raw: unknown): PackCatalog | null {
  if (!isObj(raw) || raw.format !== PACK_FORMAT || !isIso(raw.issuedAt) || !isNonEmpty(raw.keyId)) return null;
  if (!Array.isArray(raw.packs) || !isIdList(raw.revoked) || !isStrList(raw.retiredKeys)) return null;
  const packs: CatalogEntry[] = [];
  for (const value of raw.packs) {
    const entry = readEntry(value);
    if (!entry) return null;
    packs.push(entry);
  }
  if (new Set(packs.map((p) => p.id)).size !== packs.length) return null;
  if (new Set(packs.map((p) => p.seq)).size !== packs.length) return null;
  return {
    format: PACK_FORMAT,
    issuedAt: raw.issuedAt,
    keyId: raw.keyId,
    packs,
    revoked: [...new Set(raw.revoked)],
    retiredKeys: [...new Set(raw.retiredKeys)],
  };
}

/** Không hợp lệ: một trường đã biết sai kiểu thì bỏ cả tệp. */
const INVALID = Symbol('invalid');
/** Luật một trường: trả bản chép sạch của giá trị, hoặc `INVALID`. */
type Rule = (v: unknown) => unknown;
const str: Rule = (v) => (isStr(v) ? v : INVALID);
const strList: Rule = (v) => (isStrList(v) ? [...v] : INVALID);
const oneOf =
  (values: readonly string[]): Rule =>
  (v) =>
    isStr(v) && values.includes(v) ? v : INVALID;

/**
 * Chép đúng các trường đã biết (`rules`) từ đối tượng của gói: trường lạ bị bỏ, trường đã biết sai kiểu thì `null`. Trường bắt
 * buộc kiểm riêng trước khi gọi.
 */
function pick<T>(raw: Obj, rules: Readonly<Record<string, Rule>>): T | null {
  const out: Obj = {};
  for (const [key, rule] of Object.entries(rules)) {
    if (raw[key] === undefined) continue;
    const value = rule(raw[key]);
    if (value === INVALID) return null;
    out[key] = value;
  }
  return out as T;
}

const LEVEL_RULES: Record<string, Rule> = {
  id: str,
  game: str,
  kind: oneOf(['boss']),
  items: strList,
  sentences: strList,
  kana: strList,
  maze: str,
  board: str,
  letters: strList,
  letterCase: oneOf(['lower']),
  newWords: strList,
  snippets: strList,
  network: str,
  kanjiSet: strList,
  dialogues: strList,
  story: str,
};

const exampleSource: Rule = (v) =>
  isObj(v) &&
  isCount(v.tatoebaId) &&
  isStr(v.author) &&
  isStr(v.license) &&
  (TATOEBA_LICENSES as readonly string[]).includes(v.license) &&
  (v.viFrom === 'tatoeba' || v.viFrom === 'ai')
    ? { tatoebaId: v.tatoebaId, author: v.author, license: v.license, viFrom: v.viFrom }
    : INVALID;

const ITEM_RULES: Record<string, Rule> = {
  id: str,
  term: str,
  reading: str,
  hanViet: str,
  emoji: str,
  meaningVi: str,
  explainVi: str,
  example: str,
  exampleVi: str,
  accept: strList,
  cefr: oneOf(CEFR_LEVELS),
  pos: oneOf(PARTS_OF_SPEECH),
  jlpt: oneOf(JLPT_LEVELS),
  itLevel: oneOf(IT_LEVELS),
  exampleSource,
  topic: oneOf(Object.keys(TOPICS)),
};

const SENTENCE_RULES: Record<string, Rule> = {
  id: str,
  chunks: strList,
  readings: (v) => (Array.isArray(v) && v.every((r) => r === null || isStr(r)) ? [...v] : INVALID),
  textVi: str,
  emoji: str,
  accept: (v) => (Array.isArray(v) && v.every(isStrList) ? v.map((order) => [...order]) : INVALID),
  distractors: strList,
};

const VOICE_RULES: Record<string, Rule> = {
  id: str,
  lang: oneOf(LANGS),
  engine: str,
  label: str,
  credit: str,
  accent: oneOf(['uk', 'us']),
};

function readLevel(raw: unknown): Level | null {
  if (!isObj(raw) || !isContentId(raw.id) || !isKnownGame(raw.game)) return null;
  return pick<Level>(raw, LEVEL_RULES);
}

function readRegion(raw: unknown, subject: Subject): Region | null {
  if (!isObj(raw) || !isContentId(raw.id) || raw.subject !== subject || !isCount(raw.order)) return null;
  if (!isStr(raw.titleVi) || !isStr(raw.titleTarget) || (raw.tier !== undefined && !isNonEmpty(raw.tier))) return null;
  // Gói chỉ mang vùng đã duyệt (CS-11)
  if ((raw.status ?? 'reviewed') !== 'reviewed') return null;
  if (!Array.isArray(raw.levels) || raw.levels.length === 0 || raw.levels.length > PACK_MAX_LEVELS_PER_REGION)
    return null;
  const levels: Level[] = [];
  for (const value of raw.levels) {
    const level = readLevel(value);
    if (!level) return null;
    levels.push(level);
  }
  return {
    id: raw.id,
    subject,
    order: raw.order,
    titleVi: raw.titleVi,
    titleTarget: raw.titleTarget,
    ...(raw.tier !== undefined ? { tier: raw.tier } : {}),
    status: 'reviewed',
    levels,
  };
}

function readItem(raw: unknown): LearnItem | null {
  if (!isObj(raw) || !isContentId(raw.id) || !isNonEmpty(raw.term) || !isStr(raw.emoji) || !isNonEmpty(raw.meaningVi))
    return null;
  return pick<LearnItem>(raw, ITEM_RULES);
}

function readSentence(raw: unknown): Sentence | null {
  if (!isObj(raw) || !isContentId(raw.id) || !isStrList(raw.chunks) || raw.chunks.length === 0 || !isStr(raw.textVi))
    return null;
  return pick<Sentence>(raw, SENTENCE_RULES);
}

function readVoice(raw: unknown): PackVoice | null {
  if (!isObj(raw) || !isStr(raw.id) || !VOICE_ID_PATTERN.test(raw.id) || !isStr(raw.engine) || !isStr(raw.label))
    return null;
  if (!isStr(raw.lang)) return null;
  return pick<PackVoice>(raw, VOICE_RULES);
}

/** Đọc cả danh sách bằng `read`; một phần tử hỏng thì `null`. */
function readAll<T>(list: readonly unknown[], read: (v: unknown) => T | null): T[] | null {
  const out: T[] = [];
  for (const value of list) {
    const item = read(value);
    if (!item) return null;
    out.push(item);
  }
  return out;
}

/**
 * Đọc `content.json` của gói `index` (đã kiểm băm). Kiểm hình dạng đủ để gộp không lỗi; luật nội dung (từ, câu, màn) do
 * `validatePack` kiểm. Đoạn âm thanh phải trỏ vào tệp âm thanh có trong `pack.json`, đúng giọng, khoá `lang|chữ` đúng ngôn ngữ
 * của giọng.
 */
export function parsePackContent(raw: unknown, index: PackIndex): PackContent | null {
  if (!isObj(raw) || !Array.isArray(raw.regions) || !Array.isArray(raw.items) || !isStrList(raw.levelIds)) return null;
  if (raw.regions.length > PACK_MAX_REGIONS || raw.items.length > PACK_MAX_ITEMS) return null;
  if (Array.isArray(raw.sentences) && raw.sentences.length > PACK_MAX_SENTENCES) return null;
  if (Array.isArray(raw.voices) && raw.voices.length > PACK_MAX_VOICES) return null;
  if (raw.sentences !== undefined && !Array.isArray(raw.sentences)) return null;
  if (!Array.isArray(raw.voices) || !isObj(raw.clips)) return null;
  const sentences = raw.sentences && readAll(raw.sentences, readSentence);
  const items = readAll(raw.items, readItem);
  const packVoices = readAll(raw.voices, readVoice);
  const regions = readAll(raw.regions, (v) => readRegion(v, index.subject));
  if (sentences === null || !items || !packVoices || !regions) return null;
  const voices = new Map(packVoices.map((v) => [v.id, v]));
  if (voices.size !== packVoices.length) return null;
  const prefix = `${PACKS_DIR}/${index.id}/`;
  const clips: Record<string, Record<string, string>> = {};
  let clipCount = 0;
  for (const [voiceId, byKey] of Object.entries(raw.clips)) {
    const voice = voices.get(voiceId);
    if (!voice || !isObj(byKey)) return null;
    clipCount += Object.keys(byKey).length;
    if (clipCount > PACK_MAX_CLIPS) return null;
    const out: Record<string, string> = {};
    for (const [key, path] of Object.entries(byKey)) {
      if (!key.startsWith(`${voice.lang}|`) || !isStr(path) || !path.startsWith(prefix)) return null;
      const file = index.files[path.slice(prefix.length)];
      if (!file || file.voice !== voiceId) return null;
      out[key] = path;
    }
    clips[voiceId] = out;
  }
  return {
    regions,
    items,
    ...(sentences ? { sentences } : {}),
    levelIds: [...raw.levelIds],
    voices: packVoices,
    clips,
  };
}
