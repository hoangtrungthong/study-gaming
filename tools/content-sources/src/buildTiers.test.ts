import { readFileSync } from 'node:fs';
import {
  validateRegionShape,
  type Deck,
  type LearnItem,
  type Level,
  type MazeLevel,
  type Region,
} from '@study/content';
import { describe, expect, it } from 'vitest';
import {
  buildTier,
  FUNCTION_TOPIC,
  groupWords,
  NEW_GAMES,
  newGamesFor,
  parseTopics,
  pickNewGame,
  planGames,
  SKIP_TOPIC,
  slug,
  tierWords,
  TOPIC_ORDER,
  type BuildInput,
  type TierWord,
  withNewGame,
} from './buildTiers';
import { formatJson } from './json';
import { parseCefrj } from './parse/cefrj';
import { parseGdpt } from './parse/gdpt';
import { parseWallerKanji, parseWallerVocab } from './parse/waller';
import { fixture } from './test/fixtures';
import type { CefrjEntry, GdptTerm, WallerWord } from './types';

const deck = (subject: Deck['subject'], items: LearnItem[] = []): Deck => ({
  subject,
  titleVi: 't',
  titleTarget: 't',
  termLang: subject === 'ja' ? 'ja' : 'en',
  items,
});
const item = (id: string, term: string, extra: Partial<LearnItem> = {}): LearnItem => ({
  id,
  term,
  emoji: '🍎',
  meaningVi: 'x',
  ...extra,
});
const cefr = (headword: string, pos: string, level = 'A1', topic = ''): CefrjEntry => ({
  headword,
  forms: headword.split('/'),
  pos,
  cefr: level as CefrjEntry['cefr'],
  topics: topic ? [topic] : [],
});
const word = (id: string, topic: string | undefined, rank: number): TierWord => ({
  id,
  term: id,
  key: id,
  rank,
  existing: false,
  ...(topic ? { topic } : {}),
});
const region = (subject: Region['subject'], order: number, games: Level['game'][], words: string[][] = []): Region => ({
  id: `${subject}-r${order}`,
  subject,
  order,
  titleVi: 'v',
  titleTarget: 'v',
  levels: games.map((game, i) => ({
    id: `${subject}-r${order}-l${i + 1}`,
    game,
    ...(words[i] ? { items: words[i], newWords: words[i] } : {}),
  })),
});
const maze = (id: string): MazeLevel => ({
  id,
  grid: ['SH'],
  dir: '>',
  blocks: ['forward'],
  maxBlocks: 3,
  optimal: 1,
  hintVi: 'x',
});
const KANA = ['あ', 'い', 'う', 'え', 'お', 'か', 'き', 'く', 'け', 'こ', 'さ'];

describe('slug, parseTopics', () => {
  it('slug: chữ thường, bỏ dấu, ký tự khác thành -', () => {
    expect(slug('a.m.')).toBe('a-m');
    expect(slug('Drag and Drop')).toBe('drag-and-drop');
    expect(slug('café')).toBe('cafe');
  });

  it('parseTopics: đọc key,topic, bỏ dòng thiếu', () => {
    const map = parseTopics('key,topic\nthe,function\nbanana,Food and drink\nlonely,\n');
    expect([...map]).toEqual([
      ['the', 'function'],
      ['banana', 'Food and drink'],
    ]);
  });
});

