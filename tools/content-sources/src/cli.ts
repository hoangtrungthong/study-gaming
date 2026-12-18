import {
  decks,
  regions,
  sentenceDecks,
  TIERS,
  type AssemblyFile,
  type BugFile,
  type Deck,
  type KanaStrokes,
  type MazeLevel,
  type NetworkFile,
  type Region,
  type SentenceDeck,
  type StoryFile,
  type Subject,
} from '@study/content';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_PER_REGION,
  REGION_THEMES,
  mergePuzzles,
  pickPuzzles,
  readLichessCsv,
  type PuzzleFile,
} from './board/lichess';
import { buildTier, parseTopics, type TierSources } from './buildTiers';
import { renderReport, runChecks, type CheckContent } from './check';
import { applyExamples, buildCredits, chooseExamples, type ExampleFile } from './examples';
import type { Runner } from './decompress';
import { fetchSources, httpFetcher, type Fetcher } from './fetch';
import { formatJson } from './json';
import { loadCheckSources } from './load';
import { PACK_COMMANDS, packCommand, type PackCommand } from './packCli';
import { parseLock, serializeLock } from './lock';
import { readSource } from './read';
import { planRelease, type TierFile } from './release';
import {
  buildReviewSheet,
  formatRegionNumbers,
  parseRegionNumbers,
  renderReviewCsv,
  renderReviewMarkdown,
} from './reviewSheet';
import { parseCefrj } from './parse/cefrj';
import { parseGdpt } from './parse/gdpt';
import { parseNgsl } from './parse/ngsl';
import { parseTatoebaCc0, parseTatoebaLinks, parseTatoebaSentences, usableSentences } from './parse/tatoeba';
import { parseWallerKanji, parseWallerVocab } from './parse/waller';
import { SOURCES, selectSources } from './sources';
import { tagCefr, tagJlpt, type TagResult } from './tagLevels';

export interface CliDeps {
  /** `tools/content-sources/`. */
  baseDir: string;
  repoRoot: string;
  fetcher: Fetcher;
  /** Ngày hôm nay, yyyy-mm-dd. */
  today: string;
  log: (line: string) => void;
  content?: CheckContent;
  run?: Runner;
  /** Biến môi trường (lệnh ký gói đọc `PACK_SIGNING_KEY`). */
  env?: Record<string, string | undefined>;
  /** Đồng hồ (giờ ghi vào gói / danh mục); thiếu thì giờ máy. */
  now?: () => Date;
}

const HELP = `Dùng:
  pnpm content-sources fetch [--update] [tên nguồn | nhóm ...]   tải nguồn vào .cache/, ghi sources.lock.json
  pnpm content-sources tag-levels                                gắn cefr / jlpt cho từ MVP từ CEFR-J / Waller
  pnpm content-sources build-tiers <môn> <tầng> [--regions N] [--dry-run]  nối vùng draft + xoay trò mới vào vùng draft
  pnpm content-sources examples <en|ja>                          câu Tatoeba cho thẻ còn trống ví dụ + credits.json
  pnpm content-check                                             đối chiếu → docs/content-review/<ngày>.md
  pnpm content-sources review-sheet [en|ja|it ...] [--regions 3-5]  bảng duyệt vùng draft → docs/content-review/draft-<môn>.md, .csv
  pnpm content-sources release <môn> <vùng ...>                  phát hành lô đã duyệt: status reviewed + nối released-level-ids.json
  pnpm content-sources lichess-puzzles [<csv.zst>] [--region chess-r7] [--per-region 40]  lọc câu đố Lichess → data/board/chess/puzzles.json
  pnpm content-sources pack <môn> <vùng ...> --id <mã đợt> [--audio <thư mục>]  xuất gói nội dung → dist-packs/, nối data/packs.json
  pnpm content-sources pack-voice <giọng> --id <mã đợt> [--subject <môn>]  gói âm thanh của giọng bật thêm cho các gói đã phát
  pnpm content-sources pack-keygen <tệp khoá riêng> <tệp khoá công khai>  tạo cặp khoá ký gói (ghi ngoài repo)
  PACK_SIGNING_KEY=<tệp> pnpm content-sources pack-sign <mã gói>  ký dist-packs/<mã gói>/pack.json
  PACK_SIGNING_KEY=<tệp> pnpm content-sources catalog-sign       dựng và ký dist-packs/catalog.json từ data/packs.json
Nhóm: check, examples, it, frequency, board. Nguồn: ${SOURCES.map((s) => s.name).join(', ')}`;

