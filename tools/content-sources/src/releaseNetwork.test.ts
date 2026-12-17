import { networkFile, type Deck, type NetworkFile, type NetworkMap, type Region } from '@study/content';
import { describe, expect, it } from 'vitest';
import { planRelease } from './release';

// Gửi Thư Qua Mạng (phase-2 I6): bản đồ của file `draft` (file mẫu, P2-Q17) hoặc bản đồ sai không được ra người chơi qua
// lệnh phát hành
const deck: Deck = {
  subject: 'it',
  titleVi: 'Đảo IT',
  titleTarget: 'IT',
  termLang: 'en',
  items: ['laptop', 'wifi', 'internet'].map((term) => ({ id: `it-${term}`, term, emoji: '💻', meaningVi: term })),
};
const map = (id: string, nodes = ['laptop', 'wifi', 'internet']): NetworkMap => ({
  id,
  nodes: nodes.map((n) => ({ id: n, itemId: `it-${n}` })),
  path: nodes.slice(0, 2),
});
const region = (n: number, status: Region['status'], network: string): Region => ({
  id: `it-r${n}`,
  subject: 'it',
  order: n,
  titleVi: 'Phố Mạng',
  titleTarget: 'Net Town',
  status,
  levels: [
    { id: `it-r${n}-l1`, game: 'match', items: ['it-laptop'] },
    { id: `it-r${n}-l2`, game: 'network', network },
  ],
});
const GOOD = 'it-net-tot';
/** Đảo: vùng 1 đã phát hành dùng bản đồ không có, vùng 2 (lô) dùng bản đồ tốt, vùng 3 (draft, ngoài lô) dùng bản đồ hỏng. */
const island = (batchMap = GOOD) => [
  region(1, 'reviewed', 'it-net-cu'),
  region(2, 'draft', batchMap),
  region(3, 'draft', 'it-net-hong'),
];
const file = (status?: string, maps = [map(GOOD), map('it-net-hong', ['laptop'])]): NetworkFile => ({
  ...(status ? { status: status as NetworkFile['status'] } : {}),
  networks: maps,
});
const plan = (networks: NetworkFile | undefined, numbers = [2], batchMap = GOOD) =>
  planRelease({
    subject: 'it',
    numbers,
    tiers: [{ tier: 'kids', regions: island(batchMap) }],
    released: [],
    deck,
    mazes: [],
    kanaChars: new Set(),
    ...(networks ? { networks } : {}),
  });
const networkErrors = (errors: string[]) => errors.filter((e) => /network|mạng/.test(e));

describe('phát hành vùng có màn Gửi Thư Qua Mạng', () => {
  it('file bản đồ còn draft thì chặn lô; không truyền file thì dùng file đóng gói (đang draft)', () => {
    const DRAFT = 'it/it-r2-l2: vùng đã duyệt không được dùng bản đồ mạng còn draft';
    expect(plan(file('draft')).errors).toContain(DRAFT);
    expect(networkFile.status).toBe('draft');
    expect(plan(undefined).errors).toContain(DRAFT);
  });

  it('bản đồ không có, bản đồ sai, status sai của file thì chặn lô', () => {
    expect(networkErrors(plan(file('reviewed'), [2], 'it-net-khong-co').errors)).toEqual([
      'it/it-r2-l2: bản đồ mạng "it-net-khong-co" không tồn tại',
    ]);
    expect(networkErrors(plan(file('reviewed'), [2], 'it-net-hong').errors)).toEqual([
      'network/it-net-hong: cần ít nhất 3 nút',
      'network/it-net-hong: đường đi cần ít nhất 2 nút',
      'network/it-net-hong: cần ít nhất 1 nút không nằm trên đường',
    ]);
    expect(networkErrors(plan(file('xong')).errors)).toEqual(['networks: status phải là draft hoặc reviewed']);
    const strayNode = { ...map(GOOD), nodes: [...map(GOOD).nodes, { id: 'cloud', itemId: 'it-cloud' }] };
    expect(networkErrors(plan(file('reviewed', [strayNode])).errors)).toEqual([
      'network/it-net-tot/cloud: thẻ "it-cloud" không tồn tại',
    ]);
  });

  it('bản đồ đúng, file đã duyệt (hoặc thiếu status) thì qua; lỗi của vùng ngoài lô không chặn lô', () => {
    expect(networkErrors(plan(file('reviewed')).errors)).toEqual([]);
    expect(networkErrors(plan(file()).errors)).toEqual([]);
    // Lô gồm vùng 3 (bản đồ hỏng) thì bị chặn
    expect(networkErrors(plan(file('reviewed'), [2, 3]).errors)).toContain('network/it-net-hong: cần ít nhất 3 nút');
  });

  it('lô không có màn mạng thì lỗi của file bản đồ không chặn lô', () => {
    const it2 = { ...region(2, 'draft', GOOD), levels: [region(2, 'draft', GOOD).levels[0]!] };
    const result = planRelease({
      subject: 'it',
      numbers: [2],
      tiers: [{ tier: 'kids', regions: [region(1, 'reviewed', GOOD), it2] }],
      released: [],
      deck,
      mazes: [],
      kanaChars: new Set(),
      networks: file('xong', [map('sai-ma')]),
    });
    expect(networkErrors(result.errors)).toEqual([]);
  });
});