describe('tierWords', () => {
  it('en: một mục mỗi chữ của cấp tầng, giữ id + từ loại của từ đã có, nhóm từ CEFR-J, rồi AI, rồi từ chức năng', () => {
    const cefrj = [
      cefr('book', 'noun', 'A1', 'Education'),
      cefr('book', 'verb', 'A1'),
      cefr('apple', 'noun', 'A1', 'Food and drink'),
      cefr('the', 'determiner'),
      cefr('run', 'verb'),
      cefr('jump', 'verb'),
      cefr('a.m./am', 'adverb'),
      cefr('abandon', 'verb', 'B1'),
    ];
    const words = tierWords('en', 'A1', deck('en', [item('en-the-word', 'The', { pos: 'determiner' })]), {
      cefrj,
      ngslRank: new Map([['book', 5]]),
      topics: new Map([['run', 'Hobbies and pastimes']]),
    });
    expect(words.map((w) => [w.id, w.term, w.pos, w.topic, w.existing])).toEqual([
      ['en-book', 'book', 'noun', 'Education', false],
      ['en-apple', 'apple', 'noun', 'Food and drink', false],
      ['en-the-word', 'The', 'determiner', FUNCTION_TOPIC, true],
      ['en-run', 'run', 'verb', 'Hobbies and pastimes', false],
      ['en-jump', 'jump', 'verb', undefined, false],
      ['en-a-m', 'a.m.', 'adverb', undefined, false],
    ]);
    expect(words[0]!.rank).toBe(5);
    expect(words[1]!.rank).toBe(10_005);
    // Từ đã có khớp qua dạng khác của mục; id trùng thì thêm số.
    const other = tierWords('en', 'A1', deck('en', [item('en-am', 'am'), item('en-apple', 'pie')]), {
      cefrj: [cefr('a.m./am', 'adverb'), cefr('apple', 'noun')],
    });
    expect(other.map((w) => w.id)).toEqual(['en-am', 'en-apple-2']);
    // Từ loại CEFR-J ngoài PARTS_OF_SPEECH: lấy mục hợp lệ (to → preposition), không có thì bỏ pos.
    const grammar = tierWords('en', 'A1', deck('en'), {
      cefrj: [cefr('to', 'infinitive-to'), cefr('to', 'preposition'), cefr('must', 'modal auxiliary')],
    });
    expect(grammar.map((w) => [w.term, w.pos])).toEqual([
      ['to', 'preposition'],
      ['must', undefined],
    ]);
    expect(tierWords('en', 'A1', deck('en'), {})).toEqual([]);
  });

  it('ja: kanji chỉ khi mọi chữ thuộc kanji của cấp (CS-Q13), reading lấy từ Waller (CS-Q16), giữ từ đã có', () => {
    const waller: WallerWord[] = [
      { level: 'N5', kanji: '山', kana: 'やま', english: 'mountain' },
      { level: 'N5', kanji: '青い', kana: 'あおい', english: 'blue' },
      { level: 'N5', kanji: '会う、逢う', kana: 'あう', english: 'to meet' },
      { level: 'N5', kanji: '', kana: 'あさって', english: 'day after tomorrow' },
      { level: 'N5', kanji: '水', kana: 'みず', english: 'water' },
      { level: 'N5', kanji: '水', kana: 'みず', english: 'water (dup)' },
      { level: 'N5', kanji: '', kana: '', english: 'rỗng' },
    ];
    const words = tierWords('ja', 'N5', deck('ja', [item('ja-mizu', '水', { reading: 'みず' })]), {
      waller,
      wallerKanji: ['山', '水', '青'],
      topics: new Map([['やま', 'Places']]),
    });
    expect(words.map((w) => [w.id, w.term, w.reading, w.topic, w.existing])).toEqual([
      ['ja-yama', '山', 'やま', 'Places', false],
      ['ja-aoi', '青い', 'あおい', undefined, false],
      ['ja-au', 'あう', undefined, undefined, false],
      ['ja-asatte', 'あさって', undefined, undefined, false],
      ['ja-mizu', '水', 'みず', undefined, true],
    ]);
    expect(tierWords('ja', 'N5', deck('ja'), {})).toEqual([]);
  });

  it('bỏ từ gắn nhóm skip (trùng thẻ đã có, dạng khác, chờ duyệt), kể cả khi nguồn có nhóm', () => {
    const waller: WallerWord[] = [
      { level: 'N5', kanji: '', kana: 'たべる', english: 'to eat' },
      { level: 'N5', kanji: '', kana: 'ねこ', english: 'cat' },
    ];
    const ja = tierWords('ja', 'N5', deck('ja'), { waller, topics: new Map([['たべる', SKIP_TOPIC]]) });
    expect(ja.map((w) => w.key)).toEqual(['ねこ']);
    const en = tierWords('en', 'A1', deck('en'), {
      cefrj: [cefr('apple', 'noun', 'A1', 'Food and drink'), cefr('pie', 'noun')],
      topics: new Map([['apple', SKIP_TOPIC]]),
    });
    expect(en.map((w) => w.key)).toEqual(['pie']);
  });

  it('it: GDPT theo lớp của tầng (CS-Q14), bỏ trùng, nhóm là mạch nội dung; thêm từ MVP hợp trẻ em', () => {
    const gdpt: GdptTerm[] = [
      { grade: 3, strand: 'A. Máy tính và em', term: 'chuột', english: 'mouse', reference: 'x' },
      { grade: 3, strand: 'B. Mạng', term: 'trang web', english: 'web page', reference: 'x' },
      { grade: 4, strand: 'B. Mạng', term: 'văn bản', english: 'Web page', reference: 'x' },
      { grade: 6, strand: 'A. Máy tính và em', term: 'hệ điều hành', english: 'operating system', reference: 'x' },
      { grade: 5, strand: 'F. Giải quyết vấn đề', term: 'không có', english: '', reference: 'x' },
    ];
    const items = [
      item('it-mouse', 'mouse'),
      item('it-wifi', 'wifi'),
      item('it-code', 'code'),
      item('it-password', 'password'),
    ];
    const words = tierWords('it', 'kids', deck('it', items), { gdpt });
    expect(words.map((w) => [w.id, w.topic, w.existing])).toEqual([
      ['it-mouse', 'A. Máy tính và em', true],
      ['it-web-page', 'B. Mạng', false],
      ['it-wifi', 'B. Mạng', true],
      ['it-password', 'D', true],
      ['it-code', 'F. Giải quyết vấn đề', true],
    ]);
    expect(tierWords('it', 'school', deck('it', items), { gdpt }).map((w) => w.id)).toEqual(['it-operating-system']);
    expect(tierWords('it', 'pro', deck('it'), {})).toEqual([]);
  });

  it('đọc được nguồn thật dạng file mẫu', () => {
    const en = tierWords('en', 'A1', deck('en'), { cefrj: parseCefrj(fixture('cefrj.csv')) });
    expect(en.length).toBeGreaterThan(0);
    const ja = tierWords('ja', 'N5', deck('ja'), {
      waller: parseWallerVocab(fixture('waller-vocab.html'), 'N5'),
      wallerKanji: parseWallerKanji(fixture('waller-kanji.html'), 'N5').map((k) => k.kanji),
    });
    expect(ja.length).toBeGreaterThan(0);
    const it = tierWords('it', 'kids', deck('it'), { gdpt: parseGdpt(fixture('gdpt-informatics.csv')).terms });
    expect(it.length).toBeGreaterThan(0);
  });
});

