import { bakeryFile, decks, type Region } from '@study/content';
import { describe, expect, it } from 'vitest';
import { bakeryReviewRow, buildReviewSheet, renderReviewMarkdown } from './reviewSheet';

// Tiệm Bánh (phase-2 J2): màn Tiệm Bánh của vùng draft ghi thực đơn vào bảng duyệt riêng
const region: Region = {
  id: 'ja-r9',
  subject: 'ja',
  order: 9,
  titleVi: 'Tiệm bánh',
  titleTarget: 'パンや',
  status: 'draft',
  levels: [
    { id: 'ja-r9-l1', game: 'match', items: ['ja-pan'] },
    { id: 'ja-r9-l2', game: 'bakery' },
  ],
};

describe('bảng duyệt màn Tiệm Bánh', () => {
  it('ghi món, emoji, nghĩa, số đếm và câu khách mẫu của thực đơn (kể cả file draft)', () => {
    const row = bakeryReviewRow();
    expect(row).toMatchObject({ kind: 'tiệm bánh', id: 'bakery/ja' });
    expect(row.term.split(', ')).toHaveLength(bakeryFile.menu.length);
    expect(row.term.startsWith('パン, ケーキ')).toBe(true);
    expect(row.emoji?.startsWith('🍞 🍰')).toBe(true);
    expect(row.reading).toBe('ひとつ, ふたつ, みっつ, よっつ, いつつ, むっつ, ななつ, やっつ, ここのつ');
    expect(row.example).toBe('パンを ここのつ ください。');
    expect(row.exampleVi).toBe('Cho tôi chín bánh mì.');

    const sheet = buildReviewSheet('ja', [region], decks.ja);
    expect(sheet.rows.filter((r) => r.kind === 'tiệm bánh')).toEqual([
      expect.objectContaining({ levelId: 'ja-r9-l2', game: 'Tiệm Bánh Ông Haru', example: row.example }),
    ]);
    const md = renderReviewMarkdown(sheet, '2026-12-13');
    expect(md).toContain('| Màn | Trò | Món | Emoji | Nghĩa | Số đếm | Câu khách mẫu | Dịch | Duyệt | Ghi chú |');
    expect(md).toContain('| ja-r9-l2 | Tiệm Bánh Ông Haru | パン, ケーキ');
  });

  it('thực đơn trống thì không có câu mẫu', () => {
    expect(bakeryReviewRow({ menu: [], counters: [] })).toEqual({
      kind: 'tiệm bánh',
      id: 'bakery/ja',
      term: '',
      emoji: '',
      meaningVi: '',
      reading: '',
      example: '',
      exampleVi: '',
    });
  });
});
