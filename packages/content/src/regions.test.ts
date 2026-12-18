import { afterEach, describe, expect, it } from 'vitest';
import { decks } from './decks';
import {
  BOARD_TIER,
  allIslandRegions,
  allRegions,
  alphabetHost,
  boardRegions,
  isBoardGame,
  visibleRegions,
  FREE_PLAY_SUFFIX,
  findLevel,
  findPlayableLevel,
  freePlayContent,
  freePlayHasContent,
  gameAllowed,
  isAlphabetGame,
  isCornerGame,
  ISLAND_LEVEL_SUFFIX,
  islandContent,
  islandMazes,
  ITEM_GAMES,
  itemTopics,
  levelItems,
  levelMaze,
  levelNewWords,
  levelSentences,
  LIBRARY_MIN_TOPICS,
  libraryItems,
  libraryTopics,
  mazes,
  mergeTiers,
  draftRegionsShown,
  isDraftRegion,
  playableDeck,
  playableRegions,
  regionTier,
  regions,
  regionsOf,
  sentenceDecks,
  SORT_MIN_TOPICS,
  showDraftRegions,
  TIERS,
  TIER_FILES,
  TIER_NAMES_VI,
  tierLabel,
  tierNameVi,
  tiersOf,
} from './regions';
import { BOARD_GAMES, type BoardRegion, type Region } from './types';
import { alphabet } from './alphabet';
import { validateRegions } from './validate';
import { loadKanaStrokes } from './kana';
import { subjects } from './decks';
import { assemblies } from './assembly';

describe('dữ liệu vùng thật', () => {
  it.each(subjects)('vùng của môn %s hợp lệ, kana của màn Vẽ Kana có dữ liệu nét', async (subject) => {
    const kanaChars = new Set((await loadKanaStrokes()).map((k) => k.char));
    const assembly = assemblies[subject];
    expect(
      validateRegions(subject, regions[subject], {
        decks,
        sentenceDecks,
        mazes,
        kanaChars,
        ...(assembly ? { assembly } : {}),
      }),
    ).toEqual([]);
  });
});

