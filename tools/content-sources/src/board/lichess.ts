/**
 * Lọc câu đố cờ vua từ kho câu đố Lichess (CC0, https://database.lichess.org/#puzzles) cho đảo Cờ Vua (spec `chess`
 * design §10.1, CH-Q25). File `lichess_db_puzzle.csv.zst` nén ≈ 250 MB, giải nén gần 1 GB: đọc theo luồng bằng
 * `zlib.createZstdDecompress` của Node 22 (không thêm thư viện), dừng đọc khi mọi vùng đã đủ câu.
 */
import { createReadStream } from 'node:fs';
import { StringDecoder } from 'node:string_decoder';
import { createZstdDecompress } from 'node:zlib';
import { parseCsv } from '../csv';

// TODO(chess việc 1.1): đổi sang kiểu `BoardPuzzle` của `@study/content` (packages/content/src/board/types.ts) khi việc 1
// của spec chess đã merge; kiểu dưới đây chép đúng design §3.3.
export interface BoardPuzzle {
  id: string;
  /** Thế TRƯỚC nước đầu của đối phương (`opponentFirst`). */
  fen: string;
  /** UCI; nước 0 là của đối phương (dạng Lichess), sau đó xen kẽ người chơi / đối phương. */
  moves: string[];
  opponentFirst: boolean;
  goal: 'mate' | 'win-material' | 'escape' | 'promote' | 'draw';
  /** Lời giải thích; lệnh lọc để rỗng, bước AI viết (việc 10.2) điền sau. */
  explainVi: string;
  source: { kind: 'lichess'; id: string; rating: number; themes: string[] } | { kind: 'self'; author: string };
}

/** `data/board/chess/puzzles.json`. Giữ nguyên mọi khoá khác của file khi ghi lại. */
export interface PuzzleFile {
  puzzles: BoardPuzzle[];
  [key: string]: unknown;
}

/** Quân cờ vua theo chữ thường của FEN. */
export type ChessPiece = 'k' | 'q' | 'r' | 'b' | 'n' | 'p';

export interface RegionRule {
  titleVi: string;
  /** Khoảng `Rating` của Lichess, tính cả hai đầu. */
  rating: [number, number];
  /** Câu có ít nhất một chủ đề trong danh sách. */
  themes?: string[];
  /** Vùng học quân: mọi nước của bé đều do quân này đi. */
  piece?: ChessPiece;
}

/**
 * Vùng → điều kiện lọc (CH-Q9: thứ tự 10 vùng cờ vua). Khoảng `Rating` và chủ đề của vùng 4, 8 là **đề xuất**, chờ chủ sản
 * phẩm duyệt cùng bảng duyệt vùng. Một câu khớp nhiều vùng thì vào vùng đứng trước.
 */
export const REGION_THEMES: Record<string, RegionRule> = {
  'chess-r1': { titleVi: 'Xe', rating: [400, 900], piece: 'r' },
  'chess-r2': { titleVi: 'Tượng', rating: [400, 900], piece: 'b' },
  'chess-r3': { titleVi: 'Hậu', rating: [400, 900], piece: 'q' },
  'chess-r4': { titleVi: 'Vua & chiếu', rating: [400, 1000], piece: 'k' },
  'chess-r5': { titleVi: 'Mã', rating: [400, 1000], piece: 'n' },
  'chess-r6': { titleVi: 'Tốt', rating: [400, 1000], piece: 'p' },
  'chess-r7': { titleVi: 'Chiếu hết', rating: [400, 1100], themes: ['mateIn1', 'mateIn2'] },
  'chess-r8': { titleVi: 'Nhập thành & hoà', rating: [400, 1200], themes: ['castling', 'equality'] },
  'chess-r9': { titleVi: 'Chiến thuật', rating: [600, 1400], themes: ['fork', 'pin', 'skewer'] },
  'chess-r10': {
    titleVi: 'Tàn cuộc',
    rating: [600, 1400],
    themes: ['endgame', 'pawnEndgame', 'rookEndgame', 'bishopEndgame', 'knightEndgame', 'queenEndgame'],
  },
};

/** Câu được nhiều người chơi và đánh giá tốt (design §10.1). */
export const MIN_POPULARITY = 80;
export const MIN_PLAYS = 500;
/** Số nước tối đa của bé trong một câu. */
export const MAX_PLAYER_MOVES = 4;
export const DEFAULT_PER_REGION = 40;

/** Một dòng của kho Lichess đã đọc. */
export interface LichessRow {
  id: string;
  fen: string;
  moves: string[];
  rating: number;
  popularity: number;
  plays: number;
  themes: string[];
  /** Quân (chữ thường) đi ở từng nước bé phải đi (nước 1, 3, …). */
  playerPieces: ChessPiece[];
}

const FILES = 'abcdefgh';

