import { afterEach, describe, expect, it } from 'vitest';
import { decks } from './decks';
import {
  EXAMPLE2_TEXT_MAX,
  example2Of,
  example2Segments,
  examples2Files,
  examples2Shown,
  masteredExample2,
  validateExamples2File,
} from './examples2';
import { MASTERED_IVL } from './progress/srs';
import { regions, showDraftRegions } from './regions';
import { cardSegments, collectSpeech, speechKey } from './speech';
import type { Example2Entry, Examples2File, Subject } from './types';

afterEach(() => showDraftRegions(false));

const file = (examples: Example2Entry[], status?: Examples2File['status'], subject: Subject = 'en'): Examples2File => ({
  ...(status ? { status } : {}),
  subject,
  examples,
});
const cat: Example2Entry = { itemId: 'en-cat', text: 'My cat likes fish.', textVi: 'Con mèo của tôi thích cá.' };
const mizu: Example2Entry = {
  itemId: 'ja-mizu',
  text: '水を ください。',
  reading: 'みずを ください。',
  textVi: 'Cho tôi nước.',
};

describe('file câu ví dụ thứ hai (engagement Yêu cầu 2.4)', () => {
  it('file en, ja hợp lệ, còn draft, đủ từ của vùng 1–2 có câu ví dụ thứ nhất; IT chưa có file', () => {
    for (const s of ['en', 'ja'] as const) {
      const f = examples2Files[s]!;
      expect(f.subject).toBe(s);
      expect(f.status).toBe('draft');
      expect(validateExamples2File(f, decks[s])).toEqual([]);
      const byId = new Map(decks[s].items.map((i) => [i.id, i]));
      const want = new Set(
        regions[s]
          .filter((r) => r.order <= 2)
          .flatMap((r) => r.levels.flatMap((l) => [...(l.items ?? []), ...(l.newWords ?? [])]))
          .filter((id) => byId.get(id)?.example),
      );
      expect(new Set(f.examples.map((e) => e.itemId))).toEqual(want);
    }
    expect(examples2Files.it).toBeUndefined();
  });

  it('file draft chỉ hiện ở bản xem trước; file đã duyệt (hoặc thiếu status) thì hiện', () => {
    const draft = file([cat], 'draft');
    expect(examples2Shown(draft)).toBe(false);
    expect(examples2Shown(file([cat], 'reviewed'))).toBe(true);
    expect(examples2Shown(file([cat]))).toBe(true);
    showDraftRegions(true);
    expect(examples2Shown(draft)).toBe(true);
  });

  it('example2Of: câu của thẻ khi file được thấy; thẻ không có câu, môn không có file thì không có', () => {
    const files = { en: file([cat], 'reviewed'), ja: file([mizu], 'draft', 'ja') };
    expect(example2Of('en', { id: 'en-cat' }, files)).toEqual({ text: cat.text, textVi: cat.textVi });
    expect(example2Of('en', { id: 'en-dog' }, files)).toBeUndefined();
    expect(example2Of('it', { id: 'it-cpu' }, files)).toBeUndefined();
    expect(example2Of('ja', { id: 'ja-mizu' }, files)).toBeUndefined();
    showDraftRegions(true);
    expect(example2Of('ja', { id: 'ja-mizu' }, files)).toEqual({
      text: mizu.text,
      reading: mizu.reading,
      textVi: mizu.textVi,
    });
    // Mặc định đọc file thật (còn draft): bản xem trước thấy câu
    expect(example2Of('en', { id: 'en-cat' })?.textVi).toBe('Con mèo của tôi thích cá.');
  });

  it('masteredExample2: chỉ khi thẻ ôn có ivl ≥ MASTERED_IVL', () => {
    const files = { en: file([cat], 'reviewed') };
    const item = { id: 'en-cat' };
    expect(masteredExample2('en', item, undefined, files)).toBeUndefined();
    expect(masteredExample2('en', item, {}, files)).toBeUndefined();
    expect(masteredExample2('en', item, { 'en-cat': { ivl: MASTERED_IVL - 1 } }, files)).toBeUndefined();
    expect(masteredExample2('en', item, { 'en-cat': { ivl: MASTERED_IVL } }, files)?.text).toBe(cat.text);
    // File thật còn draft: bản thường không thấy dù đã thuộc
    expect(masteredExample2('en', item, { 'en-cat': { ivl: 60 } })).toBeUndefined();
  });

  it('câu đọc: tiếng Nhật đọc theo かな, rồi dòng dịch; thẻ kiến thức đọc câu thứ hai sau câu thứ nhất', () => {
    expect(example2Segments(decks.ja, mizu)).toEqual([
      { lang: 'ja', text: 'みずを ください。' },
      { lang: 'vi', text: 'Cho tôi nước.', translation: true },
    ]);
    expect(example2Segments(decks.en, cat)[0]).toEqual({ lang: 'en', text: cat.text });
    const item = decks.en.items.find((i) => i.id === 'en-cat')!;
    const segs = cardSegments(decks.en, item, cat).map((s) => s.text);
    expect(segs.indexOf(cat.text)).toBe(segs.indexOf(item.exampleVi!) + 1);
    expect(cardSegments(decks.en, item)).not.toContainEqual({ lang: 'en', text: cat.text });
  });

  it('speech-list gom câu thứ hai và dòng dịch', () => {
    const keys = collectSpeech([], { examples2: [{ deck: decks.ja, examples: [mizu] }] }).map(speechKey);
    expect(keys).toContain('ja|みずを ください。');
    expect(keys).toContain('vi|Cho tôi nước.');
  });
});

