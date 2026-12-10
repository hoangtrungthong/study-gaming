import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { pickBundledVoices } from '../src/audio/bundle';
import { DEFAULT_DIST_AUDIO, DEFAULT_PACK_AUDIO, splitAudioPack } from './split-audio-pack.mjs';

let root: string;
let distAudio: string;
let packAudio: string;

const write = (file: string, content = 'x') => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
};
const writeManifest = (manifest: unknown) => write(join(distAudio, 'manifest.json'), JSON.stringify(manifest));
const voice = (id: string, lang: string, bundled = true) => ({ id, lang, label: id, bundled });
/** Mọi file dưới `dir`, đường tương đối, sắp xếp. */
const tree = (dir: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) =>
          join(entry.parentPath, entry.name)
            .slice(dir.length + 1)
            .replaceAll('\\', '/'),
        )
        .sort()
    : [];

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'tomo-split-'));
  distAudio = join(root, 'dist', 'audio');
  packAudio = join(root, 'android', 'audio_bundled', 'src', 'main', 'assets', 'public', 'audio');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('split-audio-pack', () => {
  it('chuyển file âm thanh theo giọng sang pack, manifest.json ở lại base, không file nào ở cả hai nơi', () => {
    const manifest = {
      voices: [voice('vi-a', 'vi'), voice('en-b', 'en')],
      clips: { 'vi-a': { 'vi|chào': 'audio/vi-a/1.m4a' }, 'en-b': { 'en|hi': 'audio/en-b/2.m4a' } },
    };
    writeManifest(manifest);
    write(join(distAudio, 'vi-a', '1.m4a'), 'tiếng việt');
    write(join(distAudio, 'en-b', '2.m4a'));
    write(join(distAudio, 'en-b', 'sub', '3.OGG'));

    const result = splitAudioPack({ distAudio, packAudio });

    expect(result).toEqual({
      code: 0,
      message: 'Đã chuyển 3 file âm thanh vào pack audio_bundled.',
      moved: ['en-b/2.m4a', 'en-b/sub/3.OGG', 'vi-a/1.m4a'],
    });
    expect(tree(distAudio)).toEqual(['manifest.json']);
    expect(readdirSync(distAudio)).toEqual(['manifest.json']);
    expect(tree(packAudio)).toEqual(['en-b/2.m4a', 'en-b/sub/3.OGG', 'vi-a/1.m4a']);
    expect(readFileSync(join(packAudio, 'vi-a', '1.m4a'), 'utf8')).toBe('tiếng việt');
    // Nội dung manifest của bản app không đổi (Yêu cầu 2.3)
    expect(JSON.parse(readFileSync(join(distAudio, 'manifest.json'), 'utf8'))).toEqual(manifest);
  });

  it('manifest rỗng: không chuyển gì, vẫn tạo thư mục đích để Gradle build được', () => {
    writeManifest({ voices: [], clips: {} });
    expect(splitAudioPack({ distAudio, packAudio })).toEqual({
      code: 0,
      message: 'Chưa có âm thanh (manifest rỗng): pack không có file nào.',
      moved: [],
    });
    expect(existsSync(packAudio)).toBe(true);
    expect(tree(packAudio)).toEqual([]);
  });

  it('dọn file của bản trước ở đích (giọng đã bỏ không còn sót trong pack)', () => {
    write(join(packAudio, 'giong-cu', 'old.m4a'));
    writeManifest({ voices: [voice('vi-a', 'vi')], clips: { 'vi-a': { 'vi|a': 'audio/vi-a/1.m4a' } } });
    write(join(distAudio, 'vi-a', '1.m4a'));
    expect(splitAudioPack({ distAudio, packAudio }).code).toBe(0);
    expect(tree(packAudio)).toEqual(['vi-a/1.m4a']);
  });

  it('manifest ghi file không có (tools/tts chưa chạy đủ): thoát 1, nêu tên file', () => {
    writeManifest({
      voices: [voice('vi-a', 'vi'), voice('vi-b', 'vi', false)],
      clips: {
        'vi-a': { 'vi|a': 'audio/vi-a/1.m4a', 'vi|b': 'audio/vi-a/thieu.m4a', 'vi|c': '/audio/vi-a/1.m4a' },
        // Giọng không đóng gói (tải thêm khi có mạng) không cần có file trong pack
        'vi-b': { 'vi|a': 'audio/vi-b/khong-dong-goi.m4a' },
      },
    });
    write(join(distAudio, 'vi-a', '1.m4a'));
    const result = splitAudioPack({ distAudio, packAudio });
    expect(result.code).toBe(1);
    expect(result.message).toBe('Manifest ghi 1 file không có: audio/vi-a/thieu.m4a');
    expect(result.moved).toEqual(['vi-a/1.m4a']);
  });

  it('thiếu nhiều file: chỉ liệt kê 10 file đầu', () => {
    const clips = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`vi|${i}`, `audio/vi-a/${i}.m4a`]));
    writeManifest({ voices: [voice('vi-a', 'vi')], clips: { 'vi-a': clips } });
    const { code, message } = splitAudioPack({ distAudio, packAudio });
    expect(code).toBe(1);
    expect(message).toContain('Manifest ghi 12 file không có: audio/vi-a/0.m4a');
    expect(message).toContain('(và 2 file nữa)');
  });

  it('có file lạ: thoát 1 và không chuyển file nào', () => {
    writeManifest({ voices: [voice('vi-a', 'vi')], clips: { 'vi-a': { 'vi|a': 'audio/vi-a/1.m4a' } } });
    write(join(distAudio, 'vi-a', '1.m4a'));
    write(join(distAudio, 'vi-a', 'ghi-chu.txt'));
    write(join(distAudio, 'le.m4a'));
    const result = splitAudioPack({ distAudio, packAudio });
    expect(result).toEqual({
      code: 1,
      message:
        'File lạ trong dist/audio (chỉ được có manifest.json và audio/<giọng>/<file âm thanh>): le.m4a, vi-a/ghi-chu.txt',
      moved: [],
    });
    expect(tree(distAudio)).toEqual(['le.m4a', 'manifest.json', 'vi-a/1.m4a', 'vi-a/ghi-chu.txt']);
    expect(tree(packAudio)).toEqual([]);
  });

  it('symlink trong dist/audio là file lạ, dù tên giống file âm thanh (không kéo file ngoài thư mục vào pack)', () => {
    writeManifest({ voices: [voice('vi-a', 'vi')], clips: { 'vi-a': { 'vi|a': 'audio/vi-a/1.m4a' } } });
    write(join(distAudio, 'vi-a', '1.m4a'));
    write(join(root, 'secret.keystore'), 'k');
    symlinkSync(join(root, 'secret.keystore'), join(distAudio, 'vi-a', 'z.m4a'));
    const result = splitAudioPack({ distAudio, packAudio });
    expect(result.code).toBe(1);
    expect(result.message).toContain(': vi-a/z.m4a');
    expect(tree(packAudio)).toEqual([]);
  });

  it('requireAudio (CI): không có giọng mang sẵn, hoặc giọng mang sẵn không có đoạn thì thoát 1', () => {
    writeManifest({ voices: [voice('vi-a', 'vi', false)], clips: {} });
    expect(splitAudioPack({ distAudio, packAudio }).code).toBe(0);
    expect(splitAudioPack({ distAudio, packAudio, requireAudio: true })).toMatchObject({
      code: 1,
      message: 'Bản app không có âm thanh (không có giọng mang sẵn nào).',
    });
    writeManifest({
      voices: [voice('vi-a', 'vi'), voice('en-b', 'en')],
      clips: { 'vi-a': { 'vi|a': 'audio/vi-a/1.m4a' }, 'en-b': {} },
    });
    write(join(distAudio, 'vi-a', '1.m4a'));
    expect(splitAudioPack({ distAudio, packAudio, requireAudio: true }).message).toBe(
      'Bản app không có âm thanh (giọng không có đoạn: en-b).',
    );
    writeManifest({ voices: [voice('vi-a', 'vi')], clips: { 'vi-a': { 'vi|a': 'audio/vi-a/1.m4a' } } });
    write(join(distAudio, 'vi-a', '1.m4a'));
    expect(splitAudioPack({ distAudio, packAudio, requireAudio: true }).code).toBe(0);
  });

  it('thiếu manifest, JSON hỏng, manifest sai dạng: lỗi đầu vào, không đụng tới đích', () => {
    write(join(packAudio, 'giu', 'nguyen.m4a'));
    expect(splitAudioPack({ distAudio, packAudio }).code).toBe(2);
    write(join(distAudio, 'manifest.json'), '{ hỏng');
    expect(splitAudioPack({ distAudio, packAudio }).message).toContain('JSON hỏng');
    for (const bad of [
      null,
      { voices: [] },
      { voices: {}, clips: {} },
      { voices: [], clips: null },
      { voices: [null], clips: {} },
      { voices: [{ lang: 'vi' }], clips: {} },
    ]) {
      writeManifest(bad);
      expect(splitAudioPack({ distAudio, packAudio }).code).toBe(2);
    }
    expect(tree(packAudio)).toEqual(['giu/nguyen.m4a']);
  });

  it('đường mặc định là dist/audio và pack audio_bundled của apps/game', () => {
    expect(DEFAULT_DIST_AUDIO.replaceAll('\\', '/')).toMatch(/apps\/game\/dist\/audio$/);
    expect(DEFAULT_PACK_AUDIO.replaceAll('\\', '/')).toMatch(
      /apps\/game\/android\/audio_bundled\/src\/main\/assets\/public\/audio$/,
    );
  });

  it('bộ âm thanh giả của CI (scripts/fixtures/audio) tách được trọn vẹn sau bước lọc giọng của bản app', () => {
    const fixtures = join(process.cwd(), 'scripts', 'fixtures', 'audio');
    const manifest = JSON.parse(readFileSync(join(fixtures, 'manifest.json'), 'utf8'));
    // CI chép manifest + thư mục giọng (không chép README) vào public/audio; bundleAudio của Vite ghi bundled: true
    writeManifest(pickBundledVoices(manifest).manifest);
    for (const file of tree(fixtures).filter((path) => path.includes('/'))) {
      mkdirSync(dirname(join(distAudio, file)), { recursive: true });
      writeFileSync(join(distAudio, file), readFileSync(join(fixtures, file)));
    }
    const result = splitAudioPack({ distAudio, packAudio });
    expect(result.code).toBe(0);
    expect(result.moved).toHaveLength(3);
    expect(
      tree(packAudio)
        .map((path) => path.split('/')[0])
        .sort(),
    ).toEqual(['en-kokoro-emma', 'ja-voicevox-3', 'vi-vieneu-1']);
  });

  it('chạy được từ dòng lệnh, mã thoát theo kết quả', () => {
    const script = join(process.cwd(), 'scripts', 'split-audio-pack.mjs');
    writeManifest({ voices: [], clips: {} });
    expect(execFileSync(process.execPath, [script, distAudio, packAudio], { encoding: 'utf8' })).toContain(
      'manifest rỗng',
    );
    const env = { ...process.env, TOMO_REQUIRE_AUDIO: '1' };
    expect(() => execFileSync(process.execPath, [script, distAudio, packAudio], { stdio: 'pipe', env })).toThrow(
      expect.objectContaining({ status: 1 }),
    );
    rmSync(join(distAudio, 'manifest.json'));
    expect(() => execFileSync(process.execPath, [script, distAudio, packAudio], { stdio: 'pipe' })).toThrow(
      expect.objectContaining({ status: 2 }),
    );
  });
});
