import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { decks } from '@study/content';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { main, REPORT_NOTES, type CliDeps } from './cli';
import { formatJson } from './json';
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
    const words = Object.values(decks).reduce((n, d) => n + d.items.length, 0);
    expect(report).toContain(`Đã xét ${words} từ`);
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

describe('lệnh review-sheet', () => {
  const ja = decks.ja.items.slice(0, 2).map((i) => i.id);
  const content = {
    decks,
    sentenceDecks: {},
    regions: {
      en: [],
      it: [],
      ja: [
        {
          id: 'ja-r9',
          subject: 'ja' as const,
          order: 9,
          titleVi: 'Vùng thử',
          titleTarget: 'ためし',
          status: 'draft' as const,
          levels: [{ id: 'ja-r9-l1', game: 'match' as const, items: ja, newWords: ja }],
        },
      ],
    },
  };
  const out = (file: string) => join(root, 'docs', 'content-review', file);

  it('ghi Markdown + CSV cho môn còn vùng draft, báo môn không còn draft và xoá bảng cũ của môn đó', async () => {
    mkdirSync(join(root, 'docs', 'content-review'), { recursive: true });
    writeFileSync(out('draft-en.md'), 'cũ');
    writeFileSync(out('draft-en.csv'), 'cũ');
    expect(await main(['review-sheet'], { ...deps, content })).toBe(0);
    expect(existsSync(out('draft-en.md'))).toBe(false);
    expect(existsSync(out('draft-en.csv'))).toBe(false);
    expect(readFileSync(out('draft-ja.md'), 'utf8')).toContain('## ja-r9 — Vùng thử — ためし');
    expect(readFileSync(out('draft-ja.csv'), 'utf8')).toContain(ja[0]);
    expect(lines).toContain('en: không còn vùng draft.');
    expect(lines).toContain('ja: 1 vùng draft, 2 dòng → docs/content-review/draft-ja.{md,csv}');
  });

  it('chọn môn; môn lạ thì lỗi', async () => {
    expect(await main(['review-sheet', 'ja'], { ...deps, content })).toBe(0);
    expect(lines).not.toContain('en: không còn vùng draft.');
    expect(await main(['review-sheet', 'fr'], { ...deps, content })).toBe(1);
    expect(lines.at(-1)).toBe('Môn lạ: fr (có: en, ja, it)');
  });

  it('không truyền content thì dùng dữ liệu thật của @study/content', async () => {
    expect(await main(['review-sheet', 'it'], deps)).toBe(0);
    expect(lines.at(-1)).toMatch(/^it: /);
  });

  it('--regions: chỉ vùng của lô, ghi lô trong bảng; đặt trước hay sau tên môn đều được', async () => {
    expect(await main(['review-sheet', '--regions', '9', 'ja'], { ...deps, content })).toBe(0);
    expect(lines.at(-1)).toBe('ja: 1 vùng draft (vùng 9), 2 dòng → docs/content-review/draft-ja.{md,csv}');
    expect(readFileSync(out('draft-ja.md'), 'utf8')).toContain('review-sheet ja --regions 9`');
    expect(existsSync(out('draft-en.md'))).toBe(false);
  });

  it('--regions sai dạng hoặc thiếu số thì mã 1; vùng không còn draft thì báo lỗi', async () => {
    expect(await main(['review-sheet', 'ja', '--regions', '5-3'], { ...deps, content })).toBe(1);
    expect(lines.at(-1)).toBe('--regions cần số vùng: 3, 3-5 hoặc 3,4 (số nguyên dương)');
    expect(await main(['review-sheet', 'ja', '--regions'], { ...deps, content })).toBe(1);
    expect(await main(['review-sheet', 'ja', '--regions', '8-9'], { ...deps, content })).toBe(1);
    expect(lines.at(-1)).toBe('ja: không có vùng draft ja-r8');
    expect(existsSync(out('draft-ja.md'))).toBe(false);
  });

  it('--regions cho mọi môn: một môn thiếu vùng của lô thì không ghi bảng của môn nào', async () => {
    expect(await main(['review-sheet', '--regions', '9'], { ...deps, content })).toBe(1);
    expect(lines.at(-1)).toBe('en: không có vùng draft en-r9');
    expect(existsSync(out('draft-ja.md'))).toBe(false);
  });
});

