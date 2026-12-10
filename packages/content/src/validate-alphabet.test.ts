import { describe, expect, it } from 'vitest';
import { alphabet } from './alphabet';
import type { AlphabetFile, Level } from './types';
import { validateAlphabet } from './validate';

const W = 'alphabet/en-r1';
const file = (over: Partial<AlphabetFile> = {}): AlphabetFile => ({
  regionId: 'en-r1',
  letters: alphabet.letters.map((l) => ({ ...l, word: { ...l.word } })),
  levels: [
    { id: 'en-r1-abc1', game: 'trace', letters: ['A', 'B'] },
    { id: 'en-r1-abc2', game: 'find', letters: ['A', 'B'] },
  ],
  ...over,
});
const withLevels = (...levels: Level[]) => file({ levels });

describe('validateAlphabet', () => {
  it('file mẫu hợp lệ', () => {
    expect(validateAlphabet(file())).toEqual([]);
  });

  it('thiếu / sai thứ tự chữ, status lạ', () => {
    const f = file({ status: 'xong' as never });
    f.letters = f.letters.slice(0, 25);
    expect(validateAlphabet(f)).toEqual([
      `${W}: status phải là draft hoặc reviewed`,
      `${W}: phải có đủ 26 chữ A–Z theo thứ tự, không trùng`,
    ]);
  });

  it('chữ thường sai, từ ví dụ không bắt đầu bằng chữ, emoji trùng / thiếu, thiếu nghĩa; X chỉ cần chứa chữ x', () => {
    const f = file();
    f.letters[0]!.lower = 'b';
    f.letters[1]!.word = { term: 'apple', emoji: '🍎', meaningVi: ' ' };
    f.letters[2]!.word.emoji = '';
    f.letters[23]!.word.term = 'box';
    expect(validateAlphabet(f)).toEqual([
      `${W}/A: chữ thường phải là "a"`,
      `${W}/B: từ ví dụ "apple" phải bắt đầu bằng b`,
      `${W}/B: emoji 🍎 trùng chữ khác`,
      `${W}/B: thiếu nghĩa tiếng Việt`,
      `${W}/C: thiếu emoji`,
    ]);
    f.letters[23]!.word.term = 'yak';
    expect(validateAlphabet(f)).toContain(`${W}/X: từ ví dụ "yak" phải chứa x`);
  });

  it('màn: id sai dạng / trùng / trùng màn vùng, trò không phải chữ cái, letterCase sai, không có chữ, chữ lạ', () => {
    const errors = validateAlphabet(
      withLevels(
        { id: 'en-r1-l1', game: 'trace', letters: ['A'] },
        { id: 'en-r1-abcx', game: 'trace', letters: ['A'] },
        { id: 'en-r1-abc1', game: 'match', letters: ['A'] },
        { id: 'en-r1-abc1', game: 'trace', letters: [], letterCase: 'lower' },
        { id: 'en-r1-abc3', game: 'find', letters: ['?', 'B'], letterCase: 'upper' as never },
      ),
      new Set(['en-r1-l1']),
    );
    expect(errors).toEqual([
      `${W}/en-r1-l1: id màn phải dạng "en-r1-abc<số>"`,
      `${W}/en-r1-l1: trùng id`,
      `${W}/en-r1-abcx: id màn phải dạng "en-r1-abc<số>"`,
      `${W}/en-r1-abc1: trò match không phải trò chữ cái`,
      `${W}/en-r1-abc1: trùng id`,
      `${W}/en-r1-abc1: letterCase chỉ được là lower ở màn find`,
      `${W}/en-r1-abc1: chưa có chữ`,
      `${W}/en-r1-abc3: letterCase chỉ được là lower ở màn find`,
      `${W}/en-r1-abc3: chữ "?" không có trong file`,
    ]);
  });

  it('Tìm Chữ / Chữ và Hình cần ít nhất 2 chữ đã học; Tô Chữ một chữ được', () => {
    expect(
      validateAlphabet(
        withLevels(
          { id: 'en-r1-abc1', game: 'trace', letters: ['A'] },
          { id: 'en-r1-abc2', game: 'picture', letters: ['A'] },
        ),
      ),
    ).toEqual([`${W}/en-r1-abc2: cần ít nhất 2 chữ đã học để chọn`]);
    expect(
      validateAlphabet(
        withLevels(
          { id: 'en-r1-abc1', game: 'trace', letters: ['B'] },
          { id: 'en-r1-abc2', game: 'find', letters: ['A'] },
        ),
      ),
    ).toEqual([]);
  });

  it('trùng chữ trong một màn; chữ lạ không tính là đã học', () => {
    expect(validateAlphabet(withLevels({ id: 'en-r1-abc1', game: 'trace', letters: ['A', 'A'] }))).toEqual([
      `${W}/en-r1-abc1: trùng chữ`,
    ]);
    expect(
      validateAlphabet(
        withLevels(
          { id: 'en-r1-abc1', game: 'trace', letters: ['?'] },
          { id: 'en-r1-abc2', game: 'find', letters: ['A'] },
        ),
      ),
    ).toEqual([`${W}/en-r1-abc1: chữ "?" không có trong file`, `${W}/en-r1-abc2: cần ít nhất 2 chữ đã học để chọn`]);
  });
});
