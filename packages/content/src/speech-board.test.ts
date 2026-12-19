import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { boardData, type BoardIslandData } from './board/data';
import { BOARD_ISLANDS } from './islands';
import { boardDataSpeech, boardSpeech, pieceNameSpeech, pieceSegments } from './board/speech';
import { phrases } from './phrases';
import { collectSpeech, speechKey } from './speech';
import type { BoardIsland } from './types';

const empty = (island: BoardIsland): BoardIslandData => ({
  regions: { island, status: 'draft', regions: [] },
  lessons: { status: 'draft', lessons: [] },
  drills: { status: 'draft', drills: [] },
  puzzles: { status: 'draft', puzzles: [] },
  duels: { status: 'draft', duels: [] },
});

// Dữ liệu mẫu: mỗi loại lời của dữ liệu cờ một câu (design §11)
const data: Record<BoardIsland, BoardIslandData> = {
  chess: {
    ...empty('chess'),
    regions: {
      island: 'chess',
      status: 'draft',
      regions: [{ id: 'chess-r1', island: 'chess', order: 1, titleVi: 'Quân Xe', levels: [] }],
    },
    lessons: {
      status: 'draft',
      lessons: [{ id: 'chess-lesson-rook', steps: [{ sayVi: 'Đây là quân Xe.', fen: '8/8/8/8/8/8/8/R7 w - - 0 1' }] }],
    },
    puzzles: {
      status: 'draft',
      puzzles: [
        {
          id: 'chess-pz-1',
          fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 b - - 0 1',
          moves: ['h7h6', 'a1a8'],
          opponentFirst: true,
          goal: 'mate',
          explainVi: 'Xe xuống hàng cuối, chiếu hết.',
          source: { kind: 'lichess', id: 'abc12', rating: 800, themes: ['mateIn1'] },
        },
      ],
    },
  },
  xiangqi: {
    ...empty('xiangqi'),
    duels: {
      status: 'draft',
      duels: [
        {
          id: 'xiangqi-duel-1',
          fen: '4k4/9/9/9/9/9/9/9/9/R3K4 w - - 0 1',
          ai: { mam: 1, choi: 2, cay: 3 },
          introVi: 'Dùng Xe chiếu hết Tướng nhé.',
        },
      ],
    },
  },
};

describe('tên quân đọc (design §11)', () => {
  it('cờ vua chỉ đọc tên ngoại ngữ (CH-4), tiếng Nhật theo kana', () => {
    expect(pieceSegments('chess', 'r', 'en')).toEqual([{ lang: 'en', text: 'Rook' }]);
    expect(pieceSegments('chess', 'n', 'ja')).toEqual([{ lang: 'ja', text: 'ナイト' }]);
  });

  it('cờ tướng đọc tên Việt rồi tên ngoại ngữ, "Xe – Chariot" (CH-Q6); tiếng Nhật theo bên', () => {
    expect(pieceSegments('xiangqi', 'r', 'en')).toEqual([
      { lang: 'vi', text: 'Xe' },
      { lang: 'en', text: 'Chariot' },
    ]);
    expect(pieceSegments('xiangqi', 'k', 'ja', 'b')).toEqual([
      { lang: 'vi', text: 'Tướng' },
      { lang: 'ja', text: 'しょう' },
    ]);
    expect(pieceSegments('xiangqi', 'p', 'ja')).toEqual([
      { lang: 'vi', text: 'Tốt' },
      { lang: 'ja', text: 'へい' },
    ]);
  });

  it('đủ tên vi / en / ja của mọi quân hai loại cờ, cả tên tiếng Nhật hai bên', () => {
    const keys = new Set(pieceNameSpeech().map(speechKey));
    for (const text of ['Vua', 'Hậu', 'Xe', 'Tượng', 'Mã', 'Tốt', 'Tướng', 'Sĩ', 'Pháo'])
      expect(keys).toContain(`vi|${text}`);
    for (const text of ['King', 'Queen', 'Rook', 'Bishop', 'Knight', 'Pawn']) expect(keys).toContain(`en|${text}`);
    for (const text of ['General', 'Advisor', 'Elephant', 'Chariot', 'Horse', 'Cannon', 'Soldier'])
      expect(keys).toContain(`en|${text}`);
    for (const text of ['キング', 'クイーン', 'ルーク', 'ビショップ', 'ナイト', 'ポーン'])
      expect(keys).toContain(`ja|${text}`);
    for (const text of ['すい', 'しょう', 'し', 'しゃ', 'ま', 'ほう', 'へい', 'そつ'])
      expect(keys).toContain(`ja|${text}`);
    // Mỗi quân: tên Việt + tiếng Anh hai bên + tiếng Nhật hai bên (13 quân)
    expect(pieceNameSpeech()).toHaveLength(13 * 5);
  });
});

