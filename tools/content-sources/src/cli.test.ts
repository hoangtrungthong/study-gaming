import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { main, REPORT_NOTES, type CliDeps } from './cli';
import { SOURCES } from './sources';
import { FIXTURES, fixture } from './test/fixtures';

let root: string;
let lines: string[];
let deps: CliDeps;
const baseDir = () => join(root, 'tools', 'content-sources');
const cache = (file: string) => join(baseDir(), '.cache', file);
const url = (name: string) => SOURCES.find((s) => s.name === name)!.url;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'content-cli-'));
  mkdirSync(join(baseDir(), 'data'), { recursive: true });
  copyFileSync(join(FIXTURES, 'cefrj.csv'), join(baseDir(), 'data', 'cefrj-1.6.csv'));
  lines = [];
  deps = {
    baseDir: baseDir(),
    repoRoot: root,
    today: '2026-11-20',
    log: (line) => lines.push(line),
    fetcher: async (address) => {
      if (address === url('jmdict')) return gzipSync(fixture('jmdict.xml'));
      return new Uint8Array(Buffer.from(`nội dung ${address}`));
    },
  };
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('lệnh content-sources', () => {
  it('không có lệnh hoặc help thì in hướng dẫn, lệnh lạ thì lỗi', async () => {
    expect(await main([], deps)).toBe(0);
    expect(await main(['help'], deps)).toBe(0);
    expect(await main(['xoa-het'], deps)).toBe(1);
    expect(lines[0]).toContain('pnpm content-sources fetch');
  });

  it('fetch: tải nguồn chọn, ghi sources.lock.json; nguồn lạ thì lỗi', async () => {
    expect(await main(['fetch', 'cefrj', 'jmdict'], deps)).toBe(0);
    const lock = JSON.parse(readFileSync(join(baseDir(), 'sources.lock.json'), 'utf8'));
    expect(lock.sources.map((e: { name: string }) => e.name)).toEqual(['cefrj', 'jmdict']);
    expect(lines.some((l) => l.startsWith('downloaded jmdict'))).toBe(true);

    expect(await main(['fetch', 'oxford'], deps)).toBe(1);
    expect(lines.at(-1)).toBe('Không có nguồn hay nhóm "oxford"');
  });

  it('fetch: nguồn đổi bản thì mã lỗi 1, --update thì nhận', async () => {
    await main(['fetch', 'ngsl'], deps);
    rmSync(cache('NGSL_12_stats.csv'));
    const changed = { ...deps, fetcher: async () => new Uint8Array(Buffer.from('bản mới')) };
    expect(await main(['fetch', 'ngsl'], changed)).toBe(1);
    expect(await main(['fetch', '--update', 'ngsl'], changed)).toBe(0);
  });

  it('check: đọc nguồn trong cache, ghi docs/content-review/<ngày>.md cho dữ liệu MVP thật', async () => {
    await main(['fetch', 'cefrj', 'jmdict'], deps);
    expect(await main(['check'], deps)).toBe(0);
    const report = readFileSync(join(root, 'docs', 'content-review', '2026-11-20.md'), 'utf8');
    expect(report).toContain('Đã xét 126 từ');
    expect(report).toContain('CEFR-J Wordlist 1.6');
    expect(report).toContain('chưa có nguồn waller-*');
    expect(report).toContain(REPORT_NOTES[0]);
    expect(lines.at(-1)).toContain('dòng cần xem');
  });

  it('check: file trong cache khác sha256 của khoá thì dừng, không ghi báo cáo', async () => {
    await main(['fetch', 'ngsl'], deps);
    writeFileSync(cache('NGSL_12_stats.csv'), 'đã bị sửa');
    expect(await main(['check'], deps)).toBe(1);
    expect(lines.at(-1)).toBe(
      'ngsl: NGSL_12_stats.csv khác sha256 trong sources.lock.json — chạy pnpm content-sources fetch',
    );
  });

  it('check: nhận nội dung truyền vào', async () => {
    const empty = { subject: 'en' as const, titleVi: '', titleTarget: '', termLang: 'en' as const, items: [] };
    const content = {
      decks: { en: empty, ja: { ...empty, subject: 'ja' as const }, it: empty },
      sentenceDecks: {},
      regions: { en: [], ja: [], it: [] },
    };
    expect(await main(['check'], { ...deps, content })).toBe(0);
    expect(readFileSync(join(root, 'docs', 'content-review', '2026-11-20.md'), 'utf8')).toContain('Đã xét 0 từ');
  });

  it('tag-levels: thiếu nguồn thì dừng; đủ nguồn thì gắn cấp và ghi lại file dữ liệu', async () => {
    expect(await main(['tag-levels'], deps)).toBe(1);

    mkdirSync(join(baseDir(), '.cache'), { recursive: true });
    copyFileSync(join(FIXTURES, 'waller-vocab.html'), cache('waller-n5-vocab.html'));
    // Chỉ có trang N5: chưa biết từ có ở cấp khác không → không gắn.
    expect(await main(['tag-levels'], deps)).toBe(1);
    writeFileSync(cache('waller-n4-vocab.html'), '<html></html>');
    writeFileSync(cache('waller-n3-vocab.html'), '<html></html>');
    const dataDir = join(root, 'packages', 'content', 'data');
    mkdirSync(dataDir, { recursive: true });
    const deck = (subject: string, items: object[]) =>
      JSON.stringify({ subject, titleVi: 't', titleTarget: 't', termLang: subject, items });
    writeFileSync(
      join(dataDir, 'en.json'),
      deck('en', [
        { id: 'en-apple', term: 'apple', emoji: '🍎', meaningVi: 'quả táo' },
        { id: 'en-fish', term: 'fish', emoji: '🐟', meaningVi: 'con cá' },
        { id: 'en-snail', term: 'snail', emoji: '🐌', meaningVi: 'ốc sên' },
      ]),
    );
    writeFileSync(
      join(dataDir, 'ja.json'),
      deck('ja', [{ id: 'ja-neko', term: 'ねこ', emoji: '🐱', meaningVi: 'mèo' }]),
    );

    expect(await main(['tag-levels'], deps)).toBe(0);
    const en = JSON.parse(readFileSync(join(dataDir, 'en.json'), 'utf8'));
    expect(en.items.map((i: { cefr?: string }) => i.cefr ?? '-')).toEqual(['A1', '-', '-']);
    expect(JSON.parse(readFileSync(join(dataDir, 'ja.json'), 'utf8')).items[0].jlpt).toBe('N5');
    expect(lines).toContain('en.json: gắn 1, nhiều cấp 1, không có 1');
    expect(lines).toContain('  ? en-fish (fish): A1 noun, B1 verb');
    expect(lines).toContain('  - en-snail (snail)');
    expect(lines).toContain('  + ja-neko (ねこ) → N5');
  });
});