describe('groupWords', () => {
  it('chia ≈ 20 từ mỗi vùng theo nhóm chủ đề, trong vùng xếp từ dễ trước; từ chưa có nhóm xếp cuối', () => {
    const words = [
      ...Array.from({ length: 25 }, (_, i) => word(`food-${i}`, 'Food and drink', 100 - i)),
      ...Array.from({ length: 10 }, (_, i) => word(`colour-${i}`, 'Colours', i)),
      word('odd', 'Nhóm lạ', 1),
      word('none', undefined, 0),
    ];
    const groups = groupWords(words);
    expect(groups.map((g) => g.length)).toEqual([19, 18]);
    expect(groups[0]!.slice(0, 2).map((w) => w.id)).toEqual(['colour-0', 'colour-1']);
    expect(groups[1]!.map((w) => w.id)).toContain('none');
    expect(groups[1]!.map((w) => w.id)).toContain('odd');
    expect(TOPIC_ORDER.indexOf('Colours')).toBeLessThan(TOPIC_ORDER.indexOf('Food and drink'));
    expect(groupWords([])).toEqual([]);
  });

  it('từ chức năng rải vài từ mỗi vùng (CS-Q11), không gom một vùng', () => {
    const words = [
      ...Array.from({ length: 50 }, (_, i) => word(`c-${i}`, 'Food and drink', i + 10)),
      ...Array.from({ length: 10 }, (_, i) => word(`f-${i}`, FUNCTION_TOPIC, i)),
    ];
    const groups = groupWords(words);
    expect(groups.map((g) => g.filter((w) => w.topic === FUNCTION_TOPIC).length)).toEqual([4, 4, 2]);
    expect(groups.map((g) => g.length)).toEqual([20, 20, 20]);
  });
});

