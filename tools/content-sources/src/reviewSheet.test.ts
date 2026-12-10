import type { Deck, Region, SentenceDeck } from '@study/content';
import { describe, expect, it } from 'vitest';
import { parseCsv } from './csv';
import { buildReviewSheet, renderReviewCsv, renderReviewMarkdown, REVIEW_COLUMNS } from './reviewSheet';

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
    expect(r3[1]).toMatchObject({ reading: '', hanViet: '', example: '', exampleVi: '', explainVi: '' });
    expect(r3[2]!.term).toBe('か き');
    // Câu: khối không có kanji giữ nguyên trong cách đọc; câu không có kanji thì để trống
    expect(r3[3]).toMatchObject({
      term: '水をのみます',
      reading: 'みずをのみます',
      meaningVi: 'Tôi uống nước, "mát".',
      explainVi: 'Khối nhiễu: を, ます',
    });
    expect(r3[4]).toMatchObject({ reading: '', emoji: '', explainVi: '' });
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
      '| ja-r3-l1 | Ghép Đôi | 水 | みず | THỦY | 💧 | nước | 水を のみます。 | Tôi uống nước. | Đọc là Thủy. |  |  |',
    );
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
