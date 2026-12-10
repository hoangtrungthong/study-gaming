// Tách âm thanh của bản app Android ra khỏi base, vào asset pack install-time (spec play-asset-delivery, design mục 2.1).
// Chạy trong `build:app` sau `vite build --mode capacitor` (plugin bundleAudio đã lọc giọng) và trước `cap sync android`:
//   dist/audio/<giọng>/*  →  android/audio_bundled/src/main/assets/public/audio/<giọng>/*
//   dist/audio/manifest.json ở lại trong base.
// URL lúc chạy không đổi (`https://localhost/audio/<giọng>/<file>`, PAD-Q3): máy chủ nội bộ của Capacitor đọc asset của cả
// base lẫn pack.
//
// Dùng: node scripts/split-audio-pack.mjs [thư mục dist/audio] [thư mục assets/public/audio của pack]
// Thoát 0 khi xong (kể cả manifest rỗng), 1 khi có file lạ hoặc thiếu file manifest ghi, 2 khi thiếu / sai đầu vào.
// TOMO_REQUIRE_AUDIO=1 (CI): manifest không có giọng mang sẵn hoặc có giọng không có đoạn cũng là lỗi 1.

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  unlinkSync,
} from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { AUDIO_PACK, isAudioFile } from './asset-packs.mjs';

const GAME_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_DIST_AUDIO = join(GAME_DIR, 'dist', 'audio');
export const DEFAULT_PACK_AUDIO = join(GAME_DIR, 'android', AUDIO_PACK, 'src', 'main', 'assets', 'public', 'audio');

/**
 * Mọi mục không phải thư mục dưới `dir` (đường tương đối, dấu `/`), sắp xếp để kết quả ổn định. `special`: mục không phải
 * file thường (symlink, …): không bao giờ được vào pack, kẻo kéo theo file ngoài thư mục âm thanh.
 */
function listFiles(dir) {
  const files = [];
  const special = new Set();
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      const path = relative(dir, full).split(sep).join('/');
      files.push(path);
      if (!entry.isFile()) special.add(path);
    }
  };
  walk(dir);
  return { files: files.sort(), special };
}

/** Chuyển file; khác ổ đĩa (EXDEV) thì chép rồi xoá. */
function moveFile(from, to) {
  mkdirSync(dirname(to), { recursive: true });
  try {
    renameSync(from, to);
  } catch (error) {
    if (error?.code !== 'EXDEV') throw error;
    copyFileSync(from, to);
    unlinkSync(from);
  }
}

/** Xoá thư mục rỗng còn lại sau khi chuyển (không xoá chính `root`). */
function removeEmptyDirs(root) {
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const full = join(root, entry.name);
    removeEmptyDirs(full);
    if (readdirSync(full).length === 0) rmSync(full, { recursive: true });
  }
}

/**
 * @param {{ distAudio: string, packAudio: string }} dirs
 * @returns {{ code: 0 | 1 | 2, message: string, moved: string[] }}
 *   `moved`: đường tương đối trong `audio/` của các file đã chuyển vào pack.
 */
export function splitAudioPack({ distAudio, packAudio, requireAudio = false }) {
  const manifestFile = join(distAudio, 'manifest.json');
  if (!existsSync(manifestFile)) {
    return { code: 2, message: `Không thấy ${manifestFile}: chạy vite build --mode capacitor trước.`, moved: [] };
  }
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
  } catch {
    return { code: 2, message: `Không đọc được ${manifestFile} (JSON hỏng).`, moved: [] };
  }
  const badShape =
    !manifest ||
    typeof manifest.clips !== 'object' ||
    manifest.clips === null ||
    !Array.isArray(manifest.voices) ||
    !manifest.voices.every((voice) => voice && typeof voice === 'object' && typeof voice.id === 'string');
  if (badShape) {
    return { code: 2, message: `${manifestFile} sai dạng: cần { voices: [], clips: {} }.`, moved: [] };
  }

  // Luôn làm sạch đích (kể cả khi chưa có âm thanh): pack không sót file của bản trước, Gradle luôn thấy thư mục assets.
  rmSync(packAudio, { recursive: true, force: true });
  mkdirSync(packAudio, { recursive: true });

  const listed = listFiles(distAudio);
  const files = listed.files.filter((file) => file !== 'manifest.json');
  // Kiểm hết trước khi chuyển: có file lạ thì không chuyển file nào, để base không bao giờ bị tách dở.
  const strange = files.filter((file) => !file.includes('/') || !isAudioFile(file) || listed.special.has(file));
  if (strange.length > 0) {
    return {
      code: 1,
      message: `File lạ trong dist/audio (chỉ được có manifest.json và audio/<giọng>/<file âm thanh>): ${strange.join(', ')}`,
      moved: [],
    };
  }

  for (const file of files) moveFile(join(distAudio, file), join(packAudio, file));
  removeEmptyDirs(distAudio);

  // Đường trong manifest tính từ public/ ("audio/<giọng>/<file>"); thiếu file là tools/tts chưa chạy đủ.
  const bundled = new Set(manifest.voices.filter((voice) => voice.bundled).map((voice) => voice.id));
  const missing = [];
  for (const [voice, byKey] of Object.entries(manifest.clips)) {
    if (!bundled.has(voice)) continue;
    for (const path of Object.values(byKey)) {
      const inAudio = String(path).replace(/^\/?audio\//, '');
      if (!existsSync(join(packAudio, inAudio))) missing.push(String(path));
    }
  }
  if (missing.length > 0) {
    const shown = missing.slice(0, 10).join(', ');
    const more = missing.length > 10 ? ` (và ${missing.length - 10} file nữa)` : '';
    return { code: 1, message: `Manifest ghi ${missing.length} file không có: ${shown}${more}`, moved: files };
  }

  // CI (TOMO_REQUIRE_AUDIO=1): manifest sau plugin bundleAudio phải có giọng mang sẵn và giọng nào cũng có đoạn, không thì
  // AAB im lặng (Yêu cầu 4.4). Kiểm ở đây vì đây là manifest thật sẽ vào app, sau khi plugin đã lọc giọng và câu.
  if (requireAudio) {
    const empty = [...bundled].filter((voice) => Object.keys(manifest.clips[voice] ?? {}).length === 0);
    if (bundled.size === 0 || empty.length > 0) {
      const detail = bundled.size === 0 ? 'không có giọng mang sẵn nào' : `giọng không có đoạn: ${empty.join(', ')}`;
      return { code: 1, message: `Bản app không có âm thanh (${detail}).`, moved: files };
    }
  }

  const message =
    files.length === 0
      ? 'Chưa có âm thanh (manifest rỗng): pack không có file nào.'
      : `Đã chuyển ${files.length} file âm thanh vào pack ${AUDIO_PACK}.`;
  return { code: 0, message, moved: files };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [distAudio = DEFAULT_DIST_AUDIO, packAudio = DEFAULT_PACK_AUDIO] = process.argv.slice(2);
  const requireAudio = process.env.TOMO_REQUIRE_AUDIO === '1';
  const { code, message } = splitAudioPack({ distAudio, packAudio, requireAudio });
  (code === 0 ? console.log : console.error)(message);
  process.exit(code);
}
