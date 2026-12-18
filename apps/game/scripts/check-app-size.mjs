// Kiểm dung lượng AAB theo từng module (spec play-asset-delivery, design mục 4, PAD-Q6; trước đó mvp-android Yêu cầu 2.5).
// Google Play giới hạn: base ≤ 150 MB (nén, tải về), mỗi asset pack ≤ 1,5 GB, base + mọi pack install-time ≤ 4 GB.
// Thêm ngưỡng riêng cho phần cờ nằm trong base (spec chess design §12).
// Đọc central directory của file ZIP (AAB là ZIP) bằng Node thuần, kể cả ZIP64; không giải nén, không đọc dữ liệu file.
// Số đo là kích thước nén trong AAB: gần với con số Google tính nhưng không trùng hẳn (Google tính trên APK sinh cho từng
// máy). Số chính thức: Play Console → App bundle explorer; CI in thêm `bundletool get-size total` để so.
//
// Dùng: node scripts/check-app-size.mjs <đường dẫn .aab> [ngưỡng base MB]   (mặc định 150 MB)
// Thoát 0 khi đạt, 1 khi vượt ngưỡng / thiếu pack / base còn âm thanh, 2 khi thiếu / sai đầu vào.

import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { ASSET_PACKS, isAudioFile } from './asset-packs.mjs';

export const DEFAULT_LIMIT_MB = 150;
export const PACK_LIMIT_MB = 1536;
export const INSTALL_TIME_LIMIT_MB = 4096;
/**
 * Ngưỡng phần cờ trong base (spec chess design §12): đo riêng để biết cờ vua / cờ tướng làm app nặng thêm bao nhiêu.
 * 2 MB là đề xuất (chờ chủ sản phẩm chốt): hai phông hiện chừng 0,65 MB, còn chỗ cho code luật + AI + dữ liệu cờ.
 */
export const BOARD_LIMIT_MB = 2;
const MB = 1024 * 1024;

/** Mục không thuộc module nào: cấu hình và chữ ký của bundle. */
const NOT_MODULE = new Set(['BundleConfig.pb', 'BUNDLE-METADATA', 'META-INF']);

/**
 * File của phần cờ trong base: phông chữ Hán cờ tướng (`public/fonts/`) và phông ký hiệu cờ vua (Vite đặt tên
 * `assets/noto-sans-symbols-2-…`). Code luật, AI, dữ liệu cờ thêm mẫu tên của mình vào đây khi có.
 */
const BOARD_FILE = /^base\/assets\/public\/(fonts\/(tomo-xiangqi|OFL-NotoSansTC)|assets\/noto-sans-symbols-2-)/;

/** @param {string} name tên mục trong AAB */
export const isBoardFile = (name) => BOARD_FILE.test(name);

const EOCD = 0x06054b50;
const ZIP64_LOCATOR = 0x07064b50;
const ZIP64_EOCD = 0x06064b50;
const CENTRAL = 0x02014b50;
const U32_MAX = 0xffffffff;

class ZipError extends Error {}

/** Đọc `length` byte ở `position` của file đang mở. */
function readAt(fd, position, length) {
  const buffer = Buffer.alloc(length);
  const read = readSync(fd, buffer, 0, length, position);
  if (read !== length) throw new ZipError('file bị cắt cụt');
  return buffer;
}

/**
 * Danh sách mục trong ZIP: tên và kích thước nén, chỉ đọc End of Central Directory + central directory.
 * @param {number} fd
 * @returns {{ name: string, compressed: number }[]}
 */
