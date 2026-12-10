// Bộ âm thanh thật cho AAB phát hành (spec play-asset-delivery việc 5, PAD-Q8). Bộ âm thanh là một tệp `.tar.gz` đính kèm
// một GitHub Release (tag `audio-<ngày>`); `apps/game/audio-release.json` ghi tag, tên tệp và SHA-256, đổi bộ là một commit.
// Trong tệp nén: `manifest.json` + `<giọng>/<file>` ở gốc, giải thẳng vào `apps/game/public/audio/`.
//
// Dùng:
//   node scripts/release-audio.mjs info              in `tag=…` và `asset=…` (cho $GITHUB_OUTPUT của workflow phát hành)
//   node scripts/release-audio.mjs verify <tệp>      kiểm SHA-256 của tệp vừa tải
//   node scripts/release-audio.mjs check [thư mục]   manifest sau khi giải: có giọng, có đoạn, đủ file
//   node scripts/release-audio.mjs pack <tag> [thư mục]   máy nhóm sau tools/tts: nén public/audio, ghi audio-release.json
// Thoát 0 khi đạt, 1 khi bộ âm thanh chưa có / sai SHA-256 / manifest rỗng / thiếu file, 2 khi sai đầu vào.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep, win32 } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const GAME_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_CONFIG = join(GAME_DIR, 'audio-release.json');
export const DEFAULT_AUDIO_DIR = join(GAME_DIR, 'public', 'audio');

const TAG = /^audio-\d{8}(-[a-z0-9]+)?$/;
const ASSET = /^[A-Za-z0-9._-]+\.tar\.gz$/;
const SHA256 = /^[0-9a-f]{64}$/;

const fail = (code, message) => ({ code, message });

/**
 * Đọc `audio-release.json`. Tag còn `null` nghĩa là chưa tải bộ âm thanh nào lên Release: lỗi 1, workflow phát hành dừng
 * thay vì ra AAB im lặng (Yêu cầu 4.4).
 */
export function readReleaseConfig(file = DEFAULT_CONFIG) {
  let config;
  try {
    config = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return fail(2, `Không đọc được ${file} (thiếu file hoặc JSON hỏng).`);
  }
  if (!config || typeof config !== 'object') return fail(2, `${file} sai dạng: cần { tag, asset, sha256 }.`);
  if (config.tag === null) {
    return fail(
      1,
      `Chưa có bộ âm thanh cho bản phát hành (${file}: tag = null). Chạy tools/tts rồi \`node scripts/release-audio.mjs pack\` ` +
        '(docs/audio.md mục 4).',
    );
  }
  if (typeof config.tag !== 'string' || !TAG.test(config.tag))
    return fail(2, `tag phải dạng audio-<yyyymmdd>[-hậu tố].`);
  if (typeof config.asset !== 'string' || !ASSET.test(config.asset)) return fail(2, `asset phải là tên tệp .tar.gz.`);
  if (typeof config.sha256 !== 'string' || !SHA256.test(config.sha256))
    return fail(2, `sha256 phải là 64 ký tự hex thường.`);
  return { code: 0, message: `Bộ âm thanh ${config.tag}/${config.asset}`, config };
}

/** SHA-256 (hex) của một file. */
export function sha256File(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

/** Tệp vừa tải có đúng SHA-256 ghi trong repo không. */
export function verifyAsset(file, config) {
  if (!existsSync(file)) return fail(2, `Không có tệp ${file}.`);
  const actual = sha256File(file);
  if (actual !== config.sha256) {
    return fail(1, `SHA-256 của ${file} là ${actual}, audio-release.json ghi ${config.sha256}: không dùng tệp này.`);
  }
  return { code: 0, message: `SHA-256 khớp (${config.asset}).` };
}

/** Mọi mục dưới `dir` (đường tương đối, dấu `/`, trừ thư mục); `special`: mục không phải file thường (symlink, …). */
function walk(dir) {
  const files = [];
  const special = [];
  const visit = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      const path = relative(dir, full).split(sep).join('/');
      if (entry.isDirectory()) visit(full);
      else if (entry.isFile()) files.push(path);
      else special.push(path);
    }
  };
  visit(dir);
  return { files: files.sort(), special: special.sort() };
}

const shortList = (items) =>
  `${items.slice(0, 10).join(', ')}${items.length > 10 ? ` (và ${items.length - 10} mục nữa)` : ''}`;

/**
 * Thư mục âm thanh (sau khi giải, hoặc trước khi nén): manifest có giọng và có đoạn (manifest rỗng = bản phát hành không có
 * tiếng), mọi file manifest ghi phải có, và **chỉ** có `manifest.json` + các file đó: không symlink (kéo file ngoài thư mục
 * vào AAB, vd. upload key), không file thừa (đoạn cũ, `Thumbs.db`). Đường trong manifest tính từ public/
 * (`audio/<giọng>/<file>`). `files`: các file manifest ghi, đường trong thư mục âm thanh.
 */
