import { afterEach, describe, expect, it } from 'vitest';
import { decks } from './decks';
import { regions, showDraftRegions } from './regions';
import type { Region } from './types';
import {
  FINGER_NAMES_VI,
  FINGER_OF,
  FINGERS,
  QWERTY_ROWS,
  QWERTY_STAGE_LESSON,
  TYPING_LESSONS,
  WORD_LENGTH,
  keysUpTo,
  learnedTypingKeys,
  lessonWords,
  nextTypingLesson,
  qwertyDone,
  typingLesson,
  typingLessonAfter,
  typingStates,
  typingWords,
} from './typing';

afterEach(() => showDraftRegions(false));

/** Bộ sinh số có hạt giống (như `seededRng` của game) để thứ tự xáo cố định. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz';

/** Mã bài đã phát hành, theo thứ tự: chỉ được nối thêm ở cuối (tiến độ khoá theo mã, như `released.test.ts`). */
const RELEASED_LESSON_IDS = Array.from({ length: 18 }, (_, i) => `typing-l${i + 1}`);

const region = (id: string, items: string[], status?: Region['status']): Region => ({
  id,
  subject: 'en',
  order: 1,
  titleVi: id,
  titleTarget: id,
  ...(status ? { status } : {}),
  levels: [{ id: `${id}-l1`, game: 'match', items: items.slice(0, 1), newWords: items.slice(1) }],
});

