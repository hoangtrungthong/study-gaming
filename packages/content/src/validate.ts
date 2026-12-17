import { isKanaOnly, primaryAnswer } from './answer.js';
import { DOT_LETTERS, isDotStroke } from './letterStrokes.js';
import { ASSEMBLY_SLOT } from './assembly.js';
import { countBlocks, parseMaze, runMaze, shortestProgram } from './maze.js';
import {
  gameAllowed,
  isAlphabetGame,
  itemTopics,
  LIBRARY_MIN_TOPICS,
  libraryTopics,
  SORT_MIN_TOPICS,
  TIERS,
} from './regions.js';
import {
  CEFR_LEVELS,
  DECOR_SOURCES,
  WEEK_DECOR_ID,
  WEEK_DECOR_SOURCE,
  IT_LEVELS,
  JLPT_LEVELS,
  PARTS_OF_SPEECH,
  TATOEBA_LICENSES,
  TOPICS,
} from './types.js';
import type {
  AlphabetFile,
  AssemblyFile,
  BugFile,
  Deck,
  DecorFile,
  GameKind,
  KanaStrokes,
  LearnItem,
  Level,
  MazeLevel,
  Region,
  RegionStatus,
  Sentence,
  SentenceDeck,
  Subject,
  TraceChar,
} from './types.js';

const KANJI = /[一-龯㐀-䶿]/;

/** Trả về danh sách lỗi của một bộ bài; rỗng là hợp lệ. */
export function validateDeck(deck: Deck): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();

  if (deck.items.length < 6) errors.push(`${deck.subject}: cần ít nhất 6 từ cho một màn Ghép Đôi`);

  for (const item of deck.items) {
    const where = `${deck.subject}/${item.id}`;
    if (ids.has(item.id)) errors.push(`${where}: trùng id`);
    ids.add(item.id);
    if (!item.id.startsWith(`${deck.subject}-`)) errors.push(`${where}: id phải bắt đầu bằng "${deck.subject}-"`);
    for (const field of ['term', 'emoji', 'meaningVi'] as const) {
      if (!item[field]?.trim()) errors.push(`${where}: thiếu ${field}`);
    }
    if (Boolean(item.example) !== Boolean(item.exampleVi)) {
      errors.push(`${where}: example và exampleVi phải đi cùng nhau`);
    }
    // Câu ví dụ thứ hai chỉ ở `data/examples2/<lô>.json` (có `status`); ghi vào bộ từ sẽ lọt qua mọi cửa duyệt
    if (item.examples2 !== undefined)
      errors.push(`${where}: examples2 không được ghi trong file bộ từ (dùng data/examples2)`);

    if (deck.subject === 'ja') {
      const hasKanji = KANJI.test(item.term);
      if (hasKanji && !item.reading) errors.push(`${where}: từ có kanji phải có reading bằng かな`);
      if (hasKanji && !item.hanViet) errors.push(`${where}: từ có kanji phải có hanViet`);
      if (!isKanaOnly(primaryAnswer(item))) errors.push(`${where}: đáp án phải chỉ gồm かな/カナ`);
    } else if (item.reading || item.hanViet) {
      errors.push(`${where}: reading/hanViet chỉ dùng cho tiếng Nhật`);
    }
    errors.push(...validateLevelFields(deck.subject, item, where));
    // Nhóm chủ đề (P2-Q13): không bắt buộc, có thì phải là mã trong TOPICS
    if (item.topic !== undefined && !Object.hasOwn(TOPICS, item.topic)) {
      errors.push(`${where}: topic phải là một trong ${Object.keys(TOPICS).join(', ')}`);
    }
  }
  return errors;
}

const LEVEL_FIELDS = [
  { field: 'cefr', subject: 'en', values: CEFR_LEVELS },
  { field: 'jlpt', subject: 'ja', values: JLPT_LEVELS },
  { field: 'itLevel', subject: 'it', values: IT_LEVELS },
  { field: 'pos', subject: 'en', values: PARTS_OF_SPEECH },
] as const;

