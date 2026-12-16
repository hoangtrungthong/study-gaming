import { describe, expect, it } from 'vitest';
import { decks, subjects } from './decks';
import { cardSegments, collectSpeech, speechKey } from './speech';
import { validateDeck } from './validate';
import { bugFile, validateBugFile } from './bugs';
import { phrases } from './phrases';
import { kanjiPartsFile, validateKanjiLevels, validateKanjiParts } from './kanjiParts';
import { dialogueFiles, validateDialogueFile, validateDialogueLevels } from './dialogue';
import { examples2Files, validateExamples2File } from './examples2';
import { regions } from './regions';
import { storyFile, validateStoryFile, validateStoryLevels } from './stories';
import { bakeryFile, validateBakeryFile, validateBakeryLevels } from './bakery';
import type { Deck } from './types';

describe('nội dung bài học', () => {
  it.each(subjects)('bộ %s hợp lệ', (subject) => {
    expect(validateDeck(decks[subject])).toEqual([]);
  });

  it('id không trùng giữa các môn', () => {
    const ids = subjects.flatMap((s) => decks[s].items.map((i) => i.id));
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('validateDeck', () => {
  const base: Deck = {
    subject: 'ja',
    titleVi: 't',
    titleTarget: 't',
    termLang: 'ja',
    items: Array.from({ length: 6 }, (_, i) => ({ id: `ja-${i}`, term: 'ねこ', emoji: '🐱', meaningVi: 'mèo' })),
  };

  it('báo lỗi kanji thiếu reading và hanViet', () => {
    const deck = { ...base, items: [...base.items, { id: 'ja-k', term: '水', emoji: '💧', meaningVi: 'nước' }] };
    const errors = validateDeck(deck);
    expect(errors).toContain('ja/ja-k: từ có kanji phải có reading bằng かな');
    expect(errors).toContain('ja/ja-k: từ có kanji phải có hanViet');
  });

  it('báo lỗi trùng id, sai tiền tố, thiếu ví dụ dịch', () => {
    const deck = {
      ...base,
      items: [
        ...base.items,
        { id: 'ja-0', term: 'いぬ', emoji: '🐶', meaningVi: 'chó', example: 'いぬ' },
        { id: 'en-x', term: 'いぬ', emoji: '🐶', meaningVi: 'chó' },
      ],
    };
    const errors = validateDeck(deck);
    expect(errors).toContain('ja/ja-0: trùng id');
    expect(errors).toContain('ja/ja-0: example và exampleVi phải đi cùng nhau');
    expect(errors).toContain('ja/en-x: id phải bắt đầu bằng "ja-"');
  });

  it('báo lỗi bộ quá ít từ', () => {
    expect(validateDeck({ ...base, items: base.items.slice(0, 2) })).toContain(
      'ja: cần ít nhất 6 từ cho một màn Ghép Đôi',
    );
  });

  it('báo lỗi reading ở môn không phải tiếng Nhật', () => {
    const deck: Deck = {
      ...base,
      subject: 'en',
      termLang: 'en',
      items: base.items.map((i, n) => ({ ...i, id: `en-${n}`, reading: 'x' })),
    };
    expect(validateDeck(deck)[0]).toBe('en/en-0: reading/hanViet chỉ dùng cho tiếng Nhật');
  });
});

describe('giọng đọc', () => {
  it('thẻ kanji đọc theo かな rồi mới đến nghĩa và Hán Việt', () => {
    const mizu = decks.ja.items.find((i) => i.id === 'ja-mizu')!;
    const segs = cardSegments(decks.ja, mizu);
    expect(segs.slice(0, 3)).toEqual([
      { lang: 'ja', text: 'みず' },
      { lang: 'vi', text: 'nước', translation: true },
      { lang: 'vi', text: 'Âm Hán Việt là thủy', translation: true },
    ]);
  });

  it('thuật ngữ IT đọc bằng giọng tiếng Anh', () => {
    const cpu = decks.it.items[0]!;
    expect(cardSegments(decks.it, cpu)[0]).toEqual({ lang: 'en', text: 'CPU' });
  });

  it('danh sách cần tạo âm thanh không trùng và có đủ câu cố định', () => {
    const all = collectSpeech(subjects.map((s) => decks[s]));
    const keys = all.map(speechKey);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain(`vi|${phrases.correct}`);
    expect(keys).not.toContain(`vi|${phrases.hanVietPrefix}`);
    // Mọi đoạn của mọi thẻ đều có trong danh sách.
    for (const s of subjects) {
      for (const item of decks[s].items) {
        for (const seg of cardSegments(decks[s], item)) expect(keys).toContain(speechKey(seg));
      }
    }
  });
});

// Git hook chạy file này khi đổi `packages/content/data`: kiểm cả file đoạn code Săn Bọ
describe('file đoạn code Săn Bọ', () => {
  it('hợp lệ', () => {
    expect(validateBugFile(bugFile)).toEqual([]);
  });
});
// Git hook chạy file này khi đổi `packages/content/data`: kiểm cả bảng ghép kanji và màn Ghép Bộ Kanji của vùng (phase-2 J3)
describe('bảng ghép kanji', () => {
  it('hợp lệ, vùng đã duyệt không dùng bảng còn draft', () => {
    expect(validateKanjiParts(kanjiPartsFile, decks.ja)).toEqual([]);
    for (const s of subjects) expect(validateKanjiLevels(s, regions[s])).toEqual([]);
  });
});
// Git hook chạy file này khi đổi `packages/content/data`: kiểm cả file lời thoại Ai Nói Gì và màn dùng chúng (phase-2 G6)
describe('file lời thoại Ai Nói Gì', () => {
  it('hợp lệ; vùng đã duyệt không dùng lời thoại của file còn draft', () => {
    for (const subject of subjects) {
      const file = dialogueFiles[subject];
      if (file) expect(validateDialogueFile(file, regions[subject])).toEqual([]);
      expect(validateDialogueLevels(subject, regions[subject])).toEqual([]);
    }
  });
});
// Git hook chạy file này khi đổi `packages/content/data`: kiểm cả file truyện (phase-2 E3)
describe('file truyện', () => {
  it('hợp lệ, chỉ dùng từ đã học tới vùng của truyện', () => {
    expect(validateStoryFile(storyFile, decks.en, regions.en)).toEqual([]);
    expect(validateStoryLevels('en', regions.en)).toEqual([]);
  });
});
// Git hook chạy file này khi đổi `packages/content/data`: kiểm cả thực đơn Tiệm Bánh và màn Tiệm Bánh của vùng (phase-2 J2)
describe('thực đơn Tiệm Bánh', () => {
  it('hợp lệ, vùng không dùng thực đơn còn draft', () => {
    expect(validateBakeryFile(bakeryFile, decks.ja)).toEqual([]);
    for (const s of subjects) expect(validateBakeryLevels(s, regions[s])).toEqual([]);
  });
});
// Git hook chạy file này khi đổi `packages/content/data`: kiểm cả file câu ví dụ thứ hai (engagement Yêu cầu 2.4)
describe('file câu ví dụ thứ hai', () => {
  it('hợp lệ', () => {
    for (const subject of subjects) {
      const file = examples2Files[subject];
      if (file) expect(validateExamples2File(file, decks[subject])).toEqual([]);
    }
  });
});
