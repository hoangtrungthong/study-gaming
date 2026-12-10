import { afterEach, describe, expect, it } from 'vitest';
import released from '../data/released-level-ids.json' with { type: 'json' };
import { alphabet, alphabetLevels, letterById, letterItemId } from './alphabet';
import { alphabets, findPlayableLevel, gameAllowed, isAlphabetGame, regions, showDraftRegions } from './regions';
import { gameNamesVi } from './speech';
import { ALPHABET_GAMES, type AlphabetFile } from './types';
import { validateAlphabet } from './validate';

afterEach(() => showDraftRegions(false));

const regionIds = new Set(regions.en.flatMap((r) => r.levels.map((l) => l.id)));

describe('dữ liệu chữ cái tiếng Anh (AB-1, AB-Q2..Q4, AB-Q8)', () => {
  it('hợp lệ: 26 chữ, 13 nhóm 2 chữ × 3 trò + 13 màn Tìm Chữ chữ thường, A → Z', () => {
    expect(validateAlphabet(alphabet, regionIds)).toEqual([]);
    expect(alphabet.regionId).toBe('en-r1');
    expect(alphabet.levels).toHaveLength(52);
    expect(alphabet.levels.slice(0, 3).map((l) => [l.game, l.letters])).toEqual([
      ['trace', ['A', 'B']],
      ['find', ['A', 'B']],
      ['picture', ['A', 'B']],
    ]);
    expect(alphabet.levels.slice(36, 39).every((l) => l.letters!.join('') === 'YZ')).toBe(true);
    const lower = alphabet.levels.slice(39);
    expect(lower.every((l) => l.game === 'find' && l.letterCase === 'lower')).toBe(true);
    expect(lower.flatMap((l) => l.letters).join('')).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
    expect(letterById('X')!.word.term).toBe('fox');
  });

  it('chưa duyệt (draft): không hiện, không mở được, chưa phát hành; xem trước thì thấy', () => {
    expect(alphabet.status).toBe('draft');
    expect(alphabetLevels()).toEqual([]);
    expect(findPlayableLevel('en-r1-abc1')).toBeUndefined();
    expect(released.levelIds.filter((id) => id.includes('-abc'))).toEqual([]);
    showDraftRegions(true);
    expect(alphabetLevels()).toHaveLength(52);
    const found = findPlayableLevel('en-r1-abc2')!;
    expect(found.region.id).toBe('en-r1');
    expect(found.level.game).toBe('find');
  });

  it('file đã duyệt: màn mở được qua findPlayableLevel; mã lạ / vùng không có thì không', () => {
    const reviewed: AlphabetFile = { ...alphabet, status: 'reviewed' };
    expect(findPlayableLevel('en-r1-abc3', regions, { en: reviewed })!.level.game).toBe('picture');
    expect(findPlayableLevel('en-r1-abc99', regions, { en: reviewed })).toBeUndefined();
    expect(findPlayableLevel('en-r1-abc3', regions, { en: { ...reviewed, regionId: 'en-r99' } })).toBeUndefined();
    expect(findPlayableLevel('en-r1-l1', regions, { en: reviewed })!.level.id).toBe('en-r1-l1');
    // Vùng chứa màn chữ cái còn draft thì không mở được
    const draftHost = {
      ...regions,
      en: regions.en.map((r) => (r.id === 'en-r1' ? { ...r, status: 'draft' as const } : r)),
    };
    expect(findPlayableLevel('en-r1-abc3', draftHost, { en: reviewed })).toBeUndefined();
    expect(alphabetLevels(reviewed)).toHaveLength(52);
  });

  it('id kết quả en-letter-<chữ thường>; chữ lạ thì undefined', () => {
    expect(letterItemId(letterById('B')!)).toBe('en-letter-b');
    expect(letterById('?')).toBeUndefined();
    expect(alphabets.en).toBe(alphabet);
  });

  it('ba trò chữ cái chỉ cho tiếng Anh, có tên tiếng Việt', () => {
    for (const g of ALPHABET_GAMES) {
      expect(isAlphabetGame(g)).toBe(true);
      expect([gameAllowed(g, 'en'), gameAllowed(g, 'ja'), gameAllowed(g, 'it')]).toEqual([true, false, false]);
    }
    expect(isAlphabetGame('match')).toBe(false);
    expect([gameNamesVi.trace, gameNamesVi.find, gameNamesVi.picture]).toEqual(['Tô Chữ', 'Tìm Chữ', 'Chữ và Hình']);
  });
});
