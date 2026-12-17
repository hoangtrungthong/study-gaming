import { describe, expect, it } from 'vitest';
import { decks } from './decks';
import { mazes, regions, sentenceDecks, TIERS } from './regions';
import {
  CEFR_LEVELS,
  IT_LEVELS,
  JLPT_LEVELS,
  PARTS_OF_SPEECH,
  type Deck,
  type LearnItem,
  type Region,
  type Subject,
} from './types';
import { validateDeck, validateRegions } from './validate';

/** Bộ bài 6 từ hợp lệ của một môn, từ đầu tiên được thay bằng `first`. */
function deckWith(subject: Subject, first: Partial<LearnItem>): Deck {
  const items: LearnItem[] = Array.from({ length: 6 }, (_, i) => ({
    id: `${subject}-w${i}`,
    term: subject === 'ja' ? 'ねこ' : `w${i}`,
    emoji: '🐱',
    meaningVi: 'mèo',
  }));
  items[0] = { ...items[0]!, ...first };
  return { subject, titleVi: 'x', titleTarget: 'x', termLang: subject === 'ja' ? 'ja' : 'en', items };
}

describe('trường cấp, từ loại và nguồn câu ví dụ (cefr, jlpt, itLevel, pos, exampleSource)', () => {
  it('mỗi môn nhận cấp đúng của mình', () => {
    expect(validateDeck(deckWith('en', { cefr: 'A1' }))).toEqual([]);
    expect(validateDeck(deckWith('ja', { jlpt: 'N5' }))).toEqual([]);
    expect(validateDeck(deckWith('it', { itLevel: 'kids' }))).toEqual([]);
    expect([CEFR_LEVELS.length, JLPT_LEVELS.length, IT_LEVELS.length]).toEqual([4, 3, 4]);
  });

  it('examples2 ghi thẳng vào file bộ từ bị báo lỗi (câu nháp không được lọt qua cửa duyệt)', () => {
    expect(validateDeck(deckWith('en', { examples2: { text: 'w0 is here.', textVi: 'Câu.' } }))).toEqual([
      'en/en-w0: examples2 không được ghi trong file bộ từ (dùng data/examples2)',
    ]);
  });

  it('cấp của môn khác bị báo lỗi', () => {
    expect(validateDeck(deckWith('ja', { cefr: 'A1', itLevel: 'pro' }))).toEqual([
      'ja/ja-w0: cefr chỉ dùng cho môn en',
      'ja/ja-w0: itLevel chỉ dùng cho môn it',
    ]);
    expect(validateDeck(deckWith('en', { jlpt: 'N5' }))).toEqual(['en/en-w0: jlpt chỉ dùng cho môn ja']);
  });

  it('giá trị cấp lạ bị báo lỗi', () => {
    const odd = { cefr: 'C2', jlpt: 'N1', itLevel: 'expert' } as unknown as Partial<LearnItem>;
    expect(validateDeck(deckWith('en', { cefr: odd.cefr }))).toEqual([
      'en/en-w0: cefr phải là một trong A1, A2, B1, B2',
    ]);
    expect(validateDeck(deckWith('ja', { jlpt: odd.jlpt }))).toEqual(['ja/ja-w0: jlpt phải là một trong N5, N4, N3']);
    expect(validateDeck(deckWith('it', { itLevel: odd.itLevel }))).toEqual([
      'it/it-w0: itLevel phải là một trong kids, school, intro, pro',
    ]);
  });

  it('từ loại pos: chỉ cho tiếng Anh, đúng giá trị CEFR-J', () => {
    expect(validateDeck(deckWith('en', { pos: 'noun', cefr: 'A1' }))).toEqual([]);
    expect(PARTS_OF_SPEECH).toContain('adjective');
    expect(validateDeck(deckWith('ja', { pos: 'noun' }))).toEqual(['ja/ja-w0: pos chỉ dùng cho môn en']);
    const odd = { pos: 'nouns' } as unknown as Partial<LearnItem>;
    expect(validateDeck(deckWith('en', odd))).toEqual([
      `en/en-w0: pos phải là một trong ${PARTS_OF_SPEECH.join(', ')}`,
    ]);
  });

  it('câu Tatoeba hợp lệ không có lỗi', () => {
    const item: Partial<LearnItem> = {
      example: 'I have a cat.',
      exampleVi: 'Tôi có một con mèo.',
      exampleSource: { tatoebaId: 12345, author: 'someone', license: 'CC BY 2.0 FR', viFrom: 'tatoeba' },
    };
    expect(validateDeck(deckWith('en', item))).toEqual([]);
  });

  it('nguồn câu thiếu câu, sai id, thiếu người viết, sai giấy phép, sai viFrom đều bị báo', () => {
    const bad = {
      tatoebaId: 1.5,
      author: ' ',
      license: 'CC BY-NC',
      viFrom: 'human',
    } as unknown as LearnItem['exampleSource'];
    expect(validateDeck(deckWith('en', { exampleSource: bad }))).toEqual([
      'en/en-w0: exampleSource cần có example',
      'en/en-w0: exampleSource.tatoebaId phải là số nguyên dương',
      'en/en-w0: exampleSource thiếu author',
      'en/en-w0: exampleSource.license phải là CC BY 2.0 FR hoặc CC0',
      'en/en-w0: exampleSource.viFrom phải là tatoeba hoặc ai',
    ]);
    const zero = { tatoebaId: 0, author: 'a', license: 'CC0', viFrom: 'ai' } as const;
    expect(validateDeck(deckWith('en', { example: 'x', exampleVi: 'y', exampleSource: zero }))).toEqual([
      'en/en-w0: exampleSource.tatoebaId phải là số nguyên dương',
    ]);
  });

  it('cấp đã gắn cho từ MVP hợp lệ', () => {
    for (const deck of Object.values(decks)) expect(validateDeck(deck)).toEqual([]);
  });
});

describe('tầng và trạng thái của vùng (Region.tier, Region.status)', () => {
  const content = { decks, sentenceDecks, mazes };
  const region = (over: Partial<Region> = {}): Region => ({
    id: 'en-r1',
    subject: 'en',
    order: 1,
    titleVi: 'Vùng',
    titleTarget: 'Region',
    levels: [{ id: 'en-r1-l1', game: 'match', items: ['en-apple'] }],
    ...over,
  });

  it('mỗi đảo có tầng đầu: A1, N5, kids', () => {
    expect(TIERS).toEqual({ en: ['A1'], ja: ['N5'], it: ['kids'] });
  });

  it('tầng trong TIERS, status draft / reviewed, hoặc thiếu cả hai đều hợp lệ', () => {
    expect(validateRegions('en', [region({ tier: 'A1', status: 'draft' })], content)).toEqual([]);
    expect(validateRegions('en', [region({ status: 'reviewed' })], content)).toEqual([]);
    expect(validateRegions('en', regions.en, content)).toEqual([]);
  });

  it('báo lỗi tầng ngoài TIERS và status sai', () => {
    const bad = region({ tier: 'N5', status: 'done' as Region['status'] });
    expect(validateRegions('en', [bad], content)).toEqual([
      'en/en-r1: tầng "N5" không có trong A1',
      'en/en-r1: status phải là draft hoặc reviewed',
    ]);
  });
});