export function checkAudioDir(dir = DEFAULT_AUDIO_DIR) {
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
  } catch {
    return fail(2, `Không đọc được ${join(dir, 'manifest.json')}.`);
  }
  if (!manifest || !Array.isArray(manifest.voices) || typeof manifest.clips !== 'object' || manifest.clips === null) {
    return fail(2, 'manifest.json sai dạng: cần { voices: [], clips: {} }.');
  }
  const paths = Object.values(manifest.clips).flatMap((byKey) =>
    byKey && typeof byKey === 'object' ? Object.values(byKey).map(String) : [],
  );
  if (manifest.voices.length === 0 || paths.length === 0) {
    return fail(1, 'Manifest rỗng: bộ âm thanh không có giọng hoặc không có đoạn nào.');
  }
  const inDir = new Map(paths.map((path) => [path.replace(/^\/?audio\//, ''), path]));
  const outside = [...inDir.keys()].filter((path) => !/^[^/]+\/[^/]+$/.test(path) || path.split('/').includes('..'));
  if (outside.length > 0) return fail(2, `Manifest ghi đường không phải audio/<giọng>/<file>: ${shortList(outside)}`);

  const { files, special } = walk(dir);
  if (special.length > 0) return fail(1, `Có mục không phải file thường (symlink, …): ${shortList(special)}`);
  const present = new Set(files);
  const missing = [...inDir].filter(([path]) => !present.has(path)).map(([, original]) => original);
  if (missing.length > 0) return fail(1, `Manifest ghi ${missing.length} file không có: ${shortList(missing)}`);
  const extra = files.filter((path) => path !== 'manifest.json' && !inDir.has(path));
  if (extra.length > 0) return fail(1, `${extra.length} file manifest không ghi: ${shortList(extra)}`);
  return {
    code: 0,
    message: `${manifest.voices.length} giọng, ${inDir.size} file, đủ và không thừa.`,
    files: [...inDir.keys()].sort(),
  };
}

/**
 * Máy nhóm: nén `manifest.json` + đúng các file manifest ghi thành `tomo-<tag>.tar.gz` (cạnh thư mục game), ghi
 * audio-release.json. Kiểm `checkAudioDir` trước để không tải lên bộ hỏng. Danh sách file truyền qua `-T` (không vướng giới
 * hạn độ dài dòng lệnh khi có hàng nghìn đoạn).
 */
export function packAudio(
  tag,
  { dir = DEFAULT_AUDIO_DIR, config = DEFAULT_CONFIG, outDir = GAME_DIR, tar = runTar } = {},
) {
  if (typeof tag !== 'string' || !TAG.test(tag)) return fail(2, 'tag phải dạng audio-<yyyymmdd>[-hậu tố].');
  const checked = checkAudioDir(dir);
  if (checked.code !== 0) return checked;
  const asset = `tomo-${tag}.tar.gz`;
  const out = join(outDir, asset);
  const temp = mkdtempSync(join(tmpdir(), 'tomo-pack-'));
  try {
    const list = join(temp, 'files.txt');
    writeFileSync(list, `${['manifest.json', ...checked.files].join('\n')}\n`, 'utf8');
    tar(['-czf', out, '-C', dir, '-T', list]);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
  const sha256 = sha256File(out);
  writeFileSync(config, `${JSON.stringify({ tag, asset, sha256 }, null, 2)}\n`, 'utf8');
  return {
    code: 0,
    message:
      `Đã nén ${out} (${checked.message}). Tải lên: gh release create ${tag} "${out}" --title "Âm thanh ${tag}" ` +
      `--notes "Bộ âm thanh cho AAB phát hành", rồi commit audio-release.json.`,
  };
}

/**
 * `tar` của hệ điều hành. Windows: gọi thẳng `tar.exe` (bsdtar) của System32; `tar` của Git Bash (GNU) hiểu `C:\…` là máy
 * từ xa và lỗi.
 */
export function tarCommand(platform = process.platform, env = process.env) {
  return platform === 'win32' ? win32.join(env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
}

function runTar(args) {
  execFileSync(tarCommand(), args, { stdio: 'inherit' });
}

/** Chạy theo dòng lệnh; trả về { code, message, output? } để test được mà không cần tiến trình con. */
export function main(args, { config = DEFAULT_CONFIG } = {}) {
  const [command, ...rest] = args;
  if (command === 'info') {
    const read = readReleaseConfig(config);
    if (read.code !== 0) return read;
    return { code: 0, message: read.message, output: `tag=${read.config.tag}\nasset=${read.config.asset}` };
  }
  if (command === 'verify') {
    if (!rest[0]) return fail(2, 'Thiếu đường tệp: verify <tệp>.');
    const read = readReleaseConfig(config);
    return read.code !== 0 ? read : verifyAsset(rest[0], read.config);
  }
  if (command === 'check') return checkAudioDir(rest[0]);
  if (command === 'pack') return packAudio(rest[0], { config, ...(rest[1] ? { dir: rest[1] } : {}) });
  return fail(2, 'Lệnh: info | verify <tệp> | check [thư mục] | pack <tag> [thư mục].');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { code, message, output } = main(process.argv.slice(2));
  if (output) console.log(output);
  // stdout chỉ dành cho `output` (workflow ghi vào $GITHUB_OUTPUT), lời báo ra stderr
  console.error(message);
  process.exit(code);
}