describe('validateExamples2File', () => {
  it('file hợp lệ không có lỗi', () => {
    expect(validateExamples2File(file([cat]), decks.en)).toEqual([]);
    expect(validateExamples2File(file([mizu], 'reviewed', 'ja'), decks.ja)).toEqual([]);
  });

  it('báo status lạ, subject sai, thẻ lạ, trùng thẻ, thẻ chưa có câu thứ nhất', () => {
    const noExample = decks.ja.items.find((i) => !i.example)!;
    expect(
      validateExamples2File({ ...file([cat, cat, { ...cat, itemId: 'en-khong-co' }]), status: 'x' as never }, decks.en),
    ).toEqual([
      'examples2/en: status phải là draft hoặc reviewed',
      'examples2/en/en-cat: trùng thẻ',
      'examples2/en/en-khong-co: thẻ không có trong bộ từ',
    ]);
    expect(
      validateExamples2File(
        file([{ itemId: noExample.id, text: noExample.term, textVi: 'x' }], undefined, 'en'),
        decks.ja,
      ),
    ).toEqual(['examples2/ja: subject phải là ja', `examples2/ja/${noExample.id}: thẻ chưa có câu ví dụ thứ nhất`]);
  });

  it('báo câu rỗng, dài, thiếu dịch, trùng câu thứ nhất, không có từ đang học', () => {
    const item = decks.en.items.find((i) => i.id === 'en-cat')!;
    expect(
      validateExamples2File(
        file([
          { itemId: 'en-cat', text: ' ', textVi: '' },
          { itemId: 'en-dog', text: `The dog ${'a'.repeat(EXAMPLE2_TEXT_MAX)}`, textVi: 'x' },
          { itemId: 'en-apple', text: 'An apple.', reading: 'あ', textVi: 'x' },
        ]),
        decks.en,
      ),
    ).toEqual([
      'examples2/en/en-cat: thiếu text',
      'examples2/en/en-cat: thiếu textVi',
      `examples2/en/en-dog: dài quá ${EXAMPLE2_TEXT_MAX} ký tự`,
      'examples2/en/en-apple: reading chỉ dùng cho tiếng Nhật',
    ]);
    expect(
      validateExamples2File(
        file([
          { itemId: 'en-cat', text: item.example!, textVi: 'x' },
          { itemId: 'en-dog', text: 'I like birds.', textVi: 'x' },
          { itemId: 'en-sun', text: 'Sunday is fun.', textVi: 'x' },
          { itemId: 'en-bird', text: 'I see two BIRDS.', textVi: 'x' },
          {
            itemId: 'en-fish',
            text: 'I like fishes.',
            textVi: decks.en.items.find((i) => i.id === 'en-fish')!.meaningVi,
          },
          {
            itemId: 'en-apple',
            text: 'My apple.',
            textVi: decks.en.items.find((i) => i.id === 'en-apple')!.exampleVi!,
          },
        ]),
        decks.en,
      ),
    ).toEqual([
      'examples2/en/en-cat: trùng câu ví dụ thứ nhất',
      'examples2/en/en-dog: câu phải có từ "dog"',
      'examples2/en/en-sun: câu phải có từ "sun"',
      'examples2/en/en-fish: textVi trùng nghĩa hoặc dịch câu thứ nhất',
      'examples2/en/en-apple: textVi trùng nghĩa hoặc dịch câu thứ nhất',
    ]);
  });

  it('tiếng Nhật: câu có kanji phải có reading かな; nhận từ theo chữ hoặc theo cách đọc', () => {
    const ja = (e: Partial<Example2Entry>) => file([{ ...mizu, ...e }], 'draft', 'ja');
    expect(validateExamples2File(ja({ reading: undefined }), decks.ja)).toEqual([
      'examples2/ja/ja-mizu: câu có kanji phải có reading bằng かな',
    ]);
    expect(validateExamples2File(ja({ reading: 'mizu' }), decks.ja)).toEqual([
      'examples2/ja/ja-mizu: reading chỉ gồm かな/カナ',
    ]);
    // Viết bằng かな (không có chữ 水) vẫn nhận theo cách đọc
    expect(validateExamples2File(ja({ text: 'みずが すきです。', reading: undefined }), decks.ja)).toEqual([]);
    expect(validateExamples2File(ja({ text: 'おちゃを ください。', reading: undefined }), decks.ja)).toEqual([
      'examples2/ja/ja-mizu: câu phải có từ "水"',
    ]);
  });
});
