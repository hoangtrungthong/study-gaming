import { afterEach, describe, expect, it } from 'vitest';
import { decks, subjects } from './decks';
import {
  EXAMPLE2_TEXT_MAX,
  examples2Files,
  examples2Shown,
  examples2Speech,
  secondExample,
  validateExamples2File,
  validateExamples2Files,
  withSecondExample,
} from './examples2';
import { MASTERED_IVL } from './progress/srs';
import { playableDeck, regions, showDraftRegions } from './regions';
import { cardSegments, collectSpeech, speechKey } from './speech';
import type { Examples2File, Example2Entry, Subject } from './types';

afterEach(() => showDraftRegions(false));

/** Bộ file lô giả: một lô `<môn>-r1` của môn `subject` cùng lô rỗng của môn khác (để `findEntry` bỏ qua môn khác). */
const file = (
  examples: Example2Entry[],
  status?: Examples2File['status'],
  subject: Subject = 'en',
): Record<string, Examples2File> => ({
  'ja-empty': { subject: 'ja', examples: [] },
  [`${subject}-r1`]: { ...(status ? { status } : {}), subject, examples },
});
const apple: Example2Entry = { itemId: 'en-apple', text: 'The apple is red.', textVi: 'Quả táo màu đỏ.' };
const item = (subject: Subject, id: string) => decks[subject].items.find((i) => i.id === id)!;

describe('file câu ví dụ thứ hai (engagement Yêu cầu 2.4)', () => {
  it('mỗi lô vùng một file: en-r1, ja-r1, it-r1 hợp lệ, còn draft, có câu cho đúng các thẻ của vùng đầu', () => {
    expect(Object.keys(examples2Files)).toEqual(['en-r1', 'ja-r1', 'it-r1']);
    expect(validateExamples2Files()).toEqual([]);
    for (const s of subjects) {
      const f = examples2Files[`${s}-r1`]!;
      expect(f.subject).toBe(s);
      expect(f.status).toBe('draft');
      const first = [...regions[s]].sort((a, b) => a.order - b.order)[0]!;
      const r1 = new Set(first.levels.flatMap((l) => [...(l.items ?? []), ...(l.newWords ?? [])]));
      expect(f.examples.map((e) => e.itemId).sort()).toEqual([...r1].sort());
    }
  });

  it('examples2Shown: draft ẩn (trừ xem trước), reviewed / thiếu status thì hiện', () => {
    expect(examples2Shown({ status: 'draft', subject: 'en', examples: [] })).toBe(false);
    expect(examples2Shown({ status: 'reviewed', subject: 'en', examples: [] })).toBe(true);
    expect(examples2Shown({ subject: 'en', examples: [] })).toBe(true);
    showDraftRegions(true);
    expect(examples2Shown({ status: 'draft', subject: 'en', examples: [] })).toBe(true);
  });
});

describe('secondExample', () => {
  it('file draft: người chơi không thấy; bản xem trước thấy', () => {
    expect(secondExample('en', 'en-apple')).toBeUndefined();
    showDraftRegions(true);
    expect(secondExample('en', 'en-apple')).toEqual({ text: 'The apple is red.', textVi: 'Quả táo màu đỏ.' });
    expect(secondExample('ja', 'ja-mizu')).toEqual({
      text: '水は つめたいです。',
      reading: 'みずは つめたいです。',
      textVi: 'Nước lạnh.',
    });
  });

  it('file đã duyệt: có câu thì trả câu, thẻ không có câu thì không', () => {
    const files = file([apple], 'reviewed');
    expect(secondExample('en', 'en-apple', files)).toEqual({ text: apple.text, textVi: apple.textVi });
    expect(secondExample('en', 'en-cat', files)).toBeUndefined();
  });

  it('thẻ chỉ thuộc vùng draft chưa duyệt: chưa hiện dù file đã duyệt; bản xem trước thì hiện', () => {
    const shown = new Set(playableDeck('en').items.map((i) => i.id));
    const hidden = decks.en.items.find((i) => !shown.has(i.id))!;
    expect(hidden).toBeDefined();
    const files = file([{ itemId: hidden.id, text: `A ${hidden.term}.`, textVi: 'Câu.' }], 'reviewed');
    expect(secondExample('en', hidden.id, files)).toBeUndefined();
    showDraftRegions(true);
    expect(secondExample('en', hidden.id, files)).toEqual({ text: `A ${hidden.term}.`, textVi: 'Câu.' });
  });
});