describe('tra cứu nội dung màn', () => {
  it('tìm màn theo id và trả vùng chứa nó', () => {
    const found = findLevel('ja-r1-l4');
    expect(found?.region.id).toBe('ja-r1');
    expect(found?.level.game).toBe('sentence');
    expect(findLevel('khong-co')).toBeUndefined();
  });

  it('tra từ, từ mới, câu, mê cung đúng thứ tự trong màn; bỏ id không có', () => {
    const l1 = findLevel('en-r1-l1')!.level;
    expect(levelItems('en', l1).map((i) => i.id)).toEqual(l1.items);
    expect(levelNewWords('en', l1).map((i) => i.id)).toEqual(['en-apple', 'en-cat', 'en-dog']);
    expect(levelItems('en', { id: 'x', game: 'match', items: ['en-apple', 'khong-co'] })).toHaveLength(1);
    expect(levelSentences('ja', findLevel('ja-r1-l4')!.level)[0]!.chunks).toEqual(['りんごを', 'ください']);
    expect(levelSentences('it', { id: 'x', game: 'sentence', sentences: ['a'] })).toEqual([]);
    expect(levelMaze(findLevel('it-r1-l3')!.level)?.id).toBe('it-m-01');
    expect(levelNewWords('en', { id: 'x', game: 'match' })).toEqual([]);
  });

  it('màn của vùng draft không mở được (findPlayableLevel), vùng đã duyệt thì như findLevel', () => {
    const level = { id: 'en-r1-l1', game: 'match' as const, items: ['en-apple'] };
    const base = { subject: 'en' as const, titleVi: 'v', titleTarget: 'v' };
    const all = {
      en: [
        { ...base, id: 'en-r1', order: 1, levels: [level] },
        { ...base, id: 'en-r2', order: 2, status: 'draft' as const, levels: [{ ...level, id: 'en-r2-l1' }] },
        { ...base, id: 'en-r3', order: 3, status: 'reviewed' as const, levels: [{ ...level, id: 'en-r3-l1' }] },
      ],
      ja: [],
      it: [],
    };
    expect(findPlayableLevel('en-r1-l1', all)?.region.id).toBe('en-r1');
    expect(findLevel('en-r2-l1', all)?.region.id).toBe('en-r2');
    expect(findPlayableLevel('en-r2-l1', all)).toBeUndefined();
    expect(findPlayableLevel('en-r3-l1', all)?.level.id).toBe('en-r3-l1');
    expect(findPlayableLevel('khong-co', all)).toBeUndefined();
    expect(findPlayableLevel('ja-r1-l4')?.region.id).toBe('ja-r1');
  });

  it('trò nào dùng cho môn nào', () => {
    expect(gameAllowed('kana', 'ja')).toBe(true);
    expect(gameAllowed('kana', 'en')).toBe(false);
    expect(gameAllowed('maze', 'it')).toBe(true);
    expect(gameAllowed('maze', 'ja')).toBe(false);
    expect(gameAllowed('sentence', 'it')).toBe(false);
    expect(gameAllowed('sentence', 'en')).toBe(true);
    expect(gameAllowed('memory', 'it')).toBe(true);
    expect(gameAllowed('blank', 'en')).toBe(true);
    expect(gameAllowed('blank', 'ja')).toBe(true);
    expect(gameAllowed('blank', 'it')).toBe(false);
    expect(gameAllowed('assemble', 'it')).toBe(true);
    expect(gameAllowed('assemble', 'en')).toBe(false);
    expect(gameAllowed('assemble', 'ja')).toBe(false);
    expect(gameAllowed('binary', 'it')).toBe(true);
    expect(gameAllowed('binary', 'en')).toBe(false);
    expect(gameAllowed('binary', 'ja')).toBe(false);
    expect(gameAllowed('kanji', 'ja')).toBe(true);
    expect(gameAllowed('kanji', 'en')).toBe(false);
    expect(gameAllowed('kanji', 'it')).toBe(false);
    expect(gameAllowed('sort', 'it')).toBe(true);
    expect(gameAllowed('sort', 'en')).toBe(false);
    expect(gameAllowed('sort', 'ja')).toBe(false);
    expect(gameAllowed('library', 'en')).toBe(true);
    expect(gameAllowed('library', 'ja')).toBe(false);
    expect(gameAllowed('library', 'it')).toBe(false);
  });

  it('trò của góc riêng: ba trò chữ cái và Luyện gõ (phase-2 design §2.2); trò vùng thì không', () => {
    for (const g of ['trace', 'find', 'picture', 'typing'] as const) expect(isCornerGame(g)).toBe(true);
    for (const g of ['match', 'rain', 'write', 'kana', 'maze'] as const) expect(isCornerGame(g)).toBe(false);
    expect(isAlphabetGame('typing')).toBe(false);
  });

  it('nội dung cả đảo cho một trò: gộp các màn, không trùng', () => {
    const listen = islandContent('en', 'listen');
    const listenLevels = playableRegions('en')
      .flatMap((r) => r.levels)
      .filter((l) => l.game === 'listen');
    expect(listen.items).toEqual([...new Set(listenLevels.flatMap((l) => l.items ?? []))]);
    // Từ mới của các màn Ghép Đôi được gộp để nối Viết Lại Từ (CC-5).
    const newWords = playableRegions('en')
      .flatMap((r) => r.levels)
      .flatMap((l) => (l.game === 'match' ? (l.newWords ?? []) : []));
    expect(islandContent('en', 'match').newWords).toEqual([...new Set(newWords)]);
    const jaSentences = playableRegions('ja')
      .flatMap((r) => r.levels)
      .flatMap((l) => l.sentences ?? []);
    expect(islandContent('ja', 'sentence').sentences).toEqual([...new Set(jaSentences)]);
    expect(islandContent('it', 'maze').maze).toBe('it-m-01');
    expect(islandContent('it', 'maze').id).toBe(`it-maze${ISLAND_LEVEL_SUFFIX}`);
    expect(islandMazes('it')).toEqual(
      playableRegions('it')
        .flatMap((r) => r.levels)
        .flatMap((l) => (l.maze ? [l.maze] : [])),
    );
    expect(new Set(islandMazes('it')).size).toBe(islandMazes('it').length);
    expect(islandMazes('en')).toEqual([]);
    expect(islandContent('ja', 'kana').kana).toEqual(['あ', 'い', 'う', 'え', 'お', 'ア', 'イ', 'ウ', 'エ', 'オ']);
  });

  it('trò từ vựng mà đảo chưa có màn: dùng cả bộ từ; trò khác thì để trống', () => {
    expect(islandContent('it', 'star', []).items).toHaveLength(decks.it.items.length);
    const kana = islandContent('en', 'kana');
    expect(kana.items).toBeUndefined();
    expect(kana.kana).toBeUndefined();
  });
});

