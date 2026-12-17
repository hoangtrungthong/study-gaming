import { beforeEach, describe, expect, it } from 'vitest';
import { PACKS_BOOTING_KEY, PACKS_STATE_KEY } from './constants';
import {
  dependents,
  emptyPacksState,
  readBootingFlag,
  readPacksState,
  sameEntry,
  setBootingFlag,
  writePacksState,
  type InstalledPack,
} from './state';

const pack = (id: string, requires: string[] = []): InstalledPack => ({
  id,
  seq: 1,
  subject: 'en',
  installedAt: '2027-01-01T00:00:00.000Z',
  regions: [{ id: 'en-r3', titleVi: 'Vùng 3' }],
  requires,
  status: 'active',
  announced: false,
});

/** Bộ nhớ ném lỗi ở mọi thao tác (chế độ riêng tư chặn, bộ nhớ đầy). */
const broken = {
  getItem: () => {
    throw new Error('chặn');
  },
  setItem: () => {
    throw new Error('đầy');
  },
  removeItem: () => {
    throw new Error('chặn');
  },
} as unknown as Storage;

beforeEach(() => localStorage.clear());

describe('tomo.packs.v1', () => {
  it('ghi rồi đọc lại đúng', () => {
    const state = {
      ...emptyPacksState(),
      packs: [pack('p-1')],
      lastCheck: '2027-01-02',
      catalogIssuedAt: 'x',
      retiredKeys: ['k'],
      rejected: [{ id: 'p-3', seq: 3, size: 4, app: 'a' }],
    };
    state.pending = [{ id: 'p-2', seq: 2, subject: 'ja', size: 9, requires: ['p-1'] }];
    writePacksState(state, localStorage);
    expect(readPacksState(localStorage)).toEqual(state);
  });

  it('thiếu, hỏng, sai phiên bản thì rỗng; mục hỏng bị bỏ, trường thiếu lấy mặc định', () => {
    expect(readPacksState(localStorage)).toEqual(emptyPacksState());
    expect(readPacksState(null)).toEqual(emptyPacksState());
    expect(readPacksState(broken)).toEqual(emptyPacksState());
    localStorage.setItem(PACKS_STATE_KEY, '{hỏng');
    expect(readPacksState(localStorage)).toEqual(emptyPacksState());
    localStorage.setItem(PACKS_STATE_KEY, JSON.stringify({ v: 2 }));
    expect(readPacksState(localStorage)).toEqual(emptyPacksState());
    localStorage.setItem(
      PACKS_STATE_KEY,
      JSON.stringify({
        v: 1,
        packs: [
          { ...pack('p-1'), regions: 'x', requires: 'y', announced: 'có' },
          { ...pack('p-2'), regions: [{ id: 1 }, { id: 'en-r4', titleVi: 'Bốn', thừa: 1 }], requires: ['p-1', 2] },
          { ...pack('p-3'), status: 'lạ' },
          { ...pack('p-4'), subject: 'fr' },
          { id: 1 },
          null,
        ],
        pending: [
          { id: 'p-5', seq: 5, subject: 'en', size: 1, requires: ['p-1', 3] },
          { id: 'p-6', seq: 6, subject: 'fr', size: 1, requires: [] },
          { id: 'p-7', seq: 7, subject: 'en', size: 1 },
          { id: 'p-8' },
        ],
        retiredKeys: 'x',
        rejected: [{ id: 'p-9', seq: 9, size: 1, app: 'a' }, { id: 'p-10', seq: 10, size: 1 }, null],
        tried: [{ id: 'p-5', day: '2027-01-05' }, { id: 'p-6' }, 1],
        catalogKeyId: 'key-a',
        packsExtra: 1,
      }),
    );
    expect(readPacksState(localStorage)).toEqual({
      v: 1,
      packs: [
        { ...pack('p-1'), regions: [], requires: [] },
        { ...pack('p-2'), regions: [{ id: 'en-r4', titleVi: 'Bốn' }], requires: ['p-1'] },
      ],
      pending: [{ id: 'p-5', seq: 5, subject: 'en', size: 1, requires: ['p-1'] }],
      catalogKeyId: 'key-a',
      retiredKeys: [],
      rejected: [{ id: 'p-9', seq: 9, size: 1, app: 'a' }],
      tried: [{ id: 'p-5', day: '2027-01-05' }],
    });
    localStorage.setItem(PACKS_STATE_KEY, JSON.stringify({ v: 1, packs: {}, pending: 1 }));
    expect(readPacksState(localStorage)).toEqual(emptyPacksState());
  });

  it('sameEntry: cùng mã, seq, cỡ', () => {
    const r = { id: 'p-1', seq: 1, size: 5, app: 'a' };
    const entry = { id: 'p-1', seq: 1, subject: 'en' as const, size: 5, requires: [] };
    expect(sameEntry(r, entry)).toBe(true);
    expect(sameEntry(r, { ...entry, seq: 2 })).toBe(false);
    expect(sameEntry(r, { ...entry, size: 6 })).toBe(false);
    expect(sameEntry(r, { ...entry, id: 'p-2' })).toBe(false);
  });

  it('bộ nhớ không ghi được thì bỏ qua', () => {
    expect(() => writePacksState(emptyPacksState(), broken)).not.toThrow();
    expect(() => writePacksState(emptyPacksState(), null)).not.toThrow();
  });
});

describe('cờ tomo.packs.booting', () => {
  it('đặt, đọc, xoá; hỏng thì null', () => {
    expect(readBootingFlag(localStorage)).toBeNull();
    setBootingFlag(localStorage, 7);
    expect(readBootingFlag(localStorage)).toBe(7);
    setBootingFlag(localStorage, null);
    expect(localStorage.getItem(PACKS_BOOTING_KEY)).toBeNull();
    localStorage.setItem(PACKS_BOOTING_KEY, '0');
    expect(readBootingFlag(localStorage)).toBeNull();
    expect(readBootingFlag(broken)).toBeNull();
    expect(readBootingFlag(null)).toBeNull();
    expect(() => setBootingFlag(broken, 1)).not.toThrow();
    expect(() => setBootingFlag(null, 1)).not.toThrow();
  });
});

describe('dependents', () => {
  it('gồm chính gói và mọi gói requires nó, trực tiếp hay gián tiếp', () => {
    const list = [pack('a'), pack('b', ['a']), pack('c', ['b']), pack('d')];
    expect([...dependents(list, 'a')].sort()).toEqual(['a', 'b', 'c']);
    expect([...dependents(list, 'd')]).toEqual(['d']);
  });
});