describe('planGames (QĐ-2)', () => {
  const vocab = ['match', 'listen', 'memory', 'star', 'rain'];

  it.each([1, 2, 3, 4, 5, 6])('en vùng %i: 6 trò khác nhau, Viết Lại Từ ở màn 5 hoặc 6, xoay điểm bắt đầu', (order) => {
    const games = planGames({ subject: 'en', order, kanaLeft: false });
    expect(new Set(games).size).toBe(6);
    expect(games.indexOf('write')).toBeGreaterThanOrEqual(4);
    expect(games).toContain('sentence');
    expect(games[0]).toBe(vocab[order % 5]);
  });

  it('màn đầu khác màn cuối vùng trước', () => {
    const games = planGames({ subject: 'en', order: 1, previous: 'listen', kanaLeft: false });
    expect(games[0]).toBe('memory');
  });

  it('ja: Vẽ Kana ở màn 2 khi còn chữ, hết chữ thì như tiếng Anh; it: mê cung ở màn 3', () => {
    expect(planGames({ subject: 'ja', order: 2, kanaLeft: true })).toEqual([
      'memory',
      'kana',
      'star',
      'rain',
      'match',
      'sentence',
    ]);
    expect(planGames({ subject: 'ja', order: 3, kanaLeft: true }).at(-1)).toBe('write');
    expect(planGames({ subject: 'ja', order: 3, kanaLeft: false })).not.toContain('kana');
    expect(planGames({ subject: 'it', order: 2, kanaLeft: true })).toEqual([
      'memory',
      'star',
      'maze',
      'rain',
      'match',
      'write',
    ]);
    expect(planGames({ subject: 'it', order: 3, kanaLeft: false }).at(-1)).toBe('memory');
  });
});

