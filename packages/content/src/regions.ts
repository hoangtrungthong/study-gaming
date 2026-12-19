import enA1 from '../data/regions/en/A1.json' with { type: 'json' };
import jaN5 from '../data/regions/ja/N5.json' with { type: 'json' };
import itKids from '../data/regions/it/kids.json' with { type: 'json' };
import enSentences from '../data/sentences/en.json' with { type: 'json' };
import jaSentences from '../data/sentences/ja.json' with { type: 'json' };
import mazeData from '../data/mazes.json' with { type: 'json' };
import alphabetEn from '../data/alphabet/en.json' with { type: 'json' };
import chessRegions from '../data/board/chess/regions.json' with { type: 'json' };
import xiangqiRegions from '../data/board/xiangqi/regions.json' with { type: 'json' };
import type { BoardIslandFile } from './board/types.js';
import { contentOverlay } from './contentOverlay.js';
import { deckOf } from './decks.js';
import {
  ALPHABET_GAMES,
  BOARD_GAMES,
  type AlphabetFile,
  type AnyRegion,
  type BoardIsland,
  type BoardRegion,
  type Deck,
  type GameKind,
  type IslandId,
  type LearnItem,
  type Level,
  type MazeLevel,
  type Region,
  type Sentence,
  type SentenceDeck,
  type Subject,
  type Topic,
} from './types.js';

/** IT chưa có câu cho Xếp Câu ở vùng 1–2. */
export const sentenceDecks: Partial<Record<Subject, SentenceDeck>> = {
  en: enSentences as SentenceDeck,
  ja: jaSentences as SentenceDeck,
};

/** Thứ tự tầng của mỗi đảo, tên theo spec `content-sources` (CEFR, JLPT, cấp IT tự đặt). MVP: một tầng mỗi đảo. */
export const TIERS: Record<Subject, string[]> = {
  en: ['A1'],
  ja: ['N5'],
  it: ['kids'],
};

/**
 * Tên tiếng Việt của mọi tầng dự kiến (CC-25), kể cả tầng chưa có trong `TIERS`. Tomo đọc tên này; nút tầng của đảo
 * tiếng Anh / tiếng Nhật ghép thêm mã (`tierLabel`).
 */
export const TIER_NAMES_VI: Record<string, string> = {
  A1: 'Khởi đầu',
  A2: 'Sơ cấp',
  B1: 'Trung cấp',
  B2: 'Trung cao cấp',
  N5: 'Khởi đầu',
  N4: 'Sơ cấp',
  N3: 'Trung cấp',
  kids: 'Trẻ em',
  school: 'Phổ thông',
  intro: 'Nhập môn',
  pro: 'Chuyên nghiệp',
};

/** Tên tiếng Việt của tầng (lời Tomo, nhãn đọc màn hình); tầng chưa có tên thì giữ mã. */
export function tierNameVi(tier: string): string {
  return TIER_NAMES_VI[tier] ?? tier;
}

/** Chữ trên nút tầng (CC-25): "A1 · Khởi đầu" ở đảo tiếng Anh / tiếng Nhật; đảo IT chỉ có tên tiếng Việt. */
export function tierLabel(subject: Subject, tier: string): string {
  const name = tierNameVi(tier);
  return subject === 'it' || name === tier ? name : `${tier} · ${name}`;
}

export function tiersOf(subject: Subject): string[] {
  return TIERS[subject];
}

/** Tầng duy nhất của đảo cờ (spec `chess` design §2.2): đảo cờ không chia tầng. */
export const BOARD_TIER = 'base';

/** Tầng của vùng; thiếu `tier` là tầng đầu của đảo. Vùng cờ luôn ở `BOARD_TIER`. */
export function regionTier(region: AnyRegion): string {
  if ('island' in region) return BOARD_TIER;
  return region.tier ?? TIERS[region.subject][0]!;
}

let draftsShown = false;

/**
 * Chế độ xem trước vùng `draft` cho chủ sản phẩm duyệt (chỉ bản dev / xem thử build với `VITE_SHOW_DRAFTS=1`,
 * `apps/game/src/preview/draftPreview.ts`): bật thì các hàm "người chơi thấy" coi vùng `draft` như đã duyệt và mọi màn của
 * vùng `draft` mở sẵn (`tierStates`). Mặc định tắt; máy chủ và bản phát hành không bao giờ bật.
 */
