import { afterEach, describe, expect, it } from 'vitest';
import { alphabet } from '../alphabet';
import { regions, showDraftRegions } from '../regions';
import type { AlphabetFile } from '../types';
import { alphabetStates, islandNext, mapAlphabetLevelIds, mapAlphabetStates, nextAlphabetLevel } from './alphabet';
import { emptyProgress } from './migrate';
import type { ProgressDoc } from './types';
import { levelStates } from './unlock';

afterEach(() => showDraftRegions(false));

const reviewed: AlphabetFile = { ...alphabet, status: 'reviewed' };
const NOW = new Date('2026-12-10T01:00:00.000Z');
const fresh = () =>
  emptyProgress({ profileId: 'p1', deviceId: 'd', now: NOW, ageGroup: 'mam', avatar: 'fox', settings: {} });
const done = (doc: ProgressDoc, ...ids: string[]): ProgressDoc => ({
  ...doc,
  levels: {
    ...doc.levels,
    ...Object.fromEntries(ids.map((id) => [id, { bestStars: 2, firstDoneAt: NOW.toISOString() }])),
  },
});

describe('alphabetStates / nextAlphabetLevel (design §5.2)', () => {
  it('màn đầu mở, màn sau mở khi màn trước xong; màn xong giữ sao', () => {
    const doc = done(fresh(), 'en-r1-abc1', 'en-r1-abc2');
    const states = alphabetStates(doc, reviewed);
    expect(states.slice(0, 4).map((s) => s.state)).toEqual(['done', 'done', 'open', 'locked']);
    expect(states[0]).toEqual({ levelId: 'en-r1-abc1', regionId: 'en-r1', tier: 'A1', state: 'done', bestStars: 2 });
    expect(nextAlphabetLevel(doc, reviewed)).toBe('en-r1-abc3');
    expect(nextAlphabetLevel(fresh(), reviewed)).toBe('en-r1-abc1');
  });

  it('xong hết thì null; file draft rỗng; xem trước thì mọi màn mở', () => {
    expect(nextAlphabetLevel(done(fresh(), ...reviewed.levels.map((l) => l.id)), reviewed)).toBeNull();
    expect(alphabetStates(fresh())).toEqual([]);
    expect(nextAlphabetLevel(fresh())).toBeNull();
    showDraftRegions(true);
    expect(alphabetStates(fresh()).every((s) => s.state === 'open')).toBe(true);
  });

  it('vùng chứa không có / chưa hiện thì không màn nào; tier lấy theo vùng chứa', () => {
    expect(alphabetStates(fresh(), { ...reviewed, regionId: 'en-r9' })).toEqual([]);
    const draftHost = {
      ...regions,
      en: regions.en.map((r) => (r.id === 'en-r1' ? { ...r, status: 'draft' as const } : r)),
    };
    expect(alphabetStates(fresh(), reviewed, draftHost)).toEqual([]);
    expect(nextAlphabetLevel(fresh(), reviewed, draftHost)).toBeNull();
    const a2 = { ...regions, en: regions.en.map((r) => (r.id === 'en-r1' ? { ...r, tier: 'A2' } : r)) };
    expect(alphabetStates(fresh(), reviewed, a2)[0]!.tier).toBe('A2');
    showDraftRegions(true);
    expect(alphabetStates(fresh(), { ...reviewed, status: undefined })[0]!.state).toBe('open');
  });
});

describe('islandNext theo nhóm tuổi (AB-Q9 (a))', () => {
  it('Hạt: chỉ màn chữ cái; Mầm chưa chơi màn từ: màn chữ cái; Chồi / Cây: như cũ', () => {
    const doc = fresh();
    const words = levelStates(doc, 'en').nextLevelId;
    expect(words).toBe('en-r1-l1');
    expect(islandNext(doc, 'en', 'hat', regions.en, reviewed)).toBe('en-r1-abc1');
    expect(islandNext(doc, 'en', 'mam', regions.en, reviewed)).toBe('en-r1-abc1');
    expect(islandNext(doc, 'en', 'choi', regions.en, reviewed)).toBe(words);
    expect(islandNext(doc, 'en', 'cay', regions.en, reviewed)).toBe(words);
  });

  it('Mầm đã chơi màn từ (gói cũ): "Chơi tiếp" vẫn vào màn từ, không bị kéo về chữ cái (AB-5)', () => {
    const doc = done(fresh(), 'en-r1-l1', 'en-r1-l2', 'en-r1-l3');
    expect(islandNext(doc, 'en', 'mam', regions.en, reviewed)).toBe('en-r1-l4');
  });

  it('Mầm xong hết màn chữ cái thì vào màn từ; đảo không có file chữ cái thì như cũ; file draft thì như cũ', () => {
    const all = done(fresh(), ...reviewed.levels.map((l) => l.id));
    expect(islandNext(all, 'en', 'mam', regions.en, reviewed)).toBe('en-r1-l1');
    expect(islandNext(fresh(), 'ja', 'mam')).toBe(levelStates(fresh(), 'ja').nextLevelId);
    // Hạt không chơi bản đồ (AB-2): đảo không có file chữ cái thì không có "Chơi tiếp"
    expect(islandNext(fresh(), 'ja', 'hat')).toBeNull();
    expect(islandNext(fresh(), 'en', 'mam')).toBe('en-r1-l1');
    expect(islandNext(fresh(), 'en', 'hat')).toBeNull();
  });

  it('màn chữ cái xong không đổi trạng thái màn từ và cổng sang en-r2 (Yêu cầu 7.2)', () => {
    const words = done(fresh(), 'en-r1-l1', 'en-r1-l2', 'en-r1-l3', 'en-r1-l4', 'en-r1-l5', 'en-r1-l6');
    const both = done(words, 'en-r1-abc1', 'en-r1-abc2');
    expect(levelStates(both, 'en')).toEqual(levelStates(words, 'en'));
    expect(levelStates(both, 'en').regions['en-r1']!.state).toBe('done');
  });
});

describe('mapAlphabetStates / mapAlphabetLevelIds: nhóm "ABC" trên bản đồ (AB-Q9 (a))', () => {
  it('chỉ Mầm thấy màn chữ cái và tính sao của chúng; Chồi / Cây / Hạt không', () => {
    const doc = done(fresh(), 'en-r1-abc1');
    expect(mapAlphabetStates(doc, 'en', 'mam', reviewed)).toEqual(alphabetStates(doc, reviewed));
    expect(mapAlphabetLevelIds('en', 'mam', reviewed)).toEqual(reviewed.levels.map((l) => l.id));
    for (const age of ['hat', 'choi', 'cay'] as const) {
      expect(mapAlphabetStates(doc, 'en', age, reviewed)).toEqual([]);
      expect(mapAlphabetLevelIds('en', age, reviewed)).toEqual([]);
    }
  });

  it('đảo không có file chữ cái, hoặc file còn draft (không xem trước): rỗng; xem trước thì có', () => {
    expect(mapAlphabetStates(fresh(), 'ja', 'mam')).toEqual([]);
    expect(mapAlphabetLevelIds('ja', 'mam')).toEqual([]);
    expect(mapAlphabetStates(fresh(), 'en', 'mam')).toEqual([]);
    expect(mapAlphabetLevelIds('en', 'mam')).toEqual([]);
    showDraftRegions(true);
    expect(mapAlphabetStates(fresh(), 'en', 'mam')).toHaveLength(alphabet.levels.length);
    expect(mapAlphabetLevelIds('en', 'mam')).toHaveLength(alphabet.levels.length);
  });
});
