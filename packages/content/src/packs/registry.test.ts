import { describe, expect, it } from 'vitest';
import releasedData from '../../data/released-level-ids.json' with { type: 'json' };
import { checkPacksFile, packsFile, type PublishedPack } from './registry.js';

const pack = (over: Partial<PublishedPack>): PublishedPack => ({
  id: '2027-01-en-1',
  seq: 1,
  subject: 'en',
  regions: [],
  levelIds: [],
  size: 1,
  requires: [],
  ...over,
});

describe('data/packs.json', () => {
  it('mã gói không trùng, seq tăng, mã màn là đoạn liên tục của released-level-ids.json', () => {
    expect(checkPacksFile(packsFile, releasedData.levelIds)).toEqual([]);
  });

  it('bắt lỗi trùng mã, seq không tăng, requires chưa có, mã màn không liên tục, revoked lạ', () => {
    const released = ['a-1', 'a-2', 'a-3', 'a-4'];
    expect(
      checkPacksFile(
        {
          packs: [
            pack({ levelIds: ['a-1', 'a-2'] }),
            pack({ seq: 1, requires: ['2026-01-en-1'] }),
            pack({ id: '2027-01-en-2', seq: 3, levelIds: ['a-2', 'a-4'] }),
            pack({ id: '2027-01-en-3', seq: 4, levelIds: ['x'] }),
            pack({ id: '2027-01-en-4', seq: 5, levelIds: ['a-3', 'a-4'], requires: ['2027-01-en-1'] }),
          ],
          revoked: ['2027-01-en-1', 'khong-co'],
          retiredKeys: [],
        },
        released,
      ),
    ).toEqual([
      '2027-01-en-1: trùng mã gói',
      '2027-01-en-1: seq 1 phải lớn hơn 1',
      '2027-01-en-1: requires 2026-01-en-1 chưa có trước',
      '2027-01-en-2: mã màn phải là một đoạn liên tục của released-level-ids.json',
      '2027-01-en-3: mã màn phải là một đoạn liên tục của released-level-ids.json',
      'revoked khong-co: không có gói này',
    ]);
  });
});