/** Điểm vào của lệnh; trả về mã thoát. */
export async function main(argv: string[], deps: CliDeps): Promise<number> {
  const [command, ...args] = argv;
  if (command === 'fetch') return fetchCommand(args, deps);
  try {
    if (command === 'check') return checkCommand(deps);
    if (command === 'tag-levels') return tagCommand(deps);
    if (command === 'build-tiers') return buildTiersCommand(args, deps);
    if (command === 'examples') return examplesCommand(args, deps);
    if (command === 'review-sheet') return reviewSheetCommand(args, deps);
    if (command === 'release') return releaseCommand(args, deps);
    if (command === 'lichess-puzzles') return await lichessPuzzlesCommand(args, deps);
    if ((PACK_COMMANDS as readonly string[]).includes(command!)) return packCommand(command as PackCommand, args, deps);
  } catch (error) {
    deps.log((error as Error).message);
    return 1;
  }
  deps.log(HELP);
  return command === undefined || command === 'help' ? 0 : 1;
}

const cacheDir = (deps: CliDeps) => join(deps.baseDir, '.cache');
const lockPath = (deps: CliDeps) => join(deps.baseDir, 'sources.lock.json');
const readLock = (deps: CliDeps) =>
  parseLock(existsSync(lockPath(deps)) ? readFileSync(lockPath(deps), 'utf8') : undefined);

async function fetchCommand(args: string[], deps: CliDeps): Promise<number> {
  const update = args.includes('--update');
  let defs;
  try {
    defs = selectSources(args.filter((a) => a !== '--update'));
  } catch (error) {
    deps.log((error as Error).message);
    return 1;
  }
  const { lock, results } = await fetchSources({
    defs,
    baseDir: deps.baseDir,
    cacheDir: cacheDir(deps),
    lock: readLock(deps),
    fetcher: deps.fetcher,
    today: deps.today,
    update,
  });
  writeFileSync(lockPath(deps), serializeLock(lock, SOURCES));
  for (const r of results) deps.log(`${r.status.padEnd(10)} ${r.name}  ${r.message}`);
  return results.some((r) => r.status === 'changed') ? 1 : 0;
}

function sourceReader(deps: CliDeps) {
  const locked = new Map(readLock(deps).sources.map((e) => [e.name, e.sha256]));
  return (name: string) => {
    const def = SOURCES.find((s) => s.name === name);
    return def ? readSource(def, deps.baseDir, cacheDir(deps), deps.run, locked.get(name)) : undefined;
  };
}

/** Cả ba trang từ vựng Waller: thiếu một trang thì từ có ở nhiều cấp bị gắn nhầm cấp của trang có mặt. */
const WALLER_VOCAB = ['waller-n5-vocab', 'waller-n4-vocab', 'waller-n3-vocab'];

export const REPORT_NOTES = [
  'Cấp JLPT theo danh sách Waller là **ước lượng, không chính thức** (không có danh sách JLPT chính thức từ 2010, CS-3).',
  '`pnpm content-sources tag-levels` chỉ gắn `cefr` / `jlpt` khi nguồn ghi đúng một cấp; từ nguồn ghi nhiều cấp (mục 5) ' +
    'hoặc không có (mục 4) giữ nguyên để chủ sản phẩm chọn.',
  'Động từ đuôi ます được tra thêm dạng từ điển nhóm 2 (食べます → 食べる); động từ nhóm 1 / 3 chưa tra dạng từ điển.',
  'Nghĩa tiếng Việt chỉ so được tự động khi bộ en có từ cùng nghĩa (cầu nối); các dòng `review` cần người đọc.',
];

