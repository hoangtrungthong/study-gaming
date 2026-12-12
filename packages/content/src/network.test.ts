import { afterEach, describe, expect, it } from 'vitest';
import { decks } from './decks';
import {
  levelNetwork,
  networkFile,
  networkShown,
  validateNetworkFile,
  validateNetworkLevels,
  NETWORK_MIN_NODES,
} from './network';
import { phrases } from './phrases';
import { freePlayContent, gameAllowed, islandContent, regions, showDraftRegions } from './regions';
import { collectSpeech, gameNamesVi, speechKey } from './speech';
import { levelHasContent, validateRegions } from './validate';
import { sentenceDecks, mazes } from './regions';
import type { NetworkFile, NetworkMap, Region } from './types';

afterEach(() => showDraftRegions(false));

const map: NetworkMap = {
  id: 'it-net-t',
  nodes: [
    { id: 'a', itemId: 'it-laptop' },
    { id: 'b', itemId: 'it-wifi' },
    { id: 'c', itemId: 'it-internet' },
    { id: 'x', itemId: 'it-printer' },
  ],
  path: ['a', 'b', 'c'],
};
const file = (networks: NetworkMap[], status?: NetworkFile['status']): NetworkFile => ({
  ...(status ? { status } : {}),
  networks,
});
const region = (status: Region['status'], network = 'it-net-t'): Region => ({
  id: 'it-r9',
  subject: 'it',
  order: 9,
  titleVi: 'v',
  titleTarget: 'v',
  ...(status ? { status } : {}),
  levels: [{ id: 'it-r9-l1', game: 'network', network }],
});

