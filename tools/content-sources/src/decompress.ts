import { spawnSync } from 'node:child_process';
import { gunzipSync, inflateRawSync } from 'node:zlib';

/** Giải nén `.gz` (JMdict, KANJIDIC2). */
export function gunzip(data: Uint8Array): Uint8Array {
  return gunzipSync(data);
}

/**
 * Lấy một file trong `.zip` (Unihan). Chỉ hỗ trợ kiểu lưu thẳng (0) và deflate (8), không hỗ trợ zip64 — đủ cho các
 * nguồn đang dùng, khỏi thêm thư viện.
 */
export function unzipEntry(data: Uint8Array, name: string): Uint8Array {
  const buf = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  let end = -1;
  for (let i = buf.length - 22; i >= 0; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new Error('Không phải file zip (không thấy mục lục cuối)');

  const count = buf.readUInt16LE(end + 10);
  let pos = buf.readUInt32LE(end + 16);
  for (let n = 0; n < count; n++) {
    const method = buf.readUInt16LE(pos + 10);
    const size = buf.readUInt32LE(pos + 20);
    const nameLength = buf.readUInt16LE(pos + 28);
    const extraLength = buf.readUInt16LE(pos + 30);
    const commentLength = buf.readUInt16LE(pos + 32);
    const local = buf.readUInt32LE(pos + 42);
    const entryName = buf.toString('utf8', pos + 46, pos + 46 + nameLength);
    pos += 46 + nameLength + extraLength + commentLength;
    if (entryName !== name) continue;

    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const body = buf.subarray(start, start + size);
    if (method === 0) return body;
    if (method === 8) return inflateRawSync(body);
    throw new Error(`Kiểu nén ${method} của "${name}" chưa hỗ trợ`);
  }
  throw new Error(`Không có "${name}" trong file zip`);
}

/** Chạy một lệnh ngoài, đưa dữ liệu vào stdin, nhận stdout. Tách ra để test thay được. */
export type Runner = (command: string, args: string[], input: Uint8Array) => Uint8Array;

export const runCommand: Runner = (command, args, input) => {
  const result = spawnSync(command, args, { input, maxBuffer: 1024 * 1024 * 1024 });
  if (result.error) throw new Error(`Không chạy được ${command}: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`${command} lỗi: ${result.stderr.toString().trim()}`);
  return result.stdout;
};

/**
 * Giải nén `.bz2` (Tatoeba) bằng lệnh `bzip2` của máy (có sẵn trên Git Bash, Linux, macOS): Node không có bzip2 và dự án
 * không thêm thư viện chỉ cho việc này.
 */
export function bunzip2(data: Uint8Array, run: Runner = runCommand): Uint8Array {
  return run('bzip2', ['-dc'], data);
}
