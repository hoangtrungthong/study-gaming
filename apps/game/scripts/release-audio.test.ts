import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  checkAudioDir,
  DEFAULT_AUDIO_DIR,
  DEFAULT_CONFIG,
  main,
  packAudio,
  readReleaseConfig,
  sha256File,
  tarCommand,
  verifyAsset,
} from './release-audio.mjs';

let root: string;
let audio: string;
let config: string;

const write = (file: string, content: string | Buffer = 'x') => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
};
const SHA_X = '2d711642b726b04401627ca9fbac32f5c8530fb1903cc4db02258717921a4881'; // sha256("x")
const good = { tag: 'audio-20261210', asset: 'tomo-audio-20261210.tar.gz', sha256: SHA_X };
const writeConfig = (value: unknown) => write(config, typeof value === 'string' ? value : JSON.stringify(value));
/** Bộ âm thanh hợp lệ: 2 giọng, 3 đoạn, đủ file. */
const goodAudio = () => {
  write(
    join(audio, 'manifest.json'),
    JSON.stringify({
      voices: [{ id: 'vi-a' }, { id: 'en-b' }],
      clips: {
        'vi-a': { 'vi|chào': 'audio/vi-a/1.m4a', 'vi|bạn': '/audio/vi-a/2.m4a' },
        'en-b': { 'en|apple': 'audio/en-b/1.m4a' },
      },
    }),
  );
  for (const file of ['vi-a/1.m4a', 'vi-a/2.m4a', 'en-b/1.m4a']) write(join(audio, file));
};

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'release-audio-'));
  audio = join(root, 'audio');
  config = join(root, 'audio-release.json');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('release-audio (play-asset-delivery việc 5, PAD-Q8)', () => {
  it('đường mặc định trỏ vào apps/game; audio-release.json trong repo còn chờ bộ âm thanh thật', () => {
    expect(DEFAULT_CONFIG.replaceAll('\\', '/')).toMatch(/apps\/game\/audio-release\.json$/);
    expect(DEFAULT_AUDIO_DIR.replaceAll('\\', '/')).toMatch(/apps\/game\/public\/audio$/);
    const repo = readReleaseConfig();
    // Khi nhóm đã tải bộ âm thanh lên Release thì file phải hợp lệ; trước đó tag = null làm bản phát hành dừng
    expect(repo.code === 0 || repo.message.includes('tag = null')).toBe(true);
  });

  it('đọc cấu hình: hợp lệ, chưa có bộ âm thanh, sai dạng', () => {
    writeConfig(good);
    expect(readReleaseConfig(config)).toEqual({
      code: 0,
      message: `Bộ âm thanh ${good.tag}/${good.asset}`,
      config: good,
    });
    writeConfig({ tag: null, asset: null, sha256: null });
    expect(readReleaseConfig(config)).toMatchObject({ code: 1 });
    expect(readReleaseConfig(join(root, 'khong-co.json')).code).toBe(2);
    for (const bad of [
      '{ hỏng',
      'null',
      { ...good, tag: 'v1' },
      { ...good, tag: 5 },
      { ...good, asset: '../x.tar.gz' },
      { ...good, asset: 'x.zip' },
      { ...good, sha256: 'ABC' },
      { ...good, sha256: SHA_X.toUpperCase() },
    ]) {
      writeConfig(bad);
      expect(readReleaseConfig(config).code).toBe(2);
    }
    writeConfig({ ...good, tag: 'audio-20261210-b2' });
    expect(readReleaseConfig(config).code).toBe(0);
  });

  it('kiểm SHA-256 của tệp vừa tải', () => {
    const file = join(root, good.asset);
    write(file, 'x');
    expect(sha256File(file)).toBe(SHA_X);
    expect(verifyAsset(file, good).code).toBe(0);
    write(file, 'y');
    const wrong = verifyAsset(file, good);
    expect(wrong.code).toBe(1);
    expect(wrong.message).toContain('không dùng tệp này');
    expect(verifyAsset(join(root, 'khong-co'), good).code).toBe(2);
  });

  it('manifest sau khi giải: đủ thì đạt; rỗng, thiếu file, sai dạng thì lỗi', () => {
    goodAudio();
    expect(checkAudioDir(audio)).toEqual({
      code: 0,
      message: '2 giọng, 3 file, đủ và không thừa.',
      files: ['en-b/1.m4a', 'vi-a/1.m4a', 'vi-a/2.m4a'],
    });
    rmSync(join(audio, 'vi-a', '2.m4a'));
    expect(checkAudioDir(audio)).toEqual({ code: 1, message: 'Manifest ghi 1 file không có: /audio/vi-a/2.m4a' });

    write(join(audio, 'manifest.json'), JSON.stringify({ voices: [], clips: {} }));
    expect(checkAudioDir(audio).message).toContain('Manifest rỗng');
    write(join(audio, 'manifest.json'), JSON.stringify({ voices: [{ id: 'a' }], clips: { a: null } }));
    expect(checkAudioDir(audio).code).toBe(1);

    const many = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`k${i}`, `audio/a/${i}.m4a`]));
    write(join(audio, 'manifest.json'), JSON.stringify({ voices: [{ id: 'a' }], clips: { a: many } }));
    expect(checkAudioDir(audio).message).toContain('(và 2 mục nữa)');

    for (const bad of ['{ hỏng', 'null', '{"voices":{},"clips":{}}', '{"voices":[],"clips":null}']) {
      write(join(audio, 'manifest.json'), bad);
      expect(checkAudioDir(audio).code).toBe(2);
    }
  });

  it('chỉ được có manifest + file manifest ghi: symlink, file thừa, đường ra ngoài thư mục giọng đều lỗi', () => {
    goodAudio();
    // Symlink trỏ ra ngoài (vd. upload key giải vào $RUNNER_TEMP): không được lọt vào AAB, dù manifest không ghi
    write(join(root, 'secret.keystore'), 'k');
    symlinkSync(join(root, 'secret.keystore'), join(audio, 'vi-a', 'z.m4a'));
    expect(checkAudioDir(audio)).toEqual({
      code: 1,
      message: 'Có mục không phải file thường (symlink, …): vi-a/z.m4a',
    });
    rmSync(join(audio, 'vi-a', 'z.m4a'));

    write(join(audio, 'vi-a', 'cu.m4a'));
    write(join(audio, 'Thumbs.db'));
    expect(checkAudioDir(audio)).toEqual({ code: 1, message: '2 file manifest không ghi: Thumbs.db, vi-a/cu.m4a' });
    rmSync(join(audio, 'vi-a', 'cu.m4a'));
    rmSync(join(audio, 'Thumbs.db'));
    expect(checkAudioDir(audio).code).toBe(0);

    for (const path of ['audio/../x.m4a', 'audio/a/../../x.m4a', 'audio/x.m4a', 'audio/a/b/c.m4a']) {
      write(join(audio, 'manifest.json'), JSON.stringify({ voices: [{ id: 'a' }], clips: { a: { k: path } } }));
      expect(checkAudioDir(audio).code).toBe(2);
    }
  });

  it('tar của máy: Windows gọi thẳng tar.exe của System32, máy khác gọi tar', () => {
    expect(tarCommand('linux', {})).toBe('tar');
    expect(tarCommand('win32', { SystemRoot: 'D:\\Win' })).toBe('D:\\Win\\System32\\tar.exe');
    expect(tarCommand('win32', {})).toBe('C:\\Windows\\System32\\tar.exe');
    expect(tarCommand()).toBe(process.platform === 'win32' ? tarCommand('win32', process.env) : 'tar');
  });

  it('nén bộ âm thanh: kiểm trước, gọi tar với manifest + đúng các file manifest ghi, ghi audio-release.json', () => {
    goodAudio();
    const calls: string[][] = [];
    let listed = '';
    const tar = (args: string[]) => {
      calls.push(args);
      listed = readFileSync(args[5]!, 'utf8');
      write(args[1]!, 'x'); // tệp nén giả
    };
    const result = packAudio('audio-20261210', { dir: audio, config, outDir: root, tar });
    expect(result.code).toBe(0);
    expect(result.message).toContain('gh release create audio-20261210');
    expect(calls).toEqual([['-czf', join(root, good.asset), '-C', audio, '-T', expect.stringContaining('files.txt')]]);
    expect(listed).toBe('manifest.json\nen-b/1.m4a\nvi-a/1.m4a\nvi-a/2.m4a\n');
    expect(JSON.parse(readFileSync(config, 'utf8'))).toEqual(good);

    expect(packAudio('sai', { dir: audio, config, outDir: root, tar }).code).toBe(2);
    write(join(audio, 'manifest.json'), JSON.stringify({ voices: [], clips: {} }));
    expect(packAudio('audio-20261210', { dir: audio, config, outDir: root, tar }).code).toBe(1);
    expect(calls).toHaveLength(1);
  });

  it('nén thật bằng tar của máy rồi giải ra vẫn qua bước kiểm và khớp SHA-256', () => {
    goodAudio();
    const out = join(root, 'out');
    mkdirSync(out);
    expect(packAudio('audio-20261210', { dir: audio, config, outDir: out }).code).toBe(0);
    const read = readReleaseConfig(config);
    expect(read.code).toBe(0);
    const asset = join(out, good.asset);
    expect(verifyAsset(asset, read.config!).code).toBe(0);
    const extracted = join(root, 'extracted');
    mkdirSync(extracted);
    execFileSync('tar', ['-xzf', asset, '-C', extracted]);
    expect(checkAudioDir(extracted).code).toBe(0);
  });

  it('dòng lệnh: info, verify, check, pack, lệnh sai', () => {
    writeConfig(good);
    expect(main(['info'], { config })).toMatchObject({ code: 0, output: `tag=${good.tag}\nasset=${good.asset}` });
    const file = join(root, good.asset);
    write(file, 'x');
    expect(main(['verify', file], { config }).code).toBe(0);
    expect(main(['verify'], { config }).code).toBe(2);
    goodAudio();
    expect(main(['check', audio]).code).toBe(0);
    expect(main(['pack', 'sai', audio], { config }).code).toBe(2);
    expect(main(['pack', 'sai'], { config }).code).toBe(2);
    expect(main(['khac']).code).toBe(2);
    expect(main([]).code).toBe(2);

    writeConfig({ tag: null, asset: null, sha256: null });
    expect(main(['info'], { config }).code).toBe(1);
    expect(main(['verify', file], { config }).code).toBe(1);
  });

  it('chạy được từ dòng lệnh: stdout chỉ có tag / asset, mã thoát theo kết quả', () => {
    const script = join(process.cwd(), 'scripts', 'release-audio.mjs');
    goodAudio();
    expect(execFileSync(process.execPath, [script, 'check', audio], { encoding: 'utf8', stdio: 'pipe' })).toBe('');
    expect(() => execFileSync(process.execPath, [script], { stdio: 'pipe' })).toThrow(
      expect.objectContaining({ status: 2 }),
    );
    write(join(audio, 'manifest.json'), JSON.stringify({ voices: [], clips: {} }));
    expect(() => execFileSync(process.execPath, [script, 'check', audio], { stdio: 'pipe' })).toThrow(
      expect.objectContaining({ status: 1 }),
    );
  });
});
