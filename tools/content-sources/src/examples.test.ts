import type { Deck, LearnItem } from '@study/content';
import { describe, expect, it } from 'vitest';
import {
  applyExamples,
  buildCredits,
  chooseExamples,
  containsItem,
  EXAMPLE_LIMITS,
  IN_APP_SOURCES,
  KANJIVG_CREDIT,
  TWEMOJI_CREDIT,
  passesFilter,
  type ChosenExample,
  type TatoebaCorpus,
} from './examples';
import { SOURCES } from './sources';

const item = (id: string, term: string, extra: Partial<LearnItem> = {}): LearnItem => ({
  id,
  term,
  emoji: '🍎',
  meaningVi: 'x',
  ...extra,
});
const en = ['I', 'like', 'cat', 'dog', 'the', 'big', 'see', 'a'].map((t) => item(`en-${t.toLowerCase()}`, t));
const sentence = (id: number, text: string, author: string | null = 'tom', lang = 'eng') => ({
  id,
  lang,
  text,
  author,
});

describe('passesFilter (CS-Q15)', () => {
  it('tiếng Anh: tối đa 8 từ, mọi chữ là từ của tầng (nhận số nhiều)', () => {
    expect(EXAMPLE_LIMITS).toEqual({ enWords: 8, jaChars: 15 });
    expect(passesFilter('en', 'I like cats.', { items: en })).toBe(true);
    expect(passesFilter('en', 'I like the big cat.', { items: en })).toBe(true);
    expect(passesFilter('en', 'I like elephants.', { items: en })).toBe(false);
    expect(passesFilter('en', 'I see a cat I see a big dog', { items: en })).toBe(false);
    expect(passesFilter('en', '...', { items: en })).toBe(false);
  });

  it('tiếng Nhật: tối đa 15 ký tự (không tính dấu câu), mọi kanji thuộc kanji của tầng', () => {
    const tier = { items: [], kanji: new Set(['水', '山']) };
    expect(passesFilter('ja', '水をのみます。', tier)).toBe(true);
    expect(passesFilter('ja', '海をみます。', tier)).toBe(false);
    expect(passesFilter('ja', 'あいうえおかきくけこさしすせそた', tier)).toBe(false);
    expect(passesFilter('ja', 'あいうえおかきくけこさしすせそ。', tier)).toBe(true);
    expect(passesFilter('ja', '水', { items: [] })).toBe(false);
  });
});

describe('chooseExamples', () => {
  const corpus = (over: Partial<TatoebaCorpus> = {}): TatoebaCorpus => ({
    target: [
      sentence(10, 'I like the big dog.'),
      sentence(11, 'I like dogs.'),
      sentence(12, 'I like cats.', null),
      sentence(13, 'I see a cat.'),
      sentence(14, 'I see the cat.'),
      sentence(15, 'I like elephants.'),
    ],
    targetCc0: new Set([13]),
    vie: new Map([
      [100, sentence(100, 'Tôi thích chó.', 'lan', 'vie')],
      [101, sentence(101, 'Tôi thấy một con mèo.', 'minh', 'vie')],
      [102, sentence(102, 'Không tác giả.', null, 'vie')],
      [103, sentence(103, 'Tôi thích voi.', 'lan', 'vie')],
    ]),
    vieCc0: new Set([101]),
    vieLinks: new Map([
      [100, [11]],
      [101, [13]],
      [102, [12, 14]],
      [103, [15]],
    ]),
    ...over,
  });

  it('chọn câu ngắn nhất chứa từ, qua bộ lọc, có người viết và bản dịch Việt có người viết; mỗi câu một từ', () => {
    const chosen = chooseExamples('en', [en[3]!, en[2]!, en[1]!, en[7]!], { items: en }, corpus());
    expect(chosen).toEqual([
      {
        itemId: 'en-dog',
        tatoebaId: 11,
        text: 'I like dogs.',
        author: 'tom',
        license: 'CC BY 2.0 FR',
        viFrom: 'tatoeba',
        vi: 'Tôi thích chó.',
        viTatoebaId: 100,
        viAuthor: 'lan',
        viLicense: 'CC BY 2.0 FR',
      },
      expect.objectContaining({ itemId: 'en-cat', tatoebaId: 13, license: 'CC0', viLicense: 'CC0', viAuthor: 'minh' }),
    ]);
  });

  it('tiếng Nhật: câu phải chứa đúng chữ của từ', () => {
    const mizu = item('ja-mizu', '水', { reading: 'みず' });
    const chosen = chooseExamples(
      'ja',
      [mizu],
      { items: [mizu], kanji: new Set(['水']) },
      corpus({
        target: [sentence(20, '水をのみます。', 'ken', 'jpn'), sentence(21, 'みずです。', 'ken', 'jpn')],
        vieLinks: new Map([[100, [20, 21]]]),
      }),
    );
    expect(chosen.map((c) => c.tatoebaId)).toEqual([20]);
  });
});