export function showDraftRegions(on: boolean): void {
  draftsShown = on;
}

/** Đang ở chế độ xem trước vùng `draft` (`showDraftRegions`). */
export function draftRegionsShown(): boolean {
  return draftsShown;
}

/** Vùng chưa duyệt (`status: 'draft'`, CC-23). */
export function isDraftRegion(region: AnyRegion): boolean {
  return region.status === 'draft';
}

/** Người chơi thấy vùng này: đã duyệt (thiếu `status` là `reviewed`), hoặc đang xem trước bản nháp. */
function regionShown(region: AnyRegion): boolean {
  // So với `reviewed` (không phải "khác draft"): `status` gõ sai thì vùng vẫn ẩn
  return draftsShown || (region.status ?? 'reviewed') === 'reviewed';
}

/** Các vùng người chơi thấy ở một tầng: bỏ vùng `draft` (thiếu `status` là `reviewed`), trừ khi `showDraftRegions(true)`. */
export function regionsOf(subject: Subject, tier: string, list: Region[] = regionsOfSubject(subject)): Region[] {
  return visibleRegions(list, tier);
}

/** Vùng người chơi thấy của một tầng trong `list` (như `regionsOf`), cho vùng của đảo bất kỳ, kể cả đảo cờ. */
export function visibleRegions<R extends AnyRegion>(list: readonly R[], tier: string): R[] {
  return list.filter((r) => regionTier(r) === tier && regionShown(r));
}

/** File vùng của một tầng: `data/regions/<môn>/<tầng>.json`. */
export interface TierFile {
  regions: Region[];
}

/**
 * Vùng theo tầng (CS-Q18: vẫn import tĩnh ở đợt 2; tách chunk theo tầng khi có tầng thứ hai). Thêm tầng thì thêm file
 * `regions/<môn>/<tầng>.json` và khai báo ở đây cùng `TIERS`.
 */
export const TIER_FILES: Record<Subject, Record<string, TierFile>> = {
  en: { A1: enA1 as TierFile },
  ja: { N5: jaN5 as TierFile },
  it: { kids: itKids as TierFile },
};

/** Gộp vùng các tầng của một đảo theo thứ tự `tiers`; tầng chưa có file thì bỏ qua, file không thuộc `tiers` bị bỏ. */
export function mergeTiers(tiers: readonly string[], files: Record<string, TierFile>): Region[] {
  return tiers.flatMap((tier) => files[tier]?.regions ?? []);
}

/** Vùng đóng gói trong app (mọi tầng). Chỗ cần thấy cả vùng của gói nội dung tải về đọc `regionsOfSubject` / `allRegions`. */
export const regions: Record<Subject, Region[]> = {
  en: mergeTiers(TIERS.en, TIER_FILES.en),
  ja: mergeTiers(TIERS.ja, TIER_FILES.ja),
  it: mergeTiers(TIERS.it, TIER_FILES.it),
};

/** Vùng hiệu lực của đảo (kể cả `draft`): vùng đóng gói đã gộp gói nội dung tải về (engagement design §8.6). */
export function regionsOfSubject(subject: Subject): Region[] {
  return allRegions()[subject];
}

/** Vùng hiệu lực của mọi đảo (`regionsOfSubject`). */
export function allRegions(): Record<Subject, Region[]> {
  return contentOverlay()?.regions ?? regions;
}

/**
 * File vùng của hai đảo cờ (`data/board/<đảo>/regions.json`, spec `chess` design §3.1). Đọc ở đây chứ không qua
 * `board/data.ts`: máy chủ nhập file này mà không được nhập `board/` (design §1); `board/data.ts` dùng lại hằng này.
 */
export const boardIslandFiles: Readonly<Record<BoardIsland, BoardIslandFile>> = {
  chess: chessRegions as BoardIslandFile,
  xiangqi: xiangqiRegions as BoardIslandFile,
};

/**
 * Vùng của một file vùng cờ. Trạng thái ở gốc file cũng tính (design §3.1): file còn `draft` thì mọi vùng coi là `draft`, để
 * vùng quên ghi `status` (thiếu là `reviewed`) không lộ ra cho người chơi.
 */