describe('tầng của đảo (CC-23)', () => {
  const region = (order: number, over: Partial<Region> = {}): Region => ({
    id: `en-r${order}`,
    subject: 'en',
    order,
    titleVi: 'Vùng',
    titleTarget: 'Region',
    levels: [],
    ...over,
  });

  it('mỗi đảo MVP có một tầng, tên theo spec content-sources', () => {
    expect(tiersOf('en')).toEqual(['A1']);
    expect(tiersOf('ja')).toEqual(['N5']);
    expect(tiersOf('it')).toEqual(['kids']);
    expect(TIERS.en).toBe(tiersOf('en'));
  });

  it('vùng thiếu tầng thuộc tầng đầu; dữ liệu thật: tầng đầu gồm mọi vùng đã duyệt, có hai vùng MVP', () => {
    expect(regionTier(region(1))).toBe('A1');
    expect(regionTier(region(1, { tier: 'A2' }))).toBe('A2');
    for (const subject of subjects) {
      const shown = regionsOf(subject, tiersOf(subject)[0]!);
      expect(shown).toEqual(regions[subject].filter((r) => (r.status ?? 'reviewed') === 'reviewed'));
      expect(shown.map((r) => r.id).slice(0, 2)).toEqual([`${subject}-r1`, `${subject}-r2`]);
    }
    expect(regionsOf('en', 'A2')).toEqual([]);
  });

  it('chỉ trả vùng đã duyệt của đúng tầng, thiếu status là đã duyệt', () => {
    const list = [
      region(1),
      region(2, { status: 'reviewed' }),
      region(3, { status: 'draft' }),
      region(4, { tier: 'A2' }),
      region(5, { tier: 'A2', status: 'draft' }),
    ];
    expect(regionsOf('en', 'A1', list).map((r) => r.id)).toEqual(['en-r1', 'en-r2']);
    expect(regionsOf('en', 'A2', list).map((r) => r.id)).toEqual(['en-r4']);
  });
});

describe('vùng người chơi thấy', () => {
  it('playableRegions bỏ vùng draft của mọi tầng, thiếu status là đã duyệt', () => {
    const base = { subject: 'en' as const, titleVi: 'v', titleTarget: 'v', levels: [] };
    const list = [
      { ...base, id: 'en-r1', order: 1 },
      { ...base, id: 'en-r2', order: 2, status: 'draft' as const },
      { ...base, id: 'en-r3', order: 3, tier: 'A2', status: 'reviewed' as const },
    ];
    expect(playableRegions('en', list).map((r) => r.id)).toEqual(['en-r1', 'en-r3']);
    for (const subject of subjects) expect(playableRegions(subject).every((r) => r.status !== 'draft')).toBe(true);
  });
});

