import { afterEach, describe, expect, it } from 'vitest';
import { ASSEMBLY_SLOT, assemblies, assemblyShown, levelBoard } from './assembly';
import { decks } from './decks';
import { freePlayContent, islandContent, mazes, sentenceDecks, showDraftRegions } from './regions';
import type { AssemblyFile, Deck, Region } from './types';
import { validateAssembly, validateRegions } from './validate';

afterEach(() => showDraftRegions(false));

const deck: Deck = {
  subject: 'it',
  titleVi: 'Đảo IT',
  titleTarget: 'IT',
  termLang: 'en',
  items: ['a', 'b', 'c', 'd'].map((x) => ({ id: `it-${x}`, term: x, emoji: '🧩', meaningVi: x })),
};

const file = (over: Partial<AssemblyFile> = {}): AssemblyFile => ({
  boards: [
    {
      id: 'it-asm-1',
      titleVi: 'Máy một',
      emoji: '🖥️',
      slots: [
        { itemId: 'it-a', x: 20, y: 20 },
        { itemId: 'it-b', x: 50, y: 50 },
        { itemId: 'it-c', x: 80, y: 80 },
      ],
    },
  ],
  ...over,
});

describe('file hình máy thật (data/assembly/it.json)', () => {
  it('hợp lệ với bộ từ IT; còn draft chờ chủ sản phẩm duyệt', () => {
    expect(validateAssembly(assemblies.it!, decks.it)).toEqual([]);
    expect(assemblies.it!.status).toBe('draft');
    expect(assemblies.it!.boards.length).toBeGreaterThan(0);
  });
});

describe('validateAssembly', () => {
  it('file mẫu hợp lệ', () => {
    expect(validateAssembly(file(), deck)).toEqual([]);
    expect(validateAssembly(file({ status: 'reviewed' }), deck)).toEqual([]);
  });

  it('báo lỗi: status lạ, id sai tiền tố / trùng, thiếu tên / emoji, ít ô, thẻ không có / lặp, ra khung, chồng ô', () => {
    const f: AssemblyFile = {
      status: 'xong' as AssemblyFile['status'],
      boards: [
        {
          id: 'asm-1',
          titleVi: ' ',
          emoji: '',
          slots: [
            { itemId: 'it-a', x: 20, y: 20 },
            { itemId: 'it-a', x: 25, y: 30 },
          ],
        },
        {
          id: 'asm-1',
          titleVi: 'Máy',
          emoji: '💻',
          slots: [
            { itemId: 'it-x', x: ASSEMBLY_SLOT.width / 2 - 1, y: 50 },
            { itemId: 'it-b', x: 50, y: 100 },
            { itemId: 'it-c', x: 50, y: 50 },
          ],
        },
      ],
    };
    expect(validateAssembly(f, deck)).toEqual([
      'assembly/it: status phải là draft hoặc reviewed',
      'assembly/it/asm-1: id phải bắt đầu bằng "it-asm-"',
      'assembly/it/asm-1: thiếu titleVi',
      'assembly/it/asm-1: thiếu emoji',
      'assembly/it/asm-1: cần ít nhất 3 ô',
      'assembly/it/asm-1/ô 2: thẻ "it-a" lặp trong hình',
      'assembly/it/asm-1/ô 2: chồng lên ô 1',
      'assembly/it/asm-1: id phải bắt đầu bằng "it-asm-"',
      'assembly/it/asm-1: trùng id',
      'assembly/it/asm-1/ô 1: thẻ "it-x" không tồn tại',
      'assembly/it/asm-1/ô 1: ô ra ngoài khung',
      'assembly/it/asm-1/ô 2: ô ra ngoài khung',
    ]);
  });
});

