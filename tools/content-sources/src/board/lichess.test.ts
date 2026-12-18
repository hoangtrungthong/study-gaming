import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { zstdCompressSync, zstdDecompressSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { FIXTURES } from '../test/fixtures';
import {
  REGION_THEMES,
  goalOf,
  matchesRegion,
  mergePuzzles,
  movedPieces,
  parseLichessRow,
  pickPuzzles,
  readLichessCsv,
  toBoardPuzzle,
  usable,
  type BoardPuzzle,
  type LichessRow,
} from './lichess';

const ZST = join(FIXTURES, 'lichess-puzzles.csv.zst');
const HEADER = 'PuzzleId,FEN,Moves,Rating,Popularity,NbPlays,Themes';
const EMPTY = Object.fromEntries(HEADER.split(',').map((c) => [c, '']));

async function collect<T>(items: AsyncIterable<T>): Promise<T[]> {
  const list: T[] = [];
  for await (const item of items) list.push(item);
  return list;
}

const record = (over: Record<string, string> = {}): Record<string, string> => ({
  PuzzleId: 'x1',
  FEN: 'r5k1/5ppp/8/8/8/8/5PPP/2B3K1 w - - 0 1',
  Moves: 'c1d2 a8a1',
  Rating: '650',
  Popularity: '95',
  NbPlays: '1200',
  Themes: 'mate mateIn1',
  ...over,
});

const row = (over: Partial<LichessRow> = {}): LichessRow => ({
  ...parseLichessRow(record())!,
  ...over,
});

describe('file mẫu', () => {
  it('lichess-puzzles.csv.zst là đúng file CSV mẫu đã nén', () => {
    const csv = readFileSync(join(FIXTURES, 'lichess-puzzles.csv'));
    expect(Buffer.from(zstdDecompressSync(readFileSync(ZST))).equals(csv)).toBe(true);
  });
});

describe('movedPieces', () => {
  it('trả quân đi ở từng nước, tính cả phong cấp', () => {
    expect(movedPieces('8/P5k1/8/8/8/8/8/4K3 b - - 0 1', ['g7f6', 'a7a8q', 'f6e5', 'a8e8'])).toEqual([
      'k',
      'p',
      'k',
      'q',
    ]);
    expect(movedPieces('8/8/8/8/8/8/p5k1/4K3 w - - 0 1', ['e1d2', 'a2a1q', 'd2e3', 'a1a7'])).toEqual([
      'k',
      'p',
      'k',
      'q',
    ]);
  });

  it('bắt tốt qua đường thì bỏ tốt bị ăn khỏi bàn', () => {
    // Sau b4a3 (qua đường) ô a4 trống: nước a4a5 không có quân
    expect(movedPieces('8/8/8/8/1p6/8/P7/4K2k w - - 0 1', ['a2a4', 'b4a3', 'a4a5'])).toBeUndefined();
    expect(movedPieces('8/8/8/8/1p6/8/P7/4K2k w - - 0 1', ['a2a4', 'b4a3', 'e1d2', 'a3a2'])).toEqual([
      'p',
      'p',
      'k',
      'p',
    ]);
  });

  it('nhập thành hai cánh thì Xe nhảy sang bên kia Vua', () => {
    expect(movedPieces('3k4/8/8/8/8/8/8/R3K2R b KQ - 0 1', ['d8c7', 'e1g1', 'c7b6', 'f1f6'])).toEqual([
      'k',
      'k',
      'k',
      'r',
    ]);
    expect(movedPieces('r3k3/8/8/8/8/8/8/4K3 w q - 0 1', ['e1f2', 'e8c8', 'f2e2', 'd8d2'])).toEqual([
      'k',
      'k',
      'k',
      'r',
    ]);
    expect(movedPieces('3k4/8/8/8/8/8/8/R3K2R b KQ - 0 1', ['d8c7', 'e1c1', 'c7b6', 'd1d6'])).toEqual([
      'k',
      'k',
      'k',
      'r',
    ]);
  });

  it('ô đi không có quân thì undefined', () => {
    expect(movedPieces('8/8/8/8/8/8/8/K6k b - - 0 1', ['e2e4'])).toBeUndefined();
  });
});

describe('parseLichessRow', () => {
  it('đọc số, chủ đề và quân của bé (nước 1, 3, …)', () => {
    expect(parseLichessRow(record())).toEqual({
      id: 'x1',
      fen: 'r5k1/5ppp/8/8/8/8/5PPP/2B3K1 w - - 0 1',
      moves: ['c1d2', 'a8a1'],
      rating: 650,
      popularity: 95,
      plays: 1200,
      themes: ['mate', 'mateIn1'],
      playerPieces: ['r'],
    });
  });

  it('dòng hỏng thì undefined', () => {
    expect(parseLichessRow(record({ Rating: 'x' }))).toBeUndefined();
    expect(parseLichessRow(record({ PuzzleId: '' }))).toBeUndefined();
    expect(parseLichessRow(record({ Moves: 'e2e4' }))).toBeUndefined();
    expect(parseLichessRow({})).toBeUndefined();
  });

  it('thiếu cột chủ đề thì danh sách rỗng', () => {
    const rest = record();
    delete rest.Themes;
    expect(parseLichessRow(rest)?.themes).toEqual([]);
  });
});

describe('lọc', () => {
  it('usable: đủ phổ biến, đủ lượt chơi, 1–4 nước của bé', () => {
    expect(usable(row())).toBe(true);
    expect(usable(row({ popularity: 79 }))).toBe(false);
    expect(usable(row({ plays: 499 }))).toBe(false);
    expect(usable(row({ playerPieces: [] }))).toBe(false);
    expect(usable(row({ playerPieces: ['r', 'r', 'r', 'r'] }))).toBe(true);
    expect(usable(row({ playerPieces: ['r', 'r', 'r', 'r', 'r'] }))).toBe(false);
  });

  it('matchesRegion: khoảng Rating, chủ đề, quân của vùng học quân', () => {
    const rook = REGION_THEMES['chess-r1']!;
    expect(matchesRegion(row(), rook)).toBe(true);
    expect(matchesRegion(row({ rating: 901 }), rook)).toBe(false);
    expect(matchesRegion(row({ rating: 399 }), rook)).toBe(false);
    expect(matchesRegion(row({ playerPieces: ['r', 'q'] }), rook)).toBe(false);
    const mate = REGION_THEMES['chess-r7']!;
    expect(matchesRegion(row(), mate)).toBe(true);
    expect(matchesRegion(row({ themes: ['fork'] }), mate)).toBe(false);
  });

  it('REGION_THEMES có đủ 10 vùng cờ vua, khoảng Rating hợp lệ, mỗi vùng lọc theo quân hoặc chủ đề', () => {
    expect(Object.keys(REGION_THEMES)).toEqual(Array.from({ length: 10 }, (_, i) => `chess-r${i + 1}`));
    for (const rule of Object.values(REGION_THEMES)) {
      expect(rule.rating[0]).toBeLessThan(rule.rating[1]);
      expect(Boolean(rule.piece) !== Boolean(rule.themes?.length)).toBe(true);
    }
  });

  it('goalOf theo chủ đề', () => {
    expect(goalOf(['mateIn2'])).toBe('mate');
    expect(goalOf(['mate'])).toBe('mate');
    expect(goalOf(['promotion'])).toBe('promote');
    expect(goalOf(['equality'])).toBe('draw');
    expect(goalOf(['defensiveMove'])).toBe('escape');
    expect(goalOf(['fork'])).toBe('win-material');
  });

  it('toBoardPuzzle: mã theo vùng, đối phương đi trước, explainVi rỗng, ghi nguồn Lichess', () => {
    expect(toBoardPuzzle(row(), 'chess-r1')).toEqual({
      id: 'chess-r1-lichess-x1',
      fen: 'r5k1/5ppp/8/8/8/8/5PPP/2B3K1 w - - 0 1',
      moves: ['c1d2', 'a8a1'],
      opponentFirst: true,
      goal: 'mate',
      explainVi: '',
      source: { kind: 'lichess', id: 'x1', rating: 650, themes: ['mate', 'mateIn1'] },
    });
  });
});

describe('readLichessCsv', () => {
  it('đọc luồng .zst thành bản ghi theo dòng tiêu đề (cả ô trong ngoặc kép)', async () => {
    const records = await collect(readLichessCsv(ZST));
    expect(records).toHaveLength(15);
    expect(records[0]).toMatchObject({ PuzzleId: '00a01', Moves: 'c1d2 a8a1', Rating: '650', OpeningTags: '' });
    expect(records.at(-1)!.OpeningTags).toBe('Ô có "ngoặc", phẩy');
  });

  it('bỏ dòng trống, chữ nhiều byte vắt qua hai khúc vẫn đúng', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'lichess-'));
    try {
      // Dòng dài > 64 KB (một khúc của luồng) để chữ "ữ" có thể rơi đúng chỗ cắt khúc
      const long = 'ữ'.repeat(70_000);
      const path = join(dir, 'a.csv.zst');
      writeFileSync(path, zstdCompressSync(`${HEADER}\r\n\r\n1,${long}\r\n2,cuối`));
      expect(await collect(readLichessCsv(path))).toEqual([
        { ...EMPTY, PuzzleId: '1', FEN: long },
        { ...EMPTY, PuzzleId: '2', FEN: 'cuối' },
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('dòng tiêu đề thiếu cột của kho Lichess thì báo lỗi', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'lichess-'));
    try {
      const path = join(dir, 'b.csv.zst');
      writeFileSync(path, zstdCompressSync('00a01,fen,c1d2 a8a1,650\n'));
      await expect(collect(readLichessCsv(path))).rejects.toThrow(/thiếu cột PuzzleId, FEN, Moves/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('file không có hoặc không phải zstd thì báo lỗi', async () => {
    await expect(collect(readLichessCsv(join(FIXTURES, 'không-có.zst')))).rejects.toThrow(/ENOENT/);
    await expect(collect(readLichessCsv(join(FIXTURES, 'lichess-puzzles.csv')))).rejects.toThrow();
  });
});

describe('pickPuzzles', () => {
  const ids = (list: BoardPuzzle[] | undefined) => list?.map((p) => p.source.kind === 'lichess' && p.source.id);

  it('mọi vùng: lọc theo vùng, câu khớp nhiều vùng vào vùng đứng trước, lấy cả câu Trắng và Đen giải', async () => {
    const result = await pickPuzzles(readLichessCsv(ZST), {
      regions: Object.keys(REGION_THEMES),
      perRegion: 2,
      existing: [],
    });
    expect(result.read).toBe(15);
    expect(result.skipped).toBe(2);
    expect(Object.fromEntries(Object.entries(result.added).map(([r, list]) => [r, ids(list)]))).toEqual({
      'chess-r1': ['00a01', '00a02'],
      'chess-r2': [],
      'chess-r3': [],
      'chess-r4': ['00a11'],
      'chess-r5': [],
      'chess-r6': ['00a07', '00a08'],
      // 00a01 cũng là chiếu hết 1 nước nhưng đã vào vùng 1
      'chess-r7': ['00a12'],
      // 00a10 khớp vùng 8 nhưng vùng đã đủ 2 câu
      'chess-r8': ['00a05', '00a09'],
      'chess-r9': ['00a06'],
      'chess-r10': [],
    });
    // 00a01: FEN Trắng đi (đối phương), Đen giải; 00a02 ngược lại
    const [black, white] = result.added['chess-r1']!;
    expect([black!.fen.split(' ')[1], white!.fen.split(' ')[1]]).toEqual(['w', 'b']);
    expect(result.added['chess-r8']!.map((p) => p.goal)).toEqual(['draw', 'win-material']);
  });

  it('một vùng: câu chưa dùng ở vùng khác vẫn lấy được, xếp theo Rating', async () => {
    const result = await pickPuzzles(readLichessCsv(ZST), { regions: ['chess-r7'], perRegion: 5, existing: [] });
    expect(ids(result.added['chess-r7'])).toEqual(['00a01', '00a02', '00a12']);
  });

  it('dừng đọc khi mọi vùng đã đủ; câu đã có không lấy lại và được tính vào số câu của vùng', async () => {
    const first = await pickPuzzles(readLichessCsv(ZST), { regions: ['chess-r1'], perRegion: 1, existing: [] });
    expect(first.read).toBe(1);
    const existing = [...first.added['chess-r1']!, { ...first.added['chess-r1']![0]!, id: 'self-1' }];
    const second = await pickPuzzles(readLichessCsv(ZST), { regions: ['chess-r1'], perRegion: 2, existing });
    expect(ids(second.added['chess-r1'])).toEqual(['00a02']);
    const full = await pickPuzzles(readLichessCsv(ZST), { regions: ['chess-r1'], perRegion: 1, existing });
    expect([full.read, full.added['chess-r1']]).toEqual([0, []]);
  });

  it('câu tự soạn có sẵn không ảnh hưởng', async () => {
    const self: BoardPuzzle = { ...toBoardPuzzle(row(), 'chess-r1'), id: 'chess-r1-self-1' };
    self.source = { kind: 'self', author: 'nhóm' };
    const result = await pickPuzzles(readLichessCsv(ZST), { regions: ['chess-r1'], perRegion: 1, existing: [self] });
    expect(ids(result.added['chess-r1'])).toEqual(['00a01']);
  });
});

describe('mergePuzzles', () => {
  it('nối câu mới sau câu có sẵn, giữ khoá khác của file', () => {
    const old = toBoardPuzzle(row(), 'chess-r1');
    const added = toBoardPuzzle(row({ id: 'x2' }), 'chess-r7');
    expect(mergePuzzles({ status: 'draft', puzzles: [old] }, { 'chess-r7': [added] })).toEqual({
      status: 'draft',
      puzzles: [old, added],
    });
  });
});