describe('bài Luyện gõ (A-1, design §2.2)', () => {
  it('18 bài đúng bảng: phím mới từng bài và vị trí ba bài từ', () => {
    expect(TYPING_LESSONS.map((l) => (l.kind === 'words' ? '·' : l.newKeys.join('')))).toEqual([
      'fj',
      'dk',
      'sl',
      'ag',
      'h',
      '·',
      'ei',
      'ru',
      'ty',
      'wo',
      'qp',
      '·',
      'vm',
      'bn',
      'cx',
      'z',
      '·',
      '·',
    ]);
    expect(TYPING_LESSONS.every((l) => l.newKeys.length <= 2)).toBe(true);
    expect(TYPING_LESSONS.filter((l) => l.kind === 'words').every((l) => l.newKeys.length === 0)).toBe(true);
  });

  it('mã bài đã phát hành không đổi, bài mới chỉ nối cuối', () => {
    const ids = TYPING_LESSONS.map((l) => l.id);
    expect(ids.slice(0, RELEASED_LESSON_IDS.length)).toEqual(RELEASED_LESSON_IDS);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('mỗi chữ a–z được dạy đúng một lần, chặng QWERTY xong ở bài 17', () => {
    const all = TYPING_LESSONS.flatMap((l) => l.newKeys);
    expect([...all].sort().join('')).toBe(ALPHABET);
    expect(keysUpTo(QWERTY_STAGE_LESSON).sort().join('')).toBe(ALPHABET);
    expect(keysUpTo('typing-l16').sort().join('')).toBe(ALPHABET);
  });

  it('phím tích luỹ theo thứ tự học; bài từ không thêm phím; mã lạ thì rỗng', () => {
    expect(keysUpTo('typing-l1')).toEqual(['f', 'j']);
    expect(keysUpTo('typing-l3')).toEqual(['f', 'j', 'd', 'k', 's', 'l']);
    expect(keysUpTo('typing-l6')).toEqual(keysUpTo('typing-l5'));
    expect(keysUpTo('typing-l6').sort().join('')).toBe('adfghjkls');
    expect(keysUpTo('typing-l12')).toHaveLength(19);
    expect(keysUpTo('typing-l99')).toEqual([]);
    expect(keysUpTo('en-r1-l1')).toEqual([]);
  });

  it('typingLesson tìm theo mã; bài tổng hợp dùng từ dài hơn', () => {
    expect(typingLesson('typing-l6')).toMatchObject({ kind: 'words', newKeys: [] });
    expect(typingLesson('typing-l6')!.wordLength).toBeUndefined();
    expect(typingLesson('typing-l18')!.wordLength).toEqual({ min: 5, max: 8 });
    expect(typingLesson('typing-l0')).toBeUndefined();
  });
});

describe('ngón phụ trách phím (P2-Q5)', () => {
  it('mọi chữ có ngón; hàng cơ sở A S D F / J K L đặt đúng tám ngón', () => {
    expect(Object.keys(FINGER_OF).sort().join('')).toBe(ALPHABET);
    expect(['a', 's', 'd', 'f', 'j', 'k', 'l'].map((k) => FINGER_OF[k])).toEqual([
      'L5',
      'L4',
      'L3',
      'L2',
      'R2',
      'R3',
      'R4',
    ]);
    expect(FINGER_OF.p).toBe('R5');
  });

  it('ngón trỏ phụ trách hai cột giữa; cột giống nhau ở ba hàng', () => {
    expect(['r', 't', 'f', 'g', 'v', 'b'].every((k) => FINGER_OF[k] === 'L2')).toBe(true);
    expect(['y', 'u', 'h', 'j', 'n', 'm'].every((k) => FINGER_OF[k] === 'R2')).toBe(true);
    expect([FINGER_OF.q, FINGER_OF.a, FINGER_OF.z]).toEqual(['L5', 'L5', 'L5']);
    expect([FINGER_OF.i, FINGER_OF.k]).toEqual(['R3', 'R3']);
    expect([FINGER_OF.o, FINGER_OF.l]).toEqual(['R4', 'R4']);
  });

  it('ba hàng QWERTY đủ 26 chữ; mỗi ngón có tên tiếng Việt', () => {
    expect(QWERTY_ROWS.map((r) => r.join(''))).toEqual(['qwertyuiop', 'asdfghjkl', 'zxcvbnm']);
    expect(FINGERS.map((f) => FINGER_NAMES_VI[f])).toContain('ngón trỏ trái');
    expect(new Set(Object.values(FINGER_NAMES_VI)).size).toBe(FINGERS.length);
  });
});

describe('typingWords (P2-Q7)', () => {
  const homeRow = keysUpTo('typing-l6');

  it('chỉ lấy từ gồm phím đã học, chữ thường, dài 2–6, không trùng chữ', () => {
    const all = typingWords(ALPHABET.split(''), decks.en, new Set(), seeded(1));
    expect(all.length).toBeGreaterThan(6);
    for (const w of all) {
      expect(w.term).toMatch(/^[a-z]+$/);
      expect(w.term.length).toBeGreaterThanOrEqual(WORD_LENGTH.min);
      expect(w.term.length).toBeLessThanOrEqual(WORD_LENGTH.max);
    }
    expect(new Set(all.map((w) => w.term)).size).toBe(all.length);
    const top = typingWords(keysUpTo('typing-l12'), decks.en, new Set(), seeded(1));
    expect(top.length).toBeGreaterThan(0);
    expect(top.every((w) => [...w.term].every((c) => keysUpTo('typing-l12').includes(c)))).toBe(true);
    expect(top.length).toBeLessThan(all.length);
  });

  it('chỉ từ của vùng đã duyệt; vùng draft chỉ hiện khi xem trước', () => {
    const list = [region('en-r1', ['en-dad']), region('en-r2', ['en-sad', 'en-glass'], 'draft')];
    expect(typingWords(homeRow, decks.en, new Set(), seeded(2), { regions: list }).map((w) => w.term)).toEqual(['dad']);
    showDraftRegions(true);
    const preview = typingWords(homeRow, decks.en, new Set(), seeded(2), { regions: list }).map((w) => w.term);
    expect([...preview].sort()).toEqual(['dad', 'glass', 'sad']);
  });

  it('từ đã gặp đứng trước; thứ tự xáo theo rng', () => {
    const list = [region('en-r1', ['en-dad', 'en-sad', 'en-glass', 'en-flag', 'en-salad'])];
    const seen = new Set(['en-flag', 'en-salad']);
    const got = typingWords(homeRow, decks.en, seen, seeded(3), { regions: list }).map((w) => w.term);
    expect([...got.slice(0, 2)].sort()).toEqual(['flag', 'salad']);
    expect([...got.slice(2)].sort()).toEqual(['dad', 'glass', 'sad']);
    const again = typingWords(homeRow, decks.en, seen, seeded(3), { regions: list }).map((w) => w.term);
    expect(again).toEqual(got);
  });

  it('độ dài theo tuỳ chọn; mặc định dùng bộ từ và vùng tiếng Anh', () => {
    const list = [region('en-r1', ['en-dad', 'en-glass', 'en-salad', 'en-a'])];
    const long = typingWords(homeRow, decks.en, new Set(), seeded(4), { regions: list, length: { min: 5, max: 8 } });
    expect(long.map((w) => w.term).sort()).toEqual(['glass', 'salad']);
    // `a` dài 1 chữ: không bao giờ lấy với độ dài mặc định
    expect(typingWords(homeRow, decks.en, new Set(), seeded(4), { regions: list }).map((w) => w.term)).not.toContain(
      'a',
    );
    const shown = new Set(
      regions.en
        .filter((r) => r.status !== 'draft')
        .flatMap((r) => r.levels.flatMap((l) => [...(l.items ?? []), ...(l.newWords ?? [])])),
    );
    expect(typingWords(ALPHABET.split('')).every((w) => shown.has(w.id))).toBe(true);
  });

  it('bỏ từ có chữ hoa, dấu cách hoặc dấu gạch', () => {
    const deck = {
      ...decks.en,
      items: [
        { id: 'en-x1', term: 'Dad', emoji: '👨', meaningVi: 'bố' },
        { id: 'en-x2', term: 'sad lad', emoji: '😢', meaningVi: 'buồn' },
        { id: 'en-x3', term: 'ha-ha', emoji: '😂', meaningVi: 'cười' },
        { id: 'en-x4', term: 'lad', emoji: '👦', meaningVi: 'cậu bé' },
        { id: 'en-x5', term: 'lad', emoji: '👦', meaningVi: 'cậu bé (trùng chữ)' },
      ],
    };
    const list = [
      region(
        'en-r1',
        deck.items.map((i) => i.id),
      ),
    ];
    expect(typingWords(homeRow, deck, new Set(), seeded(5), { regions: list }).map((w) => w.term)).toEqual(['lad']);
    // Hai thẻ cùng chữ: giữ thẻ người chơi đã gặp
    expect(typingWords(homeRow, deck, new Set(['en-x5']), seeded(5), { regions: list }).map((w) => w.id)).toEqual([
      'en-x5',
    ]);
  });
});

describe('lessonWords', () => {
  const list = [region('en-r1', ['en-dad', 'en-glass', 'en-salad', 'en-flag'])];

  it('bài phím không có từ; bài từ lấy phím đã học và độ dài của bài', () => {
    expect(lessonWords(typingLesson('typing-l5')!, decks.en, new Set(), seeded(6), list)).toEqual([]);
    const short = lessonWords(typingLesson('typing-l6')!, decks.en, new Set(), seeded(6), list).map((w) => w.term);
    expect([...short].sort()).toEqual(['dad', 'flag', 'glass', 'salad']);
    const long = lessonWords(typingLesson('typing-l18')!, decks.en, new Set(), seeded(6), list).map((w) => w.term);
    expect([...long].sort()).toEqual(['glass', 'salad']);
  });

  it('mặc định dùng bộ từ và vùng tiếng Anh người chơi thấy', () => {
    const got = lessonWords(typingLesson('typing-l17')!);
    expect(got.length).toBeGreaterThan(0);
    expect(got.every((w) => w.term.length <= WORD_LENGTH.max)).toBe(true);
  });
});

describe('qwertyDone (P2-Q9)', () => {
  const at = '2026-12-11T00:00:00.000Z';

  it('chỉ khi bài 17 có sao', () => {
    expect(qwertyDone({ levels: {} })).toBe(false);
    expect(qwertyDone({ levels: { 'typing-l16': { bestStars: 3, firstDoneAt: at } } })).toBe(false);
    expect(qwertyDone({ levels: { 'typing-l17': { bestStars: 1, firstDoneAt: at } } })).toBe(true);
  });
});

describe('learnedTypingKeys (design §2.5)', () => {
  const at = '2026-12-12T00:00:00.000Z';
  const done = (...ids: string[]) => ({
    levels: Object.fromEntries(ids.map((id) => [id, { bestStars: 2 as const, firstDoneAt: at }])),
  });

  it('phím mới của các bài đã có sao, theo thứ tự học; bài từ không thêm phím; chưa xong bài nào thì rỗng', () => {
    expect(learnedTypingKeys({ levels: {} })).toEqual([]);
    expect(learnedTypingKeys(done('typing-l2', 'typing-l1'))).toEqual(['f', 'j', 'd', 'k']);
    expect(learnedTypingKeys(done('typing-l1', 'typing-l6', 'en-r1-1'))).toEqual(['f', 'j']);
    expect(learnedTypingKeys(done(...TYPING_LESSONS.map((l) => l.id))).sort()).toEqual(QWERTY_ROWS.flat().sort());
  });
});

describe('typingStates, nextTypingLesson, typingLessonAfter (Yêu cầu 1.2)', () => {
  const at = '2026-12-12T00:00:00.000Z';

  it('hồ sơ mới: bài 1 mở, mọi bài sau khoá; bài kế tiếp là bài 1', () => {
    const states = typingStates({ levels: {} });
    expect(states).toHaveLength(TYPING_LESSONS.length);
    expect(states[0]).toEqual({ lesson: TYPING_LESSONS[0], state: 'open', stars: 0 });
    expect(states.slice(1).every((s) => s.state === 'locked')).toBe(true);
    expect(nextTypingLesson({ levels: {} })).toBe('typing-l1');
  });

  it('bài có sao là xong; bài ngay sau mở; sao tốt nhất đi kèm', () => {
    const doc = {
      levels: {
        'typing-l1': { bestStars: 3 as const, firstDoneAt: at },
        'typing-l2': { bestStars: 2 as const, firstDoneAt: at },
        'en-r1-l1': { bestStars: 1 as const, firstDoneAt: at },
      },
    };
    const states = typingStates(doc);
    expect(states.slice(0, 4).map((s) => [s.state, s.stars])).toEqual([
      ['done', 3],
      ['done', 2],
      ['open', 0],
      ['locked', 0],
    ]);
    expect(nextTypingLesson(doc)).toBe('typing-l3');
  });

  it('xong hết thì không còn bài kế tiếp', () => {
    const levels = Object.fromEntries(TYPING_LESSONS.map((l) => [l.id, { bestStars: 1 as const, firstDoneAt: at }]));
    expect(typingStates({ levels }).every((s) => s.state === 'done')).toBe(true);
    expect(nextTypingLesson({ levels })).toBeNull();
  });

  it('bài sau theo thứ tự; bài cuối và mã lạ thì không có', () => {
    expect(typingLessonAfter('typing-l1')).toBe('typing-l2');
    expect(typingLessonAfter('typing-l17')).toBe('typing-l18');
    expect(typingLessonAfter('typing-l18')).toBeNull();
    expect(typingLessonAfter('en-r1-l1')).toBeNull();
  });
});
