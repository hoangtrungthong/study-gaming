import { describe, expect, it } from 'vitest';
import { decks, subjects } from './decks';
import { regions, sentenceDecks } from './regions';
import { sentenceItemResolver } from './sentenceWords';
import { gameOrderErrors, LEGACY_SENTENCE_LEVELS, REGION_SHAPE, validateRegionShape } from './validate';
import type { GameKind, Level, Region } from './types';

const GAMES: GameKind[] = ['match', 'listen', 'memory', 'star', 'rain', 'sentence'];

const level = (n: number, over: Partial<Level> = {}, order = 1): Level => ({
  id: `en-r${order}-l${n}`,
  game: GAMES[n - 1]!,
  items: ['en-apple', 'en-cat'],
  ...over,
});
const region = (order: number, levels?: Level[]): Region => ({
  id: `en-r${order}`,
  subject: 'en',
  order,
  titleVi: 'Vùng',
  titleTarget: 'Region',
  levels: levels ?? [1, 2, 3, 4, 5, 6].map((n) => level(n, {}, order)),
});
/** Vùng có trò theo thứ tự cho trước. */
const withGames = (order: number, games: GameKind[]): Region =>
  region(
    order,
    games.map((game, i) => level(i + 1, { game }, order)),
  );

describe('validateRegionShape', () => {
  it.each(subjects)(
    'đảo %s (dữ liệu thật) đúng khuôn theo tầng, khác trò, câu tiếng Anh chỉ dùng từ đã dạy',
    (subject) => {
      const sentenceItems = sentenceItemResolver(decks[subject], sentenceDecks[subject]);
      expect(validateRegionShape(subject, regions[subject], { sentenceItems })).toEqual([]);
    },
  );

  it('khuôn theo Req 1.2: 6 màn, tối đa 5 từ mới; số vùng không giới hạn (CS-Q10)', () => {
    expect(REGION_SHAPE).toEqual({ levels: 6, newWords: 5 });
    expect(validateRegionShape('en', [region(1)])).toEqual([]);
    const three = [region(1), withGames(2, ['listen', 'match', 'memory', 'star', 'rain', 'sentence']), region(3)];
    expect(validateRegionShape('en', three)).toEqual([]);
  });

  it('màn trùm không bắt buộc: 6 màn, hoặc 7 màn khi màn 7 là trùm `<vùng>-l7` (P2-Q18)', () => {
    const boss = (id = 'en-r1-l7'): Level => ({ id, game: 'boss', kind: 'boss' });
    const six = region(1).levels;
    expect(validateRegionShape('en', [region(1, [...six, boss()])])).toEqual([]);
    expect(
      validateRegionShape('en', [
        region(1, [...six, boss()]),
        withGames(2, ['listen', 'match', 'memory', 'star', 'rain', 'sentence']),
      ]),
    ).toEqual([]);
    // 7 màn thường thì vẫn sai số màn
    expect(validateRegionShape('en', [region(1, [...six, level(7, { game: 'truefalse' })])])).toEqual([
      'en/en-r1: cần đúng 6 màn',
    ]);
    // Trùm không phải màn 7 / sai mã
    expect(validateRegionShape('en', [region(1, [...six.slice(0, 5), boss('en-r1-l6')])])).toEqual([
      'en/en-r1: cần đúng 6 màn',
      'en/en-r1-l6: màn trùm phải là màn 7, mã "en-r1-l7"',
    ]);
    expect(validateRegionShape('en', [region(1, [...six, boss('en-r1-l8')])])).toEqual([
      'en/en-r1-l8: màn trùm phải là màn 7, mã "en-r1-l7"',
    ]);
    expect(validateRegionShape('en', [region(1, [six[0]!, boss(), ...six.slice(1)])])).toEqual([
      'en/en-r1-l7: màn trùm phải là màn 7, mã "en-r1-l7"',
    ]);
    // Tối đa một màn trùm
    expect(validateRegionShape('en', [region(1, [...six, boss(), boss('en-r1-l8')])])).toEqual([
      'en/en-r1: tối đa một màn trùm',
      'en/en-r1-l8: màn trùm phải là màn 7, mã "en-r1-l7"',
    ]);
  });

  it('báo lỗi số màn', () => {
    expect(validateRegionShape('en', [region(1, [level(1)]), withGames(2, GAMES.slice(1))])).toEqual([
      'en/en-r1: cần đúng 6 màn',
      'en/en-r2: cần đúng 6 màn',
    ]);
  });

  it('báo lỗi quá 5 từ mới và từ mới không có trong items; màn không có items thì không kiểm items', () => {
    const six = ['en-a', 'en-b', 'en-c', 'en-d', 'en-e', 'en-f'];
    const levels = [
      level(1, { items: six, newWords: six }),
      level(2, { newWords: ['en-apple', 'en-dog'] }),
      level(3, { game: 'sentence', items: undefined, sentences: ['en-s-x'], newWords: ['en-cat'] }),
      level(4),
      level(5),
      level(6, { game: 'memory' }),
    ];
    expect(validateRegionShape('en', [region(1, levels)])).toEqual([
      'en/en-r1-l1: tối đa 5 từ mới',
      'en/en-r1-l2: từ mới "en-dog" phải có trong items',
    ]);
  });

  it('mỗi từ chỉ là từ mới một lần trong đảo, kể cả qua vùng / tầng', () => {
    const r1 = region(1, [level(1, { newWords: ['en-apple'] }), ...[2, 3, 4, 5, 6].map((n) => level(n))]);
    const r2 = withGames(2, ['listen', 'match', 'memory', 'star', 'rain', 'sentence']);
    r2.levels[1] = { ...r2.levels[1]!, newWords: ['en-apple'] };
    expect(validateRegionShape('en', [r1, { ...r2, tier: 'A2' }])).toEqual([
      'en/en-r2-l2: "en-apple" đã là từ mới ở màn trước, mỗi từ chỉ mới một lần trong đảo',
    ]);
  });

  it('Viết Lại Từ chỉ hỏi từ đã là từ mới ở màn trước (kể cả vùng trước) hoặc chính màn đó', () => {
    const r1 = region(1, [level(1, { newWords: ['en-apple'] }), ...[2, 3, 4, 5, 6].map((n) => level(n))]);
    const r2 = (items?: string[], newWords?: string[]) => {
      const r = withGames(2, ['listen', 'match', 'memory', 'star', 'write', 'rain']);
      r.levels[4] = { id: 'en-r2-l5', game: 'write', items, newWords };
      return r;
    };
    expect(validateRegionShape('en', [r1, r2(['en-apple'])])).toEqual([]);
    expect(validateRegionShape('en', [r1, r2(['en-apple', 'en-cat'], ['en-cat'])])).toEqual([]);
    expect(validateRegionShape('en', [r1, r2(['en-apple', 'en-loop'])])).toEqual([
      'en/en-r2-l5: Viết Lại Từ hỏi "en-loop" khi chưa dạy ở màn nào trước đó',
    ]);
    expect(validateRegionShape('en', [r1, r2()])).toEqual([]);
  });

  it('Xếp Câu chỉ dùng từ đã dạy ở màn đó hoặc trước, khi có bộ tra từ trong câu', () => {
    const words: Record<string, string[]> = { 'en-s-ok': ['en-apple'], 'en-s-bad': ['en-apple', 'en-dog'] };
    const sentenceItems = (id: string) => words[id] ?? [];
    const levels = [
      level(1, { newWords: ['en-apple'] }),
      ...[2, 3, 4, 5].map((n) => level(n)),
      level(6, { items: undefined, sentences: ['en-s-ok', 'en-s-bad'] }),
    ];
    expect(validateRegionShape('en', [region(1, levels)], { sentenceItems })).toEqual([
      'en/en-r1-l6: câu "en-s-bad" dùng từ chưa dạy: en-dog',
    ]);
    // Không có bộ tra (tiếng Nhật): không kiểm câu.
    expect(validateRegionShape('en', [region(1, levels)])).toEqual([]);
  });

  it('màn Xếp Câu của MVP có trước luật câu: không kiểm (content-check vẫn liệt kê)', () => {
    expect([...LEGACY_SENTENCE_LEVELS]).toEqual(['en-r1-l5', 'en-r2-l6', 'ja-r1-l4', 'ja-r2-l5']);
    const levels = [
      ...[1, 2, 3, 4].map((n) => level(n)),
      level(5, { game: 'sentence', items: undefined, sentences: ['en-s-bad'] }),
      level(6, { game: 'write', items: [] }),
    ];
    expect(validateRegionShape('en', [region(1, levels)], { sentenceItems: () => ['en-dog'] })).toEqual([]);
  });
});

