import type { Deck, Region, SentenceDeck } from '@study/content';
import { describe, expect, it } from 'vitest';
import { parseCsv } from './csv';
import {
  buildReviewSheet,
  formatRegionNumbers,
  LEVEL_REVIEW_ROWS,
  kanjiReviewRows,
  MAX_REGION_NUMBER,
  parseRegionNumbers,
  renderReviewCsv,
  renderReviewMarkdown,
  REVIEW_COLUMNS,
  REVIEW_KINDS,
  REVIEW_TABLES,
} from './reviewSheet';

const deck: Deck = {
  subject: 'ja',
  titleVi: 'Đảo Nhật',
  titleTarget: 'にほん',
  termLang: 'ja',
  items: [
    {
      id: 'ja-mizu',
      term: '水',
      reading: 'みず',
      hanViet: 'THỦY',
      emoji: '💧',
      meaningVi: 'nước',
      example: '水を のみます。',
      exampleVi: 'Tôi uống nước.',
      explainVi: 'Đọc là Thủy.',
      topic: 'nature',
    },
    { id: 'ja-ie', term: 'いえ', emoji: '🏠', meaningVi: 'nhà | căn nhà' },
  ],
};

const sentences: SentenceDeck = {
  subject: 'ja',
  sentences: [
    {
      id: 'ja-s-mizu',
      chunks: ['水を', 'のみます'],
      readings: ['みずを', null],
      textVi: 'Tôi uống nước, "mát".',
      emoji: '💧',
      distractors: ['を', 'ます'],
    },
    { id: 'ja-s-ie', chunks: ['いえに', 'かえります'], textVi: 'Về nhà.' },
  ],
};

const region = (id: string, order: number, status?: 'draft'): Region => ({
  id,
  subject: 'ja',
  order,
  titleVi: `Vùng ${order}`,
  titleTarget: `ちいき${order}`,
  ...(status ? { status } : {}),
  levels: [
    { id: `${id}-l1`, game: 'match', items: ['ja-mizu', 'ja-ie'], newWords: ['ja-mizu', 'ja-ie'] },
    { id: `${id}-l2`, game: 'kana', kana: ['か', 'き'] },
    { id: `${id}-l3`, game: 'sentence', sentences: ['ja-s-mizu', 'ja-s-ie'] },
    { id: `${id}-l4`, game: 'listen', sentences: ['ja-s-mizu'] },
    { id: `${id}-l5`, game: 'maze', maze: 'it-m-07' },
  ],
});