function checkCommand(deps: CliDeps): number {
  const content = deps.content ?? { decks, regions, sentenceDecks };
  const result = runChecks(content, loadCheckSources(sourceReader(deps)));
  const report = renderReport(result, { date: deps.today, lock: readLock(deps).sources, notes: REPORT_NOTES });
  const out = join(deps.repoRoot, 'docs', 'content-review', `${deps.today}.md`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, report);
  deps.log(`Đã ghi ${out}: ${result.findings.length} dòng cần xem, ${result.missing.length} phần thiếu nguồn.`);
  return 0;
}

/**
 * Bảng duyệt vùng draft (D-3): Markdown + CSV mỗi môn; không ghi môn không còn vùng draft. `--regions 3-5` (P2-C): chỉ các
 * vùng đó của mỗi môn đã chọn.
 */
function reviewSheetCommand(args: string[], deps: CliDeps): number {
  const content = deps.content ?? { decks, regions, sentenceDecks };
  const all = Object.keys(content.decks) as Subject[];
  const at = args.indexOf('--regions');
  const only = at >= 0 ? parseRegionNumbers(args.slice(at + 1, at + 2)) : undefined;
  if (at >= 0 && !only) {
    deps.log('--regions cần số vùng: 3, 3-5 hoặc 3,4 (số nguyên dương)');
    return 1;
  }
  const names = at >= 0 ? [...args.slice(0, at), ...args.slice(at + 2)] : args;
  const subjects = names.length ? (names as Subject[]) : all;
  const unknown = subjects.filter((s) => !all.includes(s));
  if (unknown.length) {
    deps.log(`Môn lạ: ${unknown.join(', ')} (có: ${all.join(', ')})`);
    return 1;
  }
  // Dựng bảng của mọi môn trước khi ghi: một môn thiếu vùng của lô thì báo lỗi mà không ghi bảng nào
  const sheets = subjects.map((subject) =>
    buildReviewSheet(subject, content.regions[subject], content.decks[subject], content.sentenceDecks[subject], only),
  );
  const dir = join(deps.repoRoot, 'docs', 'content-review');
  mkdirSync(dir, { recursive: true });
  for (const sheet of sheets) {
    const { subject } = sheet;
    if (!sheet.regions) {
      // Bảng cũ của môn đã duyệt xong không còn đúng: xoá để không ai duyệt nhầm
      for (const ext of ['md', 'csv']) rmSync(join(dir, `draft-${subject}.${ext}`), { force: true });
      deps.log(`${subject}: không còn vùng draft.`);
      continue;
    }
    writeFileSync(join(dir, `draft-${subject}.md`), renderReviewMarkdown(sheet, deps.today));
    writeFileSync(join(dir, `draft-${subject}.csv`), renderReviewCsv(sheet));
    deps.log(
      `${subject}: ${sheet.regions} vùng draft${only ? ` (vùng ${formatRegionNumbers(only)})` : ''}, ` +
        `${sheet.rows.length} dòng → docs/content-review/draft-${subject}.{md,csv}`,
    );
  }
  return 0;
}

/**
 * `release <môn> <vùng ...>` (phase-2 C-1): chủ sản phẩm đã duyệt bảng của lô thì chạy lệnh này để đổi `status: 'reviewed'`
 * và nối mã màn vào cuối `released-level-ids.json`. Kiểm trước (vùng có và còn draft, theo thứ tự, nội dung hợp lệ); có lỗi
 * thì không ghi file nào. Chỉ ghi vào `packages/content/data/` theo tên môn / tầng có sẵn trong `TIERS`.
 */