describe('withSecondExample', () => {
  const files = file([apple], 'reviewed');
  const card = item('en', 'en-apple');

  it('từ đã thuộc (ivl ≥ MASTERED_IVL) thì gắn examples2, không đổi thẻ gốc', () => {
    const out = withSecondExample('en', card, MASTERED_IVL, files);
    expect(out.examples2).toEqual({ text: apple.text, textVi: apple.textVi });
    expect(out).not.toBe(card);
    expect(card.examples2).toBeUndefined();
  });

  it('chưa thuộc, chưa có thẻ ôn, hoặc không có câu thì trả đúng thẻ cũ', () => {
    expect(withSecondExample('en', card, MASTERED_IVL - 1, files)).toBe(card);
    expect(withSecondExample('en', card, undefined, files)).toBe(card);
    expect(withSecondExample('en', item('en', 'en-cat'), 60, files)).toBe(item('en', 'en-cat'));
    expect(withSecondExample('en', card, 60)).toBe(card);
  });

  it('thẻ kiến thức đọc câu thứ hai sau câu thứ nhất, trước giải thích; tiếng Nhật đọc theo かな', () => {
    const en = cardSegments(decks.en, withSecondExample('en', card, 30, files));
    const at = en.findIndex((s) => s.text === apple.text);
    expect(en[at - 1]).toEqual({ lang: 'vi', text: card.exampleVi, translation: true });
    expect(en[at]).toEqual({ lang: 'en', text: apple.text });
    expect(en[at + 1]).toEqual({ lang: 'vi', text: apple.textVi, translation: true });
    showDraftRegions(true);
    const ja = cardSegments(decks.ja, withSecondExample('ja', item('ja', 'ja-mizu'), 30));
    expect(ja).toContainEqual({ lang: 'ja', text: 'みずは つめたいです。' });
    expect(ja.map((s) => s.text)).not.toContain('水は つめたいです。');
  });
});

describe('examples2Speech (pnpm speech-list)', () => {
  it('gom câu và dòng dịch của mọi file, kể cả file còn draft', () => {
    const segs = examples2Speech();
    const count = Object.values(examples2Files).reduce((n, f) => n + f.examples.length, 0);
    expect(segs).toHaveLength(count * 2);
    expect(segs).toContainEqual({ lang: 'en', text: 'The apple is red.' });
    expect(segs).toContainEqual({ lang: 'ja', text: 'みずは つめたいです。' });
    expect(segs).toContainEqual({ lang: 'en', text: 'Every computer has a CPU.' });
    expect(segs).toContainEqual({ lang: 'vi', text: 'Nước lạnh.', translation: true });
    const keys = collectSpeech([], { examples2: segs }).map(speechKey);
    expect(keys).toContain('en|The apple is red.');
    expect(keys).toContain('vi|Nước lạnh.');
  });
});

describe('validateExamples2Files (nhiều lô)', () => {
  it('một thẻ chỉ ở một file; trùng trong cùng file chỉ báo một lần', () => {
    const files = {
      'en-r1': { subject: 'en', examples: [apple] },
      'en-r2-r5': { subject: 'en', examples: [apple, { ...apple, itemId: 'en-cat', text: 'A cat.' }] },
    } as Record<string, Examples2File>;
    expect(validateExamples2Files(files)).toEqual([
      'examples2/en-r2-r5/en-apple: thẻ đã có câu ở lô en-r1, mỗi thẻ chỉ ở một file',
    ]);
    const dup = { 'en-r1': { subject: 'en', examples: [apple, apple] } } as Record<string, Examples2File>;
    expect(validateExamples2Files(dup)).toEqual(['examples2/en-r1/en-apple: trùng thẻ']);
  });

  it('tên lô phải bắt đầu bằng môn của file', () => {
    expect(validateExamples2File('ja-r1', { subject: 'en', examples: [] }, decks.en)).toEqual([
      'examples2/ja-r1: tên lô phải bắt đầu bằng "en-"',
    ]);
  });

  it('file đã duyệt của lô này hiện, câu ở lô khác còn draft thì vẫn ẩn', () => {
    const files = {
      'en-r1': { status: 'reviewed', subject: 'en', examples: [apple] },
      'en-r2': { status: 'draft', subject: 'en', examples: [{ ...apple, itemId: 'en-cat', text: 'A cat.' }] },
    } as Record<string, Examples2File>;
    expect(secondExample('en', 'en-apple', files)).toEqual({ text: apple.text, textVi: apple.textVi });
    expect(secondExample('en', 'en-cat', files)).toBeUndefined();
  });
});

