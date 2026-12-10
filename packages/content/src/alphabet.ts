import { alphabetShown, alphabets } from './regions.js';
import { translationSegment } from './speech.js';
import type { AlphabetFile, AlphabetLetter, Level, SpeechSegment } from './types.js';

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

/**
 * Chữ đã học tính tới hết màn `levelId` (chữ của màn đó và mọi màn trước trong file), theo thứ tự xuất hiện: nơi lấy chữ
 * nhiễu cho Tìm Chữ / Chữ và Hình (design §7.2). Màn không có trong file thì chỉ là `fallback`.
 */
export function learnedLetters(
  levelId: string,
  fallback: readonly string[] = [],
  file: AlphabetFile = alphabet,
): string[] {
  const end = file.levels.findIndex((l) => l.id === levelId);
  const levels = end < 0 ? [] : file.levels.slice(0, end + 1);
  return [...new Set([...levels.flatMap((l) => l.letters ?? []), ...fallback])];
}

/** Tên chữ (giọng tiếng Anh): đoạn `en|B`, khác đoạn chữ thường `en|b` của Đèn Pin. */
export function letterNameSegment(letter: AlphabetLetter): SpeechSegment {
  return { lang: 'en', text: letter.upper };
}

/** "B … ball" (AB-4, design §9.2): tên chữ, âm (nếu có), từ ví dụ, rồi nghĩa tiếng Việt (dòng dịch). */
export function letterSegments(letter: AlphabetLetter): SpeechSegment[] {
  return [
    letterNameSegment(letter),
    ...(letter.phoneme ? [{ lang: 'en' as const, text: letter.phoneme }] : []),
    { lang: 'en', text: letter.word.term },
    translationSegment(letter.word.meaningVi),
  ];
}

/** Đoạn "is for" ghép giữa tên chữ và từ ví dụ. */
export const IS_FOR: SpeechSegment = { lang: 'en', text: 'is for' };

/** "A is for apple" (Chữ và Hình, design §7.3): ba đoạn tạo sẵn ghép lại. */
export function letterIntroSegments(letter: AlphabetLetter): SpeechSegment[] {
  return [letterNameSegment(letter), IS_FOR, { lang: 'en', text: letter.word.term }];
}

/** Đoạn "Find" của lời mời Tìm Chữ ("Find B!", AB-Q7). */
export const FIND: SpeechSegment = { lang: 'en', text: 'Find' };
