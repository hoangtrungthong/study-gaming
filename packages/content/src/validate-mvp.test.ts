import { describe, expect, it } from 'vitest';
import { decks } from './decks';
import { mazes, sentenceDecks } from './regions';
import {
  LEVEL_CONTENT,
  levelHasContent,
  validateKanaStrokes,
  validateMaze,
  validateRegions,
  validateSentence,
} from './validate';
import type { Level, MazeLevel, Region, Sentence } from './types';

describe('validateSentence', () => {
  const ok: Sentence = { id: 'en-s-a', chunks: ['I', 'like', 'apples'], textVi: 'Tôi thích táo.' };

  it('câu hợp lệ không có lỗi; câu thật hợp lệ', () => {
    expect(validateSentence('en', ok)).toEqual([]);
    for (const s of ['en', 'ja'] as const) {
      for (const sentence of sentenceDecks[s]!.sentences) expect(validateSentence(s, sentence)).toEqual([]);
    }
  });

  it('báo từng lỗi', () => {
    const errors = validateSentence('en', {
      id: 'x',
      chunks: [' '],
      textVi: '',
      readings: ['a', 'b'],
      accept: [['I', 'eat']],
      distractors: [' '],
    });
    expect(errors).toEqual([
      'en/x: id câu phải bắt đầu bằng "en-s-"',
      'en/x: câu cần ít nhất 2 khối',
      'en/x: có khối rỗng',
      'en/x: thiếu textVi',
      'en/x: readings phải có đúng số khối',
      'en/x: readings chỉ dùng cho tiếng Nhật',
      'en/x: accept phải dùng đúng các khối của câu',
      'en/x: khối nhiễu " " trùng khối của câu',
    ]);
  });

  it('tiếng Nhật: khối có kanji phải có reading', () => {
    expect(validateSentence('ja', { id: 'ja-s-a', chunks: ['水を', 'のみます'], textVi: 'Uống nước.' })).toEqual([
      'ja/ja-s-a: khối "水を" có kanji phải có reading',
    ]);
    expect(
      validateSentence('ja', {
        id: 'ja-s-b',
        chunks: ['水を', 'のみます'],
        readings: ['みずを', null],
        textVi: 'Uống nước.',
        accept: [['のみます', '水を']],
      }),
    ).toEqual([]);
  });
});

describe('validateMaze', () => {
  const base: MazeLevel = {
    id: 'm',
    grid: ['S..#', '##.#', '##H#', '####'],
    dir: '>',
    blocks: ['forward', 'left', 'right'],
    maxBlocks: 6,
    optimal: 5,
    hintVi: 'x',
  };

  it('mê cung thật và mê cung mẫu hợp lệ', () => {
    expect(validateMaze(base)).toEqual([]);
    for (const m of mazes) expect(validateMaze(m)).toEqual([]);
  });

  it('lưới sai hình, sai ký hiệu, thiếu / thừa S H', () => {
    expect(validateMaze({ ...base, grid: ['S.', 'H'] })).toEqual(['maze/m: lưới phải là hình chữ nhật']);
    expect(validateMaze({ ...base, grid: [] })).toEqual(['maze/m: lưới phải là hình chữ nhật']);
    expect(validateMaze({ ...base, grid: ['SxSH'] })).toEqual([
      'maze/m: lưới chỉ dùng # . S H',
      'maze/m: cần đúng một S',
    ]);
    expect(validateMaze({ ...base, grid: ['S..H', '...H'] })).toEqual(['maze/m: cần đúng một H']);
  });

  it('không tới được nhà', () => {
    expect(validateMaze({ ...base, grid: ['S#H'] })).toEqual(['maze/m: Bit không tới được nhà']);
  });

  it('không lặp: optimal phải đúng lời giải ngắn nhất và vừa maxBlocks', () => {
    expect(validateMaze({ ...base, optimal: 4 })).toEqual(['maze/m: optimal phải là 5 (lời giải ngắn nhất)']);
    expect(validateMaze({ ...base, maxBlocks: 4, optimal: 5 })).toEqual([
      'maze/m: optimal lớn hơn maxBlocks',
      'maze/m: lời giải ngắn nhất (5) vượt maxBlocks',
    ]);
  });

  it('có lặp: optimal phải bằng chương trình ngắn nhất có lặp; cần solution đưa về nhà, đúng optimal', () => {
    const loop: MazeLevel = { ...mazes.find((m) => m.id === 'it-m-02')! };
    expect(validateMaze({ ...loop, solution: undefined })).toEqual([
      'maze/it-m-02: mê cung có khối lặp phải có solution',
    ]);
    expect(validateMaze({ ...loop, solution: [{ kind: 'forward' }] })).toEqual([
      'maze/it-m-02: solution không đưa Bit về nhà',
      'maze/it-m-02: optimal phải bằng số khối của solution',
    ]);
    expect(validateMaze({ ...loop, optimal: 6 })).toEqual([
      'maze/it-m-02: optimal phải là 5 (lời giải ngắn nhất)',
      'maze/it-m-02: optimal phải bằng số khối của solution',
    ]);
    // Lời giải mẫu dài hơn chương trình ngắn nhất (lỗi cũ của it-m-05: 8 khối trong khi lặp 3 lần chỉ cần 6).
    const square: MazeLevel = { ...mazes.find((m) => m.id === 'it-m-05')! };
    const four = { kind: 'repeat' as const, times: 4, body: [{ kind: 'forward' as const }] };
    expect(
      validateMaze({
        ...square,
        maxBlocks: 9,
        optimal: 8,
        solution: [four, { kind: 'right' }, four, { kind: 'right' }, four],
      }),
    ).toEqual(['maze/it-m-05: optimal phải là 6 (lời giải ngắn nhất)']);
  });
});

