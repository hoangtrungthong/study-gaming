import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { decks } from '@study/content';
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