describe('lệnh release', () => {
  const dataDir = () => join(root, 'packages', 'content', 'data');
  const path = (file: string) => join(dataDir(), file);
  const write = (file: string, value: object) => {
    mkdirSync(join(path(file), '..'), { recursive: true });
    writeFileSync(path(file), formatJson(value));
  };
  const read = (file: string) => JSON.parse(readFileSync(path(file), 'utf8'));
  const GAMES = ['match', 'listen', 'memory', 'star', 'rain', 'write'] as const;
  const word = (n: number, i: number) => `en-w${n}${i}`;
  /** Vùng đúng khuôn: 5 màn dạy mỗi màn 1 từ mới, màn 6 Viết Lại Từ ôn từ đầu vùng. */
  const region = (n: number, status?: 'draft') => ({
    id: `en-r${n}`,
    subject: 'en',
    order: n,
    titleVi: `Vùng ${n}`,
    titleTarget: `Region ${n}`,
    ...(status ? { status } : {}),
    levels: GAMES.map((game, i) => ({
      id: `en-r${n}-l${i + 1}`,
      game,
      items: [word(n, i < 5 ? i : 0)],
      ...(i < 5 ? { newWords: [word(n, i)] } : {}),
    })),
  });
  const cards = (meaning = 'táo') =>
    [1, 2, 3, 4].flatMap((n) =>
      [0, 1, 2, 3, 4].map((i) => ({ id: word(n, i), term: `w${n}${i}`, emoji: '🍎', meaningVi: meaning })),
    );
  const levelIds = (n: number) => GAMES.map((_, i) => `en-r${n}-l${i + 1}`);
  const snapshot = () => ['regions/en/A1.json', 'released-level-ids.json'].map((f) => readFileSync(path(f), 'utf8'));

  beforeEach(() => {
    write('en.json', { subject: 'en', titleVi: 't', titleTarget: 't', termLang: 'en', items: cards() });
    write('ja.json', { subject: 'ja', titleVi: 't', titleTarget: 't', termLang: 'ja', items: [] });
    write('mazes.json', { mazes: [] });
    write('kana-strokes.json', { kana: [{ char: 'か', romaji: 'ka', strokes: [] }] });
    write('regions/en/A1.json', { regions: [region(1), region(2, 'draft'), region(3, 'draft'), region(4, 'draft')] });
    write('released-level-ids.json', { levelIds: ['ja-r1-l1', ...levelIds(1)] });
  });

  it('sai môn / thiếu vùng / vùng sai dạng thì báo cách dùng, mã 1', async () => {
    for (const argv of [[], ['fr', '2'], ['constructor', '2'], ['../en', '2'], ['en'], ['en', 'r2'], ['en', '0']]) {
      expect(await main(['release', ...argv], deps)).toBe(1);
      expect(lines.at(-1)).toMatch(/^Dùng: release <môn> <vùng \.\.\.>/);
    }
  });

  it('phát hành lô: đổi status reviewed, nối mã màn theo thứ tự vùng vào cuối, giữ vùng sau là draft', async () => {
    expect(await main(['release', 'en', '3', '2'], deps)).toBe(0);
    const regions = read('regions/en/A1.json').regions as { id: string; status?: string }[];
    expect(regions.map((r) => [r.id, r.status])).toEqual([
      ['en-r1', undefined],
      ['en-r2', 'reviewed'],
      ['en-r3', 'reviewed'],
      ['en-r4', 'draft'],
    ]);
    // Khoá `status` giữ chỗ cũ trong vùng
    expect(Object.keys(regions[1]!)).toEqual(['id', 'subject', 'order', 'titleVi', 'titleTarget', 'status', 'levels']);
    expect(read('released-level-ids.json').levelIds).toEqual([
      'ja-r1-l1',
      ...levelIds(1),
      ...levelIds(2),
      ...levelIds(3),
    ]);
    // Ghi bằng formatJson (cùng định dạng Prettier), không để lại file tạm
    for (const text of snapshot()) expect(formatJson(JSON.parse(text))).toBe(text);
    expect(existsSync(path('released-level-ids.json.tmp'))).toBe(false);
    expect(existsSync(path('regions/en/A1.json.tmp'))).toBe(false);
    expect(lines).toContain(
      'en: đã phát hành en-r2, en-r3 (status reviewed), nối 12 mã màn vào released-level-ids.json.',
    );
    // Chạy lại cùng lô: đã duyệt rồi, không nối trùng
    const before = snapshot();
    expect(await main(['release', 'en', '2-3'], deps)).toBe(1);
    expect(lines).toContain('  ! en-r2: đã duyệt rồi, không phát hành lại');
    expect(snapshot()).toEqual(before);
  });

  it('có lỗi thì không ghi file nào: vùng không có, đã duyệt, bỏ cách vùng draft, mã màn đã phát hành', async () => {
    const before = snapshot();
    expect(await main(['release', 'en', '1', '3', '9'], deps)).toBe(1);
    expect(lines).toEqual([
      '  ! en-r1: đã duyệt rồi, không phát hành lại',
      '  ! en-r9: không có vùng này',
      '  ! en-r2: còn draft mà đứng trước vùng của lô; phát hành theo thứ tự vùng',
      'en: chưa phát hành, 3 lỗi; không ghi file nào.',
    ]);
    expect(snapshot()).toEqual(before);
    write('released-level-ids.json', { levelIds: [...levelIds(1), 'en-r2-l4'] });
    const withReleased = snapshot();
    expect(await main(['release', 'en', '2'], deps)).toBe(1);
    expect(lines).toContain('  ! en-r2-l4: đã có trong released-level-ids.json');
    expect(snapshot()).toEqual(withReleased);
  });

  it('màn của lô đặt sai mã (mã của vùng khác) vẫn chặn lô', async () => {
    const r2 = region(2, 'draft');
    r2.levels[2] = { ...r2.levels[2]!, id: 'en-r9-l3' };
    write('regions/en/A1.json', { regions: [region(1), r2, region(3, 'draft')] });
    const before = snapshot();
    expect(await main(['release', 'en', '2'], deps)).toBe(1);
    expect(lines).toContain('  ! en/en-r9-l3: id màn phải bắt đầu bằng "en-r2-l"');
    expect(snapshot()).toEqual(before);
  });

  it('kiểm nội dung của lô (thẻ, câu, khuôn vùng); lỗi của vùng ngoài lô không chặn', async () => {
    const items = cards().map((c) => (c.id === word(2, 1) ? { ...c, meaningVi: '' } : c));
    write('en.json', { subject: 'en', titleVi: 't', titleTarget: 't', termLang: 'en', items });
    const r2 = region(2, 'draft');
    r2.levels[1] = { ...r2.levels[1]!, sentences: ['en-s-1', 'en-s-zz'] } as (typeof r2.levels)[number];
    const r3 = { ...region(3, 'draft'), levels: region(3, 'draft').levels.slice(0, 5) };
    write('regions/en/A1.json', { regions: [region(1), r2, r3] });
    write('sentences/en.json', { subject: 'en', sentences: [{ id: 'en-s-1', chunks: ['I', 'run'], textVi: '' }] });
    const before = snapshot();
    expect(await main(['release', 'en', '2'], deps)).toBe(1);
    expect(snapshot()).toEqual(before);
    expect(lines).toEqual([
      '  ! en/en-r2-l2: câu "en-s-zz" không tồn tại',
      '  ! en/en-w21: thiếu meaningVi',
      '  ! en/en-s-1: thiếu textVi',
      'en: chưa phát hành, 3 lỗi; không ghi file nào.',
    ]);
    // Vùng 3 thiếu màn: lô gồm vùng 3 thì bị chặn
    lines.length = 0;
    write('en.json', { subject: 'en', titleVi: 't', titleTarget: 't', termLang: 'en', items: cards() });
    write('regions/en/A1.json', { regions: [region(1), region(2, 'draft'), r3] });
    expect(await main(['release', 'en', '2-3'], deps)).toBe(1);
    expect(lines).toContain('  ! en/en-r3: cần đúng 6 màn');
    // Thẻ / câu hỏng chỉ ở vùng ngoài lô không chặn vùng 2
    const broken = cards().map((c) => (c.id === word(3, 1) ? { ...c, meaningVi: '' } : c));
    write('en.json', { subject: 'en', titleVi: 't', titleTarget: 't', termLang: 'en', items: broken });
    const r3s = region(3, 'draft');
    r3s.levels[1] = { ...r3s.levels[1]!, sentences: ['en-s-3'] } as (typeof r3s.levels)[number];
    write('regions/en/A1.json', { regions: [region(1), region(2, 'draft'), r3s] });
    write('sentences/en.json', { subject: 'en', sentences: [{ id: 'en-s-3', chunks: ['I'], textVi: '' }] });
    lines.length = 0;
    expect(await main(['release', 'en', '2'], deps)).toBe(0);
    // Không có file câu cũng chạy
    rmSync(path('sentences/en.json'));
    expect(await main(['release', 'en', '3'], deps)).toBe(1);
    expect(lines.at(-1)).toBe('en: chưa phát hành, 2 lỗi; không ghi file nào.');
  });

  it('lô có màn Ghép Bộ Kanji khi bảng ghép kanji còn draft thì bị chặn (phase-2 J3)', async () => {
    const r2 = region(2, 'draft');
    r2.levels[1] = { id: 'en-r2-l2', game: 'kanji', kanjiSet: ['休'] } as unknown as (typeof r2.levels)[number];
    write('regions/en/A1.json', { regions: [region(1), r2] });
    const before = snapshot();
    expect(await main(['release', 'en', '2'], deps)).toBe(1);
    expect(lines).toContain('  ! en/en-r2-l2: vùng đã duyệt không được dùng bảng ghép kanji còn draft');
    expect(snapshot()).toEqual(before);
  });

  it('đọc file bản đồ mạng và file truyện của repo để kiểm màn mạng / truyện của lô (phase-2 I6, E3)', async () => {
    const r2 = region(2, 'draft');
    r2.levels[1] = { id: 'en-r2-l2', game: 'network', network: 'it-net-x' } as unknown as (typeof r2.levels)[number];
    r2.levels[2] = { id: 'en-r2-l3', game: 'story', story: 'en-story-x' } as unknown as (typeof r2.levels)[number];
    write('regions/en/A1.json', { regions: [region(1), r2] });
    // File của repo đã duyệt nhưng không có bản đồ / truyện của lô (file đóng gói thì còn draft)
    write('networks/it.json', { status: 'reviewed', networks: [] });
    write('stories/en.json', { status: 'reviewed', stories: [] });
    const before = snapshot();
    expect(await main(['release', 'en', '2'], deps)).toBe(1);
    expect(lines).toContain('  ! en/en-r2-l2: bản đồ mạng "it-net-x" không tồn tại');
    expect(lines).toContain('  ! en/en-r2-l3: truyện "en-story-x" không tồn tại');
    expect(lines.filter((l) => l.includes('còn draft'))).toEqual([]);
    expect(snapshot()).toEqual(before);
  });

  it('đảo chưa có file tầng thì báo vùng không có', async () => {
    expect(await main(['release', 'ja', '1'], deps)).toBe(1);
    expect(lines).toContain('  ! ja-r1: không có vùng này');
  });
});

