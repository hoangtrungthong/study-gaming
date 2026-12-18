import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { BOARD_ISLANDS } from '../islands';
import {
  boardFileRegions,
  boardIslandFiles,
  boardRegions,
  findLevel,
  findPlayableLevel,
  showDraftRegions,
} from '../regions';
import type { BoardIsland, BoardRegion } from '../types';
import {
  boardData,
  boardDrill,
  boardDuel,
  boardHat,
  boardLesson,
  boardLevelContent,
  boardPuzzle,
  findHatLevel,
  hatLevels,
  type BoardIslandData,
} from './data';
import type { BoardDrill, BoardDuel, BoardHatFile, BoardLesson, BoardPuzzle } from './types';

const lesson: BoardLesson = {
  id: 'chess-lesson-rook',
  steps: [{ sayVi: 'Đây là quân Xe.', fen: '8/8/8/8/8/8/8/R7 w - - 0 1' }],
};
const drill: BoardDrill = { id: 'chess-drill-1', mode: 'find', fen: '8/8/8/8/8/8/8/R7 w - - 0 1', target: 'r' };
const drill2: BoardDrill = { id: 'chess-drill-2', mode: 'collect', size: 4, fen: '4/4/4/R3', target: ['a4'], par: 1 };
const puzzle: BoardPuzzle = {
  id: 'chess-pz-1',
  fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 b - - 0 1',
  moves: ['h7h6', 'a1a8'],
  opponentFirst: true,
  goal: 'mate',
  explainVi: 'Xe xuống hàng cuối, chiếu hết.',
  source: { kind: 'lichess', id: 'abc12', rating: 800, themes: ['mateIn1'] },
};
const duel: BoardDuel = {
  id: 'chess-duel-1',
  fen: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1',
  ai: { mam: 1, choi: 2, cay: 3 },
  introVi: 'Thắng ván này nhé.',
};

const empty = (island: BoardIsland): BoardIslandData => ({
  regions: { island, status: 'draft', regions: [] },
  lessons: { status: 'draft', lessons: [] },
  drills: { status: 'draft', drills: [] },
  puzzles: { status: 'draft', puzzles: [] },
  duels: { status: 'draft', duels: [] },
});

const data: Record<BoardIsland, BoardIslandData> = {
  chess: {
    ...empty('chess'),
    lessons: { status: 'draft', lessons: [lesson] },
    drills: { status: 'draft', drills: [drill, drill2] },
    puzzles: { status: 'draft', puzzles: [puzzle] },
    duels: { status: 'draft', duels: [duel] },
  },
  xiangqi: empty('xiangqi'),
};