describe('lời của dữ liệu cờ (design §11)', () => {
  it('tên vùng, lời bài học, giải thích câu đố, lời mở thế đánh với máy, bằng giọng Việt', () => {
    expect(boardDataSpeech(data)).toEqual([
      { lang: 'vi', text: 'Quân Xe' },
      { lang: 'vi', text: 'Đây là quân Xe.' },
      { lang: 'vi', text: 'Xe xuống hàng cuối, chiếu hết.' },
      { lang: 'vi', text: 'Dùng Xe chiếu hết Tướng nhé.' },
    ]);
  });

  it('dữ liệu đóng gói: mọi lời trong file vào `boardSpeech()`, sau tên quân', () => {
    const texts = BOARD_ISLANDS.flatMap((island) => {
      const d = boardData[island];
      return [
        ...d.regions.regions.map((r) => r.titleVi),
        ...d.lessons.lessons.flatMap((l) => l.steps.map((s) => s.sayVi)),
        ...d.puzzles.puzzles.map((p) => p.explainVi),
        ...d.duels.duels.map((x) => x.introVi),
      ];
    });
    expect(boardDataSpeech()).toEqual(texts.map((text) => ({ lang: 'vi', text })));
    expect(boardSpeech()).toEqual([...pieceNameSpeech(), ...boardDataSpeech()]);
  });
});

describe('danh sách âm thanh có câu của đảo cờ (pnpm speech-list)', () => {
  const keys = collectSpeech([], { board: boardSpeech(data) }).map(speechKey);

  it('có tên quân en / ja / vi và lời của dữ liệu cờ', () => {
    for (const key of [
      'en|Rook',
      'ja|ルーク',
      'en|Chariot',
      'ja|しゃ',
      'vi|Pháo',
      'vi|Quân Xe',
      'vi|Đây là quân Xe.',
      'vi|Xe xuống hàng cuối, chiếu hết.',
      'vi|Dùng Xe chiếu hết Tướng nhé.',
    ])
      expect(keys).toContain(key);
    // Không đưa `board` thì không có tên quân
    expect(collectSpeech([]).map(speechKey)).not.toContain('en|Chariot');
  });

  it('có mọi câu mới của bàn cờ trong `phrases`', () => {
    // Khoá theo bảng design §11 (lý do hoà đặt tên riêng); không so thứ tự để nhánh khác thêm câu không vỡ test
    const keys11 = [
      'boardYourTurn',
      'boardCheck',
      'boardMate',
      'boardMateLose',
      'boardDraw',
      'boardDrawStalemate',
      'boardDrawRepetition',
      'boardDrawFiftyMoves',
      'boardDrawMaterial',
      'boardNoMoves',
      'boardForbiddenLoss',
      'boardResignAsk',
      'boardResign',
      'boardPromote',
      'boardChooseSide',
      'boardComputerMove',
      'boardPuzzleWrong',
      'boardPuzzleRight',
      'boardLowerLevel',
      'boardResume',
      'boardPieceLang',
      'boardFind',
    ] as const;
    expect(Object.keys(phrases)).toEqual(expect.arrayContaining([...keys11]));
    // Câu phong cấp trùng khoá và chữ với nhánh BoardView (việc 6) để hai nhánh gộp không lệch
    expect(phrases.boardPromote).toBe('Bạn muốn Tốt thành quân nào?');
    for (const key of keys11) expect(keys).toContain(`vi|${phrases[key]}`);
  });

  it('`pnpm speech-list` đưa `boardSpeech()` vào `collectSpeech`', () => {
    const script = readFileSync(fileURLToPath(new URL('../scripts/export-speech-list.ts', import.meta.url)), 'utf8');
    expect(script).toMatch(/import \{ boardSpeech \} from '\.\.\/src\/board\/speech(\.js)?'/);
    expect(script).toMatch(/board:\s*boardSpeech\(\)/);
  });
});