function releaseCommand(args: string[], deps: CliDeps): number {
  const [subject, ...rest] = args as [Subject, ...string[]];
  const numbers = parseRegionNumbers(rest);
  if (!subject || !Object.hasOwn(TIERS, subject) || !numbers) {
    deps.log(`Dùng: release <môn> <vùng ...>, môn là ${Object.keys(TIERS).join(' | ')}, vùng như 3 4 5 hoặc 3-5`);
    return 1;
  }
  const data = join(deps.repoRoot, 'packages', 'content', 'data');
  const tierFile = (t: string) => join(data, 'regions', subject, `${t}.json`);
  const tiers: TierFile[] = TIERS[subject]
    .filter((t) => existsSync(tierFile(t)))
    .map((tier) => ({ tier, regions: readJson<{ regions: Region[] }>(tierFile(tier)).regions }));
  const releasedPath = join(data, 'released-level-ids.json');
  const releasedFile = readJson<{ levelIds: string[] }>(releasedPath);
  const sentencePath = join(data, 'sentences', `${subject}.json`);
  const assemblyPath = join(data, 'assembly', `${subject}.json`);
  const bugPath = join(data, 'bugs', 'it.json');
  const networkPath = join(data, 'networks', 'it.json');
  const storiesPath = join(data, 'stories', 'en.json');
  const plan = planRelease({
    subject,
    numbers,
    tiers,
    released: releasedFile.levelIds,
    deck: readJson<Deck>(join(data, `${subject}.json`)),
    ...(existsSync(sentencePath) ? { sentences: readJson<SentenceDeck>(sentencePath) } : {}),
    mazes: readJson<{ mazes: MazeLevel[] }>(join(data, 'mazes.json')).mazes,
    kanaChars: new Set(readJson<{ kana: KanaStrokes[] }>(join(data, 'kana-strokes.json')).kana.map((k) => k.char)),
    ...(existsSync(assemblyPath) ? { assembly: readJson<AssemblyFile>(assemblyPath) } : {}),
    ...(existsSync(bugPath) ? { bugs: readJson<BugFile>(bugPath) } : {}),
    ...(existsSync(networkPath) ? { networks: readJson<NetworkFile>(networkPath) } : {}),
    ...(existsSync(storiesPath) ? { stories: readJson<StoryFile>(storiesPath) } : {}),
  });
  if (plan.errors.length) {
    for (const line of plan.errors) deps.log(`  ! ${line}`);
    deps.log(`${subject}: chưa phát hành, ${plan.errors.length} lỗi; không ghi file nào.`);
    return 1;
  }
  // Ghi hết ra file tạm rồi mới đổi tên: lỗi khi ghi (đĩa đầy, file bị khoá) thì chưa file thật nào bị đổi
  const writes: [string, string][] = [
    ...plan.changed.map((t): [string, string] => [tierFile(t.tier), formatJson({ regions: t.regions })]),
    [releasedPath, formatJson({ ...releasedFile, levelIds: plan.released })],
  ];
  for (const [path, text] of writes) writeFileSync(`${path}.tmp`, text);
  for (const [path] of writes) renameSync(`${path}.tmp`, path);
  deps.log(
    `${subject}: đã phát hành ${plan.regionIds.join(', ')} (status reviewed), nối ${plan.levelIds.length} mã màn vào ` +
      'released-level-ids.json.',
  );
  deps.log(
    'Tiếp theo: pnpm twemoji (emoji của vùng mới), pnpm --filter @study/content test, pnpm content-check, ' +
      'pnpm speech-list (âm thanh vùng mới).',
  );
  return 0;
}

function tagCommand(deps: CliDeps): number {
  const read = sourceReader(deps);
  const sources = loadCheckSources(read);
  if (!sources.cefrj || !sources.waller || WALLER_VOCAB.some((name) => read(name) === undefined)) {
    deps.log('Thiếu nguồn: chạy pnpm content-sources fetch check trước.');
    return 1;
  }
  const dataDir = join(deps.repoRoot, 'packages', 'content', 'data');
  const apply = (file: string, tagger: (deck: Deck) => TagResult) => {
    const path = join(dataDir, file);
    const result = tagger(JSON.parse(readFileSync(path, 'utf8')) as Deck);
    writeFileSync(path, formatJson(result.deck));
    deps.log(
      `${file}: gắn ${result.tagged.length}, nhiều cấp ${result.ambiguous.length}, không có ${result.notFound.length}`,
    );
    for (const line of result.tagged) deps.log(`  + ${line}`);
    for (const line of result.ambiguous) deps.log(`  ? ${line}`);
    for (const line of result.notFound) deps.log(`  - ${line}`);
  };
  apply('en.json', (deck) => tagCefr(deck, sources.cefrj!));
  apply('ja.json', (deck) => tagJlpt(deck, sources.waller!));
  return 0;
}

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;