/** Trường cấp (`cefr` / `jlpt` / `itLevel`) và từ loại (`pos`) đúng môn, đúng giá trị; `exampleSource` đủ thông tin ghi công (CS-5). */
function validateLevelFields(subject: Subject, item: LearnItem, where: string): string[] {
  const errors: string[] = [];
  for (const { field, subject: owner, values } of LEVEL_FIELDS) {
    const value = item[field];
    if (value === undefined) continue;
    if (subject !== owner) errors.push(`${where}: ${field} chỉ dùng cho môn ${owner}`);
    else if (!(values as readonly string[]).includes(value)) {
      errors.push(`${where}: ${field} phải là một trong ${values.join(', ')}`);
    }
  }

  const source = item.exampleSource;
  if (source) {
    if (!item.example) errors.push(`${where}: exampleSource cần có example`);
    if (!Number.isInteger(source.tatoebaId) || source.tatoebaId <= 0) {
      errors.push(`${where}: exampleSource.tatoebaId phải là số nguyên dương`);
    }
    if (!source.author?.trim()) errors.push(`${where}: exampleSource thiếu author`);
    if (!(TATOEBA_LICENSES as readonly string[]).includes(source.license)) {
      errors.push(`${where}: exampleSource.license phải là ${TATOEBA_LICENSES.join(' hoặc ')}`);
    }
    if (source.viFrom !== 'tatoeba' && source.viFrom !== 'ai') {
      errors.push(`${where}: exampleSource.viFrom phải là tatoeba hoặc ai`);
    }
  }
  return errors;
}

/** Kiểm một câu Xếp Câu. */
export function validateSentence(subject: Subject, s: Sentence): string[] {
  const where = `${subject}/${s.id}`;
  const errors: string[] = [];
  if (!s.id.startsWith(`${subject}-s-`)) errors.push(`${where}: id câu phải bắt đầu bằng "${subject}-s-"`);
  if (s.chunks.length < 2) errors.push(`${where}: câu cần ít nhất 2 khối`);
  if (s.chunks.some((c) => !c.trim())) errors.push(`${where}: có khối rỗng`);
  if (!s.textVi?.trim()) errors.push(`${where}: thiếu textVi`);
  if (s.readings && s.readings.length !== s.chunks.length) errors.push(`${where}: readings phải có đúng số khối`);
  if (subject === 'ja') {
    s.chunks.forEach((c, i) => {
      if (KANJI.test(c) && !s.readings?.[i]) errors.push(`${where}: khối "${c}" có kanji phải có reading`);
    });
  } else if (s.readings) {
    errors.push(`${where}: readings chỉ dùng cho tiếng Nhật`);
  }
  const sorted = [...s.chunks].sort().join('|');
  for (const order of s.accept ?? []) {
    if ([...order].sort().join('|') !== sorted) errors.push(`${where}: accept phải dùng đúng các khối của câu`);
  }
  for (const d of s.distractors ?? []) {
    if (s.chunks.includes(d)) errors.push(`${where}: khối nhiễu "${d}" trùng khối của câu`);
  }
  return errors;
}

/** Kiểm một mê cung: lưới hợp lệ, tới được nhà, `optimal` đúng bằng chương trình ngắn nhất (có tính khối lặp một tầng). */
export function validateMaze(maze: MazeLevel): string[] {
  const where = `maze/${maze.id}`;
  const errors: string[] = [];
  const width = maze.grid[0]?.length ?? 0;
  if (maze.grid.length === 0 || maze.grid.some((row) => row.length !== width)) {
    return [`${where}: lưới phải là hình chữ nhật`];
  }
  const cells = maze.grid.join('');
  if ([...cells].some((c) => !'#.SH'.includes(c))) errors.push(`${where}: lưới chỉ dùng # . S H`);
  if ((cells.match(/S/g) ?? []).length !== 1) errors.push(`${where}: cần đúng một S`);
  if ((cells.match(/H/g) ?? []).length !== 1) errors.push(`${where}: cần đúng một H`);
  if (errors.length > 0) return errors;

  const map = parseMaze(maze);
  const best = shortestProgram(map, maze.blocks);
  if (best === null) return [`${where}: Bit không tới được nhà`];
  if (maze.optimal > maze.maxBlocks) errors.push(`${where}: optimal lớn hơn maxBlocks`);
  if (maze.optimal !== best.blocks) errors.push(`${where}: optimal phải là ${best.blocks} (lời giải ngắn nhất)`);
  if (best.blocks > maze.maxBlocks) errors.push(`${where}: lời giải ngắn nhất (${best.blocks}) vượt maxBlocks`);

  if (maze.blocks.includes('repeat')) {
    if (!maze.solution) return [...errors, `${where}: mê cung có khối lặp phải có solution`];
    if (runMaze(map, maze.solution).outcome !== 'home') errors.push(`${where}: solution không đưa Bit về nhà`);
    if (countBlocks(maze.solution) !== maze.optimal) errors.push(`${where}: optimal phải bằng số khối của solution`);
  }
  return errors;
}