describe('dữ liệu cờ đóng gói (design §3.1)', () => {
  it('5 file mỗi đảo và hat.json còn rỗng, `draft`: app chạy như cũ', () => {
    expect(Object.keys(boardData)).toEqual([...BOARD_ISLANDS]);
    for (const island of BOARD_ISLANDS) {
      const d = boardData[island];
      expect(d.regions).toEqual({ island, status: 'draft', regions: [] });
      expect(d.lessons).toEqual({ status: 'draft', lessons: [] });
      expect(d.drills).toEqual({ status: 'draft', drills: [] });
      // Cùng khuôn `{ status, puzzles }` mà công cụ Lichess (việc 10.1) ghi
      expect(d.puzzles).toEqual({ status: 'draft', puzzles: [] });
      expect(d.duels).toEqual({ status: 'draft', duels: [] });
    }
    expect(boardHat).toEqual({ status: 'draft', chess: [], xiangqi: [] });
  });

  it('`boardRegions` của regions.ts lấy từ file vùng; data.ts dùng chung file đó', () => {
    for (const island of BOARD_ISLANDS) {
      expect(boardData[island].regions).toBe(boardIslandFiles[island]);
      expect(boardRegions[island]).toEqual(boardIslandFiles[island].regions);
    }
    expect(findLevel('chess-r1-l1')).toBeUndefined();
    expect(findPlayableLevel('xiangqi-r1-l1')).toBeUndefined();
  });

  it('máy chủ không nhập `board/`: file ngoài `board/` chỉ được nhập kiểu từ `board/` (design §1)', () => {
    const src = join(dirname(fileURLToPath(import.meta.url)), '..');
    const files = (readdirSync(src, { recursive: true }) as string[])
      .map((f) => join(src, f))
      .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
      .filter((f) => !relative(src, f).replaceAll('\\', '/').startsWith('board/'));
    expect(files.length).toBeGreaterThan(10);
    // Chặn mọi cách nạp lúc chạy: `import … from`, `export … from`, `import '…'`, `import('…')`; chỉ `import type` được phép
    const path = String.raw`'(?:\.\.?\/)+board\/`;
    const runtime = [
      new RegExp(String.raw`^import (?!type )[^;]*from ${path}`, 'm'),
      new RegExp(String.raw`^export (?!type )[^;]*from ${path}`, 'm'),
      new RegExp(String.raw`^import ${path}`, 'm'),
      new RegExp(String.raw`import\(\s*${path}`),
    ];
    const bad = files.filter((f) => runtime.some((r) => r.test(readFileSync(f, 'utf8'))));
    for (const line of [
      "import { x } from './board/data.js';",
      "export * from '../board/pieces.js';",
      "import './board/x.js';",
      "const m = await import('./board/data.js');",
    ])
      expect(runtime.some((r) => r.test(line))).toBe(true);
    expect(runtime.some((r) => r.test("import type { X } from './board/types.js';"))).toBe(false);
    expect(bad).toEqual([]);
    expect(readFileSync(join(src, 'index.ts'), 'utf8')).not.toMatch(/board\//);
  });
});

describe('boardFileRegions (trạng thái ở gốc file vùng)', () => {
  const region: BoardRegion = { id: 'chess-r1', island: 'chess', order: 1, titleVi: 'Quân Xe', levels: [] };

  it('file `draft`: mọi vùng thành `draft`, kể cả vùng thiếu `status`', () => {
    const list = boardFileRegions({ island: 'chess', status: 'draft', regions: [region] });
    expect(list).toEqual([{ ...region, status: 'draft' }]);
    expect(findPlayableLevel('chess-r1-l1', { chess: list })).toBeUndefined();
  });

  it('file đã duyệt: giữ trạng thái của từng vùng', () => {
    const regions: BoardRegion[] = [region, { ...region, id: 'chess-r2', status: 'draft' }];
    expect(boardFileRegions({ island: 'chess', status: 'reviewed', regions })).toBe(regions);
  });
});

describe('tra cứu theo id', () => {
  it('tìm bài học, tập đi, câu đố, ván trong file của đúng đảo', () => {
    expect(boardLesson('chess', 'chess-lesson-rook', data)).toBe(lesson);
    expect(boardDrill('chess', 'chess-drill-2', data)).toBe(drill2);
    expect(boardPuzzle('chess', 'chess-pz-1', data)).toBe(puzzle);
    expect(boardDuel('chess', 'chess-duel-1', data)).toBe(duel);
    expect(boardPuzzle('xiangqi', 'chess-pz-1', data)).toBeUndefined();
    expect(boardLesson('chess', 'khong-co', data)).toBeUndefined();
    expect(boardDuel('chess', undefined, data)).toBeUndefined();
  });

  it('dữ liệu đóng gói còn rỗng: không tìm thấy gì', () => {
    expect(boardLesson('chess', 'chess-lesson-rook')).toBeUndefined();
    expect(boardDrill('xiangqi', 'x')).toBeUndefined();
    expect(boardPuzzle('chess', 'x')).toBeUndefined();
    expect(boardDuel('xiangqi', 'x')).toBeUndefined();
    expect(boardLevelContent('chess', { id: 'chess-r1-l1', game: 'pieces', lesson: 'a', drills: ['b'] })).toEqual({
      drills: [],
      puzzles: [],
    });
  });

  it('nội dung của màn theo thứ tự id; id thiếu trong file thì bỏ', () => {
    expect(
      boardLevelContent(
        'chess',
        { id: 'chess-r1-l7', game: 'boardboss', kind: 'boss', puzzles: ['chess-pz-1', 'mat'], duel: 'chess-duel-1' },
        data,
      ),
    ).toEqual({ drills: [], puzzles: [puzzle], duel });
    expect(
      boardLevelContent(
        'chess',
        { id: 'chess-r1-l1', game: 'pieces', lesson: 'chess-lesson-rook', drills: ['chess-drill-2', 'chess-drill-1'] },
        data,
      ),
    ).toEqual({ lesson, drills: [drill2, drill], puzzles: [] });
  });
});

describe('góc cờ Hạt (design §8)', () => {
  afterEach(() => showDraftRegions(false));

  const hat: BoardHatFile = {
    status: 'reviewed',
    chess: [
      { id: 'chess-hat-l1', game: 'pieces', drills: ['chess-drill-1'] },
      { id: 'chess-hat-l2', game: 'moves', drills: ['chess-drill-2'], status: 'draft' },
    ],
    xiangqi: [{ id: 'xiangqi-hat-l1', game: 'pieces', status: 'reviewed' }],
  };

  it('file `draft` thì không màn nào hiện, trừ xem trước', () => {
    const draft: BoardHatFile = { ...hat, status: 'draft' };
    expect(hatLevels('chess', draft)).toEqual([]);
    expect(findHatLevel('xiangqi-hat-l1', draft)).toBeUndefined();
    expect(hatLevels('chess')).toEqual([]);
    showDraftRegions(true);
    expect(hatLevels('chess', draft).map((l) => l.id)).toEqual(['chess-hat-l1', 'chess-hat-l2']);
  });

  it('file đã duyệt: bỏ màn `draft`; tìm màn theo mã kèm loại cờ', () => {
    expect(hatLevels('chess', hat).map((l) => l.id)).toEqual(['chess-hat-l1']);
    expect(findHatLevel('xiangqi-hat-l1', hat)).toEqual({ island: 'xiangqi', level: hat.xiangqi[0] });
    expect(findHatLevel('chess-hat-l1', hat)?.island).toBe('chess');
    expect(findHatLevel('chess-hat-l2', hat)).toBeUndefined();
    showDraftRegions(true);
    expect(findHatLevel('chess-hat-l2', hat)?.level).toBe(hat.chess[1]);
  });
});