describe('bảng duyệt vùng draft', () => {
  it('chỉ lấy vùng draft theo thứ tự, thẻ ở màn dạy, câu ở màn dùng lần đầu, kèm kana và mê cung', () => {
    const sheet = buildReviewSheet(
      'ja',
      [region('ja-r4', 4, 'draft'), region('ja-r5', 5), region('ja-r3', 3, 'draft')],
      deck,
      sentences,
    );
    expect(sheet.regions).toBe(2);
    expect(sheet.rows.map((r) => r.regionId)[0]).toBe('ja-r3');
    const r3 = sheet.rows.filter((r) => r.regionId === 'ja-r3');
    expect(r3.map((r) => [r.levelId, r.kind, r.id])).toEqual([
      ['ja-r3-l1', 'thẻ', 'ja-mizu'],
      ['ja-r3-l1', 'thẻ', 'ja-ie'],
      ['ja-r3-l2', 'kana', 'ja-r3-l2'],
      ['ja-r3-l3', 'câu', 'ja-s-mizu'],
      ['ja-r3-l3', 'câu', 'ja-s-ie'],
      ['ja-r3-l5', 'mê cung', 'it-m-07'],
    ]);
    expect(r3[0]).toMatchObject({
      game: 'Ghép Đôi',
      regionTitle: 'Vùng 3 — ちいき3',
      reading: 'みず',
      hanViet: 'THỦY',
    });
    expect(r3[0]!.topic).toBe('Thiên nhiên (nature)');
    const odd = { ...deck, items: [{ ...deck.items[0]!, topic: 'constructor' as 'food' }, deck.items[1]!] };
    expect(buildReviewSheet('ja', [region('ja-r3', 3, 'draft')], odd, sentences).rows[0]!.topic).toBe('constructor');
    expect(r3[1]).toMatchObject({ reading: '', hanViet: '', example: '', exampleVi: '', explainVi: '', topic: '' });
    expect(r3[2]!.term).toBe('か き');
    // Câu: khối không có kanji giữ nguyên trong cách đọc; câu không có kanji thì để trống
    expect(r3[3]).toMatchObject({
      term: '水をのみます',
      reading: 'みずをのみます',
      meaningVi: 'Tôi uống nước, "mát".',
      explainVi: 'Khối nhiễu: を, ます',
    });
    expect(r3[4]).toMatchObject({ reading: '', emoji: '', explainVi: '', topic: '' });
    // Câu đã ghi ở vùng trước không ghi lại
    expect(sheet.rows.filter((r) => r.kind === 'câu')).toHaveLength(2);
  });

  it('câu đã dùng ở vùng đã duyệt đứng trước vùng draft đầu tiên thì không ghi lại', () => {
    const reviewed: Region = {
      ...region('ja-r1', 1),
      levels: [{ id: 'ja-r1-l1', game: 'sentence', sentences: ['ja-s-ie'] }],
    };
    const sheet = buildReviewSheet('ja', [reviewed, region('ja-r3', 3, 'draft')], deck, sentences);
    expect(sheet.rows.filter((r) => r.kind === 'câu').map((r) => r.id)).toEqual(['ja-s-mizu']);
  });

  it('tiếng Anh nối khối câu bằng dấu cách; thiếu bộ câu vẫn chạy; thẻ / câu không có thì báo lỗi', () => {
    const en: Deck = {
      ...deck,
      subject: 'en',
      termLang: 'en',
      items: [{ id: 'en-a', term: 'a', emoji: '🅰️', meaningVi: 'một' }],
    };
    const enRegion: Region = {
      id: 'en-r9',
      subject: 'en',
      order: 9,
      titleVi: 'V',
      titleTarget: 'R',
      status: 'draft',
      levels: [{ id: 'en-r9-l1', game: 'sentence', sentences: ['en-s-1'] }],
    };
    const enSentences: SentenceDeck = {
      subject: 'en',
      sentences: [{ id: 'en-s-1', chunks: ['I', 'run'], textVi: 'Tôi chạy.' }],
    };
    expect(buildReviewSheet('en', [enRegion], en, enSentences).rows[0]!.term).toBe('I run');
    expect(buildReviewSheet('en', [], en).rows).toEqual([]);
    expect(() => buildReviewSheet('en', [enRegion], en)).toThrow(
      'en-r9-l1: không có câu en-s-1 trong sentences/en.json',
    );
    const missingCard = { ...enRegion, levels: [{ id: 'en-r9-l2', game: 'match' as const, newWords: ['en-zz'] }] };
    expect(() => buildReviewSheet('en', [missingCard], en)).toThrow('en-r9-l2: không có thẻ en-zz trong en.json');
  });

  it('CSV có BOM, tiêu đề, ô có dấu phẩy / ngoặc kép được bọc; cột Duyệt và Ghi chú trống', () => {
    const csv = renderReviewCsv(buildReviewSheet('ja', [region('ja-r3', 3, 'draft')], deck, sentences));
    expect(csv.startsWith('﻿')).toBe(true);
    const rows = parseCsv(csv);
    expect(rows[0]).toEqual(REVIEW_COLUMNS.map(([, label]) => label));
    expect(rows).toHaveLength(7);
    const sentenceRow = rows.find((r) => r[5] === 'ja-s-mizu')!;
    expect(sentenceRow[10]).toBe('Tôi uống nước, "mát".');
    expect(sentenceRow.slice(-2)).toEqual(['', '']);
  });

  it('Markdown: tóm tắt, mỗi vùng một mục, bảng thẻ và bảng câu, thoát dấu |', () => {
    const md = renderReviewMarkdown(
      buildReviewSheet('ja', [region('ja-r3', 3, 'draft')], deck, sentences),
      '2026-12-10',
    );
    expect(md).toContain('# Bảng duyệt vùng draft — ja — 2026-12-10');
    expect(md).toContain('1 vùng draft, 2 thẻ mới, 2 câu mới');
    expect(md).toContain('## ja-r3 — Vùng 3 — ちいき3');
    expect(md).toContain(
      '| ja-r3-l1 | Ghép Đôi | 水 | みず | THỦY | 💧 | nước | 水を のみます。 | Tôi uống nước. | Đọc là Thủy. | Thiên nhiên (nature) |  |  |',
    );
    // Chủ đề do AI gắn: bảng ghi rõ chờ chủ sản phẩm duyệt, kèm danh sách nhóm
    expect(md).toContain('Cột Chủ đề do AI gắn (P2-Q13), chờ chủ sản phẩm duyệt');
    expect(md).toContain('Con vật (animal), Đồ ăn, đồ uống (food)');
    expect(md).toContain('nhà \\| căn nhà');
    expect(md).toContain(
      '| ja-r3-l3 | Xếp Câu | câu | 水をのみます | みずをのみます | 💧 | Tôi uống nước, "mát". | Khối nhiễu: を, ます |  |  |',
    );
    expect(md.endsWith('\n')).toBe(true);
  });

  it('CSV: ô bắt đầu bằng ký tự công thức giữ là chữ; Markdown thoát ký tự liên kết / HTML', () => {
    const risky: Deck = {
      ...deck,
      items: [
        {
          id: 'ja-mizu',
          term: '=HYPERLINK("x")',
          emoji: '＋',
          meaningVi: '-ます',
          example: '@a',
          exampleVi: '<b>[x](y)`z`</b>',
        },
      ],
    };
    const lvl: Region = {
      ...region('ja-r7', 7, 'draft'),
      levels: [{ id: 'ja-r7-l1', game: 'match', newWords: ['ja-mizu'] }],
    };
    const sheet = buildReviewSheet('ja', [lvl], risky);
    const row = parseCsv(renderReviewCsv(sheet))[1]!;
    expect([row[6], row[9], row[10], row[11]]).toEqual(['\'=HYPERLINK("x")', "'＋", "'-ます", "'@a"]);
    expect(renderReviewMarkdown(sheet, 'd')).toContain('\\<b\\>\\[x\\](y)\\`z\\`\\</b\\>');
  });

  it('Markdown: vùng chỉ có câu thì không có bảng thẻ; ô nhiều dòng thành một dòng', () => {
    const only: Region = {
      ...region('ja-r5', 5, 'draft'),
      levels: [{ id: 'ja-r5-l1', game: 'sentence', sentences: ['ja-s-ie'] }],
    };
    const multiline: SentenceDeck = {
      subject: 'ja',
      sentences: [{ id: 'ja-s-ie', chunks: ['いえ'], textVi: 'Về\nnhà.' }],
    };
    const md = renderReviewMarkdown(buildReviewSheet('ja', [only], deck, multiline), '2026-12-10');
    expect(md).not.toContain('| Màn | Trò | Từ |');
    expect(md).toContain('| Về nhà. |');
    const cardsOnly: Region = { ...region('ja-r6', 6, 'draft'), levels: [region('x', 1).levels[0]!] };
    expect(renderReviewMarkdown(buildReviewSheet('ja', [cardsOnly], deck, sentences), 'd')).not.toContain('| Loại |');
  });
});