export function boardFileRegions(file: BoardIslandFile): BoardRegion[] {
  return file.status === 'reviewed' ? file.regions : file.regions.map((r) => ({ ...r, status: 'draft' }));
}

/**
 * Vùng của hai đảo cờ (kể cả `draft`), theo `boardIslandFiles`. Đảo cờ không vào gói nội dung tải về (CH-Q22), nên không đi
 * qua `contentOverlay`.
 */
export const boardRegions: Readonly<Record<BoardIsland, BoardRegion[]>> = {
  chess: boardFileRegions(boardIslandFiles.chess),
  xiangqi: boardFileRegions(boardIslandFiles.xiangqi),
};

/** Vùng hiệu lực của mọi đảo, cả đảo bộ từ (`allRegions`) và đảo cờ (`boardRegions`). */
export function allIslandRegions(): Record<IslandId, AnyRegion[]> {
  return { ...allRegions(), ...boardRegions };
}

/** Bộ câu hiệu lực của đảo: bộ câu đóng gói cộng câu của gói nội dung tải về. */
export function sentenceDeckOf(subject: Subject): SentenceDeck | undefined {
  const overlay = contentOverlay();
  return overlay ? overlay.sentenceDecks[subject] : sentenceDecks[subject];
}

/** Vùng người chơi thấy của cả đảo (mọi tầng): bỏ vùng `draft` chưa duyệt (CS-11), trừ khi `showDraftRegions(true)`. */
export function playableRegions(subject: Subject, list: Region[] = regionsOfSubject(subject)): Region[] {
  return list.filter(regionShown);
}

/**
 * Bộ từ người chơi được thấy: bỏ thẻ chỉ có ở vùng `draft` (chưa duyệt, CS-11), để các chỗ dùng cả bộ từ (chữ ví dụ của
 * Vẽ Kana, đáp án nhiễu của Nghe Chọn, màn không có từ) không đọc thẻ chưa duyệt. Thẻ chưa vào vùng nào vẫn giữ (CK-10).
 */
export function playableDeck(
  subject: Subject,
  deck: Deck = deckOf(subject),
  list: Region[] = regionsOfSubject(subject),
): Deck {
  const ids = (rs: Region[]) =>
    new Set(rs.flatMap((r) => r.levels.flatMap((l) => [...(l.items ?? []), ...(l.newWords ?? [])])));
  const shown = ids(playableRegions(subject, list));
  const draft = ids(list.filter((r) => r.status === 'draft'));
  const items = deck.items.filter((i) => shown.has(i.id) || !draft.has(i.id));
  return items.length === deck.items.length ? deck : { ...deck, items };
}

export const mazes: MazeLevel[] = (mazeData as { mazes: MazeLevel[] }).mazes;

/** Trò chữ cái (Tô Chữ, Tìm Chữ, Chữ và Hình): chỉ chơi qua màn chữ cái, không ở màn vùng hay Chơi tự do. */
export function isAlphabetGame(game: GameKind): boolean {
  return (ALPHABET_GAMES as readonly GameKind[]).includes(game);
}

/** Trò cờ (`BOARD_GAMES`): chỉ ở màn của đảo cờ. */
export function isBoardGame(game: GameKind): boolean {
  return (BOARD_GAMES as readonly GameKind[]).includes(game);
}

/**
 * Trò của một góc riêng (phase-2 design §2.2): ba trò chữ cái (góc chữ cái) và Luyện gõ (góc Luyện Gõ). Không ở màn vùng,
 * không ở Chơi tự do.
 */
export function isCornerGame(game: GameKind): boolean {
  return isAlphabetGame(game) || game === 'typing';
}

/** File chữ cái theo môn (spec `alphabet` §4): màn chữ cái nằm ngoài `region.levels`, hiện ở đầu vùng `regionId`. */
export const alphabets: Partial<Record<Subject, AlphabetFile>> = { en: alphabetEn as AlphabetFile };