describe('lệnh build-tiers', () => {
  const dataDir = () => join(root, 'packages', 'content', 'data');
  const write = (path: string, value: object) => {
    mkdirSync(join(dataDir(), path, '..'), { recursive: true });
    writeFileSync(join(dataDir(), path), JSON.stringify(value));
  };
  const read = (path: string) => JSON.parse(readFileSync(join(dataDir(), path), 'utf8'));
  const deck = (subject: string) => ({ subject, titleVi: 't', titleTarget: 't', termLang: subject, items: [] });

  beforeEach(() => {
    for (const s of ['en', 'ja', 'it']) write(`${s}.json`, deck(s));
    write('mazes.json', { mazes: [] });
    write('kana-strokes.json', { kana: [{ char: 'か', romaji: 'ka', strokes: [] }] });
  });

  it('sai môn / tầng / --regions thì báo cách dùng, mã 1', async () => {
    expect(await main(['build-tiers'], deps)).toBe(1);
    expect(await main(['build-tiers', 'en', 'C1'], deps)).toBe(1);
    expect(await main(['build-tiers', 'fr', 'A1'], deps)).toBe(1);
    expect(lines.at(-1)).toContain('tầng phải có trong TIERS');
    expect(await main(['build-tiers', 'en', 'A1', '--regions', '0'], deps)).toBe(1);
    expect(lines.at(-1)).toBe('--regions phải là số nguyên dương');
  });

  it('en: tạo file tầng, nối vùng draft, thêm thẻ trống, in việc cần soạn; nhận nhóm AI ở data/topics', async () => {
    mkdirSync(join(baseDir(), 'data', 'topics'), { recursive: true });
    writeFileSync(join(baseDir(), 'data', 'topics', 'en-A1.csv'), 'key,topic\na.m.,Daily life\n');
    expect(await main(['build-tiers', 'en', 'A1', '--regions', '5'], deps)).toBe(0);
    const tier = read('regions/en/A1.json');
    expect(tier.regions.map((r: { id: string; status: string }) => [r.id, r.status])).toEqual([['en-r1', 'draft']]);
    expect(read('en.json').items.map((i: { id: string }) => i.id)).toEqual(['en-a', 'en-a-m', 'en-fish', 'en-apple']);
    expect(lines.some((l) => l.startsWith('en A1: thêm 1 vùng draft (en-r1), còn 0 từ'))).toBe(true);
    expect(lines).toContain('  - en-a (a): soạn emoji, meaningVi, example + exampleVi, explainVi');
    // Chạy lại: hết từ, không thêm vùng.
    expect(await main(['build-tiers', 'en', 'A1'], deps)).toBe(0);
    expect(lines.at(-1)).toBe('en A1: thêm 0 vùng draft (không có), còn 0 từ chưa vào vùng.');
  });

  it('ja / it: đọc Waller N5 và GDPT; thiếu nguồn thì báo lỗi', async () => {
    expect(await main(['build-tiers', 'ja', 'N5'], deps)).toBe(1);
    expect(lines.at(-1)).toBe('Thiếu nguồn waller-n5-vocab: chạy pnpm content-sources fetch check trước.');
    mkdirSync(join(baseDir(), '.cache'), { recursive: true });
    copyFileSync(join(FIXTURES, 'waller-vocab.html'), cache('waller-n5-vocab.html'));
    copyFileSync(join(FIXTURES, 'waller-kanji.html'), cache('waller-n5-kanji.html'));
    expect(await main(['build-tiers', 'ja', 'N5'], deps)).toBe(0);
    expect(read('regions/ja/N5.json').regions[0].levels[1].kana).toEqual(['か']);

    copyFileSync(join(FIXTURES, 'gdpt-informatics.csv'), join(baseDir(), 'data', 'gdpt-2018-informatics.csv'));
    expect(await main(['build-tiers', 'it', 'kids'], deps)).toBe(0);
    expect(read('it.json').items[0].itLevel).toBe('kids');
    expect(lines.some((l) => l.includes('soạn mê cung mới'))).toBe(true);
  });

  it('xoay trò mới vào vùng draft chưa phát hành; --dry-run chỉ in, không ghi file (P2-Q23)', async () => {
    copyFileSync(join(FIXTURES, 'gdpt-informatics.csv'), join(baseDir(), 'data', 'gdpt-2018-informatics.csv'));
    const level = (r: number, i: number, game: string) => ({
      id: `it-r${r}-l${i + 1}`,
      game,
      ...(i < 4 ? { items: [`w${r}-${i}`], newWords: [`w${r}-${i}`] } : { items: [`w${r}-0`] }),
    });
    const games = ['match', 'listen', 'memory', 'star', 'rain', 'write'];
    const reg = (r: number, status: string) => ({
      id: `it-r${r}`,
      subject: 'it',
      order: r,
      titleVi: 'v',
      titleTarget: 'v',
      status,
      levels: games.map((g, i) => level(r, i, g)),
    });
    const regionsFile = { regions: [reg(1, 'reviewed'), reg(2, 'draft'), reg(3, 'draft')] };
    write('regions/it/kids.json', regionsFile);
    write('released-level-ids.json', { levelIds: [...games.map((_, i) => `it-r1-l${i + 1}`), 'it-r3-l1'] });
    const before = readFileSync(join(dataDir(), 'regions/it/kids.json'), 'utf8');
    const deckBefore = readFileSync(join(dataDir(), 'it.json'), 'utf8');
    expect(await main(['build-tiers', 'it', 'kids', '--dry-run'], deps)).toBe(0);
    expect(lines).toContain('it kids: 1 màn draft đổi sang trò mới (--dry-run: không ghi file).');
    expect(lines).toContain('  ~ it-r2-l3: memory → truefalse');
    expect(readFileSync(join(dataDir(), 'regions/it/kids.json'), 'utf8')).toBe(before);
    expect(readFileSync(join(dataDir(), 'it.json'), 'utf8')).toBe(deckBefore);
    expect(await main(['build-tiers', 'it', 'kids', '--regions', '1'], deps)).toBe(0);
    expect(lines).toContain('it kids: 1 màn draft đổi sang trò mới.');
    const after = read('regions/it/kids.json').regions as { levels: { game: string }[] }[];
    expect(after[0]).toEqual(regionsFile.regions[0]);
    expect(after[1]!.levels[2]!.game).toBe('truefalse');
    expect(after[2]).toEqual(regionsFile.regions[2]);
  });

  it('đảo đang sai khuôn thì in lỗi khuôn, mã 1', async () => {
    const bad = { id: 'en-r1', subject: 'en', order: 1, titleVi: 'v', titleTarget: 'v', levels: [] };
    write('regions/en/A1.json', { regions: [bad] });
    expect(await main(['build-tiers', 'en', 'A1'], deps)).toBe(1);
    expect(lines).toContain('  ! en/en-r1: cần đúng 6 màn');
  });
});