/** Đọc nguồn cần cho một tầng; thiếu nguồn bắt buộc thì báo lỗi. */
function tierSources(subject: Subject, tier: string, deps: CliDeps): TierSources {
  const read = sourceReader(deps);
  const need = (name: string) => {
    const text = read(name);
    if (text === undefined) throw new Error(`Thiếu nguồn ${name}: chạy pnpm content-sources fetch check trước.`);
    return text;
  };
  const sources: TierSources = {};
  if (subject === 'en') {
    sources.cefrj = parseCefrj(need('cefrj'));
    const ngsl = read('ngsl');
    if (ngsl) sources.ngslRank = new Map(parseNgsl(ngsl).map((e) => [e.lemma.toLowerCase(), e.rank]));
  } else if (subject === 'ja') {
    const level = tier as 'N5' | 'N4' | 'N3';
    sources.waller = parseWallerVocab(need(`waller-${tier.toLowerCase()}-vocab`), level);
    sources.wallerKanji = parseWallerKanji(need(`waller-${tier.toLowerCase()}-kanji`), level).map((k) => k.kanji);
  } else {
    sources.gdpt = parseGdpt(need('gdpt-informatics')).terms;
  }
  const topics = join(deps.baseDir, 'data', 'topics', `${subject}-${tier}.csv`);
  if (existsSync(topics)) sources.topics = parseTopics(readFileSync(topics, 'utf8'));
  return sources;
}

/**
 * `build-tiers <môn> <tầng> [--regions N] [--dry-run]` (việc 8): nối vùng `draft` + thẻ từ trống, xoay trò mới vào vùng
 * `draft` chưa phát hành (P2-Q23), in việc cần soạn. `--dry-run` chỉ in, không ghi file.
 */
function buildTiersCommand(args: string[], deps: CliDeps): number {
  const [subject, tier] = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--regions') as [
    Subject,
    string,
  ];
  if (!subject || !(subject in TIERS) || !TIERS[subject].includes(tier)) {
    deps.log(`Dùng: build-tiers <môn> <tầng>, tầng phải có trong TIERS (${JSON.stringify(TIERS)})`);
    return 1;
  }
  const at = args.indexOf('--regions');
  const maxRegions = at >= 0 ? Number(args[at + 1]) : undefined;
  if (maxRegions !== undefined && !(Number.isInteger(maxRegions) && maxRegions > 0)) {
    deps.log('--regions phải là số nguyên dương');
    return 1;
  }
  const data = join(deps.repoRoot, 'packages', 'content', 'data');
  const tierFile = (t: string) => join(data, 'regions', subject, `${t}.json`);
  const load = (t: string) => (existsSync(tierFile(t)) ? readJson<{ regions: Region[] }>(tierFile(t)).regions : []);
  const deckPath = join(data, `${subject}.json`);
  const releasedPath = join(data, 'released-level-ids.json');
  const released = existsSync(releasedPath) ? readJson<{ levelIds: string[] }>(releasedPath).levelIds : [];
  const result = buildTier({
    subject,
    tier,
    deck: readJson<Deck>(deckPath),
    island: TIERS[subject].flatMap(load),
    tierRegions: load(tier),
    mazes: readJson<{ mazes: MazeLevel[] }>(join(data, 'mazes.json')).mazes,
    kanaChars: readJson<{ kana: KanaStrokes[] }>(join(data, 'kana-strokes.json')).kana.map((k) => k.char),
    sources: tierSources(subject, tier, deps),
    released: new Set(released),
    ...(maxRegions ? { maxRegions } : {}),
  });
  const dryRun = args.includes('--dry-run');
  if (!dryRun) {
    mkdirSync(dirname(tierFile(tier)), { recursive: true });
    writeFileSync(tierFile(tier), formatJson({ regions: result.tierRegions }));
    writeFileSync(deckPath, formatJson(result.deck));
  }
  deps.log(
    `${subject} ${tier}: ${result.newGameChanges.length} màn draft đổi sang trò mới` +
      (dryRun ? ' (--dry-run: không ghi file).' : '.'),
  );
  for (const line of result.newGameChanges) deps.log(`  ~ ${line}`);
  deps.log(
    `${subject} ${tier}: thêm ${result.added.length} vùng draft (${result.added.map((r) => r.id).join(', ') || 'không có'}), ` +
      `còn ${result.remaining} từ chưa vào vùng.`,
  );
  for (const line of result.todo) deps.log(`  - ${line}`);
  for (const line of result.shapeErrors) deps.log(`  ! ${line}`);
  return result.shapeErrors.length > 0 ? 1 : 0;
}