describe('applyExamples', () => {
  const chosen = (itemId: string): ChosenExample => ({
    itemId,
    tatoebaId: 7,
    text: 'I like dogs.',
    author: 'tom',
    license: 'CC BY 2.0 FR',
    viFrom: 'tatoeba',
    vi: 'Tôi thích chó.',
  });

  it('chỉ ghi vào thẻ còn trống ví dụ, kèm exampleSource; thẻ đã có ví dụ giữ nguyên', () => {
    const deck: Deck = {
      subject: 'en',
      titleVi: 't',
      titleTarget: 't',
      termLang: 'en',
      items: [item('en-dog', 'dog'), item('en-cat', 'cat', { example: 'A cat.', exampleVi: 'Con mèo.' })],
    };
    const { deck: next, applied } = applyExamples(deck, [chosen('en-dog'), chosen('en-cat')]);
    expect(applied.map((a) => a.itemId)).toEqual(['en-dog']);
    expect(next.items[0]).toEqual({
      ...deck.items[0],
      example: 'I like dogs.',
      exampleVi: 'Tôi thích chó.',
      exampleSource: { tatoebaId: 7, author: 'tom', license: 'CC BY 2.0 FR', viFrom: 'tatoeba' },
    });
    expect(next.items[1]).toBe(deck.items[1]);
  });
});

describe('buildCredits', () => {
  it('nguồn có dữ liệu trong app + KanjiVG; mọi câu Tatoeba (câu đích và bản dịch Việt), không trùng, theo id', () => {
    const example = (over: Partial<ChosenExample>): ChosenExample => ({
      itemId: 'ja-mizu',
      tatoebaId: 20,
      text: '水をのみます。',
      author: 'ken',
      license: 'CC BY 2.0 FR',
      viFrom: 'tatoeba',
      vi: 'Tôi uống nước.',
      viTatoebaId: 5,
      viAuthor: 'lan',
      viLicense: 'CC BY 2.0 FR',
      ...over,
    });
    const credits = buildCredits(SOURCES, [
      { subject: 'ja', examples: [example({}), example({ itemId: 'ja-x', tatoebaId: 21 })] },
      { subject: 'en', examples: [example({ tatoebaId: 30, text: 'Hi.', viFrom: 'ai', viTatoebaId: undefined })] },
    ]);
    expect(credits.sources.map((s) => s.name)).toEqual([...IN_APP_SOURCES, 'kanjivg', 'twemoji', 'tatoeba']);
    expect(credits.sources).toContainEqual(KANJIVG_CREDIT);
    expect(credits.sources).toContainEqual(TWEMOJI_CREDIT);
    expect(credits.tatoeba.map((t) => [t.id, t.lang, t.author])).toEqual([
      [5, 'vie', 'lan'],
      [20, 'jpn', 'ken'],
      [21, 'jpn', 'ken'],
      [30, 'eng', 'ken'],
    ]);
  });

  it('chưa có câu Tatoeba nào thì không ghi nguồn Tatoeba; nguồn không có trong danh sách thì bỏ', () => {
    const credits = buildCredits(
      SOURCES.filter((s) => s.name !== 'cefrj'),
      [],
    );
    expect(credits.sources.map((s) => s.name)).toEqual([
      'waller-n5-vocab',
      'gdpt-informatics',
      'lichess-puzzles',
      'kanjivg',
      'twemoji',
    ]);
    expect(credits.tatoeba).toEqual([]);
  });
});

describe('containsItem (tiếng Nhật, heuristic)', () => {
  const onna = item('ja-onna', '女');
  const onnanoko = item('ja-onnanoko', '女の子');
  const niku = item('ja-niku', 'にく');
  const tier = [onna, onnanoko, niku];

  it('không tính chỗ từ nằm trong một từ dài hơn của tầng', () => {
    expect(containsItem('ja', 'あなたが女の子だからよ。', onna, tier)).toBe(false);
    expect(containsItem('ja', '女の子と女の人。', onna, tier)).toBe(true);
    expect(containsItem('ja', 'あなたが女の子だからよ。', onnanoko, tier)).toBe(true);
  });

  it('từ chỉ viết かな phải đứng đầu câu hoặc sau dấu câu / trợ từ', () => {
    expect(containsItem('ja', '来たい時にくるといい。', niku, tier)).toBe(false);
    expect(containsItem('ja', 'にくをたべます。', niku, tier)).toBe(true);
    expect(containsItem('ja', 'ぎゅうのにくです。', niku, tier)).toBe(true);
    expect(containsItem('ja', 'これは にくです。', niku, tier)).toBe(true);
    expect(containsItem('ja', 'さかなです。', niku, tier)).toBe(false);
  });

  it('tiếng Anh dùng bộ tách từ chung', () => {
    expect(containsItem('en', 'I like dogs.', en[3]!, en)).toBe(true);
  });
});

describe('UNSAFE', () => {
  it('bỏ câu có chữ không hợp trẻ em', () => {
    expect(passesFilter('en', 'I like beer.', { items: [...en, item('en-beer', 'beer')] })).toBe(false);
    expect(passesFilter('ja', 'お酒をのみます。', { items: [], kanji: new Set(['酒']) })).toBe(false);
  });

  it('tiếng Nhật: chữ katakana phải là từ của tầng', () => {
    const kana = { items: [item('ja-pan', 'パン')], kanji: new Set<string>() };
    expect(passesFilter('ja', 'パンをたべます。', kana)).toBe(true);
    expect(passesFilter('ja', 'ケーキをたべます。', kana)).toBe(false);
  });
});