/**
 * Quân đi ở từng nước, tính bằng cách bày quân theo FEN rồi đi lần lượt (chỉ dời quân, không kiểm luật: kho Lichess đã
 * đúng luật). Ô đi không có quân thì trả `undefined`.
 */
export function movedPieces(fen: string, moves: readonly string[]): ChessPiece[] | undefined {
  const board = new Map<string, string>();
  fen
    .split(' ')[0]!
    .split('/')
    .forEach((row, i) => {
      let file = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) file += Number(ch);
        else board.set(`${FILES[file++]}${8 - i}`, ch);
      }
    });

  const pieces: ChessPiece[] = [];
  for (const uci of moves) {
    const [from, to, promotion] = [uci.slice(0, 2), uci.slice(2, 4), uci[4]];
    const piece = board.get(from);
    if (!piece) return undefined;
    const type = piece.toLowerCase() as ChessPiece;
    board.delete(from);
    // Tốt ăn chéo vào ô trống là bắt tốt qua đường: tốt bị ăn đứng cạnh ô xuất phát
    if (type === 'p' && from[0] !== to[0] && !board.has(to)) board.delete(`${to[0]}${from[1]}`);
    // Nhập thành: UCI chỉ ghi nước của Vua, Xe nhảy sang ô bên kia Vua
    if (type === 'k' && Math.abs(FILES.indexOf(from[0]!) - FILES.indexOf(to[0]!)) === 2) {
      const kingSide = to[0] === 'g';
      const rookFrom = `${kingSide ? 'h' : 'a'}${from[1]}`;
      board.set(`${kingSide ? 'f' : 'd'}${from[1]}`, board.get(rookFrom)!);
      board.delete(rookFrom);
    }
    const white = piece === piece.toUpperCase();
    board.set(to, promotion ? (white ? promotion.toUpperCase() : promotion) : piece);
    pieces.push(type);
  }
  return pieces;
}

/** Đọc một bản ghi CSV của kho Lichess; dòng hỏng (số sai, nước đi không có quân) trả `undefined`. */
export function parseLichessRow(record: Record<string, string>): LichessRow | undefined {
  const moves = (record.Moves ?? '').split(' ').filter(Boolean);
  const [rating, popularity, plays] = [record.Rating, record.Popularity, record.NbPlays].map(Number) as [
    number,
    number,
    number,
  ];
  const pieces = movedPieces(record.FEN ?? '', moves);
  if (!record.PuzzleId || !pieces || ![rating, popularity, plays].every(Number.isFinite)) return undefined;
  return {
    id: record.PuzzleId,
    fen: record.FEN!,
    moves,
    rating,
    popularity,
    plays,
    themes: (record.Themes ?? '').split(' ').filter(Boolean),
    playerPieces: pieces.filter((_, i) => i % 2 === 1),
  };
}

/**
 * Điều kiện chung của mọi vùng: đủ phổ biến, đủ lượt chơi, 1–4 nước của bé. Không lọc theo bên đi: câu Trắng giải và câu
 * Đen giải đều lấy, app xoay bàn cho bên giải ở dưới (CH-Q36).
 */
export function usable(row: LichessRow): boolean {
  const count = row.playerPieces.length;
  return row.popularity >= MIN_POPULARITY && row.plays >= MIN_PLAYS && count >= 1 && count <= MAX_PLAYER_MOVES;
}

export function matchesRegion(row: LichessRow, rule: RegionRule): boolean {
  const [min, max] = rule.rating;
  if (row.rating < min || row.rating > max) return false;
  if (rule.themes && !rule.themes.some((t) => row.themes.includes(t))) return false;
  return !rule.piece || row.playerPieces.every((p) => p === rule.piece);
}

/** Mục tiêu theo chủ đề Lichess (**đề xuất**, chủ sản phẩm duyệt cùng bảng duyệt); không có chủ đề riêng = hơn quân. */
export function goalOf(themes: readonly string[]): BoardPuzzle['goal'] {
  if (themes.some((t) => /^mate(In\d+)?$/.test(t))) return 'mate';
  if (themes.includes('promotion')) return 'promote';
  if (themes.includes('equality')) return 'draw';
  if (themes.includes('defensiveMove')) return 'escape';
  return 'win-material';
}

/** Mã câu: `<vùng>-lichess-<PuzzleId>`, để người soạn biết câu được lọc cho vùng nào. */
export const puzzleId = (region: string, lichessId: string) => `${region}-lichess-${lichessId}`;

export function toBoardPuzzle(row: LichessRow, region: string): BoardPuzzle {
  return {
    id: puzzleId(region, row.id),
    fen: row.fen,
    moves: row.moves,
    opponentFirst: true,
    goal: goalOf(row.themes),
    explainVi: '',
    source: { kind: 'lichess', id: row.id, rating: row.rating, themes: row.themes },
  };
}

