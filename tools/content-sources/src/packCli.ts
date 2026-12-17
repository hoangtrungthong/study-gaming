/**
 * Lệnh gói nội dung tải về (engagement design §8.4, §8.5): `pack`, `pack-voice`, `pack-keygen`, `pack-sign`, `catalog-sign`.
 * Đọc dữ liệu đã phát hành trong `packages/content/data/`, ghi gói vào `dist-packs/` (không commit) và nối `data/packs.json`.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import {
  CATALOG_FILE,
  PACK_ID_PATTERN,
  PACK_INDEX_FILE,
  SIGNATURE_SUFFIX,
  TIERS,
  checkPacksFile,
  parseCatalog,
  parsePackIndex,
  type AssemblyFile,
  type BugFile,
  type Deck,
  type KanaStrokes,
  type MazeLevel,
  type PackIndex,
  type PacksFile,
  type Region,
  type SentenceDeck,
  type Subject,
} from '@study/content';
import type { CliDeps } from './cli';
import { formatJson } from './json';
import { planPacks, planVoicePacks, type AudioInput, type PackPlan, type TtsManifest } from './pack';
import { buildCatalog, generatePackKey, readPrivateKey, signBytes } from './packSign';
import { parseRegionNumbers } from './reviewSheet';

export const PACK_COMMANDS = ['pack', 'pack-voice', 'pack-keygen', 'pack-sign', 'catalog-sign'] as const;
export type PackCommand = (typeof PACK_COMMANDS)[number];

/** Biến môi trường giữ đường tệp khoá riêng khi ký (CP-Q2). */
export const SIGNING_KEY_ENV = 'PACK_SIGNING_KEY';
/** Thư mục ra của gói ở gốc repo (không commit, `.gitignore` có `dist-*\/`). */
export const DIST_PACKS = 'dist-packs';

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;
const EMPTY_PACKS: PacksFile = { packs: [], revoked: [], retiredKeys: [] };

export function packCommand(command: PackCommand, args: string[], deps: CliDeps): number {
  if (command === 'pack') return packCmd(args, deps);
  if (command === 'pack-voice') return packVoiceCmd(args, deps);
  if (command === 'pack-keygen') return keygenCmd(args, deps);
  if (command === 'pack-sign') return packSignCmd(args, deps);
  return catalogSignCmd(deps);
}

const dataDir = (deps: CliDeps) => join(deps.repoRoot, 'packages', 'content', 'data');
const packsPath = (deps: CliDeps) => join(dataDir(deps), 'packs.json');
const distDir = (deps: CliDeps) => join(deps.repoRoot, DIST_PACKS);
const readPacks = (deps: CliDeps): PacksFile =>
  existsSync(packsPath(deps)) ? readJson<PacksFile>(packsPath(deps)) : EMPTY_PACKS;
const readReleased = (deps: CliDeps) =>
  readJson<{ levelIds: string[] }>(join(dataDir(deps), 'released-level-ids.json'));
const nowIso = (deps: CliDeps) => (deps.now?.() ?? new Date()).toISOString();

/** Giá trị sau cờ `--tên`; `undefined` khi không có. Trả cả danh sách tham số còn lại (bỏ cờ và giá trị). */
function option(args: string[], name: string): { value: string | undefined; rest: string[] } {
  const at = args.indexOf(name);
  if (at < 0) return { value: undefined, rest: args };
  return { value: args[at + 1], rest: args.filter((_, i) => i !== at && i !== at + 1) };
}

/** Mã đợt dùng được: mọi gói `<id>-<n>` đúng dạng mã gói. */
const validBatchId = (id: string | undefined): id is string => !!id && PACK_ID_PATTERN.test(`${id}-99`);

