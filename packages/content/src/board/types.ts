import type { BoardIsland, BoardRegion, Level, RegionStatus } from '../types.js';

/**
 * Kiểu dữ liệu nội dung của đảo cờ (spec `chess` design §3.3), đọc từ `data/board/<đảo>/*.json`. Thế cờ ghi bằng FEN, nước đi
 * bằng UCI (`e2e4`, `e7e8q`; cờ tướng `h2e2`), design §3.2.
 */

/** Cỡ bàn nhỏ (4 × 4…6 × 6, CH-Q15) của Tập Đi Quân / Nhận Mặt Quân; thiếu là bàn đầy đủ. */
export type BoardSize = 4 | 5 | 6;

/**
 * Mã quân, chữ thường (design §3.5): cờ vua `k q r b n p`; cờ tướng `k a b r n c p` khớp thư viện cờ tướng. Cùng chữ ở hai
 * loại cờ là cùng vai (Vua / Tướng, Xe, Mã, Tốt; `b` là Tượng cả hai bên).
 */
export type PieceCode = 'k' | 'q' | 'r' | 'b' | 'n' | 'p' | 'a' | 'c';

/** Mức máy đối thủ 1–6 (CH-Q12: Mầm 1–2, Chồi 1–4, Cây 1–6; bảng mức ở design §5.3). */
export type AiLevel = 1 | 2 | 3 | 4 | 5 | 6;

/** Một bước của bài học: nhân vật nói, bàn hiện thế `fen`, có thể chờ bé đi một nước trong `expect` rồi mới sang bước sau. */
export interface BoardLessonStep {
  sayVi: string;
  fen: string;
  size?: BoardSize;
  /** Ô được tô sáng (`e4`…). */
  highlight?: string[];
  /** Nước UCI bé phải đi để sang bước sau; thiếu thì bước tự sang. */
  expect?: string[];
  /** Quân được giới thiệu ở bước này (đọc tên quân). */
  piece?: PieceCode;
}

/** Bài học của màn 1 (`lessons.json`). */
export interface BoardLesson {
  id: string;
  steps: BoardLessonStep[];
}

/** Một bài tập đi (`drills.json`): `find` là Nhận Mặt Quân, `collect` là Tập Đi Quân. */
export interface BoardDrill {
  id: string;
  mode: 'find' | 'collect';
  /** Thiếu = bàn đầy đủ. */
  size?: BoardSize;
  fen: string;
  /** `find`: quân cần chạm (mã quân); `collect`: ô đặt sao, đi hết sao là xong. */
  target: PieceCode | string[];
  /** Số nước tối đa để chấm sao (`collect`); thiếu = không chấm theo số nước, chỉ theo nước sai. */
  par?: number;
}

/** Nguồn của câu đố: Lichess (CC0, CH-Q25) hoặc tự soạn (cờ tướng, qua `board-verify`). */
export type BoardPuzzleSource =
  { kind: 'lichess'; id: string; rating: number; themes: string[] } | { kind: 'self'; author: string };

/** Một câu đố (`puzzles.json`). */
export interface BoardPuzzle {
  id: string;
  /** Thế TRƯỚC nước đầu của đối phương nếu `opponentFirst`. */
  fen: string;
  /** UCI; nếu `opponentFirst` thì nước 0 là của đối phương (dạng Lichess), sau đó xen kẽ người chơi / đối phương. */
  moves: string[];
  opponentFirst: boolean;
  goal: 'mate' | 'win-material' | 'escape' | 'promote' | 'draw';
  /** Lời giải thích (AI viết, chủ sản phẩm duyệt). */
  explainVi: string;
  source: BoardPuzzleSource;
}

/** Một thế cờ đánh với máy (`duels.json`): Ván nhỏ, thế cuối của màn trùm cờ. */
export interface BoardDuel {
  id: string;
  fen: string;
  /** Mức máy theo nhóm tuổi (trong khoảng CH-Q12). Hạt không đánh với máy. */
  ai: { mam: AiLevel; choi: AiLevel; cay: AiLevel };
  /** Mục tiêu của thế rút gọn; thiếu = thắng ván. */
  goal?: 'win' | 'promote' | 'survive';
  introVi: string;
}

/** File vùng của một đảo cờ (`data/board/<đảo>/regions.json`). */
export interface BoardIslandFile {
  island: BoardIsland;
  status: RegionStatus;
  regions: BoardRegion[];
}

/** File bài học của một đảo cờ (`data/board/<đảo>/lessons.json`). */
export interface BoardLessonsFile {
  status: RegionStatus;
  lessons: BoardLesson[];
}

/** File bài tập đi của một đảo cờ (`data/board/<đảo>/drills.json`). */
export interface BoardDrillsFile {
  status: RegionStatus;
  drills: BoardDrill[];
}

/** File câu đố của một đảo cờ (`data/board/<đảo>/puzzles.json`); công cụ Lichess (việc 10.1) ghi vào file của cờ vua. */
export interface BoardPuzzlesFile {
  status: RegionStatus;
  puzzles: BoardPuzzle[];
}

/** File thế cờ đánh với máy của một đảo cờ (`data/board/<đảo>/duels.json`). */
export interface BoardDuelsFile {
  status: RegionStatus;
  duels: BoardDuel[];
}

/**
 * Một màn của góc cờ Hạt (design §8): mã `chess-hat-l<n>` / `xiangqi-hat-l<n>`, trò `pieces` (đợt `find`) hoặc `moves` (bàn
 * nhỏ); `lesson`, `drills` trỏ vào file của đảo cùng loại cờ. Thiếu `status` là `reviewed`, như vùng.
 */
export interface BoardHatLevel extends Level {
  status?: RegionStatus;
}

/** File góc cờ Hạt (`data/board/hat.json`): mỗi loại cờ một dải màn. */
export interface BoardHatFile {
  status: RegionStatus;
  chess: BoardHatLevel[];
  xiangqi: BoardHatLevel[];
}