describe('levelBoard / assemblyShown', () => {
  const level = { id: 'it-r1-l9', game: 'assemble' as const, board: 'it-asm-1' };

  it('file đã duyệt: trả hình máy theo mã; mã không có, môn không có file thì undefined', () => {
    const files = { it: file() };
    expect(levelBoard('it', level, files)?.titleVi).toBe('Máy một');
    expect(levelBoard('it', { ...level, board: 'khong-co' }, files)).toBeUndefined();
    expect(levelBoard('en', level, files)).toBeUndefined();
  });

  it('file draft: ẩn với người chơi, hiện khi xem trước bản nháp', () => {
    const files = { it: file({ status: 'draft' }) };
    expect(assemblyShown(files.it)).toBe(false);
    expect(levelBoard('it', level, files)).toBeUndefined();
    showDraftRegions(true);
    expect(assemblyShown(files.it)).toBe(true);
    expect(levelBoard('it', level, files)?.id).toBe('it-asm-1');
  });

  it('mặc định đọc file thật: còn draft nên chỉ hiện khi xem trước', () => {
    const real = { id: 'x', game: 'assemble' as const, board: assemblies.it!.boards[0]!.id };
    expect(levelBoard('it', real)).toBeUndefined();
    showDraftRegions(true);
    expect(levelBoard('it', real)?.id).toBe(real.board);
  });
});

describe('màn Phòng Lắp Máy trong vùng', () => {
  const region = (levels: Region['levels'], status?: Region['status']): Region => ({
    id: 'it-r1',
    subject: 'it',
    order: 1,
    titleVi: 'Vùng',
    titleTarget: 'Region',
    ...(status ? { status } : {}),
    levels,
  });
  const content = (assembly?: AssemblyFile) => ({
    decks: { ...decks, it: deck },
    sentenceDecks,
    mazes,
    ...(assembly ? { assembly } : {}),
  });

  it('hình máy phải có thật; vùng đã duyệt không dùng file còn draft; không truyền file thì không kiểm', () => {
    const levels: Region['levels'] = [
      { id: 'it-r1-l1', game: 'assemble', board: 'it-asm-1' },
      { id: 'it-r1-l2', game: 'assemble', board: 'khong-co' },
      { id: 'it-r1-l3', game: 'assemble' },
    ];
    expect(validateRegions('it', [region(levels)], content(file()))).toEqual([
      'it/it-r1-l2: hình máy "khong-co" không tồn tại',
      'it/it-r1-l3: màn assemble chưa có nội dung',
    ]);
    expect(validateRegions('it', [region(levels.slice(0, 1))], content(file({ status: 'draft' })))).toEqual([
      'it/it-r1-l1: vùng đã duyệt dùng hình máy "it-asm-1" của file còn draft',
    ]);
    expect(validateRegions('it', [region(levels.slice(0, 1), 'draft')], content(file({ status: 'draft' })))).toEqual(
      [],
    );
    expect(validateRegions('it', [region(levels.slice(0, 2))], content())).toEqual([]);
    expect(validateRegions('en', [{ ...region(levels.slice(0, 1)), id: 'en-r1', subject: 'en' }], content())).toEqual([
      'en/it-r1-l1: id màn phải bắt đầu bằng "en-r1-l"',
      'en/it-r1-l1: trò assemble không dùng cho môn en',
    ]);
  });

  it('Chơi tự do / màn gộp lấy hình máy của màn đầu tiên; đảo chưa có màn assemble thì không có nội dung', () => {
    const list = [
      region([
        { id: 'it-r1-l1', game: 'assemble', board: 'it-asm-1' },
        { id: 'it-r1-l2', game: 'assemble', board: 'it-asm-2' },
      ]),
    ];
    expect(freePlayContent('it', 'assemble', ['it-r1-l1', 'it-r1-l2'], list)).toEqual({
      id: 'it-assemble-free',
      game: 'assemble',
      board: 'it-asm-1',
    });
    expect(islandContent('it', 'assemble', list).board).toBe('it-asm-1');
    expect(freePlayContent('it', 'assemble', [], [region([{ id: 'it-r1-l1', game: 'match', items: ['it-a'] }])])).toBe(
      null,
    );
  });
});