describe('validateKanaStrokes', () => {
  it('hợp lệ và các lỗi', () => {
    expect(
      validateKanaStrokes({
        char: 'い',
        romaji: 'i',
        strokes: [
          [
            [10, 10],
            [20, 90],
          ],
        ],
      }),
    ).toEqual([]);
    expect(validateKanaStrokes({ char: 'あ', romaji: ' ', strokes: [] })).toEqual([
      'kana/あ: không có nét',
      'kana/あ: thiếu romaji',
    ]);
    expect(
      validateKanaStrokes({
        char: 'う',
        romaji: 'u',
        strokes: [
          [[1, 1]],
          [
            [0, 0],
            [120, 5],
          ],
        ],
      }),
    ).toEqual(['kana/う: nét 1 cần ít nhất 2 điểm', 'kana/う: nét 2 ra ngoài khung']);
  });
});

describe('validateRegions', () => {
  const content = { decks, sentenceDecks, mazes };
  const region = (over: Partial<Region> = {}): Region => ({
    id: 'en-r1',
    subject: 'en',
    order: 1,
    titleVi: 'Vùng',
    titleTarget: 'Region',
    levels: [{ id: 'en-r1-l1', game: 'match', items: ['en-apple'] }],
    ...over,
  });

  it('vùng hợp lệ', () => {
    expect(validateRegions('en', [region()], content)).toEqual([]);
  });

  it('báo lỗi vùng: trùng id, sai môn, sai id, thiếu tên', () => {
    const r = region({ subject: 'ja', titleVi: '', levels: [] });
    expect(validateRegions('en', [r, { ...region({ order: 2 }), levels: [] }], content)).toEqual([
      'en/en-r1: subject phải là en',
      'en/en-r1: thiếu tên vùng',
      'en/en-r1: trùng id',
      'en/en-r1: id vùng phải là "en-r2"',
    ]);
  });

  it('báo lỗi màn: trùng id, sai tiền tố, trò không hợp môn, nội dung không tồn tại, màn trống', () => {
    const errors = validateRegions(
      'en',
      [
        region({
          levels: [
            { id: 'en-r1-l1', game: 'maze', maze: 'khong-co' },
            { id: 'en-r1-l1', game: 'sentence', sentences: ['khong-co'] },
            { id: 'x-l1', game: 'match', items: ['khong-co'], newWords: ['khong-co-2'] },
            { id: 'en-r1-l4', game: 'kana' },
            { id: 'en-r1-l5', game: 'listen' },
          ],
        }),
      ],
      content,
    );
    expect(errors).toEqual([
      'en/en-r1-l1: trò maze không dùng cho môn en',
      'en/en-r1-l1: mê cung "khong-co" không tồn tại',
      'en/en-r1-l1: trùng id',
      'en/en-r1-l1: câu "khong-co" không tồn tại',
      'en/x-l1: id màn phải bắt đầu bằng "en-r1-l"',
      'en/x-l1: từ "khong-co" không tồn tại',
      'en/x-l1: từ mới "khong-co-2" không tồn tại',
      'en/en-r1-l4: trò kana không dùng cho môn en',
      'en/en-r1-l4: màn kana chưa có nội dung',
      'en/en-r1-l5: màn listen chưa có nội dung',
    ]);
  });

  it('màn vùng không được dùng trò chữ cái (chỉ ở file chữ cái, alphabet §4.5)', () => {
    const levels: Region['levels'] = [{ id: 'en-r1-l1', game: 'find', letters: ['A', 'B'], items: ['en-apple'] }];
    expect(validateRegions('en', [region({ levels })], content)).toEqual([
      'en/en-r1-l1: trò chữ cái find chỉ ở file chữ cái',
    ]);
    const ja = region({ id: 'ja-r1', subject: 'ja', levels: [{ id: 'ja-r1-l1', game: 'trace', kana: ['あ'] }] });
    expect(validateRegions('ja', [ja], content)).toEqual([
      'ja/ja-r1-l1: trò trace không dùng cho môn ja',
      'ja/ja-r1-l1: màn trace chưa có nội dung',
    ]);
  });

  it('màn vùng không được dùng trò Luyện gõ (chỉ ở góc Luyện Gõ, phase-2 design §2.2)', () => {
    const levels: Region['levels'] = [{ id: 'en-r1-l1', game: 'typing' }];
    expect(validateRegions('en', [region({ levels })], content)).toEqual([
      'en/en-r1-l1: trò typing chỉ ở góc Luyện Gõ, không ở màn vùng',
    ]);
  });

  it('màn đủ nội dung theo bảng LEVEL_CONTENT của trò; trò không có dòng (trò từ vựng) cần items', () => {
    expect(Object.keys(LEVEL_CONTENT).sort()).toEqual([
      'assemble',
      'bakery',
      'binary',
      'blank',
      'boss',
      'bug',
      'dialog',
      'kana',
      'kanji',
      'maze',
      'network',
      'sentence',
      'story',
      'typing',
    ]);
    expect(levelHasContent({ id: 'x', game: 'binary' })).toBe(true);
    expect(levelHasContent({ id: 'x', game: 'match', items: ['en-apple'] })).toBe(true);
    expect(levelHasContent({ id: 'x', game: 'match', sentences: ['s'] })).toBe(false);
    expect(levelHasContent({ id: 'x', game: 'sentence', sentences: ['s'] })).toBe(true);
    expect(levelHasContent({ id: 'x', game: 'sentence', items: ['en-apple'] })).toBe(false);
    expect(levelHasContent({ id: 'x', game: 'kana', kana: ['あ'] })).toBe(true);
    expect(levelHasContent({ id: 'x', game: 'maze', maze: 'it-m-01' })).toBe(true);
    expect(levelHasContent({ id: 'x', game: 'maze', items: ['it-cpu'] })).toBe(false);
    expect(levelHasContent({ id: 'x', game: 'typing' })).toBe(true);
    // Điền Chỗ Trống (G8) dùng câu Xếp Câu, không dùng items
    expect(levelHasContent({ id: 'x', game: 'blank', sentences: ['s'] })).toBe(true);
    expect(levelHasContent({ id: 'x', game: 'blank', items: ['en-apple'] })).toBe(false);
    // Phòng Lắp Máy (I4) dùng hình máy, không dùng items
    expect(levelHasContent({ id: 'x', game: 'assemble', board: 'it-asm-desk' })).toBe(true);
    expect(levelHasContent({ id: 'x', game: 'assemble', items: ['it-cpu'] })).toBe(false);
    // Ghép Bộ Kanji (J3) dùng chữ của bảng ghép, không dùng items
    expect(levelHasContent({ id: 'x', game: 'kanji', kanjiSet: ['休'] })).toBe(true);
    expect(levelHasContent({ id: 'x', game: 'kanji', items: ['ja-ki'] })).toBe(false);
    // Màn trùm lấy nội dung từ các màn của vùng lúc chạy
    expect(levelHasContent({ id: 'x', game: 'boss', kind: 'boss' })).toBe(true);
    // Mã trò trùng tên thuộc tính của Object không đọc lên prototype: vẫn cần items
    expect(levelHasContent({ id: 'x', game: 'toString' as Level['game'] })).toBe(false);
    expect(levelHasContent({ id: 'x', game: 'hasOwnProperty' as Level['game'], items: ['a'] })).toBe(true);
  });

  it('màn Thư Viện Bay (E1) cần từ có nhóm chủ đề, ít nhất 2 nhóm (từ chức năng, từ chưa gắn nhóm không tính)', () => {
    const lib = (items: string[]): Region => region({ levels: [{ id: 'en-r1-l1', game: 'library', items }] });
    expect(validateRegions('en', [lib(['en-apple', 'en-cat'])], content)).toEqual([]);
    for (const items of [['en-cat', 'en-dog', 'en-the', 'en-book'], ['en-book']]) {
      expect(validateRegions('en', [lib(items)], content)).toEqual([
        'en/en-r1-l1: màn library cần từ có nhóm chủ đề, ít nhất 2 nhóm',
      ]);
    }
    // Màn trống chỉ báo "chưa có nội dung"; trò chỉ của đảo tiếng Anh
    expect(validateRegions('en', [lib([])], content)).toEqual(['en/en-r1-l1: màn library chưa có nội dung']);
    const ja = region({
      id: 'ja-r1',
      subject: 'ja',
      levels: [{ id: 'ja-r1-l1', game: 'library', items: ['ja-neko'] }],
    });
    expect(validateRegions('ja', [ja], content)).toContain('ja/ja-r1-l1: trò library không dùng cho môn ja');
  });

  it('kana phải có dữ liệu nét khi có danh sách nét', () => {
    const ja = region({
      id: 'ja-r1',
      subject: 'ja',
      levels: [{ id: 'ja-r1-l1', game: 'kana', kana: ['あ', 'い'] }],
    });
    expect(validateRegions('ja', [ja], { ...content, kanaChars: new Set(['あ']) })).toEqual([
      'ja/ja-r1-l1: kana "い" chưa có dữ liệu nét',
    ]);
    expect(validateRegions('ja', [ja], content)).toEqual([]);
  });

  it('tầng, trạng thái và màn trùm ở cuối vùng hợp lệ', () => {
    const levels: Region['levels'] = [
      { id: 'en-r1-l1', game: 'match', items: ['en-apple'] },
      { id: 'en-r1-l2', game: 'boss', kind: 'boss' },
    ];
    expect(validateRegions('en', [region({ tier: 'A1', status: 'draft', levels })], content)).toEqual([]);
    expect(validateRegions('en', [region({ status: 'reviewed' })], content)).toEqual([]);
  });

  it('báo lỗi tầng ngoài TIERS, status sai, kind sai, màn trùm không ở cuối vùng', () => {
    const bad = region({
      tier: 'N5',
      status: 'done' as Region['status'],
      levels: [
        { id: 'en-r1-l1', game: 'boss', kind: 'boss' },
        { id: 'en-r1-l2', game: 'match', items: ['en-apple'], kind: 'mini' as 'boss' },
      ],
    });
    expect(validateRegions('en', [bad], content)).toEqual([
      'en/en-r1: tầng "N5" không có trong A1',
      'en/en-r1: status phải là draft hoặc reviewed',
      'en/en-r1-l1: màn trùm phải là màn cuối vùng',
      'en/en-r1-l2: kind chỉ được là boss',
    ]);
  });

  it('màn trùm: game boss đi cùng kind boss, không có nội dung riêng (phase-2 design §5.1)', () => {
    const withLast = (last: Level) =>
      validateRegions(
        'en',
        [region({ levels: [{ id: 'en-r1-l1', game: 'match', items: ['en-apple'] }, last] })],
        content,
      );
    expect(withLast({ id: 'en-r1-l2', game: 'boss', kind: 'boss' })).toEqual([]);
    expect(withLast({ id: 'en-r1-l2', game: 'boss' })).toEqual(['en/en-r1-l2: game boss phải đi cùng kind boss']);
    expect(withLast({ id: 'en-r1-l2', game: 'match', items: ['en-apple'], kind: 'boss' })).toEqual([
      'en/en-r1-l2: game boss phải đi cùng kind boss',
      'en/en-r1-l2: màn trùm không có nội dung riêng (items, newWords, sentences, kana, maze, letters)',
    ]);
    for (const extra of [
      { newWords: [] },
      { sentences: ['en-s-a'] },
      { kana: [] },
      { maze: 'it-m-01' },
      { letters: [] },
    ]) {
      expect(withLast({ id: 'en-r1-l2', game: 'boss', kind: 'boss', ...extra })).toContain(
        'en/en-r1-l2: màn trùm không có nội dung riêng (items, newWords, sentences, kana, maze, letters)',
      );
    }
  });
});