describe('lệnh examples', () => {
  const dataDir = () => join(root, 'packages', 'content', 'data');
  const write = (path: string, value: object) => {
    mkdirSync(join(dataDir(), path, '..'), { recursive: true });
    writeFileSync(join(dataDir(), path), JSON.stringify(value));
  };
  const read = (path: string) => JSON.parse(readFileSync(join(dataDir(), path), 'utf8'));
  const putCache = (file: string, text: string) => {
    mkdirSync(join(baseDir(), '.cache'), { recursive: true });
    writeFileSync(cache(file), text);
  };
  const level = (id: string, newWords: string[]) => ({ id, game: 'match', items: newWords, newWords });

  beforeEach(() => {
    // File .bz2 trong test là chữ thường: "giải nén" = giữ nguyên.
    deps.run = (_cmd, _args, input) => input;
    write('ja.json', {
      subject: 'ja',
      titleVi: 't',
      titleTarget: 't',
      termLang: 'ja',
      items: [
        { id: 'ja-mizu', term: '水', reading: 'みず', emoji: '💧', meaningVi: 'nước' },
        { id: 'ja-yama', term: '山', reading: 'やま', emoji: '⛰️', meaningVi: 'núi' },
      ],
    });
    const region = (order: number, status: string | undefined, words: string[]) => ({
      id: `ja-r${order}`,
      subject: 'ja',
      order,
      titleVi: 'v',
      titleTarget: 'v',
      ...(status ? { status } : {}),
      levels: [level(`ja-r${order}-l1`, words)],
    });
    write('regions/ja/N5.json', { regions: [region(1, undefined, ['ja-yama']), region(2, 'draft', ['ja-mizu'])] });
    write('examples/en.json', { subject: 'en', examples: [] });
  });

  it('môn không có câu Tatoeba thì báo cách dùng; thiếu nguồn thì báo lỗi', async () => {
    expect(await main(['examples', 'it'], deps)).toBe(1);
    expect(lines.at(-1)).toBe('Dùng: examples <en|ja> (đảo IT không có câu ví dụ Tatoeba)');
    expect(await main(['examples', 'ja'], deps)).toBe(1);
    expect(lines.at(-1)).toContain('Thiếu nguồn waller-n5-kanji');
  });

  it('ja: ghi câu vào thẻ của vùng draft còn trống ví dụ, examples/ja.json và credits.json', async () => {
    putCache(
      'waller-n5-kanji.html',
      '<table border="1"><tr><td>水</td><td>スイ</td><td>みず</td><td>water</td></tr></table>',
    );
    putCache(
      'jpn_sentences_detailed.tsv.bz2',
      '20\tjpn\t水をのみます。\tken\t\N\t\N\n21\tjpn\t山です。\tken\t\N\t\N\n',
    );
    putCache('vie_sentences_detailed.tsv.bz2', '5\tvie\tTôi uống nước.\tlan\t\N\t\N\n6\tvie\tLà núi.\tlan\t\N\t\N\n');
    putCache('vie-jpn_links.tsv.bz2', '5\t20\n6\t21\n');
    expect(await main(['examples', 'ja'], deps)).toBe(0);
    const mizu = read('ja.json').items[0];
    expect(mizu.example).toBe('水をのみます。');
    expect(mizu.exampleSource).toEqual({ tatoebaId: 20, author: 'ken', license: 'CC BY 2.0 FR', viFrom: 'tatoeba' });
    expect(read('ja.json').items[1].example).toBeUndefined();
    expect(read('examples/ja.json').examples.map((e: { itemId: string }) => e.itemId)).toEqual(['ja-mizu']);
    const credits = read('credits.json');
    expect(credits.tatoeba.map((t: { id: number }) => t.id)).toEqual([5, 20]);
    expect(lines).toContain('  + ja-mizu: 水をのみます。 — Tôi uống nước. (#20, ken)');

    // Chạy lại: không có câu mới, giữ câu cũ còn được dùng.
    putCache('jpn_sentences_CC0.tsv.bz2', '20\tjpn\t水をのみます。\t\N\n');
    expect(await main(['examples', 'ja'], deps)).toBe(0);
    expect(lines.at(-1)).toBe('ja: 0 câu Tatoeba mới, 1 câu trong examples/ja.json; đã ghi credits.json.');
  });
});