describe('bộ từ người chơi thấy', () => {
  const base = { subject: 'en' as const, titleVi: 'v', titleTarget: 'v' };
  const lv = (id: string, items: string[]) => ({ id, game: 'match' as const, items, newWords: items });
  const list = [
    { ...base, id: 'en-r1', order: 1, levels: [lv('en-r1-l1', ['en-a', 'en-b'])] },
    { ...base, id: 'en-r2', order: 2, status: 'draft' as const, levels: [lv('en-r2-l1', ['en-b', 'en-c'])] },
  ];
  const item = (id: string) => ({ id, term: id, emoji: 'x', meaningVi: 'x' });
  const deck = { ...decks.en, items: ['en-a', 'en-b', 'en-c', 'en-d'].map(item) };

  it('bỏ thẻ chỉ có ở vùng draft; thẻ có ở vùng đã duyệt hoặc chưa vào vùng nào thì giữ', () => {
    expect(playableDeck('en', deck, list).items.map((i) => i.id)).toEqual(['en-a', 'en-b', 'en-d']);
    expect(playableDeck('en', deck, [list[0]!])).toBe(deck);
  });

  it('dữ liệu thật: mọi thẻ của vùng đã duyệt còn đủ, không còn thẻ chỉ có ở vùng draft', () => {
    for (const subject of subjects) {
      const shown = new Set(playableDeck(subject).items.map((i) => i.id));
      const reviewed = new Set(playableRegions(subject).flatMap((r) => r.levels.flatMap((l) => l.items ?? [])));
      for (const id of reviewed) expect(shown.has(id)).toBe(true);
      const draft = regions[subject]
        .filter((x) => x.status === 'draft')
        .flatMap((r) => r.levels.flatMap((l) => l.newWords ?? []));
      expect(draft.filter((id) => !reviewed.has(id) && shown.has(id))).toEqual([]);
      expect(draft.length).toBeGreaterThan(0);
    }
  });
});

describe('file vùng theo tầng (CS-Q18)', () => {
  const r = (id: string): Region => ({ id, subject: 'en', order: 1, titleVi: 'v', titleTarget: 'v', levels: [] });

  it('gộp theo thứ tự tầng, bỏ tầng chưa có file và file không thuộc danh sách tầng', () => {
    const files = {
      A2: { regions: [r('en-r3')] },
      A1: { regions: [r('en-r1'), r('en-r2')] },
      C1: { regions: [r('x')] },
    };
    expect(mergeTiers(['A1', 'A2', 'B1'], files).map((x) => x.id)).toEqual(['en-r1', 'en-r2', 'en-r3']);
    expect(mergeTiers([], files)).toEqual([]);
  });

  it('mỗi đảo có đúng một file cho mỗi tầng trong TIERS; regions là các file đó gộp theo thứ tự', () => {
    for (const subject of subjects) {
      expect(Object.keys(TIER_FILES[subject])).toEqual(TIERS[subject]);
      expect(regions[subject]).toEqual(TIERS[subject].flatMap((t) => TIER_FILES[subject][t]!.regions));
      // Id vùng chạy liên tục qua các tầng.
      expect(regions[subject].map((x) => x.order)).toEqual(regions[subject].map((_, i) => i + 1));
    }
  });
});