/** Người chơi thấy file chữ cái: đã duyệt (thiếu `status` là `reviewed`), hoặc đang xem trước bản nháp. */
export function alphabetShown(file: AlphabetFile): boolean {
  return draftsShown || (file.status ?? 'reviewed') === 'reviewed';
}

/**
 * Vùng chứa màn chữ cái nếu người chơi chơi được chúng: file chữ cái và vùng `regionId` đều hiện (đã duyệt hoặc xem
 * trước); không thì `undefined`. Dùng chung cho `findPlayableLevel` và `alphabetStates` để hai nơi không lệch nhau.
 */
export function alphabetHost(
  file: AlphabetFile,
  all: Partial<Record<IslandId, readonly AnyRegion[]>> = allRegions(),
): AnyRegion | undefined {
  const region = Object.values(all)
    .flat()
    .find((r) => r.id === file.regionId);
  return region && alphabetShown(file) && regionShown(region) ? region : undefined;
}

/**
 * Trò nào dùng được ở môn nào (Vẽ Kana, Ghép Bộ Kanji chỉ tiếng Nhật, Đưa Bit Về Nhà, Đèn Nhị Phân và Phòng Lắp Máy chỉ IT,
 * Xếp Câu không có ở IT, trò chữ cái chỉ tiếng Anh).
 */
export function gameAllowed(game: GameKind, subject: Subject): boolean {
  // Trò cờ chỉ có ở đảo cờ (spec `chess` design §7.1)
  if (isBoardGame(game)) return false;
  if (isAlphabetGame(game)) return subject === 'en';
  if (game === 'kana') return subject === 'ja';
  if (game === 'maze' || game === 'binary' || game === 'assemble') return subject === 'it';
  if (game === 'sentence') return subject !== 'it';
  // Điền Chỗ Trống dùng câu Xếp Câu nên cũng không có ở IT
  if (game === 'blank') return subject !== 'it';
  if (game === 'network') return subject === 'it';
  if (game === 'bug') return subject === 'it';
  if (game === 'kanji') return subject === 'ja';
  // Dọn Kho Của Byte chia thẻ theo nhóm IT (phần cứng, phần mềm…), phase-2 design §4.2 I5
  if (game === 'sort') return subject === 'it';
  if (game === 'story') return subject === 'en';
  if (game === 'bakery') return subject === 'ja';
  // Thư Viện Bay là trò của đảo tiếng Anh (phase-2 design §4.2, E1)
  if (game === 'library') return subject === 'en';
  return true;
}

/** Màn tìm được và vùng chứa nó (vùng bộ từ hoặc vùng cờ). */
export interface FoundLevel {
  region: AnyRegion;
  level: Level;
}

/** Tìm màn theo mã trong vùng của mọi đảo, kể cả đảo cờ (spec `chess` design §2.2). */
export function findLevel(
  levelId: string,
  all: Partial<Record<IslandId, readonly AnyRegion[]>> = allIslandRegions(),
): FoundLevel | undefined {
  for (const list of Object.values(all)) {
    for (const region of list) {
      const level = region.levels.find((l) => l.id === levelId);
      if (level) return { region, level };
    }
  }
  return undefined;
}

/**
 * Màn người chơi được mở: như `findLevel` nhưng bỏ màn thuộc vùng `draft` (chưa duyệt, CS-11), để mã màn cũ / lối tắt
 * không mở được màn chưa duyệt.
 */
export function findPlayableLevel(
  levelId: string,
  all: Partial<Record<IslandId, readonly AnyRegion[]>> = allIslandRegions(),
  alpha: Partial<Record<Subject, AlphabetFile>> = alphabets,
): FoundLevel | undefined {
  const found = findLevel(levelId, all);
  if (found) return regionShown(found.region) ? found : undefined;
  // Màn chữ cái: thuộc vùng `regionId` của file chữ cái; file hoặc vùng `draft` thì không mở được (trừ xem trước)
  for (const file of Object.values(alpha)) {
    const level = file.levels.find((l) => l.id === levelId);
    const region = level && alphabetHost(file, all);
    if (region) return { region, level };
  }
  return undefined;
}

/** Trò chơi dựa trên bộ từ vựng. */
export const ITEM_GAMES: GameKind[] = [
  'match',
  'rain',
  'star',
  'listen',
  'memory',
  'write',
  'truefalse',
  'sort',
  'library',
];

