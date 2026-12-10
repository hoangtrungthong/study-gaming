import { alphabetShown, alphabets } from './regions.js';
import type { AlphabetFile, AlphabetLetter, Level } from './types.js';

/** File chữ cái tiếng Anh (spec `alphabet`, AB-1). */
export const alphabet: AlphabetFile = alphabets.en!;

/** Màn chữ cái người chơi thấy, theo thứ tự chơi: file `draft` thì rỗng (trừ xem trước). */
export function alphabetLevels(file: AlphabetFile = alphabet): Level[] {
  return alphabetShown(file) ? file.levels : [];
}

/** Chữ theo chữ hoa ('B'). */
export function letterById(upper: string, file: AlphabetFile = alphabet): AlphabetLetter | undefined {
  return file.letters.find((l) => l.upper === upper);
}

/** Id kết quả của một chữ trong `LevelResult` (`en-letter-b`, design §4.3): không phải `LearnItem` nên không tạo thẻ ôn. */
export function letterItemId(letter: AlphabetLetter): string {
  return `en-letter-${letter.lower}`;
}