describe('Chơi tự do (CC-22)', () => {
  const level = (id: string) => findLevel(id)!.level;
  const free = (game: string) => `${game}${FREE_PLAY_SUFFIX}`;

  it('chỉ gộp nội dung các màn đã mở cùng trò, id đuôi -free', () => {
    const got = freePlayContent('en', 'match', ['en-r1-l1', 'en-r2-l1', 'ja-r1-l1'])!;
    expect(got.id).toBe(`en-${free('match')}`);
    expect(got.items).toEqual([...new Set([...level('en-r1-l1').items!, ...level('en-r2-l1').items!])]);
    expect(got.newWords).toEqual([...new Set([...level('en-r1-l1').newWords!, ...level('en-r2-l1').newWords!])]);
    const locked = level('en-r2-l3').items!.filter((i) => !got.items!.includes(i));
    expect(locked.length).toBeGreaterThan(0);
  });

  it('mở hết thì bằng nội dung cả đảo của trò đó', () => {
    const all = regions.en.flatMap((r) => r.levels.map((l) => l.id));
    const island = islandContent('en', 'match');
    expect({ ...freePlayContent('en', 'match', new Set(all)), id: island.id }).toEqual(island);
    expect(
      freePlayContent(
        'it',
        'maze',
        regions.it.flatMap((r) => r.levels.map((l) => l.id)),
      )!.maze,
    ).toBe('it-m-01');
  });

  it('chưa mở màn nào thì dùng từ của màn 1 của đảo, kể cả trò khác trò của màn 1', () => {
    expect(freePlayContent('en', 'match', [])!.items).toEqual(level('en-r1-l1').items);
    const rain = freePlayContent('en', 'rain', [])!;
    expect(rain.items).toEqual(level('en-r1-l1').items);
    expect(rain.newWords).toBeUndefined();
  });

  it('trò từ vựng chưa có màn đã mở cùng trò: dùng mọi từ (kể cả từ mới) của các màn đã mở', () => {
    const got = freePlayContent('ja', 'star', ['ja-r1-l1', 'ja-r2-l5'])!;
    expect(got.items).toEqual([...new Set([...level('ja-r1-l1').items!, ...level('ja-r2-l5').newWords!])]);
    expect(got.sentences).toBeUndefined();
  });

  it('Đúng / Sai Siêu Tốc (G7) là trò từ vựng: chưa có màn vùng nào cũng chơi bằng từ của các màn đã mở', () => {
    expect(ITEM_GAMES).toContain('truefalse');
    expect(freePlayContent('en', 'truefalse', [])!.items).toEqual(level('en-r1-l1').items);
    expect(islandContent('it', 'truefalse').items).toHaveLength(decks.it.items.length);
  });

  it('Dọn Kho (I5) là trò từ vựng của IT; từ đã mở chưa đủ ${SORT_MIN_TOPICS} nhóm chủ đề thì khoá (null)', () => {
    expect(ITEM_GAMES).toContain('sort');
    // Màn 1 của it-r1 có phần cứng + dữ liệu
    const got = freePlayContent('it', 'sort', [])!;
    expect(got.items).toEqual(level('it-r1-l1').items);
    expect(itemTopics(levelItems('it', got)).length).toBeGreaterThanOrEqual(SORT_MIN_TOPICS);
    // Chỉ mở màn toàn phần cứng (it-r1-l4): một nhóm, chưa chơi được
    expect(itemTopics(levelItems('it', level('it-r1-l4')))).toEqual(['hardware']);
    expect(freePlayContent('it', 'sort', ['it-r1-l4'])).toBeNull();
    // Màn sort có sẵn trong vùng: chơi đúng từ của màn đó (cũng phải đủ nhóm)
    const withSort = regions.it.map((r, i) =>
      i === 0
        ? { ...r, levels: [...r.levels, { id: 'it-r1-l99', game: 'sort' as const, items: ['it-cpu', 'it-file'] }] }
        : r,
    );
    expect(freePlayContent('it', 'sort', ['it-r1-l99'], withSort)!.items).toEqual(['it-cpu', 'it-file']);
    expect(freePlayHasContent('it', 'sort')).toBe(true);
  });

  it('itemTopics: nhóm khác nhau theo thứ tự gặp, bỏ từ không có nhóm', () => {
    const at = (topic?: 'hardware' | 'data') => ({ id: 'x', term: 'x', emoji: '⭐', meaningVi: 'x', topic });
    expect(itemTopics([at('data'), at(), at('hardware'), at('data')])).toEqual(['data', 'hardware']);
    expect(itemTopics([])).toEqual([]);
  });

  it('Thư Viện Bay (E1): từ có nhóm, bỏ từ chức năng và từ chưa gắn nhóm; cần ít nhất 2 nhóm', () => {
    const pick = (...ids: string[]) => ids.map((id) => decks.en.items.find((i) => i.id === id)!);
    const items = pick('en-apple', 'en-cat', 'en-the', 'en-book', 'en-dog');
    expect(libraryItems(items).map((i) => i.id)).toEqual(['en-apple', 'en-cat', 'en-dog']);
    expect(libraryTopics(items)).toEqual(['food', 'animal']);
    expect(LIBRARY_MIN_TOPICS).toBe(2);
    expect(ITEM_GAMES).toContain('library');
    // Màn 1 tiếng Anh có từ của nhiều nhóm: chơi được ngay
    expect(freePlayContent('en', 'library', [])!.items).toEqual(level('en-r1-l1').items);
    expect(freePlayHasContent('en', 'library')).toBe(true);
    // Đã mở mà từ chỉ thuộc một nhóm: khoá (null)
    const one: Region[] = [
      { ...regions.en[0]!, levels: [{ id: 'en-r1-l1', game: 'match', items: ['en-red', 'en-blue', 'en-the'] }] },
    ];
    expect(freePlayContent('en', 'library', ['en-r1-l1'], one)).toBeNull();
    expect(freePlayHasContent('en', 'library', one)).toBe(false);
    // Trò khác không cần nhóm
    expect(freePlayContent('en', 'match', ['en-r1-l1'], one)!.items).toHaveLength(3);
  });

  it('trò câu / kana / mê cung chưa có màn đã mở cùng trò: khoá (null), không lộ nội dung màn chưa mở (CC-24)', () => {
    expect(freePlayContent('ja', 'kana', ['ja-r1-l1'])).toBeNull();
    expect(freePlayContent('it', 'maze', [])).toBeNull();
    expect(freePlayContent('en', 'sentence', ['en-r1-l1'])).toBeNull();
    // Đã mở màn của trò đó thì chơi được đúng nội dung màn đó.
    expect(freePlayContent('ja', 'kana', ['ja-r1-l1', 'ja-r1-l2'])!.kana).toEqual(level('ja-r1-l2').kana);
  });

  it('Đèn Nhị Phân sinh số trong luật: luôn chơi được, kể cả khi chưa mở màn nào (phase-2 design §4.2)', () => {
    expect(freePlayContent('it', 'binary', [])).toEqual({ id: 'it-binary-free', game: 'binary' });
    expect(freePlayContent('it', 'binary', ['it-r1-l1'], [])).toEqual({ id: 'it-binary-free', game: 'binary' });
  });

  it('không có nội dung nào để chơi thì khoá (null)', () => {
    expect(freePlayContent('en', 'kana', ['en-r1-l1'])).toBeNull();
    expect(freePlayContent('it', 'listen', ['it-r1-l3'])).toBeNull();
    expect(freePlayContent('en', 'match', [], [])).toBeNull();
  });
});