/** Kiểm nét kana: mỗi nét ít nhất 2 điểm, toạ độ trong khung 0–109. */
export function validateKanaStrokes(k: KanaStrokes): string[] {
  const where = `kana/${k.char}`;
  const errors: string[] = [];
  if (k.strokes.length === 0) errors.push(`${where}: không có nét`);
  if (!k.romaji.trim()) errors.push(`${where}: thiếu romaji`);
  k.strokes.forEach((stroke, i) => {
    if (stroke.length < 2) errors.push(`${where}: nét ${i + 1} cần ít nhất 2 điểm`);
    if (stroke.some(([x, y]) => x < 0 || y < 0 || x > 109 || y > 109))
      errors.push(`${where}: nét ${i + 1} ra ngoài khung`);
  });
  return errors;
}

/** Đủ 52 hình chữ cái A–Z, a–z (alphabet design §6.3). */
const LETTER_CHARS = [
  ...Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i)),
  ...Array.from({ length: 26 }, (_, i) => String.fromCharCode(97 + i)),
];

/**
 * Kiểm dữ liệu nét chữ cái: đủ 52 hình theo thứ tự A–Z, a–z, mỗi hình có nét, mỗi nét ít nhất 2 điểm trong khung, nét
 * chấm (ngắn hơn `DOT_MAX`) chỉ ở `i`, `j`.
 */
export function validateLetterStrokes(letters: readonly TraceChar[]): string[] {
  const errors: string[] = [];
  if (letters.map((l) => l.char).join() !== LETTER_CHARS.join())
    errors.push('letter-strokes: phải có đủ 52 hình A–Z, a–z theo thứ tự, không trùng');
  for (const l of letters) {
    const where = `letter-strokes/${l.char}`;
    if (l.strokes.length === 0) errors.push(`${where}: không có nét`);
    l.strokes.forEach((stroke, i) => {
      if (stroke.length < 2) errors.push(`${where}: nét ${i + 1} cần ít nhất 2 điểm`);
      if (stroke.some(([x, y]) => x < 0 || y < 0 || x > 109 || y > 109))
        errors.push(`${where}: nét ${i + 1} ra ngoài khung`);
      if (isDotStroke(stroke) && !DOT_LETTERS.has(l.char))
        errors.push(`${where}: nét ${i + 1} quá ngắn (nét chấm chỉ ở i, j)`);
    });
    if (DOT_LETTERS.has(l.char) && !l.strokes.some(isDotStroke)) errors.push(`${where}: thiếu nét chấm`);
  }
  return errors;
}

export interface RegionContent {
  decks: Record<Subject, Deck>;
  sentenceDecks: Partial<Record<Subject, SentenceDeck>>;
  mazes: MazeLevel[];
  /** Chữ kana có dữ liệu nét; bỏ trống khi chưa có dữ liệu nét. */
  kanaChars?: Set<string>;
  /** File hình máy của môn (Phòng Lắp Máy); bỏ trống thì không kiểm `level.board`. */
  assembly?: AssemblyFile;
  /** File đoạn code Săn Bọ (`data/bugs/it.json`); bỏ trống thì không kiểm đoạn code của màn. */
  bugs?: BugFile;
}

/**
 * Màn có đủ nội dung cho trò của nó, theo trò (phase-2 design §4.1). Trò không có dòng ở đây là trò từ vựng: cần `items`.
 * Trò mới (P2-B) dùng loại nội dung khác thì thêm một dòng.
 */
export const LEVEL_CONTENT: Partial<Record<GameKind, (level: Level) => boolean>> = {
  sentence: (level) => !!level.sentences?.length,
  kana: (level) => !!level.kana?.length,
  maze: (level) => !!level.maze,
  // Bài gõ không có nội dung trong vùng: đã báo lỗi riêng ở `validateRegions`, không báo thêm
  typing: () => true,
  blank: (level) => !!level.sentences?.length,
  // Đèn Nhị Phân sinh số trong luật (phase-2 design §4.2): màn không cần nội dung
  binary: () => true,
  network: (level) => !!level.network,
  bug: (level) => !!level.snippets?.length,
  // Ghép Bộ Kanji: chữ trong bảng ghép `data/kanji-parts/ja.json` (`validateKanjiLevels` kiểm chữ có thật)
  kanji: (level) => !!level.kanjiSet?.length,
  assemble: (level) => !!level.board,
  // Màn trùm lấy nội dung từ các màn của vùng lúc chạy (phase-2 design §5.1)
  boss: () => true,
  dialog: (level) => !!level.dialogues?.length,
  story: (level) => !!level.story,
  // Tiệm Bánh: đơn sinh lúc chơi từ thực đơn `data/bakery/ja.json`, màn không cần nội dung riêng (`validateBakeryLevels`)
  bakery: () => true,
};