describe('file bản đồ mạng (phase-2 I6)', () => {
  it('file mẫu hợp lệ, còn draft: người chơi không thấy, vùng thật không dùng (P2-Q17)', () => {
    expect(validateNetworkFile(networkFile, decks.it)).toEqual([]);
    expect(networkFile.status).toBe('draft');
    expect(networkFile.networks.length).toBeGreaterThan(0);
    for (const s of ['en', 'ja', 'it'] as const) {
      expect(validateNetworkLevels(s, regions[s])).toEqual([]);
      expect(regions[s].flatMap((r) => r.levels).some((l) => l.game === 'network' || l.network)).toBe(false);
    }
  });

  it('bản đồ của file draft chỉ có ở bản xem trước; file đã duyệt thì có', () => {
    const level = { id: 'l', game: 'network' as const, network: networkFile.networks[0]!.id };
    expect(networkShown()).toBe(false);
    expect(levelNetwork(level)).toBeUndefined();
    showDraftRegions(true);
    expect(networkShown()).toBe(true);
    expect(levelNetwork(level)).toBe(networkFile.networks[0]);
    showDraftRegions(false);
    expect(levelNetwork({ ...level, network: 'it-net-t' }, file([map]))).toBe(map);
    expect(levelNetwork({ ...level, network: 'it-net-t' }, file([map], 'reviewed'))).toBe(map);
    expect(levelNetwork({ ...level, network: 'khac' }, file([map]))).toBeUndefined();
  });

  it('báo lỗi status, mã, trùng, ít nút, nút thiếu id / trùng / thẻ lạ / thẻ trùng', () => {
    expect(validateNetworkFile(file([map]), decks.it)).toEqual([]);
    expect(
      validateNetworkFile({ status: 'xong' as 'draft', networks: [{ ...map, id: 'net-1' }, map, map] }, decks.it),
    ).toEqual([
      'networks: status phải là draft hoặc reviewed',
      'network/net-1: id phải bắt đầu bằng "it-net-"',
      'network/it-net-t: trùng id',
    ]);
    expect(
      validateNetworkFile(
        file([
          {
            id: 'it-net-n',
            nodes: [
              { id: 'a', itemId: 'it-laptop' },
              { id: '', itemId: 'it-wifi' },
              { id: 'a', itemId: 'it-khong-co' },
              { id: 'd', itemId: 'it-laptop' },
              { id: 'e', itemId: 'it-printer' },
            ],
            path: ['a', 'e'],
          },
        ]),
        decks.it,
      ),
    ).toEqual([
      'network/it-net-n: có nút thiếu id',
      'network/it-net-n: trùng nút "a"',
      'network/it-net-n/a: thẻ "it-khong-co" không tồn tại',
      'network/it-net-n/d: thẻ "it-laptop" trùng nút khác',
    ]);
    expect(validateNetworkFile(file([{ ...map, nodes: map.nodes.slice(0, 2), path: ['a'] }]), decks.it)).toEqual([
      `network/it-net-t: cần ít nhất ${NETWORK_MIN_NODES} nút`,
      'network/it-net-t: đường đi cần ít nhất 2 nút',
    ]);
  });

  it('báo lỗi đường đi qua nút lạ, đi lại nút cũ, không còn nút ngoài đường', () => {
    expect(validateNetworkFile(file([{ ...map, path: ['a', 'z', 'b', 'a'] }]), decks.it)).toEqual([
      'network/it-net-t: đường đi có nút "z" không tồn tại',
      'network/it-net-t: đường đi không được qua một nút hai lần',
    ]);
    expect(validateNetworkFile(file([{ ...map, path: ['a', 'b', 'c', 'x'] }]), decks.it)).toEqual([
      'network/it-net-t: cần ít nhất 1 nút không nằm trên đường',
    ]);
  });

  it('màn network: bản đồ có thật, network chỉ ở màn network, vùng đã duyệt không dùng file draft', () => {
    expect(validateNetworkLevels('it', [region('draft')], file([map], 'draft'))).toEqual([]);
    expect(validateNetworkLevels('it', [region(undefined)], file([map]))).toEqual([]);
    expect(validateNetworkLevels('it', [region('draft', 'it-net-khac')], file([map]))).toEqual([
      'it/it-r9-l1: bản đồ mạng "it-net-khac" không tồn tại',
    ]);
    expect(validateNetworkLevels('it', [region('reviewed')], file([map], 'draft'))).toEqual([
      'it/it-r9-l1: vùng đã duyệt không được dùng bản đồ mạng còn draft',
    ]);
    expect(validateNetworkLevels('it', [region(undefined)], file([map], 'draft'))).toEqual([
      'it/it-r9-l1: vùng đã duyệt không được dùng bản đồ mạng còn draft',
    ]);
    const odd: Region = { ...region('draft'), levels: [{ id: 'it-r9-l1', game: 'match', items: [], network: 'x' }] };
    expect(validateNetworkLevels('it', [odd], file([map]))).toEqual(['it/it-r9-l1: network chỉ dùng cho màn network']);
  });

  it('trò network: chỉ đảo IT, cần network (LEVEL_CONTENT), có tên tiếng Việt, câu mới có trong danh sách âm thanh', () => {
    expect([gameAllowed('network', 'en'), gameAllowed('network', 'ja'), gameAllowed('network', 'it')]).toEqual([
      false,
      false,
      true,
    ]);
    expect(levelHasContent({ id: 'l', game: 'network' })).toBe(false);
    expect(levelHasContent({ id: 'l', game: 'network', network: 'it-net-t' })).toBe(true);
    expect(gameNamesVi.network).toBe('Gửi Thư Qua Mạng');
    const keys = collectSpeech([decks.it]).map(speechKey);
    for (const text of [
      phrases.networkIntro,
      phrases.networkGoal,
      phrases.networkWrong,
      phrases.networkArrived,
      gameNamesVi.network,
    ])
      expect(keys).toContain(`vi|${text}`);
    const errors = validateRegions('it', [{ ...region('draft'), levels: [{ id: 'it-r9-l1', game: 'network' }] }], {
      decks,
      sentenceDecks,
      mazes,
    });
    expect(errors).toContain('it/it-r9-l1: màn network chưa có nội dung');
  });

  it('gộp màn (Chơi tự do, cả đảo) giữ bản đồ mạng đầu tiên; đảo chưa có màn network thì không có nội dung', () => {
    const list: Region[] = [
      { ...region('draft'), levels: [{ id: 'it-r9-l1', game: 'network', network: 'it-net-a' }] },
      { ...region('draft'), id: 'it-r10', levels: [{ id: 'it-r10-l1', game: 'network', network: 'it-net-b' }] },
    ];
    expect(islandContent('it', 'network', list).network).toBe('it-net-a');
    expect(freePlayContent('it', 'network', ['it-r9-l1'], list)).toEqual({
      id: 'it-network-free',
      game: 'network',
      network: 'it-net-a',
    });
    expect(freePlayContent('it', 'network', ['it-r9-l1'])).toBeNull();
  });
});