describe('trò có nội dung ở Chơi tự do (phase-2 B-4)', () => {
  it('đảo có màn của trò, hoặc có từ cho trò từ vựng: có nội dung', () => {
    expect(freePlayHasContent('it', 'maze')).toBe(true);
    expect(freePlayHasContent('ja', 'kana')).toBe(true);
    expect(freePlayHasContent('en', 'sentence')).toBe(true);
    expect(freePlayHasContent('it', 'write')).toBe(true);
    // Đèn Nhị Phân sinh số trong luật: có nội dung dù đảo không có màn nào của trò
    expect(freePlayHasContent('it', 'binary', [])).toBe(true);
  });

  it('mở hết màn vẫn không có gì để chơi: không có nội dung (trò ẩn, không phải khoá)', () => {
    const noMaze = regions.it.map((r) => ({ ...r, levels: r.levels.filter((l) => l.game !== 'maze') }));
    expect(freePlayHasContent('it', 'maze', noMaze)).toBe(false);
    expect(freePlayHasContent('it', 'match', noMaze)).toBe(true);
    expect(freePlayHasContent('en', 'match', [])).toBe(false);
  });

  it('Ghép Bộ Kanji (phase-2 J3): chưa có màn kanji thì ẩn; có màn thì Chơi tự do gộp kanjiSet không trùng', () => {
    expect(freePlayHasContent('ja', 'kanji')).toBe(false);
    const withKanji = regions.ja.map((r, i) =>
      i === 0
        ? {
            ...r,
            levels: [
              ...r.levels,
              { id: `${r.id}-l98`, game: 'kanji' as const, kanjiSet: ['休', '本'] },
              { id: `${r.id}-l99`, game: 'kanji' as const, kanjiSet: ['本', '東'] },
            ],
          }
        : r,
    );
    expect(freePlayHasContent('ja', 'kanji', withKanji)).toBe(true);
    const ids = withKanji[0]!.levels.map((l) => l.id);
    expect(freePlayContent('ja', 'kanji', ids, withKanji)!.kanjiSet).toEqual(['休', '本', '東']);
  });
});