const TATOEBA_TARGET: Partial<Record<Subject, { lang: string; links: string }>> = {
  en: { lang: 'eng', links: 'tatoeba-vie-eng-links' },
  ja: { lang: 'jpn', links: 'tatoeba-vie-jpn-links' },
};

/**
 * `examples <en|ja>` (việc 10): chọn câu Tatoeba cho thẻ từ của vùng `draft` còn trống ví dụ (CS-Q15), ghi
 * `examples/<môn>.json` và sinh lại `credits.json`.
 */
function examplesCommand(args: string[], deps: CliDeps): number {
  const subject = args[0] as Subject;
  const target = TATOEBA_TARGET[subject];
  if (!target) {
    deps.log('Dùng: examples <en|ja> (đảo IT không có câu ví dụ Tatoeba)');
    return 1;
  }
  const read = sourceReader(deps);
  const need = (name: string) => {
    const text = read(name);
    if (text === undefined) throw new Error(`Thiếu nguồn ${name}: chạy pnpm content-sources fetch ${name} trước.`);
    return text;
  };
  const data = join(deps.repoRoot, 'packages', 'content', 'data');
  const deckPath = join(data, `${subject}.json`);
  const deck = readJson<Deck>(deckPath);
  const tier = TIERS[subject][0]!;
  const island = TIERS[subject].flatMap((t) => {
    const file = join(data, 'regions', subject, `${t}.json`);
    return existsSync(file) ? readJson<{ regions: Region[] }>(file).regions : [];
  });
  const taughtIn = (list: Region[]) => new Set(list.flatMap((r) => r.levels.flatMap((l) => l.newWords ?? [])));
  const tierIds = taughtIn(island);
  const draftIds = taughtIn(island.filter((r) => r.status === 'draft'));
  const kanji =
    subject === 'ja'
      ? new Set(parseWallerKanji(need(`waller-${tier.toLowerCase()}-kanji`), 'N5').map((k) => k.kanji))
      : undefined;
  const cc0 = (name: string) => (read(name) ? parseTatoebaCc0(read(name)!) : new Set<number>());
  const chosen = chooseExamples(
    subject,
    deck.items.filter((i) => draftIds.has(i.id) && !i.example),
    { items: deck.items.filter((i) => tierIds.has(i.id)), ...(kanji ? { kanji } : {}) },
    {
      target: usableSentences(parseTatoebaSentences(need(`tatoeba-${target.lang}`)), new Set()),
      targetCc0: cc0(`tatoeba-${target.lang}-cc0`),
      vie: new Map(parseTatoebaSentences(need('tatoeba-vie')).map((s) => [s.id, s])),
      vieCc0: new Set(),
      vieLinks: parseTatoebaLinks(need(target.links)),
    },
  );
  const { deck: next, applied } = applyExamples(deck, chosen);
  writeFileSync(deckPath, formatJson(next));

  const examplePath = (s: string) => join(data, 'examples', `${s}.json`);
  const old = existsSync(examplePath(subject)) ? readJson<ExampleFile>(examplePath(subject)).examples : [];
  // Giữ câu cũ còn được thẻ dùng (thẻ đổi sang câu AI viết thì bỏ ghi công).
  const stillUsed = old.filter((e) =>
    next.items.some((i) => i.id === e.itemId && i.exampleSource?.tatoebaId === e.tatoebaId),
  );
  const examples = [...stillUsed, ...applied].sort((a, b) => a.itemId.localeCompare(b.itemId));
  mkdirSync(join(data, 'examples'), { recursive: true });
  writeFileSync(examplePath(subject), formatJson({ subject, examples }));

  writeCredits(data, { subject, examples });
  deps.log(
    `${subject}: ${applied.length} câu Tatoeba mới, ${examples.length} câu trong examples/${subject}.json; đã ghi credits.json.`,
  );
  for (const e of applied) deps.log(`  + ${e.itemId}: ${e.text} — ${e.vi} (#${e.tatoebaId}, ${e.author})`);
  return 0;
}