describe('bảng theo loại nội dung (phase-2 design §4.1)', () => {
  it('mỗi loại nội dung nằm ở đúng một bảng; cột của bảng là cột có trong CSV', () => {
    for (const kind of REVIEW_KINDS) expect(REVIEW_TABLES.filter((t) => t.kinds.includes(kind))).toHaveLength(1);
    const csvKeys = REVIEW_COLUMNS.map(([key]) => key);
    for (const t of REVIEW_TABLES) for (const [key] of t.columns) expect(csvKeys).toContain(key);
  });

  it('nội dung riêng của màn lấy qua LEVEL_REVIEW_ROWS: kana, mê cung, hình máy; màn không có thì không có dòng', () => {
    const rowsOf = (level: Region['levels'][number]) => LEVEL_REVIEW_ROWS.flatMap((f) => f(level));
    expect(rowsOf({ id: 'ja-r1-l2', game: 'kana', kana: ['か', 'き'] })).toEqual([
      { kind: 'kana', id: 'ja-r1-l2', term: 'か き' },
    ]);
    expect(rowsOf({ id: 'it-r1-l5', game: 'maze', maze: 'it-m-07' })).toEqual([
      { kind: 'mê cung', id: 'it-m-07', term: 'it-m-07' },
    ]);
    expect(rowsOf({ id: 'it-r1-l6', game: 'assemble', board: 'it-asm-desk' })).toEqual([
      { kind: 'hình máy', id: 'it-asm-desk', term: 'it-asm-desk' },
    ]);
    expect(rowsOf({ id: 'ja-r1-l1', game: 'match', items: ['ja-mizu'], kana: [] })).toEqual([]);
  });

  it('màn Ghép Bộ Kanji (phase-2 J3): mỗi chữ một dòng ở bảng riêng, chữ chưa có trong bảng ghép thì ghi rõ', () => {
    const rowsOf = (level: Region['levels'][number]) => LEVEL_REVIEW_ROWS.flatMap((f) => f(level));
    expect(rowsOf({ id: 'ja-r9-l3', game: 'kanji', kanjiSet: ['休', '何', '林'] })).toEqual([
      {
        kind: 'ghép kanji',
        id: '休',
        term: '人 + 木 = 休',
        reading: 'キュウ / やすむ',
        hanViet: 'HƯU',
        emoji: '😌',
        meaningVi: 'nghỉ ngơi',
        explainVi: 'Người dựa vào gốc cây để nghỉ ngơi.',
      },
      expect.objectContaining({ id: '何', term: '人 + 可 = 何', reading: 'カ / なに' }),
      { kind: 'ghép kanji', id: '林', term: '林 (chưa có trong bảng ghép)' },
    ]);
    // Chữ không có Kun thì chỉ ghi On
    expect(kanjiReviewRows({ id: 'x', game: 'kanji', kanjiSet: ['校'] })[0]!.reading).toBe('コウ');
    const level = { id: 'ja-r3-l1', game: 'kanji' as const, kanjiSet: ['休'] };
    const md = renderReviewMarkdown(
      buildReviewSheet('ja', [{ ...region('ja-r3', 3, 'draft'), levels: [level] }], deck, sentences),
      'd',
    );
    expect(md).toContain(
      '| Màn | Trò | Phép ghép | On / Kun | Hán Việt | Emoji | Nghĩa | Câu dễ nhớ | Duyệt | Ghi chú |',
    );
    expect(md).toContain('| ja-r3-l1 | Ghép Bộ Kanji | 人 + 木 = 休 | キュウ / やすむ | HƯU | 😌 | nghỉ ngơi |');
  });

  it('Markdown: mỗi bảng có tiêu đề theo cột của bảng, cách nhau một dòng trống', () => {
    const md = renderReviewMarkdown(buildReviewSheet('ja', [region('ja-r3', 3, 'draft')], deck, sentences), 'd');
    const lines = md.split('\n');
    const at = lines.indexOf('## ja-r3 — Vùng 3 — ちいき3');
    expect(lines.slice(at, at + 4)).toEqual([
      '## ja-r3 — Vùng 3 — ちいき3',
      '',
      '| Màn | Trò | Từ | Cách đọc | Hán Việt | Emoji | Nghĩa | Câu ví dụ | Dịch | Giải thích | Chủ đề | Duyệt | Ghi chú |',
      '|---|---|---|---|---|---|---|---|---|---|---|---|---|',
    ]);
    const other = lines.indexOf(
      '| Màn | Trò | Loại | Nội dung | Cách đọc | Emoji | Nghĩa | Giải thích | Duyệt | Ghi chú |',
    );
    expect(lines[other - 1]).toBe('');
    expect(lines[other + 1]).toBe('|---|---|---|---|---|---|---|---|---|---|');
    expect(md).toContain('| ja-r3-l2 | Vẽ Kana | kana | か き |  |  |  |  |  |  |');
  });
});