/** Màn có nội dung cho trò của nó (`LEVEL_CONTENT`, mặc định có `items`). Mã trò lạ (vd. `toString`) không đọc lên prototype. */
export function levelHasContent(level: Level): boolean {
  const has = Object.hasOwn(LEVEL_CONTENT, level.game) ? LEVEL_CONTENT[level.game]! : (l: Level) => !!l.items?.length;
  return has(level);
}

const REGION_STATUSES: readonly string[] = ['draft', 'reviewed'] satisfies RegionStatus[];

/** Màn trùm (phase-2 design §5.1): không vào khuôn 6 màn và luật khác trò. */
const isBoss = (level: Level): boolean => level.kind === 'boss';

/** Trường nội dung mà màn trùm không được có: nội dung lấy từ các màn của vùng lúc chạy. */
const BOSS_FREE_FIELDS = ['items', 'newWords', 'sentences', 'kana', 'maze', 'letters'] as const;

/** Kiểm các vùng của một môn và mọi màn trỏ tới nội dung có thật. */
export function validateRegions(subject: Subject, list: Region[], content: RegionContent): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  const itemIds = new Set(content.decks[subject].items.map((i) => i.id));
  const sentenceIds = new Set((content.sentenceDecks[subject]?.sentences ?? []).map((s) => s.id));
  const mazeIds = new Set(content.mazes.map((m) => m.id));
  const missing = (where: string, kind: string, wanted: string[] | undefined, have: Set<string>) => {
    for (const id of wanted ?? []) if (!have.has(id)) errors.push(`${where}: ${kind} "${id}" không tồn tại`);
  };

  for (const region of list) {
    const where = `${subject}/${region.id}`;
    if (ids.has(region.id)) errors.push(`${where}: trùng id`);
    ids.add(region.id);
    if (region.subject !== subject) errors.push(`${where}: subject phải là ${subject}`);
    if (region.id !== `${subject}-r${region.order}`)
      errors.push(`${where}: id vùng phải là "${subject}-r${region.order}"`);
    if (!region.titleVi?.trim() || !region.titleTarget?.trim()) errors.push(`${where}: thiếu tên vùng`);
    if (region.tier !== undefined && !TIERS[subject].includes(region.tier))
      errors.push(`${where}: tầng "${region.tier}" không có trong ${TIERS[subject].join(', ')}`);
    if (region.status !== undefined && !REGION_STATUSES.includes(region.status))
      errors.push(`${where}: status phải là draft hoặc reviewed`);

    region.levels.forEach((level, i) => {
      const lw = `${subject}/${level.id}`;
      if (level.kind !== undefined && level.kind !== 'boss') errors.push(`${lw}: kind chỉ được là boss`);
      if (isBoss(level) && i !== region.levels.length - 1) errors.push(`${lw}: màn trùm phải là màn cuối vùng`);
      if (isBoss(level) !== (level.game === 'boss')) errors.push(`${lw}: game boss phải đi cùng kind boss`);
      if (isBoss(level) && BOSS_FREE_FIELDS.some((f) => level[f] !== undefined))
        errors.push(`${lw}: màn trùm không có nội dung riêng (${BOSS_FREE_FIELDS.join(', ')})`);
      if (ids.has(level.id)) errors.push(`${lw}: trùng id`);
      ids.add(level.id);
      if (!level.id.startsWith(`${region.id}-l`)) errors.push(`${lw}: id màn phải bắt đầu bằng "${region.id}-l"`);
      if (!gameAllowed(level.game, subject)) errors.push(`${lw}: trò ${level.game} không dùng cho môn ${subject}`);
      else if (isAlphabetGame(level.game)) errors.push(`${lw}: trò chữ cái ${level.game} chỉ ở file chữ cái`);
      else if (level.game === 'typing') errors.push(`${lw}: trò typing chỉ ở góc Luyện Gõ, không ở màn vùng`);
      missing(lw, 'từ', level.items, itemIds);
      missing(lw, 'từ mới', level.newWords, itemIds);
      missing(lw, 'câu', level.sentences, sentenceIds);
      if (level.maze && !mazeIds.has(level.maze)) errors.push(`${lw}: mê cung "${level.maze}" không tồn tại`);
      if (level.board && content.assembly) errors.push(...boardErrors(lw, region, level.board, content.assembly));
      if (content.kanaChars) {
        for (const k of level.kana ?? []) {
          if (!content.kanaChars.has(k)) errors.push(`${lw}: kana "${k}" chưa có dữ liệu nét`);
        }
      }
      if (!levelHasContent(level)) errors.push(`${lw}: màn ${level.game} chưa có nội dung`);
      else if (level.game === 'sort') {
        const items = content.decks[subject].items.filter((i) => level.items!.includes(i.id));
        if (itemTopics(items).length < SORT_MIN_TOPICS)
          errors.push(`${lw}: màn sort cần từ có nhóm chủ đề, ít nhất ${SORT_MIN_TOPICS} nhóm`);
      } else if (level.game === 'library') {
        const items = content.decks[subject].items.filter((i) => level.items!.includes(i.id));
        if (libraryTopics(items).length < LIBRARY_MIN_TOPICS)
          errors.push(`${lw}: màn library cần từ có nhóm chủ đề, ít nhất ${LIBRARY_MIN_TOPICS} nhóm`);
      }
      if (content.bugs && level.snippets?.length) {
        missing(lw, 'đoạn code', level.snippets, new Set(content.bugs.snippets.map((s) => s.id)));
        // Đoạn mẫu / chưa duyệt không được ra người chơi: vùng đã duyệt chỉ dùng file đoạn code đã duyệt
        if ((region.status ?? 'reviewed') === 'reviewed' && content.bugs.status === 'draft')
          errors.push(`${lw}: vùng đã duyệt dùng đoạn code của file bugs còn draft`);
      }
    });
  }
  return errors;
}

