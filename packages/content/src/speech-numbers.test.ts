import { describe, expect, it } from 'vitest';
import { decks } from './decks';
import { phrases } from './phrases';
import { libraryTopics } from './regions';
import { FINGER_NAMES_VI } from './typing';
import { TOPICS } from './types';
import { SPOKEN_NUMBER_MAX, collectSpeech, gameNamesVi, numberSegments, speechKey, spokenNumbers } from './speech';

const texts = (n: number) => numberSegments(n).map((s) => s.text);

describe('numberSegments', () => {
  it('0…100 đọc một đoạn', () => {
    expect(numberSegments(0)).toEqual([{ lang: 'vi', text: '0' }]);
    expect(texts(SPOKEN_NUMBER_MAX)).toEqual(['100']);
    expect(texts(37)).toEqual(['37']);
  });

  it('101…999 ghép trăm + phần lẻ, lẻ dưới 10 thêm "linh"', () => {
    expect(texts(200)).toEqual(['200']);
    expect(texts(245)).toEqual(['200', '45']);
    expect(texts(205)).toEqual(['200', phrases.numberZeroTens, '5']);
    expect(texts(101)).toEqual(['100', phrases.numberZeroTens, '1']);
    expect(texts(999)).toEqual(['900', '99']);
  });

  it('từ 1000 trở lên đọc cả số (giọng của máy)', () => {
    expect(texts(1000)).toEqual(['1000']);
  });

  it('mọi đoạn số của 0…999 đều có trong danh sách tạo sẵn', () => {
    const spoken = new Set(spokenNumbers().map(String));
    for (let n = 0; n < 1000; n++) {
      for (const t of texts(n)) expect(spoken.has(t) || t === phrases.numberZeroTens).toBe(true);
    }
  });
});

describe('collectSpeech — số, tên trò, tên đảo', () => {
  const keys = new Set(collectSpeech([decks.en]).map(speechKey));

  it('gồm số 0…100, các trăm 200…900 và chữ "linh"', () => {
    for (const n of spokenNumbers()) expect(keys.has(`vi|${n}`)).toBe(true);
    expect(keys.has('vi|150')).toBe(false);
    expect(keys.has(`vi|${phrases.numberZeroTens}`)).toBe(true);
  });

  it('gồm tên tiếng Việt của mọi trò và tên đảo', () => {
    for (const name of Object.values(gameNamesVi)) expect(keys.has(`vi|${name}`)).toBe(true);
    expect(keys.has(`vi|${decks.en.titleVi}`)).toBe(true);
  });

  it('gồm câu và tên các nhóm chủ đề của Thư Viện Bay (lời "Tìm sách về nhóm … Con vật", phase-2 E1)', () => {
    const topics = libraryTopics(decks.en.items);
    expect(topics.length).toBeGreaterThan(1);
    for (const t of topics) expect(keys.has(`vi|${TOPICS[t]}`)).toBe(true);
    for (const text of [phrases.libraryIntro, phrases.libraryFind, phrases.libraryWrong])
      expect(keys.has(`vi|${text}`)).toBe(true);
  });

  it('gồm tên ngón của Luyện gõ (lời "Tìm phím … ngón trỏ trái", phase-2 design §2.4)', () => {
    for (const name of Object.values(FINGER_NAMES_VI)) expect(keys.has(`vi|${name}`)).toBe(true);
    expect(keys.has(`vi|${phrases.typingFindKey}`)).toBe(true);
  });
});