/** Dọn Kho Của Byte (I5) cần thẻ của ít nhất 2 nhóm chủ đề: một giỏ thì không có gì để chia. */
export const SORT_MIN_TOPICS = 2;

/** Các nhóm chủ đề khác nhau của các từ, theo thứ tự gặp; từ không có `topic` (không bắt buộc) bị bỏ qua. */
export function itemTopics(items: readonly LearnItem[]): Topic[] {
  return [...new Set(items.flatMap((i) => (i.topic ? [i.topic] : [])))];
}

/** Thư Viện Bay (E1) cần từ của ít nhất 2 nhóm: một nhóm để tìm, nhóm khác làm sách nhiễu. */
export const LIBRARY_MIN_TOPICS = 2;

/** Nhóm không dùng ở Thư Viện Bay (đề xuất): từ chức năng (the, and…) không có hình, trẻ khó đoán nhóm. */
const LIBRARY_SKIP: readonly Topic[] = ['function'];

/** Từ dùng được ở Thư Viện Bay: có nhóm chủ đề (`topic` không bắt buộc) và không thuộc nhóm bị bỏ. */
export function libraryItems(items: readonly LearnItem[]): LearnItem[] {
  return items.filter((i) => i.topic !== undefined && !LIBRARY_SKIP.includes(i.topic));
}

/** Các nhóm khác nhau của những từ dùng được ở Thư Viện Bay, theo thứ tự gặp. */
export function libraryTopics(items: readonly LearnItem[]): Topic[] {
  return [...new Set(libraryItems(items).map((i) => i.topic!))];
}

const byId = <T extends { id: string }>(list: readonly T[], ids: readonly string[] | undefined): T[] =>
  (ids ?? []).map((id) => list.find((x) => x.id === id)).filter((x): x is T => x !== undefined);

export function levelItems(subject: Subject, level: Level): LearnItem[] {
  return byId(deckOf(subject).items, level.items);
}

export function levelNewWords(subject: Subject, level: Level): LearnItem[] {
  return byId(deckOf(subject).items, level.newWords);
}

export function levelSentences(subject: Subject, level: Level): Sentence[] {
  return byId(sentenceDeckOf(subject)?.sentences ?? [], level.sentences);
}

export function levelMaze(level: Level): MazeLevel | undefined {
  return mazes.find((m) => m.id === level.maze);
}

/** Đuôi id của màn gộp cả đảo (`en-match-all`): kết quả chơi màn này không gắn với màn thật nào. */
export const ISLAND_LEVEL_SUFFIX = '-all';

/** Gộp nội dung các màn cùng trò thành một màn, không trùng; mê cung, bản đồ mạng, hình máy, truyện lấy cái đầu tiên. */
function mergeLevels(id: string, game: GameKind, levels: Level[]): Level {
  const uniq = (key: 'items' | 'newWords' | 'sentences' | 'kana' | 'kanjiSet' | 'snippets' | 'dialogues') => [
    ...new Set(levels.flatMap((l) => l[key] ?? [])),
  ];
  const all: Level = { id, game };
  if (levels.some((l) => l.items)) all.items = uniq('items');
  if (levels.some((l) => l.newWords)) all.newWords = uniq('newWords');
  if (levels.some((l) => l.sentences)) all.sentences = uniq('sentences');
  if (levels.some((l) => l.kana)) all.kana = uniq('kana');
  if (levels.some((l) => l.kanjiSet)) all.kanjiSet = uniq('kanjiSet');
  const maze = levels.find((l) => l.maze)?.maze;
  if (maze) all.maze = maze;
  const network = levels.find((l) => l.network)?.network;
  if (network) all.network = network;
  if (levels.some((l) => l.snippets)) all.snippets = uniq('snippets');
  const board = levels.find((l) => l.board)?.board;
  if (board) all.board = board;
  if (levels.some((l) => l.dialogues)) all.dialogues = uniq('dialogues');
  const story = levels.find((l) => l.story)?.story;
  if (story) all.story = story;
  return all;
}