describe('lệnh lichess-puzzles', () => {
  const dataDir = () => join(root, 'packages', 'content', 'data');
  const puzzlesPath = () => join(dataDir(), 'board', 'chess', 'puzzles.json');
  const readPuzzles = () => JSON.parse(readFileSync(puzzlesPath(), 'utf8'));
  const zst = join(FIXTURES, 'lichess-puzzles.csv.zst');

  it('tham số sai hoặc thiếu file thì báo lỗi, không ghi gì', async () => {
    expect(await main(['lichess-puzzles', zst, '--region', 'chess-r11'], deps)).toBe(1);
    expect(lines.at(-1)).toContain('Vùng lạ: chess-r11 (có: chess-r1, chess-r2');
    expect(await main(['lichess-puzzles', zst, '--regions', 'chess-r7'], deps)).toBe(1);
    expect(lines.at(-1)).toBe('Tham số lạ: --regions (có: --region <vùng>, --per-region <số>)');
    expect(await main(['lichess-puzzles', zst, '--per-region', '0'], deps)).toBe(1);
    expect(await main(['lichess-puzzles', zst, '--per-region'], deps)).toBe(1);
    expect(lines.at(-1)).toBe('--per-region phải là số nguyên dương');
    expect(await main(['lichess-puzzles'], deps)).toBe(1);
    expect(lines.at(-1)).toBe(
      `Không có ${cache('lichess_db_puzzle.csv.zst')}: chạy pnpm content-sources fetch lichess-puzzles trước, ` +
        'hoặc ghi đường dẫn file .csv.zst.',
    );
    expect(existsSync(puzzlesPath())).toBe(false);
  });

  it('đọc file đã tải trong cache, ghi puzzles.json và credits.json có Lichess; chạy lại không thêm câu trùng', async () => {
    mkdirSync(join(baseDir(), '.cache'), { recursive: true });
    copyFileSync(zst, cache('lichess_db_puzzle.csv.zst'));
    expect(await main(['lichess-puzzles', '--per-region', '2'], deps)).toBe(0);
    expect(readPuzzles().status).toBe('draft');
    const puzzles = readPuzzles().puzzles;
    expect(puzzles.map((p: { id: string }) => p.id)).toContain('chess-r1-lichess-00a01');
    expect(puzzles).toHaveLength(9);
    expect(lines).toContain('Đã đọc 15 dòng (2 dòng hỏng bị bỏ).');
    expect(lines).toContain('  chess-r1 Xe: thêm 2, có 2/2');
    expect(lines).toContain('  chess-r2 Tượng: thêm 0, có 0/2');
    const credits = JSON.parse(readFileSync(join(dataDir(), 'credits.json'), 'utf8'));
    expect(credits.sources.find((s: { name: string }) => s.name === 'lichess-puzzles')).toMatchObject({
      license: 'CC0',
      licenseUrl: 'https://database.lichess.org/#puzzles',
    });

    expect(await main(['lichess-puzzles', '--per-region', '2'], deps)).toBe(0);
    expect(readPuzzles().puzzles).toEqual(puzzles);
    expect(lines).toContain('  chess-r1 Xe: thêm 0, có 2/2');
  });

  it('--region: chỉ một vùng, giữ câu và khoá có sẵn của file, giữ ghi công Tatoeba', async () => {
    mkdirSync(join(puzzlesPath(), '..'), { recursive: true });
    const old = { id: 'chess-r7-self-1', source: { kind: 'self', author: 'nhóm' } };
    writeFileSync(puzzlesPath(), JSON.stringify({ status: 'draft', puzzles: [old] }));
    mkdirSync(join(dataDir(), 'examples'), { recursive: true });
    writeFileSync(
      join(dataDir(), 'examples', 'ja.json'),
      JSON.stringify({
        subject: 'ja',
        examples: [{ itemId: 'ja-mizu', tatoebaId: 20, text: '水', vi: 'nước', author: 'ken', license: 'CC0' }],
      }),
    );
    expect(await main(['lichess-puzzles', '--region', 'chess-r7', zst], deps)).toBe(0);
    const file = readPuzzles();
    expect(file.status).toBe('draft');
    expect(file.puzzles.map((p: { id: string }) => p.id)).toEqual([
      'chess-r7-self-1',
      'chess-r7-lichess-00a01',
      'chess-r7-lichess-00a02',
      'chess-r7-lichess-00a12',
    ]);
    expect(lines).toContain('  chess-r7 Chiếu hết: thêm 3, có 3/40');
    const credits = JSON.parse(readFileSync(join(dataDir(), 'credits.json'), 'utf8'));
    expect(credits.tatoeba.map((t: { id: number }) => t.id)).toEqual([20]);
  });
});