describe('buildTier', () => {
  const enInput = (over: Partial<BuildInput> = {}): BuildInput => {
    const cefrj = Array.from({ length: 45 }, (_, i) => cefr(`word${i}`, 'noun', 'A1', 'Food and drink'));
    const mvp = region('en', 1, ['match', 'listen', 'memory', 'star', 'sentence', 'write'], [['en-word0']]);
    return {
      subject: 'en',
      tier: 'A1',
      deck: deck('en', [item('en-word0', 'word0'), item('en-word1', 'word1', { cefr: 'A1' })]),
      island: [mvp],
      tierRegions: [mvp],
      mazes: [],
      kanaChars: [],
      sources: { cefrj },
      ...over,
    };
  };

  it('nối vùng draft id nối tiếp, giữ vùng đã có, thêm thẻ trống cho từ chưa có, vùng mới đúng khuôn', () => {
    const result = buildTier(enInput());
    expect(result.tierRegions[0]).toEqual(enInput().tierRegions[0]);
    expect(result.added.map((r) => [r.id, r.order, r.status, r.tier])).toEqual([
      ['en-r2', 2, 'draft', undefined],
      ['en-r3', 3, 'draft', undefined],
      ['en-r4', 4, 'draft', undefined],
    ]);
    expect(result.shapeErrors).toEqual([]);
    expect(result.remaining).toBe(0);
    const taught = result.added.flatMap((r) => r.levels.flatMap((l) => l.newWords ?? []));
    expect(taught).toHaveLength(44);
    expect(taught).not.toContain('en-word0');
    // Từ đã có giữ nội dung, được gắn cấp nếu thiếu; từ mới thành thẻ trống.
    expect(result.deck.items.find((i) => i.id === 'en-word1')).toEqual(item('en-word1', 'word1', { cefr: 'A1' }));
    expect(result.deck.items.find((i) => i.id === 'en-word2')).toEqual({
      id: 'en-word2',
      term: 'word2',
      emoji: '',
      meaningVi: '',
      pos: 'noun',
      cefr: 'A1',
    });
    expect(enInput().deck.items).toHaveLength(2);
    expect(result.todo).toContain('en-r2-l5: soạn ≈ 10 câu Xếp Câu chỉ dùng từ đã dạy tới màn này');
    expect(result.todo.some((t) => t.startsWith('en-r2: đặt tên vùng'))).toBe(true);
    // Màn dạy: từ mới trước, bù từ ôn (từ đã dạy gần nhất trước) cho đủ số từ của trò; Viết Lại Từ chỉ hỏi từ của vùng.
    const r2 = result.added[0]!;
    const first = r2.levels[0]!;
    expect(first.items).toEqual([...first.newWords!, 'en-word0']);
    const second = r2.levels[1]!;
    expect(second.items!.slice(second.newWords!.length, second.newWords!.length + 2)).toEqual(
      first.newWords!.slice(-2).reverse(),
    );
    const write = r2.levels.find((l) => l.game === 'write')!;
    const words = new Set(r2.levels.flatMap((l) => l.newWords ?? []));
    expect(write.items!.every((w) => words.has(w))).toBe(true);
  });

  it('--regions: chỉ dựng chừng đó vùng; chạy lại không đổi vùng đã có (kể cả đã duyệt)', () => {
    const first = buildTier(enInput({ maxRegions: 1 }));
    expect(first.added).toHaveLength(1);
    expect(first.remaining).toBe(29);
    const reviewed = { ...first.added[0]!, status: 'reviewed' as const, titleVi: 'Đã duyệt' };
    const island = [enInput().island[0]!, reviewed];
    const second = buildTier(enInput({ deck: first.deck, island, tierRegions: island, maxRegions: 1 }));
    expect(second.tierRegions.slice(0, 2)).toEqual(island);
    expect(second.added.map((r) => r.id)).toEqual(['en-r3']);
    expect(second.added[0]!.levels.flatMap((l) => l.newWords ?? [])).not.toContain(reviewed.levels[0]!.newWords![0]);
  });

  it('tầng sau tầng đầu ghi tier; từ chưa có nhóm được liệt kê', () => {
    const result = buildTier(
      enInput({ tier: 'A2', sources: { cefrj: [cefr('far', 'adjective', 'A2'), cefr('near', 'adjective', 'A2')] } }),
    );
    expect(result.added[0]!.tier).toBe('A2');
    expect(result.todo.at(-1)).toBe('2 từ chưa có nhóm chủ đề (data/topics/en-A2.csv): far, near');
  });

  it('ja: Vẽ Kana lấy chữ chưa dùng; đảo hết kana thì vùng sau không có màn kana', () => {
    const waller = Array.from({ length: 50 }, (_, i) => ({
      level: 'N5' as const,
      kanji: '',
      kana: `${KANA[i % KANA.length]}${'ー'.repeat(Math.floor(i / KANA.length) + 1)}`,
      english: 'x',
    }));
    const mvp = region('ja', 1, ['match', 'kana', 'memory', 'listen', 'star', 'rain']);
    mvp.levels[1]!.kana = ['あ', 'い', 'う', 'え', 'お'];
    const result = buildTier({
      subject: 'ja',
      tier: 'N5',
      deck: deck('ja'),
      island: [mvp],
      tierRegions: [mvp],
      mazes: [],
      kanaChars: KANA,
      sources: { waller },
    });
    const kana = result.added.map((r) => r.levels.find((l) => l.game === 'kana')?.kana);
    expect(kana).toEqual([['か', 'き', 'く', 'け', 'こ'], ['さ'], undefined]);
    expect(result.shapeErrors).toEqual([]);
    expect(result.added[0]!.levels[0]!.game).not.toBe('rain');
    expect(result.deck.items[0]!.jlpt).toBe('N5');
  });

  it('it: mê cung lấy mê cung chưa dùng; thiếu mê cung thì để trống và báo cần soạn', () => {
    const gdpt: GdptTerm[] = Array.from({ length: 30 }, (_, i) => ({
      grade: 3,
      strand: 'A. Máy tính và em',
      term: `t${i}`,
      english: `term ${i}`,
      reference: 'x',
    }));
    const mvp = region('it', 1, ['match', 'maze', 'listen', 'memory', 'star', 'rain']);
    mvp.levels[1]!.maze = 'it-m-01';
    const result = buildTier({
      subject: 'it',
      tier: 'kids',
      deck: deck('it', [item('it-term-0', 'term 0', { itLevel: 'kids' })]),
      island: [mvp],
      tierRegions: [mvp],
      mazes: [maze('it-m-01'), maze('it-m-02')],
      kanaChars: [],
      sources: { gdpt },
    });
    expect(result.added.map((r) => r.levels.find((l) => l.game === 'maze')!.maze)).toEqual(['it-m-02', '']);
    expect(result.todo).toContain('it-r3-l3: soạn mê cung mới (mazes.json, CS-Q9) rồi ghi id vào màn');
    expect(result.deck.items.filter((i) => i.itLevel === 'kids')).toHaveLength(30);
    const spare = result.added[1]!.levels[5]!;
    expect(spare.game).toBe('memory');
    expect(spare.newWords).toBeUndefined();
    expect(validateRegionShape('it', [mvp, ...result.added])).toEqual([]);
  });
});