/** Tách luồng byte thành từng dòng chữ UTF-8 (chữ nhiều byte có thể nằm vắt qua hai khúc). */
async function* splitLines(chunks: AsyncIterable<Buffer>): AsyncGenerator<string> {
  const decoder = new StringDecoder('utf8');
  let rest = '';
  for await (const chunk of chunks) {
    const lines = (rest + decoder.write(chunk)).split('\n');
    rest = lines.pop()!;
    yield* lines;
  }
  rest += decoder.end();
  if (rest) yield rest;
}

/** Cột lệnh lọc cần; file thiếu cột (không có dòng tiêu đề, file khác) thì dừng thay vì bỏ hết dòng. */
const REQUIRED_COLUMNS = ['PuzzleId', 'FEN', 'Moves', 'Rating', 'Popularity', 'NbPlays', 'Themes'];

/**
 * Đọc file `.csv.zst` của Lichess thành từng bản ghi theo dòng tiêu đề. Kho Lichess không có ô xuống dòng nên tách theo
 * dòng rồi đọc bằng `csv.ts`. Ngừng lặp giữa chừng thì đóng file.
 */
export async function* readLichessCsv(path: string): AsyncGenerator<Record<string, string>> {
  const file = createReadStream(path);
  const unzip = createZstdDecompress();
  // `pipe` không chuyển lỗi đọc file sang luồng giải nén: chuyển tay để vòng lặp bên dưới ném lỗi
  file.on('error', (error) => unzip.destroy(error));
  file.pipe(unzip);
  let header: string[] | undefined;
  try {
    for await (const line of splitLines(unzip)) {
      const cells = parseCsv(line)[0];
      if (!cells) continue;
      if (!header) {
        header = cells.map((c) => c.trim());
        const missing = REQUIRED_COLUMNS.filter((c) => !header!.includes(c));
        if (missing.length)
          throw new Error(`${path}: thiếu cột ${missing.join(', ')} ở dòng tiêu đề (không phải kho Lichess?)`);
        continue;
      }
      yield Object.fromEntries(header.map((name, i) => [name, (cells[i] ?? '').trim()]));
    }
  } finally {
    file.destroy();
    unzip.destroy();
  }
}

export interface PickOptions {
  /** Vùng cần lọc, theo thứ tự ưu tiên. */
  regions: readonly string[];
  /** Số câu Lichess mỗi vùng cần có, tính cả câu đã có trong file. */
  perRegion: number;
  /** Câu đã có trong `puzzles.json`: không lấy lại câu Lichess đã có, vùng đã đủ thì bỏ qua. */
  existing: readonly BoardPuzzle[];
}

export interface PickResult {
  /** Câu mới theo vùng, mỗi vùng xếp theo `Rating` tăng dần. */
  added: Record<string, BoardPuzzle[]>;
  /** Số dòng đã đọc (dừng sớm khi mọi vùng đủ). */
  read: number;
  /** Dòng hỏng bị bỏ. */
  skipped: number;
}

/** Chọn câu cho từng vùng theo thứ tự dòng của kho (mã câu Lichess ngẫu nhiên nên thứ tự này không thiên về độ khó). */
export async function pickPuzzles(
  records: AsyncIterable<Record<string, string>>,
  options: PickOptions,
): Promise<PickResult> {
  const used = new Set(options.existing.flatMap((p) => (p.source.kind === 'lichess' ? [p.source.id] : [])));
  const need = new Map(
    options.regions.map((region) => {
      const have = options.existing.filter((p) => p.id.startsWith(`${region}-lichess-`)).length;
      return [region, Math.max(0, options.perRegion - have)];
    }),
  );
  const rows: Record<string, LichessRow[]> = Object.fromEntries(options.regions.map((r) => [r, []]));
  let read = 0;
  let skipped = 0;
  const full = () => [...need.values()].every((n) => n === 0);

  for await (const record of records) {
    if (full()) break;
    read++;
    const row = parseLichessRow(record);
    if (!row) {
      skipped++;
      continue;
    }
    if (used.has(row.id) || !usable(row)) continue;
    const region = options.regions.find((r) => need.get(r)! > 0 && matchesRegion(row, REGION_THEMES[r]!));
    if (!region) continue;
    rows[region]!.push(row);
    need.set(region, need.get(region)! - 1);
    used.add(row.id);
  }

  const added = Object.fromEntries(
    Object.entries(rows).map(([region, list]) => [
      region,
      list.sort((a, b) => a.rating - b.rating).map((row) => toBoardPuzzle(row, region)),
    ]),
  );
  return { added, read, skipped };
}

/** Nối câu mới vào cuối file, không đổi câu có sẵn. */
export function mergePuzzles(file: PuzzleFile, added: Record<string, BoardPuzzle[]>): PuzzleFile {
  return { ...file, puzzles: [...file.puzzles, ...Object.values(added).flat()] };
}
