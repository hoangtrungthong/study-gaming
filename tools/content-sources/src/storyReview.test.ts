import { decks, regions, sentenceDecks, storyFile, type Region, type Story } from '@study/content';
import { describe, expect, it } from 'vitest';
import { buildReviewSheet, REGION_REVIEW_ROWS, renderReviewCsv, renderReviewMarkdown } from './reviewSheet';
import { storyReviewRows } from './storyReview';

// Bảng duyệt truyện (phase-2 E3): file riêng để không đụng test chung của bảng duyệt
const tale: Story = {
  id: 'en-story-t',
  regionId: 'en-r9',
  title: 'The Cat',
  titleVi: 'Mèo',
  nodes: [
    {
      id: 'n1',
      text: 'The cat is black.',
      textVi: 'Con mèo màu đen.',
      askVi: 'Mèo màu gì?',
      choices: [
        { text: 'Black', textVi: 'Màu đen', emoji: '⚫', next: 'n2', correct: true },
        { text: 'Red', textVi: 'Màu đỏ', next: 'n1', correct: false },
      ],
    },
    { id: 'n2', text: 'Hello, cat!', textVi: 'Chào mèo!' },
  ],
};
const region = (levels: Region['levels'] = []): Region => ({
  id: 'en-r9',
  subject: 'en',
  order: 9,
  titleVi: 'Vùng chín',
  titleTarget: 'Nine',
  status: 'draft',
  levels,
});

describe('bảng duyệt truyện', () => {
  it('mỗi truyện: dòng tên, dòng mỗi đoạn (kèm câu Tomo hỏi), dòng mỗi lựa chọn (✓ đi tiếp, ✗ hỏi lại)', () => {
    expect(storyReviewRows(region(), { stories: [tale] })).toEqual([
      {
        levelId: '—',
        game: 'Truyện Nghe Chọn Nhánh',
        kind: 'truyện',
        id: 'en-story-t',
        term: 'The Cat',
        meaningVi: 'Mèo',
      },
      {
        levelId: '—',
        game: 'Truyện Nghe Chọn Nhánh',
        kind: 'truyện',
        id: 'en-story-t/n1',
        term: 'The cat is black.',
        meaningVi: 'Con mèo màu đen.',
        explainVi: 'Mèo màu gì?',
      },
      {
        levelId: '—',
        game: 'Truyện Nghe Chọn Nhánh',
        kind: 'lựa chọn',
        id: 'en-story-t/n1/1',
        term: '✓ Black → n2',
        emoji: '⚫',
        meaningVi: 'Màu đen',
      },
      {
        levelId: '—',
        game: 'Truyện Nghe Chọn Nhánh',
        kind: 'lựa chọn',
        id: 'en-story-t/n1/2',
        term: '✗ Red (hỏi lại)',
        emoji: '',
        meaningVi: 'Màu đỏ',
      },
      {
        levelId: '—',
        game: 'Truyện Nghe Chọn Nhánh',
        kind: 'truyện',
        id: 'en-story-t/n2',
        term: 'Hello, cat!',
        meaningVi: 'Chào mèo!',
        explainVi: '',
      },
    ]);
    // Vùng có màn trỏ tới truyện thì ghi mã màn; truyện của vùng khác không ghi
    const withLevel = region([{ id: 'en-r9-l3', game: 'story', story: 'en-story-t' }]);
    expect(storyReviewRows(withLevel, { stories: [tale] })[0]!.levelId).toBe('en-r9-l3');
    expect(storyReviewRows(region(), { stories: [{ ...tale, regionId: 'en-r8' }] })).toEqual([]);
  });

  it('bảng duyệt tiếng Anh có bảng truyện ở các vùng có truyện nháp (vùng 3–5)', () => {
    expect(REGION_REVIEW_ROWS).toHaveLength(1);
    const sheet = buildReviewSheet('en', regions.en, decks.en, sentenceDecks.en, [3, 4, 5]);
    const storyRows = sheet.rows.filter((r) => r.kind === 'truyện' || r.kind === 'lựa chọn');
    expect(new Set(storyRows.map((r) => r.regionId))).toEqual(new Set(['en-r3', 'en-r4', 'en-r5']));
    const ids = storyRows.filter((r) => r.kind === 'truyện').map((r) => r.id);
    for (const s of storyFile.stories) expect(ids).toContain(s.id);
    // Các cột khác để trống
    expect(storyRows[0]).toMatchObject({ reading: '', hanViet: '', example: '' });
    const md = renderReviewMarkdown(sheet, '2026-12-13');
    expect(md).toContain('| Màn | Loại | Mã | Nội dung | Emoji | Dịch | Tomo hỏi | Duyệt | Ghi chú |');
    expect(md).toContain(`| — | truyện | ${storyFile.stories[0]!.id} | ${storyFile.stories[0]!.title} |`);
    expect(renderReviewCsv(sheet)).toContain(storyFile.stories[0]!.nodes[0]!.askVi!);
  });
});
