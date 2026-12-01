import type { Deck, LearnItem } from '@study/content';
import { describe, expect, it } from 'vitest';
import { cefrOf, dictionaryForms, jlptOf } from './levels';
import { indexCefrj, parseCefrj } from './parse/cefrj';
import { parseWallerVocab } from './parse/waller';
import { tagCefr, tagJlpt } from './tagLevels';
import { fixture } from './test/fixtures';

const cefrj = indexCefrj(parseCefrj(fixture('cefrj.csv')));
const waller = [
  ...parseWallerVocab(fixture('waller-vocab.html'), 'N5'),
  { level: 'N3' as const, kanji: '', kana: 'うさぎ', english: 'rabbit' },
  { level: 'N4' as const, kanji: '', kana: 'うさぎ', english: 'rabbit (lặp)' },
];
const item = (id: string, term: string, extra: Partial<LearnItem> = {}): LearnItem => ({
  id,
  term,
  emoji: '⭐',
  meaningVi: 'x',
  ...extra,
});
const deck = (subject: 'en' | 'ja', items: LearnItem[]): Deck => ({
  subject,
  titleVi: 't',
  titleTarget: 't',
  termLang: subject,
  items,
});

describe('tra cấp', () => {
  it('dạng từ điển của động từ đuôi ます', () => {
    expect(dictionaryForms('食べます')).toEqual(['食べます', '食べる']);
    expect(dictionaryForms('ねこ')).toEqual(['ねこ']);
  });

  it('CEFR-J: một cấp thì gắn được, nhiều cấp theo từ loại thì không', () => {
    expect(cefrOf(item('en-apple', 'Apple'), cefrj)).toEqual({
      level: 'A1',
      candidates: [{ level: 'A1', note: 'noun' }],
    });
    expect(cefrOf(item('en-fish', 'fish'), cefrj).level).toBeUndefined();
    expect(cefrOf(item('en-x', 'snail'), cefrj).candidates).toEqual([]);
  });

  it('CEFR-J: pos chọn cấp của từ loại app dạy; nguồn không có từ loại đó thì quay về luật một cấp', () => {
    const both = [
      { level: 'A1', note: 'noun' },
      { level: 'B1', note: 'verb' },
    ];
    expect(cefrOf(item('en-fish', 'fish', { pos: 'noun' }), cefrj)).toEqual({
      level: 'A1',
      candidates: both,
      viaPos: true,
    });
    expect(cefrOf(item('en-fish', 'fish', { pos: 'verb' }), cefrj).level).toBe('B1');
    expect(cefrOf(item('en-fish', 'fish', { pos: 'adjective' }), cefrj)).toEqual({
      level: undefined,
      candidates: both,
      posNotFound: true,
    });
    expect(cefrOf(item('en-apple', 'apple', { pos: 'verb' }), cefrj)).toEqual({
      level: 'A1',
      candidates: [{ level: 'A1', note: 'noun' }],
      posNotFound: true,
    });
    expect(cefrOf(item('en-x', 'snail', { pos: 'noun' }), cefrj)).toEqual({ level: undefined, candidates: [] });
    const twice = indexCefrj(parseCefrj('headword,pos,CEFR\nlight,noun,A1\nlight,noun,B1\nlight,verb,A2\n'));
    expect(cefrOf(item('en-light', 'light', { pos: 'noun' }), twice).level).toBeUndefined();
  });

  it('Waller: khớp kanji + cách đọc, từ かな, dạng từ điển, nhiều cấp', () => {
    expect(jlptOf(item('ja-mizu', '水', { reading: 'みず' }), waller).level).toBe('N5');
    expect(jlptOf(item('ja-mizu', '氷', { reading: 'みず' }), waller).candidates).toEqual([]);
    expect(jlptOf(item('ja-neko', 'ねこ'), waller).level).toBe('N5');
    expect(jlptOf(item('ja-au', 'あう'), waller).level).toBe('N5');
    expect(jlptOf(item('ja-au2', '逢う', { reading: 'あう' }), waller).level).toBe('N5');
    const taberu = jlptOf(item('ja-taberu', '食べます', { reading: 'たべます' }), waller);
    expect(taberu).toEqual({
      level: 'N5',
      candidates: [{ level: 'N5', note: '食べる 「たべる」 to eat' }],
      viaDictionaryForm: true,
    });
    expect(jlptOf(item('ja-x', 'のみます'), waller)).toEqual({ level: undefined, candidates: [] });
    expect(jlptOf(item('ja-usagi', 'うさぎ'), waller).level).toBeUndefined();
  });
});

describe('gắn cấp vào bộ bài', () => {
  it('tiếng Anh: gắn sau meaningVi, giữ thứ tự khoá, báo từ nhiều cấp và từ không có', () => {
    const input = deck('en', [
      item('en-apple', 'apple', { example: 'An apple.', exampleVi: 'Một quả táo.' }),
      item('en-rainbow', 'rainbow', { cefr: 'B2' }),
      item('en-fish', 'fish'),
      item('en-snail', 'snail'),
    ]);
    const result = tagCefr(input, cefrj);
    expect(Object.keys(result.deck.items[0]!)).toEqual([
      'id',
      'term',
      'emoji',
      'meaningVi',
      'cefr',
      'example',
      'exampleVi',
    ]);
    expect(result.deck.items[1]).toBe(input.items[1]);
    expect(result.tagged).toEqual(['en-apple (apple) → A1']);
    expect(result.ambiguous).toEqual(['en-fish (fish): A1 noun, B1 verb']);
    expect(result.notFound).toEqual(['en-snail (snail)']);
  });

  it('tiếng Anh: gắn theo từ loại pos, báo khi nguồn không có từ loại đó', () => {
    const result = tagCefr(
      deck('en', [item('en-fish', 'fish', { pos: 'noun' }), item('en-fish2', 'fish', { pos: 'adjective' })]),
      cefrj,
    );
    expect(result.tagged).toEqual(['en-fish (fish) → A1 (theo từ loại noun)']);
    expect(result.ambiguous).toEqual(['en-fish2 (fish): A1 noun, B1 verb (nguồn không có từ loại adjective)']);
    expect(result.deck.items[0]!.cefr).toBe('A1');
  });

  it('tiếng Nhật: gắn jlpt, ghi chú khi khớp qua dạng từ điển, sửa cấp lệch', () => {
    const result = tagJlpt(
      deck('ja', [item('ja-taberu', '食べます', { reading: 'たべます' }), item('ja-neko', 'ねこ', { jlpt: 'N3' })]),
      waller,
    );
    expect(result.tagged).toEqual(['ja-taberu (食べます) → N5 (qua dạng từ điển)', 'ja-neko (ねこ) → N5']);
    expect(result.deck.items.map((i) => i.jlpt)).toEqual(['N5', 'N5']);
  });
});