describe('validateExamples2File', () => {
  const v = (examples: Example2Entry[], subject: Subject = 'en', status?: string) =>
    validateExamples2File(
      `${subject}-r1`,
      { status: status as Examples2File['status'], subject, examples },
      decks[subject],
    );

  it('file đúng thì không lỗi; thiếu status vẫn hợp lệ', () => {
    expect(v([apple])).toEqual([]);
    expect(validateExamples2File('en-r1', { subject: 'en', examples: [apple] }, decks.en)).toEqual([]);
  });

  it('status lạ, sai môn, trùng thẻ, thẻ không có', () => {
    expect(v([], 'en', 'done')).toEqual(['examples2/en-r1: status phải là draft hoặc reviewed']);
    expect(validateExamples2File('ja-r1', { subject: 'ja', examples: [] }, decks.en)).toEqual([
      'examples2/ja-r1: môn của file khác môn của bộ (en)',
    ]);
    expect(v([apple, apple])).toEqual(['examples2/en-r1/en-apple: trùng thẻ']);
    expect(v([{ ...apple, itemId: 'en-nope' }])).toEqual(['examples2/en-r1/en-nope: thẻ không có trong bộ']);
  });

  it('thiếu câu, thiếu dịch, câu dài, trùng câu thứ nhất, không dùng từ', () => {
    expect(v([{ ...apple, text: ' ' }])).toEqual(['examples2/en-r1/en-apple: thiếu câu']);
    expect(v([{ ...apple, textVi: '' }])).toEqual(['examples2/en-r1/en-apple: thiếu textVi']);
    expect(v([{ ...apple, text: `An apple ${'a'.repeat(EXAMPLE2_TEXT_MAX)}` }])).toEqual([
      `examples2/en-r1/en-apple: câu dài quá ${EXAMPLE2_TEXT_MAX} ký tự`,
    ]);
    expect(v([{ ...apple, text: item('en', 'en-apple').example! }])).toEqual([
      'examples2/en-r1/en-apple: câu trùng câu ví dụ thứ nhất',
    ]);
    expect(v([{ ...apple, text: 'I like pineapples.' }])).toEqual([
      'examples2/en-r1/en-apple: câu phải dùng từ "apple"',
    ]);
    // Thẻ không có câu thứ nhất (IT vùng đầu) vẫn kiểm được; tìm nguyên từ không phân biệt hoa thường
    expect(v([{ itemId: 'it-cpu', text: 'cpu, please.', textVi: 'CPU.' }], 'it')).toEqual([]);
  });

  it('reading: tiếng Nhật bắt buộc, chỉ かな/カナ; môn khác không có', () => {
    expect(v([{ ...apple, reading: 'x' }])).toEqual(['examples2/en-r1/en-apple: reading chỉ dùng cho tiếng Nhật']);
    const mizu = { itemId: 'ja-mizu', text: '水を ください。', textVi: 'Cho tôi nước.' };
    expect(v([mizu], 'ja')).toEqual(['examples2/ja-r1/ja-mizu: câu tiếng Nhật phải có reading bằng かな']);
    expect(v([{ ...mizu, reading: '水を ください。' }], 'ja')).toEqual([
      'examples2/ja-r1/ja-mizu: reading chỉ gồm かな/カナ',
    ]);
    expect(v([{ ...mizu, reading: 'みずを ください！' }], 'ja')).toEqual([]);
    // Câu kana dùng cách đọc của từ (chữ kanji không có trong câu)
    expect(v([{ ...mizu, text: 'みずを ください。', reading: 'みずを ください。' }], 'ja')).toEqual([]);
    expect(v([{ ...mizu, text: 'おちゃを ください。', reading: 'おちゃを ください。' }], 'ja')).toEqual([
      'examples2/ja-r1/ja-mizu: câu phải dùng từ "水"',
    ]);
  });
});
