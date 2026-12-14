import { bugFile, type BugFile, type Deck, type Region } from '@study/content';
import { describe, expect, it } from 'vitest';
import { parseCsv } from './csv';
import {
  buildReviewSheet,
  LEVEL_REVIEW_ROWS,
  renderReviewCsv,
  renderReviewMarkdown,
  REVIEW_COLUMNS,
  snippetCell,
  snippetReviewRows,
} from './reviewSheet';

// Bảng duyệt đoạn code Săn Bọ (phase-2 I3): file riêng để không đụng test chung của bảng duyệt
const deck: Deck = { subject: 'it', titleVi: 'Đảo IT', titleTarget: 'IT', termLang: 'en', items: [] };
const sample = bugFile.snippets[0]!;
const region: Region = {
  id: 'it-r9',
  subject: 'it',
  order: 9,
  titleVi: 'Phố Code',
  titleTarget: 'Code Town',
  status: 'draft',
  levels: [{ id: 'it-r9-l1', game: 'bug', snippets: [sample.id] }],
};

describe('bảng duyệt đoạn code Săn Bọ', () => {
  it('ô code: dòng đánh số, nối bằng ⏎, thụt lề đầu dòng thành ·', () => {
    expect(snippetCell(['if x:', '    y = 1', '', 'z = a  b'])).toBe('1: if x: ⏎ 2: ····y = 1 ⏎ 3:  ⏎ 4: z = a  b');
  });

  it('mỗi đoạn của màn một dòng: mã, code, dòng lỗi, giải thích; bỏ id không có; màn không có đoạn thì không có dòng', () => {
    const file: BugFile = {
      snippets: [{ id: 'it-bug-a', lang: 'python', lines: ['a = 1', '  b'], bugLine: 2, explainVi: 'Sai.' }],
    };
    expect(snippetReviewRows({ id: 'x', game: 'bug', snippets: ['it-bug-a', 'khong-co'] }, file)).toEqual([
      { kind: 'đoạn code', id: 'it-bug-a', term: '1: a = 1 ⏎ 2: ··b', bugLine: '2', explainVi: 'Sai.' },
    ]);
    expect(snippetReviewRows({ id: 'x', game: 'maze', maze: 'it-m-01' }, file)).toEqual([]);
    const rows = LEVEL_REVIEW_ROWS.flatMap((f) => f(region.levels[0]!));
    expect(rows).toEqual([
      {
        kind: 'đoạn code',
        id: sample.id,
        term: snippetCell(sample.lines),
        bugLine: String(sample.bugLine),
        explainVi: sample.explainVi,
      },
    ]);
  });

  it('Markdown giữ đúng ký tự của code: _ * ~ & không thành chữ đậm / nghiêng / thực thể', () => {
    const lines = ['def __init__(s):', '    x = a * b * c', '    y = ~x & 1'];
    const kept = sample.lines;
    sample.lines = lines;
    try {
      const md = renderReviewMarkdown(buildReviewSheet('it', [region], deck), 'd');
      expect(md).toContain('1: def \\_\\_init\\_\\_(s): ⏎ 2: ····x = a \\* b \\* c ⏎ 3: ····y = \\~x \\& 1');
      // CSV giữ nguyên chữ
      expect(renderReviewCsv(buildReviewSheet('it', [region], deck))).toContain('def __init__(s):');
    } finally {
      sample.lines = kept;
    }
  });

  it('Markdown có bảng đoạn code riêng; CSV có cột Dòng lỗi', () => {
    const sheet = buildReviewSheet('it', [region], deck);
    expect(sheet.rows).toHaveLength(1);
    expect(sheet.rows[0]).toMatchObject({ levelId: 'it-r9-l1', game: 'Săn Bọ', kind: 'đoạn code', reading: '' });
    const md = renderReviewMarkdown(sheet, 'd');
    expect(md).toContain('| Màn | Trò | Mã | Code | Dòng lỗi | Giải thích | Duyệt | Ghi chú |');
    expect(md).toContain(`| it-r9-l1 | Săn Bọ | ${sample.id} | 1: def add(a, b): ⏎ 2: ····return a - b ⏎ 3:  ⏎ 4: `);
    expect(md).toContain(`| ${sample.bugLine} | ${sample.explainVi} |  |  |`);
    const csv = parseCsv(renderReviewCsv(sheet).replace(/^﻿/, ''));
    const at = REVIEW_COLUMNS.findIndex(([key]) => key === 'bugLine');
    expect(csv[0]![at]).toBe('Dòng lỗi');
    expect(csv[1]![at]).toBe(String(sample.bugLine));
  });
});