/** Sinh lại `credits.json` từ `SOURCES` và các file `examples/<môn>.json` (`current` thay bản trên đĩa của môn đó). */
function writeCredits(data: string, current?: ExampleFile): void {
  const examplePath = (s: Subject) => join(data, 'examples', `${s}.json`);
  const files = (['en', 'ja'] as Subject[]).flatMap((s) =>
    s === current?.subject ? [current] : existsSync(examplePath(s)) ? [readJson<ExampleFile>(examplePath(s))] : [],
  );
  writeFileSync(join(data, 'credits.json'), formatJson(buildCredits(SOURCES, files)));
}

/**
 * `lichess-puzzles [<csv.zst>] [--region chess-r7] [--per-region 40]` (spec `chess` việc 10.1): lọc kho câu đố Lichess cho
 * các vùng đảo Cờ Vua, nối câu mới (`explainVi` rỗng) vào `data/board/chess/puzzles.json` và sinh lại `credits.json`. Thiếu
 * đường dẫn thì đọc file đã tải bằng `pnpm content-sources fetch lichess-puzzles`.
 */
async function lichessPuzzlesCommand(args: string[], deps: CliDeps): Promise<number> {
  const option = (name: string) => {
    const at = args.indexOf(name);
    return at >= 0 ? (args[at + 1] ?? '') : undefined;
  };
  const unknown = args.filter((a) => a.startsWith('--') && a !== '--region' && a !== '--per-region');
  if (unknown.length) {
    deps.log(`Tham số lạ: ${unknown.join(', ')} (có: --region <vùng>, --per-region <số>)`);
    return 1;
  }
  const region = option('--region');
  const perRegion = Number(option('--per-region') ?? DEFAULT_PER_REGION);
  const known = Object.keys(REGION_THEMES);
  if (region !== undefined && !known.includes(region)) {
    deps.log(`Vùng lạ: ${region} (có: ${known.join(', ')})`);
    return 1;
  }
  if (!(Number.isInteger(perRegion) && perRegion > 0)) {
    deps.log('--per-region phải là số nguyên dương');
    return 1;
  }
  const def = SOURCES.find((s) => s.name === 'lichess-puzzles')!;
  const input = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
  const path = input ? resolve(input) : join(cacheDir(deps), def.file);
  if (!existsSync(path)) {
    deps.log(
      `Không có ${path}: chạy pnpm content-sources fetch lichess-puzzles trước, hoặc ghi đường dẫn file .csv.zst.`,
    );
    return 1;
  }

  const data = join(deps.repoRoot, 'packages', 'content', 'data');
  const outPath = join(data, 'board', 'chess', 'puzzles.json');
  const file = existsSync(outPath) ? readJson<PuzzleFile>(outPath) : { status: 'draft', puzzles: [] };
  const regions = region ? [region] : known;
  const result = await pickPuzzles(readLichessCsv(path), { regions, perRegion, existing: file.puzzles });
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, formatJson(mergePuzzles(file, result.added)));
  writeCredits(data);

  deps.log(`Đã đọc ${result.read} dòng (${result.skipped} dòng hỏng bị bỏ).`);
  for (const r of regions) {
    const added = result.added[r]!;
    const total = file.puzzles.filter((p) => p.id.startsWith(`${r}-lichess-`)).length + added.length;
    deps.log(`  ${r} ${REGION_THEMES[r]!.titleVi}: thêm ${added.length}, có ${total}/${perRegion}`);
  }
  deps.log('Đã ghi data/board/chess/puzzles.json và credits.json. Tiếp theo: viết explainVi (việc 10.2), bảng duyệt.');
  return 0;
}

/* v8 ignore start -- điểm khởi động khi chạy bằng tsx; logic nằm ở main() đã có test */
// So không phân biệt hoa thường: trên Windows ổ đĩa có thể là c: hoặc C: tuỳ shell.
if (process.argv[1] && resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
  const baseDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  main(process.argv.slice(2), {
    baseDir,
    repoRoot: resolve(baseDir, '..', '..'),
    fetcher: httpFetcher,
    today: new Date().toLocaleDateString('sv-SE'),
    log: (line) => console.log(line),
    env: process.env,
  }).then((code) => process.exit(code));
}
/* v8 ignore stop */