/** Âm thanh của `tools/tts`: giọng bật (`voices.json`), manifest và tệp trong thư mục âm thanh. */
function readAudio(deps: CliDeps, dir: string | undefined): AudioInput {
  const audioDir = resolve(deps.repoRoot, dir ?? join('apps', 'game', 'public', 'audio'));
  const voices = readJson<{ voices: { id: string; enabled?: boolean }[] }>(
    join(deps.repoRoot, 'tools', 'tts', 'voices.json'),
  ).voices;
  const manifest = readJson<TtsManifest>(join(audioDir, 'manifest.json'));
  const memo = new Map<string, { size: number; sha256: string } | undefined>();
  return {
    manifest,
    enabled: voices.filter((v) => v.enabled !== false).map((v) => v.id),
    clip: (path) => {
      if (!memo.has(path)) {
        // Đường trong manifest là `audio/<giọng>/<tệp>` (tương đối với public/)
        const file = join(audioDir, path.replace(/^audio\//, ''));
        const data = existsSync(file) ? readFileSync(file) : undefined;
        memo.set(path, data && { size: data.length, sha256: createHash('sha256').update(data).digest('hex') });
      }
      return memo.get(path);
    },
  };
}

interface IslandData {
  island: Region[];
  deck: Deck;
  sentences?: SentenceDeck;
}

function readIsland(deps: CliDeps, subject: Subject): IslandData {
  const data = dataDir(deps);
  const tierFile = (t: string) => join(data, 'regions', subject, `${t}.json`);
  const sentencePath = join(data, 'sentences', `${subject}.json`);
  return {
    island: TIERS[subject]
      .filter((t) => existsSync(tierFile(t)))
      .flatMap((t) => readJson<{ regions: Region[] }>(tierFile(t)).regions),
    deck: readJson<Deck>(join(data, `${subject}.json`)),
    ...(existsSync(sentencePath) ? { sentences: readJson<SentenceDeck>(sentencePath) } : {}),
  };
}

/** Ghi các gói vào `dist-packs/` và nối `packs.json`; kiểm hết trước, có lỗi thì không ghi gì. */
function writePlan(plan: PackPlan, deps: CliDeps, audioDir: string | undefined): number {
  const file = readPacks(deps);
  const next: PacksFile = { ...file, packs: [...file.packs, ...plan.packs.map((p) => p.published)] };
  const errors = [...plan.errors];
  if (!errors.length) errors.push(...checkPacksFile(next, readReleased(deps).levelIds));
  for (const pack of plan.packs) {
    if (existsSync(join(distDir(deps), pack.index.id)))
      errors.push(`${pack.index.id}: đã có thư mục ${DIST_PACKS}/${pack.index.id}, không ghi đè`);
  }
  if (errors.length) {
    for (const line of errors) deps.log(`  ! ${line}`);
    deps.log(`Chưa xuất gói, ${errors.length} lỗi; không ghi file nào.`);
    return 1;
  }
  const audioRoot = resolve(deps.repoRoot, audioDir ?? join('apps', 'game', 'public', 'audio'));
  // Dựng từng gói ở thư mục tạm rồi mới đổi tên: lỗi giữa chừng không để lại gói dở mang tên thật
  for (const pack of plan.packs) {
    const tmp = join(distDir(deps), `.tmp-${pack.index.id}`);
    rmSync(tmp, { recursive: true, force: true });
    for (const copy of pack.audio) {
      mkdirSync(join(tmp, copy.to, '..'), { recursive: true });
      writeFileSync(join(tmp, copy.to), readFileSync(join(audioRoot, copy.from.replace(/^audio\//, ''))));
    }
    mkdirSync(tmp, { recursive: true });
    writeFileSync(join(tmp, 'content.json'), pack.contentText);
    writeFileSync(join(tmp, PACK_INDEX_FILE), formatJson(pack.index));
    renameSync(tmp, join(distDir(deps), pack.index.id));
  }
  writeFileSync(`${packsPath(deps)}.tmp`, formatJson(next));
  renameSync(`${packsPath(deps)}.tmp`, packsPath(deps));
  for (const pack of plan.packs) {
    const mb = (pack.index.size / 1024 / 1024).toFixed(1);
    deps.log(
      `${pack.index.id}: seq ${pack.index.seq}, ${pack.published.regions.length} vùng, ${pack.content.items.length} từ, ` +
        `${pack.audio.length} tệp âm thanh, ${mb} MB` +
        (pack.index.requires.length ? `, cần ${pack.index.requires.join(', ')}` : ''),
    );
  }
  deps.log(
    `Đã ghi ${DIST_PACKS}/ và packages/content/data/packs.json. Tiếp theo: ${SIGNING_KEY_ENV}=<tệp khoá> ` +
      'pnpm content-sources pack-sign <id> cho từng gói, rồi catalog-sign (docs/deploy.md).',
  );
  return 0;
}

/** `pack <môn> <vùng…> --id <mã> [--audio <thư mục>]`. */
function packCmd(args: string[], deps: CliDeps): number {
  const id = option(args, '--id');
  const audio = option(id.rest, '--audio');
  const [subject, ...rest] = audio.rest as [Subject, ...string[]];
  const numbers = parseRegionNumbers(rest);
  if (!subject || !Object.hasOwn(TIERS, subject) || !numbers || !validBatchId(id.value)) {
    deps.log(
      `Dùng: pack <môn> <vùng ...> --id <mã đợt> [--audio <thư mục>], môn là ${Object.keys(TIERS).join(' | ')}, ` +
        'mã đợt như 2027-01-en',
    );
    return 1;
  }
  const data = dataDir(deps);
  const assemblyPath = join(data, 'assembly', `${subject}.json`);
  const bugPath = join(data, 'bugs', 'it.json');
  const plan = planPacks({
    subject,
    numbers,
    id: id.value,
    ...readIsland(deps, subject),
    released: readReleased(deps).levelIds,
    mazes: readJson<{ mazes: MazeLevel[] }>(join(data, 'mazes.json')).mazes,
    kanaChars: new Set(readJson<{ kana: KanaStrokes[] }>(join(data, 'kana-strokes.json')).kana.map((k) => k.char)),
    ...(existsSync(assemblyPath) ? { assembly: readJson<AssemblyFile>(assemblyPath) } : {}),
    ...(existsSync(bugPath) ? { bugs: readJson<BugFile>(bugPath) } : {}),
    published: readPacks(deps).packs,
    audio: readAudio(deps, audio.value),
    createdAt: nowIso(deps),
  });
  return writePlan(plan, deps, audio.value);
}

/** `pack-voice <giọng> --id <mã> [--subject <môn>] [--audio <thư mục>]`: môn mặc định theo ngôn ngữ của giọng. */
function packVoiceCmd(args: string[], deps: CliDeps): number {
  const id = option(args, '--id');
  const subjectOpt = option(id.rest, '--subject');
  const audioOpt = option(subjectOpt.rest, '--audio');
  const [voice] = audioOpt.rest;
  if (!voice || !validBatchId(id.value)) {
    deps.log('Dùng: pack-voice <giọng> --id <mã đợt> [--subject <môn>] [--audio <thư mục>]');
    return 1;
  }
  const audio = readAudio(deps, audioOpt.value);
  const lang = audio.manifest.voices.find((v) => v.id === voice)?.lang;
  const subject = (subjectOpt.value ?? lang) as Subject | undefined;
  if (!subject || !Object.hasOwn(TIERS, subject)) {
    deps.log(`${voice}: không biết môn của giọng; ghi --subject ${Object.keys(TIERS).join(' | ')}`);
    return 1;
  }
  const plan = planVoicePacks({
    voice,
    id: id.value,
    subject,
    published: readPacks(deps).packs,
    revoked: readPacks(deps).revoked,
    ...readIsland(deps, subject),
    audio,
    createdAt: nowIso(deps),
  });
  return writePlan(plan, deps, audioOpt.value);
}

/** Đường thật (theo liên kết tượng trưng) của `path`, kể cả khi tệp chưa có: đường thật của thư mục cha gần nhất đã có. */
function realPath(path: string): string {
  const missing: string[] = [];
  let at = resolve(path);
  while (!existsSync(at) && dirname(at) !== at) {
    missing.unshift(basename(at));
    at = dirname(at);
  }
  return join(existsSync(at) ? realpathSync(at) : at, ...missing);
}

/** Đường nằm trong repo (khoá riêng không bao giờ được ở đó), so theo đường thật để liên kết tượng trưng không lách được. */
function insideRepo(path: string, deps: CliDeps): boolean {
  const rel = relative(realPath(deps.repoRoot), realPath(path));
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

/** `pack-keygen <tệp khoá riêng> <tệp khoá công khai>`: tạo một cặp khoá, chỉ ghi ngoài repo, không ghi đè. */
function keygenCmd(args: string[], deps: CliDeps): number {
  const [privateOut, publicOut] = args;
  if (!privateOut || !publicOut) {
    deps.log('Dùng: pack-keygen <tệp khoá riêng> <tệp khoá công khai> (cả hai ở ngoài repo)');
    return 1;
  }
  const paths = [resolve(privateOut), resolve(publicOut)];
  for (const path of paths) {
    if (insideRepo(path, deps)) {
      deps.log(`${path}: nằm trong repo; khoá phải ghi ra ngoài repo để không lọt vào git.`);
      return 1;
    }
    if (existsSync(path)) {
      deps.log(`${path}: đã có, không ghi đè.`);
      return 1;
    }
  }
  const key = generatePackKey();
  writeFileSync(paths[0]!, key.privatePem, { mode: 0o600, flag: 'wx' });
  writeFileSync(paths[1]!, formatJson({ keyId: key.keyId, jwk: key.jwk }), { flag: 'wx' });
  deps.log(`Đã tạo khoá ${key.keyId}. Khoá riêng: ${paths[0]} (cất bản sao mã hoá age ngoài máy, docs/deploy.md).`);
  deps.log('Chép vào PACK_KEYS (packages/content/src/packs/keys.ts):');
  deps.log(`  '${key.keyId}': ${JSON.stringify(key.jwk)},`);
  return 0;
}

/** Khoá riêng đọc từ tệp ở `PACK_SIGNING_KEY`; thiếu / hỏng thì ghi lỗi và trả `undefined`. */
function signingKey(deps: CliDeps) {
  const path = deps.env?.[SIGNING_KEY_ENV];
  if (!path) {
    deps.log(`Thiếu biến ${SIGNING_KEY_ENV} (đường tệp khoá riêng, docs/deploy.md).`);
    return undefined;
  }
  try {
    return readPrivateKey(readFileSync(path, 'utf8'));
  } catch {
    // Không in nội dung tệp: có thể là khoá riêng
    deps.log(`${SIGNING_KEY_ENV}: không đọc được khoá riêng ECDSA P-256 ở tệp đã chỉ.`);
    return undefined;
  }
}

/** Khoá ký đã nằm trong `retiredKeys` của `data/packs.json`: app không tin chữ ký của khoá này, không ký. */
function retiredSigner(keyId: string, deps: CliDeps): boolean {
  if (!readPacks(deps).retiredKeys.includes(keyId)) return false;
  deps.log(
    `Khoá ${keyId} đã thôi dùng (retiredKeys trong data/packs.json): app không tin chữ ký của khoá này, không ký.`,
  );
  return true;
}

/** `pack-sign <id>`: ghi `keyId` vào `pack.json`, kiểm tệp trên đĩa khớp chỉ mục, ký byte của `pack.json`. */
function packSignCmd(args: string[], deps: CliDeps): number {
  const [id] = args;
  if (!id || !PACK_ID_PATTERN.test(id)) {
    deps.log('Dùng: pack-sign <mã gói> (thư mục dist-packs/<mã gói>)');
    return 1;
  }
  const dir = join(distDir(deps), id);
  const indexPath = join(dir, PACK_INDEX_FILE);
  if (!existsSync(indexPath)) {
    deps.log(`Không có ${DIST_PACKS}/${id}/${PACK_INDEX_FILE}: chạy pack trước.`);
    return 1;
  }
  const signer = signingKey(deps);
  if (!signer || retiredSigner(signer.keyId, deps)) return 1;
  const raw = readJson<PackIndex>(indexPath);
  const errors: string[] = [];
  for (const [path, file] of Object.entries(raw.files ?? {})) {
    const full = join(dir, path);
    const data = existsSync(full) ? readFileSync(full) : undefined;
    if (!data) errors.push(`${path}: thiếu tệp`);
    else if (data.length !== file.size || createHash('sha256').update(data).digest('hex') !== file.sha256)
      errors.push(`${path}: cỡ hoặc SHA-256 không khớp pack.json`);
  }
  const text = formatJson({ ...raw, keyId: signer.keyId });
  if (!errors.length && !parsePackIndex(JSON.parse(text))) errors.push(`${PACK_INDEX_FILE}: sai định dạng gói`);
  if (errors.length) {
    for (const line of errors) deps.log(`  ! ${line}`);
    deps.log(`${id}: chưa ký, ${errors.length} lỗi.`);
    return 1;
  }
  writeFileSync(indexPath, text);
  writeFileSync(`${indexPath}${SIGNATURE_SUFFIX}`, signBytes(Buffer.from(text, 'utf8'), signer.key));
  deps.log(`${id}: đã ký bằng khoá ${signer.keyId} (${PACK_INDEX_FILE}${SIGNATURE_SUFFIX}).`);
  return 0;
}

/** `catalog-sign`: dựng `dist-packs/catalog.json` từ `data/packs.json` và ký. */
function catalogSignCmd(deps: CliDeps): number {
  const signer = signingKey(deps);
  if (!signer || retiredSigner(signer.keyId, deps)) return 1;
  const file = readPacks(deps);
  const errors = checkPacksFile(file, readReleased(deps).levelIds);
  const catalog = buildCatalog(file, signer.keyId, nowIso(deps));
  const text = formatJson(catalog);
  if (!errors.length && !parseCatalog(JSON.parse(text))) errors.push(`${CATALOG_FILE}: sai định dạng danh mục`);
  if (errors.length) {
    for (const line of errors) deps.log(`  ! ${line}`);
    deps.log(`Chưa ký danh mục, ${errors.length} lỗi.`);
    return 1;
  }
  mkdirSync(distDir(deps), { recursive: true });
  const out = join(distDir(deps), CATALOG_FILE);
  writeFileSync(out, text);
  writeFileSync(`${out}${SIGNATURE_SUFFIX}`, signBytes(Buffer.from(text, 'utf8'), signer.key));
  deps.log(
    `Đã ký ${DIST_PACKS}/${CATALOG_FILE}: ${catalog.packs.length} gói, thu hồi ${catalog.revoked.length}, ` +
      `khoá ${signer.keyId}.`,
  );
  return 0;
}