describe('trò mới vào vùng draft (P2-Q23)', () => {
  const vocab = ['match', 'listen', 'memory', 'star', 'rain'];

  it('newGamesFor: bảng theo môn, bỏ trò không hợp môn, trò cũ, Viết Lại Từ và trò cần nội dung riêng', () => {
    expect(NEW_GAMES).toEqual({ en: ['truefalse'], ja: ['truefalse'], it: ['truefalse'] });
    expect(newGamesFor('en')).toEqual(['truefalse']);
    const table = {
      en: ['find', 'typing', 'sentence'],
      ja: ['kana', 'blank', 'truefalse'],
      it: ['maze', 'match', 'write', 'truefalse'],
    } as const;
    const copy = { en: [...table.en], ja: [...table.ja], it: [...table.it] };
    expect(newGamesFor('ja', copy)).toEqual(['truefalse']);
    expect(newGamesFor('it', copy)).toEqual(['truefalse']);
    expect(newGamesFor('en', copy)).toEqual([]);
  });

  it('pickNewGame: xoay trò theo số vùng, xoay màn dạy, tránh màn đầu trùng màn cuối vùng trước', () => {
    const games = ['match', 'listen', 'memory', 'star', 'sentence', 'write'] as const;
    const two = ['truefalse', 'blank'] as const;
    const picks = [3, 4, 5, 6].map((order) => pickNewGame(games, [0, 1, 2, 3], order, [...two]));
    expect(picks).toEqual([
      { slot: 3, game: 'blank' },
      { slot: 0, game: 'truefalse' },
      { slot: 1, game: 'blank' },
      { slot: 2, game: 'truefalse' },
    ]);
    expect(pickNewGame(games, [0, 1, 2, 3], 4, ['truefalse'], 'truefalse')).toEqual({ slot: 1, game: 'truefalse' });
    expect(pickNewGame(games, [0], 4, ['truefalse'], 'truefalse')).toBeUndefined();
    expect(pickNewGame(games, [], 4, ['truefalse'])).toBeUndefined();
    expect(pickNewGame(games, [0, 1], 4, [])).toBeUndefined();
    // Đã có trò mới (kể cả trò soạn tay không có trong danh sách): không thêm trò thứ hai
    expect(pickNewGame(['truefalse', ...games.slice(1)], [1, 2], 4, ['truefalse'])).toBeUndefined();
    expect(pickNewGame(['blank', ...games.slice(1)], [1, 2], 4, ['truefalse'])).toBeUndefined();
  });

  it.each([
    ['en', 3, false],
    ['ja', 4, true],
    ['it', 5, false],
  ] as const)(
    'planGames %s vùng %i: đúng 1 trò mới ở màn dạy, vẫn khác trò, Viết Lại Từ ở màn 5–6',
    (subject, order, kanaLeft) => {
      const base = planGames({ subject, order, kanaLeft });
      const games = planGames({ subject, order, kanaLeft, newGames: ['truefalse'] });
      expect(games.filter((g) => g === 'truefalse')).toHaveLength(1);
      expect(new Set(games).size).toBe(6);
      expect(vocab).toContain(base[games.indexOf('truefalse')]);
      expect(games.filter((g, i) => g !== base[i])).toEqual(['truefalse']);
      if (games.includes('write')) expect(games.indexOf('write')).toBeGreaterThanOrEqual(4);
      expect(games.indexOf('truefalse')).toBeLessThan(5);
    },
  );

  it('withNewGame: chỉ vùng draft chưa phát hành; đổi game một màn dạy, giữ mã màn, items, newWords', () => {
    const words = [['a'], ['b'], ['c'], ['d']];
    const draft = {
      ...region('en', 3, ['match', 'listen', 'memory', 'star', 'sentence', 'write'], words),
      status: 'draft' as const,
    };
    const reviewed = { ...draft, status: 'reviewed' as const };
    expect(withNewGame(reviewed, ['truefalse'], undefined)).toBe(reviewed);
    expect(withNewGame({ ...draft, status: undefined }, ['truefalse'], undefined).levels[3]!.game).toBe('star');
    const released = new Set(['en-r3-l1']);
    expect(withNewGame(draft, ['truefalse'], undefined, released)).toBe(draft);
    const changed = withNewGame(draft, ['truefalse'], undefined);
    expect(changed.levels.map((l) => l.game)).toEqual(['match', 'listen', 'memory', 'truefalse', 'sentence', 'write']);
    expect(changed.levels.map((l) => l.id)).toEqual(draft.levels.map((l) => l.id));
    expect(changed.levels[3]).toEqual({ ...draft.levels[3], game: 'truefalse' });
    expect(withNewGame(changed, ['truefalse'], undefined)).toBe(changed);
    // Màn cuối có từ mới (như vùng MVP) không bị thay: màn đầu vùng sau so với nó
    const lastTeach = {
      ...region(
        'en',
        4,
        ['sentence', 'write', 'match', 'listen', 'memory', 'star'],
        [[], [], ['a'], ['b'], ['c'], ['d']],
      ),
      status: 'draft' as const,
    };
    expect(withNewGame(lastTeach, ['truefalse'], undefined).levels.map((l) => l.game)).toEqual([
      'sentence',
      'write',
      'match',
      'truefalse',
      'memory',
      'star',
    ]);
  });

  it('buildTier: vùng draft đã có nhận trò mới, vùng reviewed và tầng khác giữ nguyên; chạy lại không đổi', () => {
    const words = [['w1'], ['w2'], ['w3'], ['w4']];
    const games = ['match', 'listen', 'memory', 'star', 'sentence', 'write'] as const;
    const r1 = { ...region('en', 1, [...games], words), status: 'reviewed' as const };
    const r2 = {
      ...region('en', 2, [...games], [['x1'], ['x2'], ['x3'], ['x4']]),
      status: 'draft' as const,
      tier: 'A2',
    };
    const input: BuildInput = {
      subject: 'en',
      tier: 'A1',
      deck: deck('en'),
      island: [r1],
      tierRegions: [r1],
      mazes: [],
      kanaChars: [],
      sources: {},
    };
    const first = buildTier({ ...input, island: [r1, r2], tierRegions: [r1] });
    expect(first.tierRegions[0]).toBe(r1);
    expect(first.newGameChanges).toEqual([]);
    const own = { ...r2, tier: undefined };
    const second = buildTier({ ...input, island: [r1, own], tierRegions: [r1, own] });
    expect(second.tierRegions[0]).toBe(r1);
    expect(second.newGameChanges).toEqual(['en-r2-l3: memory → truefalse']);
    expect(second.shapeErrors).toEqual([]);
    const again = buildTier({ ...input, island: second.tierRegions, tierRegions: second.tierRegions });
    expect(again.newGameChanges).toEqual([]);
    expect(again.tierRegions).toEqual(second.tierRegions);
    expect(buildTier({ ...input, island: [r1, own], tierRegions: [r1, own], newGames: [] }).newGameChanges).toEqual([]);
  });

  it.each([
    ['en', 'A1'],
    ['ja', 'N5'],
    ['it', 'kids'],
  ] as const)(
    'dữ liệu thật %s %s: vùng reviewed không đổi byte, mỗi vùng draft đúng 1 trò mới, khuôn hợp lệ',
    (subject, tier) => {
      const data = (path: string) => new URL(`../../../packages/content/data/${path}`, import.meta.url);
      const text = readFileSync(data(`regions/${subject}/${tier}.json`), 'utf8');
      const regions = (JSON.parse(text) as { regions: Region[] }).regions;
      const released = new Set(
        (JSON.parse(readFileSync(data('released-level-ids.json'), 'utf8')) as { levelIds: string[] }).levelIds,
      );
      const result = buildTier({
        subject,
        tier,
        deck: JSON.parse(readFileSync(data(`${subject}.json`), 'utf8')) as Deck,
        island: regions,
        tierRegions: regions,
        mazes: [],
        kanaChars: [],
        sources: {},
        maxRegions: 0,
        released,
      });
      expect(result.added).toEqual([]);
      expect(result.shapeErrors).toEqual([]);
      const reviewed = (list: Region[]) => formatJson(list.filter((r) => r.status !== 'draft'));
      expect(reviewed(result.tierRegions)).toBe(reviewed(regions));
      expect(result.tierRegions.filter((r) => r.status !== 'draft').length).toBeGreaterThan(0);
      for (const r of result.tierRegions) {
        const fresh = r.levels.filter((l) => !vocab.includes(l.game) && newGamesFor(r.subject).includes(l.game));
        expect(fresh.length).toBe(r.status === 'draft' ? 1 : 0);
        for (const l of r.levels) if (r.status !== 'draft') expect(released.has(l.id)).toBe(true);
      }
      // Mã màn, từ và nội dung màn của mọi vùng giữ nguyên: chỉ `game` của một màn mỗi vùng draft đổi
      const strip = (list: Region[]) => list.map((r) => ({ ...r, levels: r.levels.map(({ game: _, ...l }) => l) }));
      expect(strip(result.tierRegions)).toEqual(strip(regions));
    },
  );
});