describe('tên tầng (CC-25)', () => {
  it('mọi tầng dự kiến có tên tiếng Việt, kể cả tầng đang dùng', () => {
    expect(TIER_NAMES_VI).toEqual({
      A1: 'Khởi đầu',
      A2: 'Sơ cấp',
      B1: 'Trung cấp',
      B2: 'Trung cao cấp',
      N5: 'Khởi đầu',
      N4: 'Sơ cấp',
      N3: 'Trung cấp',
      kids: 'Trẻ em',
      school: 'Phổ thông',
      intro: 'Nhập môn',
      pro: 'Chuyên nghiệp',
    });
    for (const subject of subjects) for (const tier of TIERS[subject]) expect(TIER_NAMES_VI[tier]).toBeDefined();
  });

  it('tierNameVi trả tên tiếng Việt, tầng chưa có tên thì giữ mã', () => {
    expect(tierNameVi('B2')).toBe('Trung cao cấp');
    expect(tierNameVi('C1')).toBe('C1');
  });

  it('tierLabel: mã + tên ở tiếng Anh / tiếng Nhật, chỉ tên ở IT, chỉ mã khi chưa có tên', () => {
    expect(tierLabel('en', 'A1')).toBe('A1 · Khởi đầu');
    expect(tierLabel('ja', 'N4')).toBe('N4 · Sơ cấp');
    expect(tierLabel('it', 'pro')).toBe('Chuyên nghiệp');
    expect(tierLabel('en', 'C1')).toBe('C1');
  });
});

describe('xem trước bản nháp (showDraftRegions)', () => {
  afterEach(() => showDraftRegions(false));
  const level = { id: 'en-r1-l1', game: 'match' as const, items: ['en-apple'] };
  const base = { subject: 'en' as const, titleVi: 'v', titleTarget: 'v' };
  const list: Region[] = [
    { ...base, id: 'en-r1', order: 1, levels: [level] },
    { ...base, id: 'en-r2', order: 2, status: 'draft', levels: [{ ...level, id: 'en-r2-l1' }] },
  ];
  const all = { en: list, ja: [], it: [] };

  it('mặc định tắt: vùng draft bị ẩn như bản phát hành', () => {
    expect(draftRegionsShown()).toBe(false);
    expect(playableRegions('en', list).map((r) => r.id)).toEqual(['en-r1']);
    expect(regionsOf('en', 'A1', list).map((r) => r.id)).toEqual(['en-r1']);
    expect(findPlayableLevel('en-r2-l1', all)).toBeUndefined();
  });

  it('bật thì vùng draft hiện theo order và màn của nó mở được; tắt lại thì ẩn', () => {
    showDraftRegions(true);
    expect(draftRegionsShown()).toBe(true);
    expect(playableRegions('en', list).map((r) => r.id)).toEqual(['en-r1', 'en-r2']);
    expect(regionsOf('en', 'A1', list).map((r) => r.id)).toEqual(['en-r1', 'en-r2']);
    expect(findPlayableLevel('en-r2-l1', all)?.region.id).toBe('en-r2');
    expect(playableDeck('en').items).toHaveLength(decks.en.items.length);
    showDraftRegions(false);
    expect(findPlayableLevel('en-r2-l1', all)).toBeUndefined();
  });

  it('isDraftRegion: chỉ status draft; thiếu status là đã duyệt', () => {
    expect(list.map(isDraftRegion)).toEqual([false, true]);
    expect(isDraftRegion({ ...list[0]!, status: 'reviewed' })).toBe(false);
  });
});