describe('lọc theo vùng (--regions, phase-2 P2-C)', () => {
  it('đọc số, khoảng, dấu phẩy, nhiều đối số; sắp tăng, bỏ trùng', () => {
    expect(parseRegionNumbers(['3-5'])).toEqual([3, 4, 5]);
    expect(parseRegionNumbers(['5', '3,4', '4-4'])).toEqual([3, 4, 5]);
    expect(parseRegionNumbers([' 7 '])).toEqual([7]);
  });

  it('sai dạng, số 0, khoảng ngược, quá lớn hoặc không có gì thì undefined', () => {
    for (const bad of [
      [],
      [''],
      ['a'],
      ['0'],
      ['5-3'],
      ['3-'],
      ['-3'],
      ['1.5'],
      ['3,,4'],
      [`1-${MAX_REGION_NUMBER + 1}`],
    ]) {
      expect(parseRegionNumbers(bad)).toBeUndefined();
    }
    expect(parseRegionNumbers([`${MAX_REGION_NUMBER}`])).toEqual([MAX_REGION_NUMBER]);
  });

  it('chữ hiển thị gộp khoảng liền', () => {
    expect(formatRegionNumbers([3, 4, 5])).toBe('3-5');
    expect(formatRegionNumbers([3, 4, 5, 7, 9, 10])).toBe('3-5,7,9-10');
    expect(formatRegionNumbers([2])).toBe('2');
    expect(formatRegionNumbers([])).toBe('');
  });

  it('chỉ lấy các vùng draft của lô; câu đã ghi ở vùng draft ngoài lô vẫn ghi lại (chưa duyệt)', () => {
    const list = [region('ja-r3', 3, 'draft'), region('ja-r4', 4, 'draft'), region('ja-r5', 5, 'draft')];
    const sheet = buildReviewSheet('ja', list, deck, sentences, [4, 5]);
    expect(sheet.regions).toBe(2);
    expect(sheet.only).toEqual([4, 5]);
    expect([...new Set(sheet.rows.map((r) => r.regionId))]).toEqual(['ja-r4', 'ja-r5']);
    expect(sheet.rows.filter((r) => r.kind === 'câu').map((r) => [r.regionId, r.id])).toEqual([
      ['ja-r4', 'ja-s-mizu'],
      ['ja-r4', 'ja-s-ie'],
    ]);
    // Không lọc thì không có trường `only`
    expect(buildReviewSheet('ja', list, deck, sentences)).not.toHaveProperty('only');
  });

  it('vùng của lô không có hoặc đã duyệt thì báo lỗi, không ra bảng thiếu', () => {
    const list = [region('ja-r2', 2), region('ja-r3', 3, 'draft')];
    expect(() => buildReviewSheet('ja', list, deck, sentences, [2, 3, 9])).toThrow(
      'ja: không có vùng draft ja-r2, ja-r9',
    );
  });

  it('Markdown ghi lô ở tiêu đề và trong lệnh sinh bảng', () => {
    const list = [region('ja-r3', 3, 'draft'), region('ja-r4', 4, 'draft')];
    const md = renderReviewMarkdown(buildReviewSheet('ja', list, deck, sentences, [3, 4]), '2026-12-12');
    expect(md.split('\n')[0]).toBe('# Bảng duyệt vùng draft — ja — vùng 3-4 — 2026-12-12');
    expect(md).toContain('`pnpm content-sources review-sheet ja --regions 3-4`');
    expect(renderReviewMarkdown(buildReviewSheet('ja', list, deck, sentences), 'd').split('\n')[0]).toBe(
      '# Bảng duyệt vùng draft — ja — d',
    );
  });
});
