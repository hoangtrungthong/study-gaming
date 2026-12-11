import { describe, expect, it } from 'vitest';
import { alphabet, letterById } from './alphabet';
import { decks } from './decks';
import { phrases } from './phrases';
import {
  FIND,
  IS_FOR,
  collectSpeech,
  gameNamesVi,
  letterIntroSegments,
  letterNameSegment,
  letterSegments,
  speechKey,
  translationSegment,
} from './speech';
import type { AlphabetLetter, Deck, SpeechSegment } from './types';

/** Đoạn còn lại khi người học tắt tiếng Việt (như `speaker.say` với `skipTranslations`). */
const withoutVi = (segments: SpeechSegment[]) => segments.filter((s) => !s.translation);

describe('giọng đọc chữ cái (alphabet design §9.1, §9.2)', () => {
  const b = letterById('B')!;

  it('letterSegments: tên chữ → từ ví dụ → nghĩa; có âm thì chen giữa tên chữ và từ', () => {
    expect(letterSegments(b).map(speechKey)).toEqual(['en|B', `en|${b.word.term}`, `vi|${b.word.meaningVi}`]);
    expect(letterSegments({ ...b, phoneme: '/b/' }).map(speechKey)).toEqual([
      'en|B',
      'en|/b/',
      `en|${b.word.term}`,
      `vi|${b.word.meaningVi}`,
    ]);
  });

  it('tắt tiếng Việt: bỏ đúng dòng nghĩa, tên chữ và từ ví dụ vẫn đọc', () => {
    expect(withoutVi(letterSegments(b))).toEqual([letterNameSegment(b), { lang: 'en', text: b.word.term }]);
    // "B is for ball" không có dòng tiếng Việt nào; lời mời của Tìm Chữ / Chữ và Hình (AB-Q7) chỉ bỏ dòng dịch
    expect(withoutVi(letterIntroSegments(b))).toEqual(letterIntroSegments(b));
    const findPrompt = [FIND, letterNameSegment(b), translationSegment(phrases.findIntro)];
    expect(withoutVi(findPrompt).map(speechKey)).toEqual(['en|Find', 'en|B']);
    expect(withoutVi([...letterIntroSegments(b), translationSegment(phrases.pictureIntro)])).toHaveLength(3);
  });

  it('tên chữ mang chữ đọc thay `say` theo giọng; khoá vẫn là chữ hoa', () => {
    const z: AlphabetLetter = { ...letterById('Z')!, say: { uk: 'zed', us: 'zee' } };
    expect(letterNameSegment(z)).toEqual({ lang: 'en', text: 'Z', say: { uk: 'zed', us: 'zee' } });
    expect(speechKey(letterNameSegment(z))).toBe('en|Z');
    expect(letterNameSegment(letterById('Z')!)).not.toHaveProperty('say');
  });

  it('câu mới của Tomo cho Hạt có trong phrases', () => {
    for (const key of [
      'profileAgeHat',
      'abcPlay',
      'abcHello',
      'abcAllDone',
      'abcParentDone',
      'traceIntro',
      'traceWrong',
      'traceLower',
      'findIntro',
      'pictureIntro',
    ] as const) {
      expect(phrases[key].trim()).not.toBe('');
    }
  });
});

describe('danh sách âm thanh gom chữ cái (design §9.4)', () => {
  const keysOf = (letters: AlphabetLetter[]) => collectSpeech([decks.en], { alphabet: letters }).map(speechKey);

  it('mọi chữ A–Z, mọi từ ví dụ và nghĩa, "is for", "Find", tên 3 trò, câu mới; không trùng khoá', () => {
    const list = collectSpeech([decks.en, decks.ja, decks.it], { alphabet: alphabet.letters });
    const keys = list.map(speechKey);
    expect(new Set(keys).size).toBe(keys.length);
    expect(alphabet.letters.map((l) => l.upper).join('')).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
    for (const l of alphabet.letters) {
      expect(keys).toContain(`en|${l.upper}`);
      expect(keys).toContain(`en|${l.word.term}`);
      expect(keys).toContain(`vi|${l.word.meaningVi}`);
    }
    for (const k of ['en|is for', 'en|Find', 'vi|Tô Chữ', 'vi|Tìm Chữ', 'vi|Chữ và Hình']) expect(keys).toContain(k);
    for (const text of [phrases.abcPlay, phrases.traceLower, phrases.findIntro, phrases.profileAgeHat]) {
      expect(keys).toContain(`vi|${text}`);
    }
    expect([gameNamesVi.trace, gameNamesVi.find, gameNamesVi.picture]).toHaveLength(3);
  });

  it('không có chữ cái thì không thêm "is for" / "Find"', () => {
    expect(keysOf([])).not.toContain(speechKey(IS_FOR));
    expect(keysOf([])).not.toContain(speechKey(FIND));
    expect(keysOf([])).toEqual(collectSpeech([decks.en]).map(speechKey));
  });

  it('giữ `say` theo giọng; chỉ đoạn có chữ đọc thay mới có trường `say`', () => {
    const z: AlphabetLetter = { ...letterById('Z')!, say: { uk: 'zed' } };
    const list = collectSpeech([], { alphabet: [letterById('A')!, z] });
    expect(list.find((s) => speechKey(s) === 'en|Z')).toEqual({ lang: 'en', text: 'Z', say: { uk: 'zed' } });
    expect(list.filter((s) => s.say)).toHaveLength(1);
    // Dòng dịch vào danh sách như đoạn tiếng Việt thường (không mang cờ `translation`)
    expect(list.find((s) => s.text === z.word.meaningVi)).toEqual({ lang: 'vi', text: z.word.meaningVi });
    // Đoạn rỗng (chữ chưa soạn nghĩa) không vào danh sách
    const blank = collectSpeech([], { alphabet: [{ ...z, word: { ...z.word, meaningVi: ' ' } }] });
    expect(blank.some((s) => s.text.trim() === '')).toBe(false);
  });

  it('khoá trùng với từ của bộ (từ "I"): đoạn giữ chữ đọc thay của chữ cái, không thêm đoạn mới', () => {
    const deck: Deck = {
      subject: 'en',
      titleVi: 'đảo',
      titleTarget: 'island',
      termLang: 'en',
      items: [{ id: 'en-i', term: 'I', emoji: '🙋', meaningVi: 'tôi' }],
    };
    const i: AlphabetLetter = { ...letterById('I')!, say: { us: 'eye' } };
    const twice: AlphabetLetter = { ...i, say: { uk: 'không ghi đè' } };
    const list = collectSpeech([deck], { alphabet: [i, twice] });
    expect(list.filter((s) => speechKey(s) === 'en|I')).toEqual([{ lang: 'en', text: 'I', say: { us: 'eye' } }]);
  });
});