/** Toàn bộ nội dung một trò của đảo (lối vào tạm khi chưa có bản đồ vùng): gộp mọi màn cùng trò, không trùng. */
export function islandContent(subject: Subject, game: GameKind, list: Region[] = playableRegions(subject)): Level {
  const levels = list.flatMap((r) => r.levels).filter((l) => l.game === game);
  const all = mergeLevels(`${subject}-${game}${ISLAND_LEVEL_SUFFIX}`, game, levels);
  // Trò dùng từ vựng mà đảo chưa có màn nào: dùng cả bộ từ của đảo.
  if (levels.length === 0 && ITEM_GAMES.includes(game)) all.items = deckOf(subject).items.map((i) => i.id);
  return all;
}

/** Đuôi id của màn Chơi tự do (`en-match-free`): không ghi sao cho màn thật nào (CC-22). */
export const FREE_PLAY_SUFFIX = '-free';

/**
 * Nội dung Chơi tự do của một trò (CC-22): gộp các màn đã mở của đảo có trò này. Chưa mở màn nào thì coi như đã mở màn 1.
 * Không có màn đã mở nào cùng trò: trò từ vựng dùng mọi từ của các màn đã mở; trò cần nội dung riêng (câu, kana, mê cung)
 * trả `null` = trò hiện nhưng khoá, không lấy nội dung của màn chưa mở (CC-24). Không có gì để chơi cũng trả `null`; Dọn
 * Kho còn cần từ của ít nhất `SORT_MIN_TOPICS` nhóm, Thư Viện Bay `LIBRARY_MIN_TOPICS` nhóm.
 */
export function freePlayContent(
  subject: Subject,
  game: GameKind,
  openLevelIds: Iterable<string>,
  list: Region[] = playableRegions(subject),
): Level | null {
  const level = freePlayLevel(subject, game, openLevelIds, list);
  // Dọn Kho: từ đã mở chưa đủ 2 nhóm thì chưa chơi được (khoá như trò chưa mở)
  if (level && game === 'sort' && itemTopics(levelItems(subject, level)).length < SORT_MIN_TOPICS) return null;
  // Thư Viện Bay: từ đã mở chưa đủ 2 nhóm thì chưa chơi được (khoá như trò chưa mở)
  if (level && game === 'library' && libraryTopics(levelItems(subject, level)).length < LIBRARY_MIN_TOPICS) return null;
  return level;
}

function freePlayLevel(subject: Subject, game: GameKind, openLevelIds: Iterable<string>, list: Region[]): Level | null {
  const id = `${subject}-${game}${FREE_PLAY_SUFFIX}`;
  const island = list.flatMap((r) => r.levels);
  const open = new Set(openLevelIds);
  const opened = island.filter((l) => open.has(l.id));
  if (opened.length === 0) opened.push(...island.slice(0, 1));
  const same = opened.filter((l) => l.game === game);
  if (same.length > 0) return mergeLevels(id, game, same);
  // Đèn Nhị Phân sinh số trong luật (phase-2 design §4.2), không cần nội dung của màn nào: luôn chơi được
  if (game === 'binary') return { id, game };
  if (!ITEM_GAMES.includes(game)) return null;
  const words = [...new Set(opened.flatMap((l) => [...(l.items ?? []), ...(l.newWords ?? [])]))];
  return words.length > 0 ? { id, game, items: words } : null;
}

/**
 * Đảo có nội dung cho trò khi đã mở mọi màn người chơi thấy (phase-2 B-4): không có thì trò không hiện ở Chơi tự do (vd. trò
 * chỉ có khuôn, nội dung chờ tầng sau), khác với trò hiện mà khoá vì chưa mở màn (`freePlayContent` trả `null`).
 */
export function freePlayHasContent(
  subject: Subject,
  game: GameKind,
  list: Region[] = playableRegions(subject),
): boolean {
  const all = list.flatMap((r) => r.levels.map((l) => l.id));
  return freePlayContent(subject, game, all, list) !== null;
}

/** Mọi mê cung của đảo theo thứ tự màn: lối vào tạm chơi lần lượt từng mê cung (CC-25). */
export function islandMazes(subject: Subject, list: Region[] = playableRegions(subject)): string[] {
  return list.flatMap((r) => r.levels).flatMap((l) => (l.maze ? [l.maze] : []));
}