/** Màn trỏ tới hình máy có thật; vùng đã duyệt không dùng file hình máy còn `draft`. */
function boardErrors(lw: string, region: Region, board: string, file: AssemblyFile): string[] {
  if (!file.boards.some((b) => b.id === board)) return [`${lw}: hình máy "${board}" không tồn tại`];
  if (region.status !== 'draft' && file.status === 'draft')
    return [`${lw}: vùng đã duyệt dùng hình máy "${board}" của file còn draft`];
  return [];
}

/**
 * Kiểm file hình máy (Phòng Lắp Máy, phase-2 design §4.3): mã `<môn>-asm-…` không trùng, có tên, emoji, ít nhất
 * `ASSEMBLY_SLOT.minSlots` ô; mỗi ô trỏ tới thẻ có thật của bộ từ, không lặp thẻ trong một hình, nằm trong khung và không chồng
 * ô khác (cỡ ô `ASSEMBLY_SLOT`).
 */
export function validateAssembly(file: AssemblyFile, deck: Deck): string[] {
  const errors: string[] = [];
  const where = `assembly/${deck.subject}`;
  if (file.status !== undefined && !REGION_STATUSES.includes(file.status))
    errors.push(`${where}: status phải là draft hoặc reviewed`);
  const itemIds = new Set(deck.items.map((i) => i.id));
  const ids = new Set<string>();
  const { width: w, height: h, minSlots } = ASSEMBLY_SLOT;
  for (const board of file.boards) {
    const bw = `${where}/${board.id}`;
    if (!board.id.startsWith(`${deck.subject}-asm-`)) errors.push(`${bw}: id phải bắt đầu bằng "${deck.subject}-asm-"`);
    if (ids.has(board.id)) errors.push(`${bw}: trùng id`);
    ids.add(board.id);
    if (!board.titleVi?.trim()) errors.push(`${bw}: thiếu titleVi`);
    if (!board.emoji?.trim()) errors.push(`${bw}: thiếu emoji`);
    if (board.slots.length < minSlots) errors.push(`${bw}: cần ít nhất ${minSlots} ô`);
    const used = new Set<string>();
    board.slots.forEach((slot, i) => {
      const sw = `${bw}/ô ${i + 1}`;
      if (!itemIds.has(slot.itemId)) errors.push(`${sw}: thẻ "${slot.itemId}" không tồn tại`);
      if (used.has(slot.itemId)) errors.push(`${sw}: thẻ "${slot.itemId}" lặp trong hình`);
      used.add(slot.itemId);
      if (slot.x < w / 2 || slot.x > 100 - w / 2 || slot.y < h / 2 || slot.y > 100 - h / 2)
        errors.push(`${sw}: ô ra ngoài khung`);
      board.slots.slice(0, i).forEach((other, j) => {
        if (Math.abs(other.x - slot.x) < w && Math.abs(other.y - slot.y) < h)
          errors.push(`${sw}: chồng lên ô ${j + 1}`);
      });
    });
  }
  return errors;
}

/** Số màn mỗi vùng, số từ mới tối đa mỗi màn (Req 1.2: CC-2, CK-11). Số vùng tuỳ số từ của tầng (CS-Q10). */
export const REGION_SHAPE = { levels: 6, newWords: 5 } as const;

