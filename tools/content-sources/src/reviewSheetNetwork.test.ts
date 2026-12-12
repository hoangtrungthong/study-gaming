import { decks, networkFile, type NetworkFile, type Region } from '@study/content';
import { describe, expect, it } from 'vitest';
import { buildReviewSheet, LEVEL_REVIEW_ROWS, networkReviewRow, renderReviewMarkdown } from './reviewSheet';

const file: NetworkFile = {
  networks: [
    {
      id: 'it-net-t',
      nodes: [
        { id: 'pc', itemId: 'it-laptop' },
        { id: 'wifi', itemId: 'it-wifi' },
        { id: 'p', itemId: 'it-printer' },
        { id: 'lạ', itemId: 'it-khong-co' },
      ],
      path: ['pc', 'wifi'],
    },
  ],
};

describe('bảng duyệt bản đồ mạng (phase-2 I6)', () => {
  it('đường thư đi theo thuật ngữ và nghĩa, các nút khác; nút trỏ thẻ lạ thì ghi mã nút; bản đồ lạ chỉ ghi mã', () => {
    expect(networkReviewRow('it-net-t', file)).toEqual({
      kind: 'mạng',
      id: 'it-net-t',
      term: 'laptop → wifi',
      meaningVi: 'máy tính xách tay → mạng không dây',
      explainVi: 'printer, lạ',
    });
    expect(networkReviewRow('it-net-khac', file)).toEqual({ kind: 'mạng', id: 'it-net-khac', term: 'it-net-khac' });
    const sample = networkFile.networks[0]!;
    expect(networkReviewRow(sample.id).id).toBe(sample.id);
  });

  it('màn network có một dòng ở bảng riêng của vùng draft', () => {
    const sample = networkFile.networks[0]!;
    const level = { id: 'it-r9-l1', game: 'network' as const, network: sample.id };
    expect(LEVEL_REVIEW_ROWS.flatMap((f) => f(level))).toEqual([networkReviewRow(sample.id)]);
    const region: Region = {
      id: 'it-r9',
      subject: 'it',
      order: 9,
      titleVi: 'Vùng 9',
      titleTarget: 'Region 9',
      status: 'draft',
      levels: [level],
    };
    const md = renderReviewMarkdown(buildReviewSheet('it', [region], decks.it), 'd');
    expect(md).toContain('| Màn | Trò | Mã bản đồ | Đường thư đi | Nghĩa | Nút khác | Duyệt | Ghi chú |');
    expect(md).toContain(`| it-r9-l1 | Gửi Thư Qua Mạng | ${sample.id} | ${networkReviewRow(sample.id).term} |`);
  });
});