describe('vùng đảo cờ (spec `chess` design §2.2)', () => {
  afterEach(() => showDraftRegions(false));
  const level = { id: 'chess-r1-l1', game: 'puzzle' as const, puzzles: ['p1'] };
  const chess: BoardRegion[] = [
    { id: 'chess-r1', island: 'chess', order: 1, titleVi: 'Quân Xe', levels: [level] },
    {
      id: 'chess-r2',
      island: 'chess',
      order: 2,
      titleVi: 'Quân Mã',
      status: 'draft',
      levels: [{ ...level, id: 'chess-r2-l1' }],
    },
  ];

  it('dữ liệu cờ còn rỗng: mọi đảo có danh sách vùng, đảo bộ từ như `allRegions`', () => {
    expect(boardRegions).toEqual({ chess: [], xiangqi: [] });
    const all = allIslandRegions();
    expect(Object.keys(all)).toEqual(['en', 'ja', 'it', 'chess', 'xiangqi']);
    for (const s of subjects) expect(all[s]).toBe(allRegions()[s]);
    expect(findLevel('chess-r1-l1')).toBeUndefined();
  });

  it('findLevel / findPlayableLevel tìm cả vùng cờ; vùng cờ `draft` không mở được, trừ xem trước', () => {
    const all = { ...allRegions(), chess };
    expect(findLevel('chess-r1-l1', all)).toEqual({ region: chess[0], level });
    expect(findPlayableLevel('chess-r1-l1', all)?.region.id).toBe('chess-r1');
    expect(findLevel('chess-r2-l1', all)?.region.id).toBe('chess-r2');
    expect(findPlayableLevel('chess-r2-l1', all)).toBeUndefined();
    showDraftRegions(true);
    expect(findPlayableLevel('chess-r2-l1', all)?.region.id).toBe('chess-r2');
  });

  it('vùng cờ một tầng `base`; `visibleRegions` lọc theo tầng và trạng thái như `regionsOf`', () => {
    expect(BOARD_TIER).toBe('base');
    expect(regionTier(chess[0]!)).toBe('base');
    expect(isDraftRegion(chess[1]!)).toBe(true);
    expect(visibleRegions(chess, 'base')).toEqual([chess[0]]);
    expect(visibleRegions(chess, 'A1')).toEqual([]);
    expect(visibleRegions(regions.en, 'A1')).toEqual(regionsOf('en', 'A1'));
  });

  it('trò cờ không dùng ở đảo bộ từ, không phải trò góc, không phải trò từ vựng', () => {
    for (const game of BOARD_GAMES) {
      expect(isBoardGame(game)).toBe(true);
      for (const s of subjects) expect(gameAllowed(game, s)).toBe(false);
      expect(isCornerGame(game)).toBe(false);
      expect(ITEM_GAMES).not.toContain(game);
    }
    expect(isBoardGame('match')).toBe(false);
    expect(isBoardGame('boss')).toBe(false);
  });

  it('alphabetHost nhận vùng của mọi đảo, vẫn chỉ tìm vùng của file chữ cái', () => {
    const file = { ...alphabet, status: 'reviewed' as const };
    expect(alphabetHost(file, { ...allIslandRegions(), chess })?.id).toBe(file.regionId);
    expect(alphabetHost(file, { chess })).toBeUndefined();
  });
});