export function readZipEntries(fd) {
  const size = fstatSync(fd).size;
  // EOCD dài 22 byte + chú thích tối đa 65.535 byte, nằm ở cuối file
  const tailLength = Math.min(size, 22 + 0xffff);
  if (tailLength < 22) throw new ZipError('không phải file ZIP');
  const tailStart = size - tailLength;
  const tail = readAt(fd, tailStart, tailLength);
  let eocd = -1;
  for (let i = tail.length - 22; i >= 0; i--) {
    if (tail.readUInt32LE(i) === EOCD) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new ZipError('không thấy End of Central Directory');

  let count = tail.readUInt16LE(eocd + 10);
  let cdSize = tail.readUInt32LE(eocd + 12);
  let cdOffset = tail.readUInt32LE(eocd + 16);
  if (count === 0xffff || cdSize === U32_MAX || cdOffset === U32_MAX) {
    // ZIP64: locator 20 byte nằm ngay trước EOCD, trỏ tới bản ghi ZIP64 EOCD
    const locatorAt = tailStart + eocd - 20;
    if (locatorAt < 0) throw new ZipError('thiếu ZIP64 locator');
    const locator = readAt(fd, locatorAt, 20);
    if (locator.readUInt32LE(0) !== ZIP64_LOCATOR) throw new ZipError('thiếu ZIP64 locator');
    const record = readAt(fd, Number(locator.readBigUInt64LE(8)), 56);
    if (record.readUInt32LE(0) !== ZIP64_EOCD) throw new ZipError('ZIP64 End of Central Directory hỏng');
    count = Number(record.readBigUInt64LE(32));
    cdSize = Number(record.readBigUInt64LE(40));
    cdOffset = Number(record.readBigUInt64LE(48));
  }
  if (cdOffset + cdSize > size) throw new ZipError('central directory nằm ngoài file');

  const cd = readAt(fd, cdOffset, cdSize);
  const entries = [];
  let at = 0;
  for (let i = 0; i < count; i++) {
    if (at + 46 > cd.length || cd.readUInt32LE(at) !== CENTRAL) throw new ZipError('central directory hỏng');
    let compressed = cd.readUInt32LE(at + 20);
    const uncompressed = cd.readUInt32LE(at + 24);
    const nameLength = cd.readUInt16LE(at + 28);
    const extraLength = cd.readUInt16LE(at + 30);
    const commentLength = cd.readUInt16LE(at + 32);
    const name = cd.toString('utf8', at + 46, at + 46 + nameLength);
    if (compressed === U32_MAX) {
      // Trường mở rộng ZIP64 (id 0x0001): lần lượt kích thước gốc (nếu bị đặt 0xFFFFFFFF) rồi kích thước nén
      let extra = at + 46 + nameLength;
      const end = extra + extraLength;
      let found = false;
      while (extra + 4 <= end) {
        const id = cd.readUInt16LE(extra);
        const length = cd.readUInt16LE(extra + 2);
        if (id === 0x0001) {
          const offset = extra + 4 + (uncompressed === U32_MAX ? 8 : 0);
          if (offset + 8 > extra + 4 + length) break;
          compressed = Number(cd.readBigUInt64LE(offset));
          found = true;
          break;
        }
        extra += 4 + length;
      }
      if (!found) throw new ZipError(`thiếu trường ZIP64 của ${name}`);
    }
    entries.push({ name, compressed });
    at += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

const mb = (bytes) => (bytes / MB).toFixed(1);

/**
 * @param {string[]} args tham số dòng lệnh (sau tên script)
 * @param {(path: string) => { name: string, compressed: number }[]} [listEntries] đọc mục ZIP (test thay được)
 * @returns {{ code: 0 | 1 | 2, message: string }}
 */
export function checkAppSize(args, listEntries = listZipFile) {
  const [file, limitArg] = args;
  if (!file) return { code: 2, message: 'Thiếu đường dẫn file .aab.' };
  const limitMb = limitArg === undefined ? DEFAULT_LIMIT_MB : Number(limitArg);
  if (!Number.isFinite(limitMb) || limitMb <= 0) return { code: 2, message: `Ngưỡng không hợp lệ: ${limitArg}` };

  let entries;
  try {
    entries = listEntries(file);
  } catch (error) {
    const reason = error instanceof ZipError ? error.message : 'không đọc được file';
    return { code: 2, message: `Không đọc được ${file}: ${reason}.` };
  }

  /** @type {Map<string, number>} */
  const modules = new Map();
  const audioInBase = [];
  let board = 0;
  for (const { name, compressed } of entries) {
    const top = name.split('/')[0];
    if (!name.includes('/') || NOT_MODULE.has(top)) continue;
    modules.set(top, (modules.get(top) ?? 0) + compressed);
    if (name.startsWith('base/assets/public/audio/') && isAudioFile(name)) audioInBase.push(name);
    if (isBoardFile(name)) board += compressed;
  }
  if (!modules.has('base')) return { code: 2, message: `${file}: không có module base/ — không phải file AAB.` };

  const problems = [];
  const rows = [];
  const base = modules.get('base');
  rows.push(['base', 'base', base]);
  if (base > limitMb * MB) problems.push(`base ${mb(base)} MB vượt ngưỡng ${limitMb} MB`);

  let installTime = base;
  for (const [name, delivery] of Object.entries(ASSET_PACKS)) {
    const size = modules.get(name);
    if (size === undefined) {
      problems.push(`thiếu pack ${name} (kiểm assetPacks trong android/app/build.gradle)`);
      continue;
    }
    rows.push([name, delivery, size]);
    if (size > PACK_LIMIT_MB * MB) problems.push(`pack ${name} ${mb(size)} MB vượt ${PACK_LIMIT_MB} MB`);
    if (delivery === 'install-time') installTime += size;
  }
  for (const [name, size] of modules) {
    if (name === 'base' || name in ASSET_PACKS) continue;
    rows.push([name, '?', size]);
    problems.push(`module ${name} chưa khai trong scripts/asset-packs.mjs`);
  }
  if (installTime > INSTALL_TIME_LIMIT_MB * MB) {
    problems.push(`base + pack install-time ${mb(installTime)} MB vượt ${INSTALL_TIME_LIMIT_MB} MB`);
  }
  if (board > BOARD_LIMIT_MB * MB) problems.push(`phần cờ trong base ${mb(board)} MB vượt ${BOARD_LIMIT_MB} MB`);
  if (audioInBase.length > 0) {
    problems.push(`base còn ${audioInBase.length} file âm thanh (vd. ${audioInBase[0]}): build:app chưa tách vào pack`);
  }

  const table = [
    '| Module | Kiểu giao | MB |',
    '|---|---|---|',
    ...rows.map(([name, delivery, size]) => `| ${name} | ${delivery} | ${mb(size)} |`),
    `| base + install-time | | ${mb(installTime)} |`,
    `| phần cờ (trong base) | | ${mb(board)} |`,
  ].join('\n');
  if (problems.length > 0) {
    return {
      code: 1,
      message: `${file}:\n${table}\n\nChưa đạt:\n- ${problems.join('\n- ')}\nXem docs/mobile-app.md mục 9.`,
    };
  }
  return {
    code: 0,
    message: `${file}:\n${table}\n\nĐạt (base ≤ ${limitMb} MB, pack ≤ ${PACK_LIMIT_MB} MB, tổng ≤ ${INSTALL_TIME_LIMIT_MB} MB, phần cờ ≤ ${BOARD_LIMIT_MB} MB).`,
  };
}

/** Mở file, đọc mục ZIP, đóng file. */
function listZipFile(path) {
  const fd = openSync(path, 'r');
  try {
    return readZipEntries(fd);
  } finally {
    closeSync(fd);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { code, message } = checkAppSize(process.argv.slice(2));
  (code === 0 ? console.log : console.error)(message);
  process.exit(code);
}
