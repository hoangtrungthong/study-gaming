import { describe, expect, it } from 'vitest';
import { englishItemsInText, sentenceItemResolver } from './sentenceWords';
import type { Deck, LearnItem } from './types';

const item = (term: string): LearnItem => ({ id: `en-${term.replace(/ /g, '-')}`, term, emoji: '🍎', meaningVi: 'x' });
const items = ['a', 'I', 'apple', 'baby', 'dog', 'ice cream', 'see'].map(item);
const deck = (subject: Deck['subject']): Deck => ({ subject, titleVi: 't', titleTarget: 't', termLang: 'en', items });

describe('englishItemsInText', () => {
  const found = (text: string) => englishItemsInText(text, items).map((i) => i.term);

  it('nhận nguyên dạng, số nhiều -s / -es / -ies, không phân biệt hoa thường, bỏ dấu câu', () => {
    expect(found('I see two Apples!')).toEqual(['I', 'apple', 'see']);
    expect(found('Babies and dogs')).toEqual(['baby', 'dog']);
  });

  it('từ ngắn hơn 3 chữ không thêm -s (is, as không phải I, a)', () => {
    expect(found('It is as big')).toEqual([]);
    expect(found('a dog')).toEqual(['a', 'dog']);
  });

  it('cụm nhiều chữ khớp nguyên cụm', () => {
    expect(found('I like ice cream')).toEqual(['I', 'ice cream']);
    expect(found('ice is cream')).toEqual([]);
  });
});

describe('sentenceItemResolver', () => {
  const sentences = { subject: 'en' as const, sentences: [{ id: 'en-s-1', chunks: ['I see', 'a dog'], textVi: 'x' }] };

  it('tiếng Anh: tra id từ của câu; câu không có thì rỗng', () => {
    const resolve = sentenceItemResolver(deck('en'), sentences)!;
    expect(resolve('en-s-1')).toEqual(['en-a', 'en-I', 'en-dog', 'en-see']);
    expect(resolve('khong-co')).toEqual([]);
  });

  it('tiếng Nhật / IT hoặc không có bộ câu: không tra (undefined)', () => {
    expect(sentenceItemResolver(deck('ja'), sentences)).toBeUndefined();
    expect(sentenceItemResolver(deck('en'), undefined)).toBeUndefined();
  });
});