describe('gameOrderErrors (QĐ-2: mỗi màn một trò khác)', () => {
  it('6 màn 6 trò khác nhau thì hợp lệ', () => {
    expect(gameOrderErrors('en', [region(1)])).toEqual([]);
  });

  it('trùng trò trong vùng (CS-Q5)', () => {
    const r = withGames(1, ['match', 'rain', 'match', 'match', 'memory', 'rain']);
    expect(gameOrderErrors('en', [r])).toEqual(['en/en-r1: trò lặp trong vùng: match, rain']);
  });

  it('màn đầu vùng sau trùng trò màn cuối vùng trước, kể cả khi khác tầng (CS-Q5)', () => {
    const r2 = { ...withGames(2, ['sentence', 'match', 'listen', 'memory', 'star', 'rain']), tier: 'A2' };
    expect(gameOrderErrors('en', [region(1), r2])).toEqual([
      'en/en-r2-l1: màn đầu vùng trùng trò sentence với màn cuối vùng trước (en-r1-l6)',
    ]);
    // Vùng rỗng không làm mất màn cuối của vùng trước nó.
    const r3 = withGames(3, ['sentence', 'match', 'listen', 'memory', 'star', 'rain']);
    expect(gameOrderErrors('en', [region(1), region(2, []), r3])).toEqual([
      'en/en-r3-l1: màn đầu vùng trùng trò sentence với màn cuối vùng trước (en-r1-l6)',
    ]);
  });

  it('tối đa một màn Viết Lại Từ, chỉ ở màn 5 hoặc 6 (CS-Q6)', () => {
    const two = withGames(1, ['match', 'listen', 'memory', 'star', 'write', 'write']);
    expect(gameOrderErrors('en', [two])).toEqual(['en/en-r1: trò lặp trong vùng: write']);
    const early = withGames(1, ['match', 'write', 'memory', 'star', 'rain', 'sentence']);
    expect(gameOrderErrors('en', [early])).toEqual(['en/en-r1-l2: màn Viết Lại Từ chỉ ở màn 5 hoặc 6']);
    const late = withGames(1, ['match', 'listen', 'memory', 'star', 'rain', 'write']);
    expect(gameOrderErrors('en', [late])).toEqual([]);
  });

  it('màn trùm không vào luật khác trò: không tính trùng trò, màn cuối vùng trước là màn 6 (phase-2 design §5.1)', () => {
    const boss = (order: number): Level => ({ id: `en-r${order}-l7`, game: 'boss', kind: 'boss' });
    const r1 = region(1, [...region(1).levels, boss(1)]);
    const r2 = withGames(2, ['listen', 'match', 'memory', 'star', 'rain', 'sentence']);
    r2.levels.push(boss(2));
    expect(gameOrderErrors('en', [r1, r2])).toEqual([]);
    // Màn đầu vùng sau so với màn 6 của vùng trước, không so với màn trùm
    const r3 = withGames(3, ['sentence', 'match', 'listen', 'memory', 'star', 'rain']);
    expect(gameOrderErrors('en', [r1, r3])).toEqual([
      'en/en-r3-l1: màn đầu vùng trùng trò sentence với màn cuối vùng trước (en-r1-l6)',
    ]);
    // Vùng chỉ có màn trùm không làm mất màn cuối của vùng trước nó
    expect(gameOrderErrors('en', [region(1), region(2, [boss(2)]), r3])).toEqual([
      'en/en-r3-l1: màn đầu vùng trùng trò sentence với màn cuối vùng trước (en-r1-l6)',
    ]);
  });

  it('validateRegionShape gộp lỗi khác trò', () => {
    const r = withGames(1, ['match', 'match', 'memory', 'star', 'rain', 'sentence']);
    expect(validateRegionShape('en', [r])).toEqual(['en/en-r1: trò lặp trong vùng: match']);
  });
});
