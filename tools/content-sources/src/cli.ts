import { decks, regions, sentenceDecks, type Deck } from '@study/content';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderReport, runChecks, type CheckContent } from './check';
import type { Runner } from './decompress';
import { fetchSources, httpFetcher, type Fetcher } from './fetch';
import { formatJson } from './json';
import { loadCheckSources } from './load';
import { parseLock, serializeLock } from './lock';
import { readSource } from './read';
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
}

const HELP = `Dùng:
  pnpm content-sources fetch [--update] [tên nguồn | nhóm ...]   tải nguồn vào .cache/, ghi sources.lock.json
  pnpm content-sources tag-levels                                gắn cefr / jlpt cho từ MVP từ CEFR-J / Waller
  pnpm content-check                                             đối chiếu → docs/content-review/<ngày>.md
Nhóm: check, examples, it, frequency. Nguồn: ${SOURCES.map((s) => s.name).join(', ')}`;

/** Điểm vào của lệnh; trả về mã thoát. */
export async function main(argv: string[], deps: CliDeps): Promise<number> {
  const [command, ...args] = argv;
  if (command === 'fetch') return fetchCommand(args, deps);
  try {
    if (command === 'check') return checkCommand(deps);
    if (command === 'tag-levels') return tagCommand(deps);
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
  }).then((code) => process.exit(code));
}
/* v8 ignore stop */