/**
 * Màn Xếp Câu của MVP có trước luật "câu chỉ dùng từ đã dạy": câu dùng từ chức năng (I, like, the…) mà bộ từ MVP chưa dạy.
 * Không kiểm luật này ở các màn đó (mã màn đã phát hành, giữ nội dung); `pnpm content-check` vẫn liệt kê.
 */
export const LEGACY_SENTENCE_LEVELS: ReadonlySet<string> = new Set(['en-r1-l5', 'en-r2-l6', 'ja-r1-l4', 'ja-r2-l5']);

export interface RegionShapeOptions {
  /**
   * Id các từ của bộ bài có trong một câu Xếp Câu. Có thì kiểm câu chỉ dùng từ đã dạy ở màn đó hoặc trước; không có thì
   * bỏ kiểm (tiếng Nhật: tách từ không chắc, chỉ báo ở `pnpm content-check`).
   */
  sentenceItems?: (sentenceId: string) => string[];
}

/**
 * Kiểm khuôn của đảo (các vùng của mọi tầng theo thứ tự, CS-12): mỗi vùng 6 màn, có thể thêm một màn trùm là màn 7
 * `<vùng>-l7` (phase-2 P2-Q18, không bắt buộc), mỗi màn tối đa 5 từ mới, từ mới nằm trong
 * `items` của màn (khi màn có `items`), mỗi từ chỉ là từ mới một lần trong đảo, Viết Lại Từ và Xếp Câu chỉ dùng từ đã là từ
 * mới ở màn đó hoặc màn trước, và quy tắc "khác trò" (`gameOrderErrors`).
 */
export function validateRegionShape(subject: Subject, list: Region[], options: RegionShapeOptions = {}): string[] {
  const errors: string[] = [];
  const taught = new Set<string>();
  for (const region of list) {
    const bosses = region.levels.filter(isBoss);
    if (region.levels.length - bosses.length !== REGION_SHAPE.levels) {
      errors.push(`${subject}/${region.id}: cần đúng ${REGION_SHAPE.levels} màn`);
    }
    if (bosses.length > 1) errors.push(`${subject}/${region.id}: tối đa một màn trùm`);
    const bossId = `${region.id}-l${REGION_SHAPE.levels + 1}`;
    region.levels.forEach((level, i) => {
      if (isBoss(level) && (i !== REGION_SHAPE.levels || level.id !== bossId))
        errors.push(`${subject}/${level.id}: màn trùm phải là màn ${REGION_SHAPE.levels + 1}, mã "${bossId}"`);
    });
    for (const level of region.levels) {
      const lw = `${subject}/${level.id}`;
      const newWords = level.newWords ?? [];
      if (newWords.length > REGION_SHAPE.newWords) errors.push(`${lw}: tối đa ${REGION_SHAPE.newWords} từ mới`);
      for (const id of level.items ? newWords : []) {
        if (!level.items!.includes(id)) errors.push(`${lw}: từ mới "${id}" phải có trong items`);
      }
      for (const id of newWords) {
        if (taught.has(id)) errors.push(`${lw}: "${id}" đã là từ mới ở màn trước, mỗi từ chỉ mới một lần trong đảo`);
        taught.add(id);
      }
      if (level.game === 'write') {
        for (const id of level.items ?? []) {
          if (!taught.has(id)) errors.push(`${lw}: Viết Lại Từ hỏi "${id}" khi chưa dạy ở màn nào trước đó`);
        }
      }
      if (options.sentenceItems && !LEGACY_SENTENCE_LEVELS.has(level.id)) {
        for (const sid of level.sentences ?? []) {
          const untaught = options.sentenceItems(sid).filter((id) => !taught.has(id));
          if (untaught.length > 0) errors.push(`${lw}: câu "${sid}" dùng từ chưa dạy: ${untaught.join(', ')}`);
        }
      }
    }
  }
  return [...errors, ...gameOrderErrors(subject, list)];
}

/**
 * Quy tắc "mỗi màn một trò khác" (QĐ-2): trong vùng không trùng trò (CS-Q5), màn đầu vùng khác màn cuối vùng trước kể cả
 * qua ranh giới tầng (CS-Q5), tối đa một màn Viết Lại Từ và chỉ ở màn 5–6 (CS-Q6). Màn trùm không tính (phase-2 design
 * §5.1): "màn cuối vùng trước" là màn cuối không phải trùm.
 */
export function gameOrderErrors(subject: Subject, list: Region[]): string[] {
  const errors: string[] = [];
  let previous: Level | undefined;
  for (const region of list) {
    const where = `${subject}/${region.id}`;
    const levels = region.levels.filter((l) => !isBoss(l));
    const games = levels.map((l) => l.game);
    const repeated = [...new Set(games.filter((g, i) => games.indexOf(g) !== i))];
    if (repeated.length > 0) errors.push(`${where}: trò lặp trong vùng: ${repeated.join(', ')}`);
    const first = levels[0];
    if (first && previous && first.game === previous.game) {
      errors.push(
        `${subject}/${first.id}: màn đầu vùng trùng trò ${first.game} với màn cuối vùng trước (${previous.id})`,
      );
    }
    levels.forEach((level, i) => {
      if (level.game === 'write' && i < 4) errors.push(`${subject}/${level.id}: màn Viết Lại Từ chỉ ở màn 5 hoặc 6`);
    });
    previous = levels.at(-1) ?? previous;
  }
  return errors;
}

/** Từ ví dụ không bắt đầu bằng chữ của nó mà chỉ chứa chữ đó (AB-Q8: X → fox, Unicode không có emoji xylophone). */
export const LETTER_WORD_INSIDE: ReadonlySet<string> = new Set(['X']);

/** Số chữ tối thiểu cho một lượt Tìm Chữ / Chữ và Hình: chữ đúng + ít nhất một chữ nhiễu (AB-Q2). */
export const ALPHABET_MIN_CHOICES = 2;

/**
 * Kiểm file chữ cái (spec `alphabet` §4.5): đủ 26 chữ A–Z, từ ví dụ hợp lệ, màn có mã `<vùng>-abc<n>` không trùng với nhau
 * và với màn vùng (`regionLevelIds`), chỉ dùng trò chữ cái và chữ có trong file, mỗi màn có đủ chữ để chọn. Nét tô kiểm ở
 * `validateLetterStrokes` (việc 3).
 */
export function validateAlphabet(file: AlphabetFile, regionLevelIds: ReadonlySet<string> = new Set()): string[] {
  const errors: string[] = [];
  const where = `alphabet/${file.regionId}`;
  if (file.status !== undefined && !REGION_STATUSES.includes(file.status))
    errors.push(`${where}: status phải là draft hoặc reviewed`);
  const uppers = file.letters.map((l) => l.upper);
  const expected = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));
  if (uppers.join('') !== expected.join('')) errors.push(`${where}: phải có đủ 26 chữ A–Z theo thứ tự, không trùng`);
  const emojis = new Set<string>();
  for (const l of file.letters) {
    const lw = `${where}/${l.upper}`;
    if (l.lower !== (l.upper ?? '').toLowerCase())
      errors.push(`${lw}: chữ thường phải là "${(l.upper ?? '').toLowerCase()}"`);
    const term = l.word?.term?.trim().toLowerCase() ?? '';
    const lower = (l.upper ?? '').toLowerCase();
    const inside = LETTER_WORD_INSIDE.has(l.upper);
    if (!(inside ? term.includes(lower) : term.startsWith(lower)))
      errors.push(`${lw}: từ ví dụ "${l.word?.term ?? ''}" phải ${inside ? 'chứa' : 'bắt đầu bằng'} ${lower}`);
    if (!l.word?.emoji) errors.push(`${lw}: thiếu emoji`);
    else if (emojis.has(l.word.emoji)) errors.push(`${lw}: emoji ${l.word.emoji} trùng chữ khác`);
    else emojis.add(l.word.emoji);
    if (!l.word?.meaningVi?.trim()) errors.push(`${lw}: thiếu nghĩa tiếng Việt`);
  }

  const known = new Set(uppers);
  const ids = new Set<string>();
  const learned = new Set<string>();
  const prefix = `${file.regionId}-abc`;
  for (const level of file.levels) {
    const lw = `${where}/${level.id}`;
    if (!level.id.startsWith(prefix) || !/^\d+$/.test(level.id.slice(prefix.length)))
      errors.push(`${lw}: id màn phải dạng "${file.regionId}-abc<số>"`);
    if (ids.has(level.id) || regionLevelIds.has(level.id)) errors.push(`${lw}: trùng id`);
    ids.add(level.id);
    if (!isAlphabetGame(level.game)) errors.push(`${lw}: trò ${level.game} không phải trò chữ cái`);
    if (level.letterCase !== undefined && (level.letterCase !== 'lower' || level.game !== 'find'))
      errors.push(`${lw}: letterCase chỉ được là lower ở màn find`);
    const letters = level.letters ?? [];
    if (letters.length === 0) errors.push(`${lw}: chưa có chữ`);
    if (new Set(letters).size !== letters.length) errors.push(`${lw}: trùng chữ`);
    for (const u of letters) {
      if (!known.has(u)) errors.push(`${lw}: chữ "${u}" không có trong file`);
      else learned.add(u);
    }
    // Chữ nhiễu lấy từ chữ của màn và chữ đã học trước (design §7.2)
    if ((level.game === 'find' || level.game === 'picture') && learned.size < ALPHABET_MIN_CHOICES)
      errors.push(`${lw}: cần ít nhất ${ALPHABET_MIN_CHOICES} chữ đã học để chọn`);
  }
  return errors;
}

/** Số ô của phòng (phase-2 P2-Q26: "khoảng 6–9 ô"). */
export const DECOR_SLOT_RANGE = { min: 6, max: 9 } as const;

/** Mã ô: chữ thường, số, gạch nối; không trùng được khoá `updatedAt` / `updatedBy` của `decor.room`. */
const DECOR_SLUG = /^[a-z][a-z0-9-]*$/;

/**
 * Kiểm `data/decor.json` (phase-2 design §7.1): 6–9 ô, mã ô dạng slug không trùng, có tên; mỗi đồ có mã `<vùng>-<nguồn>`
 * không trùng, vùng có thật (`regionIds`), nguồn `region` / `boss` / `bonus`, emoji không trùng đồ khác, tên, ô có thật; mỗi
 * vùng có đồ thì đủ ba nguồn (D-1); ô nào cũng có ít nhất một đồ. Đồ của tuần (learning-loop LL-Q12) mã `week-<n>`, không
 * có vùng.
 */
export function validateDecor(file: DecorFile, regionIds: ReadonlySet<string>): string[] {
  const errors: string[] = [];
  const { min, max } = DECOR_SLOT_RANGE;
  if (file.slots.length < min || file.slots.length > max) errors.push(`decor: phòng cần ${min}–${max} ô`);
  const slots = new Set<string>();
  for (const slot of file.slots) {
    const where = `decor/ô ${slot.id}`;
    if (!DECOR_SLUG.test(slot.id)) errors.push(`${where}: mã ô chỉ dùng chữ thường, số, gạch nối`);
    if (slots.has(slot.id)) errors.push(`${where}: trùng mã ô`);
    slots.add(slot.id);
    if (!slot.nameVi?.trim()) errors.push(`${where}: thiếu tên tiếng Việt`);
  }

  const ids = new Set<string>();
  const emojis = new Set<string>();
  const used = new Set<string>();
  const sourcesOf = new Map<string, Set<string>>();
  for (const item of file.items) {
    const where = `decor/${item.id}`;
    const week = item.source === WEEK_DECOR_SOURCE;
    if (week ? !WEEK_DECOR_ID.test(item.id) : item.id !== `${item.regionId}-${item.source}`)
      errors.push(week ? `${where}: mã đồ của tuần phải là "week-<số>"` : `${where}: mã đồ phải là "<vùng>-<nguồn>"`);
    if (ids.has(item.id)) errors.push(`${where}: trùng mã đồ`);
    ids.add(item.id);
    if (week) {
      if (item.regionId !== undefined) errors.push(`${where}: đồ của tuần không thuộc vùng nào`);
    } else {
      if (!regionIds.has(item.regionId)) errors.push(`${where}: không có vùng ${item.regionId}`);
      if (!(DECOR_SOURCES as readonly string[]).includes(item.source))
        errors.push(`${where}: nguồn phải là region, boss, bonus hoặc week`);
      sourcesOf.set(item.regionId, (sourcesOf.get(item.regionId) ?? new Set()).add(item.source));
    }
    // So không kể U+FE0F: `🖼️` và `🖼` là một hình
    const bare = item.emoji?.replace(/\uFE0F/g, '').trim();
    if (!bare) errors.push(`${where}: thiếu emoji`);
    else if (emojis.has(bare)) errors.push(`${where}: emoji ${item.emoji} trùng đồ khác`);
    else emojis.add(bare);
    if (!item.nameVi?.trim()) errors.push(`${where}: thiếu tên tiếng Việt`);
    if (!slots.has(item.slot)) errors.push(`${where}: không có ô ${item.slot}`);
    used.add(item.slot);
    if (item.art !== undefined && !item.art.trim()) errors.push(`${where}: art rỗng`);
  }
  for (const [regionId, sources] of sourcesOf) {
    const missing = DECOR_SOURCES.filter((s) => !sources.has(s));
    if (missing.length > 0) errors.push(`decor/${regionId}: thiếu đồ ${missing.join(', ')}`);
  }
  for (const slot of slots) if (!used.has(slot)) errors.push(`decor/ô ${slot}: chưa có đồ nào`);
  return errors;
}
