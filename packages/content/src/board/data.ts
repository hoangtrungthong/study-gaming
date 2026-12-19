import chessLessons from '../../data/board/chess/lessons.json' with { type: 'json' };
import chessDrills from '../../data/board/chess/drills.json' with { type: 'json' };
import chessPuzzles from '../../data/board/chess/puzzles.json' with { type: 'json' };
import chessDuels from '../../data/board/chess/duels.json' with { type: 'json' };
import xiangqiLessons from '../../data/board/xiangqi/lessons.json' with { type: 'json' };
import xiangqiDrills from '../../data/board/xiangqi/drills.json' with { type: 'json' };
import xiangqiPuzzles from '../../data/board/xiangqi/puzzles.json' with { type: 'json' };
import xiangqiDuels from '../../data/board/xiangqi/duels.json' with { type: 'json' };
import hatData from '../../data/board/hat.json' with { type: 'json' };
import { BOARD_ISLANDS } from '../islands.js';
import { boardIslandFiles, draftRegionsShown } from '../regions.js';
import type { BoardIsland, Level } from '../types.js';
import type {
  BoardDrill,
  BoardDrillsFile,
  BoardDuel,
  BoardDuelsFile,
  BoardHatFile,
  BoardHatLevel,
  BoardIslandFile,
  BoardLesson,
  BoardLessonsFile,
  BoardPuzzle,
  BoardPuzzlesFile,
} from './types.js';

/**
 * Nạp dữ liệu của đảo cờ (spec `chess` design §3.1): 5 file mỗi đảo (`regions`, `lessons`, `drills`, `puzzles`, `duels`) và
 * `hat.json` của góc cờ Hạt. File vùng đọc ở `regions.ts` (máy chủ nhập `regions.ts`, không được nhập `board/`); file này
 * dùng lại `boardIslandFiles`. Kiểm nội dung (`validate.ts`) là việc 5.2.
 */

/** Dữ liệu của một đảo cờ: 5 file. */
export interface BoardIslandData {
  regions: BoardIslandFile;
  lessons: BoardLessonsFile;
  drills: BoardDrillsFile;
  puzzles: BoardPuzzlesFile;
  duels: BoardDuelsFile;
}

/** Dữ liệu đóng gói của hai đảo cờ. */
export const boardData: Readonly<Record<BoardIsland, BoardIslandData>> = {
  chess: {
    regions: boardIslandFiles.chess,
    lessons: chessLessons as BoardLessonsFile,
    drills: chessDrills as BoardDrillsFile,
    puzzles: chessPuzzles as BoardPuzzlesFile,
    duels: chessDuels as BoardDuelsFile,
  },
  xiangqi: {
    regions: boardIslandFiles.xiangqi,
    lessons: xiangqiLessons as BoardLessonsFile,
    drills: xiangqiDrills as BoardDrillsFile,
    puzzles: xiangqiPuzzles as BoardPuzzlesFile,
    duels: xiangqiDuels as BoardDuelsFile,
  },
};

/** File góc cờ Hạt đóng gói. */
export const boardHat: BoardHatFile = hatData as BoardHatFile;

const byId = <T extends { id: string }>(list: readonly T[], id: string | undefined): T | undefined =>
  id === undefined ? undefined : list.find((x) => x.id === id);

const allById = <T extends { id: string }>(list: readonly T[], ids: readonly string[] | undefined): T[] =>
  (ids ?? []).flatMap((id) => byId(list, id) ?? []);

/** Bài học theo id trong file của đảo; không có thì `undefined`. */
export function boardLesson(
  island: BoardIsland,
  id: string | undefined,
  data: Record<BoardIsland, BoardIslandData> = boardData,
): BoardLesson | undefined {
  return byId(data[island].lessons.lessons, id);
}

/** Bài tập đi theo id. */
export function boardDrill(
  island: BoardIsland,
  id: string | undefined,
  data: Record<BoardIsland, BoardIslandData> = boardData,
): BoardDrill | undefined {
  return byId(data[island].drills.drills, id);
}

/** Câu đố theo id. */
export function boardPuzzle(
  island: BoardIsland,
  id: string | undefined,
  data: Record<BoardIsland, BoardIslandData> = boardData,
): BoardPuzzle | undefined {
  return byId(data[island].puzzles.puzzles, id);
}

/** Thế cờ đánh với máy theo id. */
export function boardDuel(
  island: BoardIsland,
  id: string | undefined,
  data: Record<BoardIsland, BoardIslandData> = boardData,
): BoardDuel | undefined {
  return byId(data[island].duels.duels, id);
}

/** Nội dung cờ của một màn (vùng hoặc góc Hạt), theo thứ tự id trong màn; id không có trong file thì bỏ (5.2 báo lỗi). */
export interface BoardLevelContent {
  lesson?: BoardLesson;
  drills: BoardDrill[];
  puzzles: BoardPuzzle[];
  duel?: BoardDuel;
}

/** Tra mọi id cờ của màn (`lesson`, `drills`, `puzzles`, `duel`) trong file của đảo. */
export function boardLevelContent(
  island: BoardIsland,
  level: Level,
  data: Record<BoardIsland, BoardIslandData> = boardData,
): BoardLevelContent {
  const out: BoardLevelContent = {
    drills: allById(data[island].drills.drills, level.drills),
    puzzles: allById(data[island].puzzles.puzzles, level.puzzles),
  };
  const lesson = boardLesson(island, level.lesson, data);
  if (lesson) out.lesson = lesson;
  const duel = boardDuel(island, level.duel, data);
  if (duel) out.duel = duel;
  return out;
}

/** Người chơi thấy: đã duyệt (thiếu `status` là `reviewed`), hoặc đang xem trước bản nháp (`showDraftRegions`). */
const shown = (status: string | undefined) => draftRegionsShown() || (status ?? 'reviewed') === 'reviewed';

/** Dải màn góc cờ Hạt người chơi thấy của một loại cờ: file `hat.json` và từng màn phải đã duyệt, trừ khi xem trước. */
export function hatLevels(island: BoardIsland, file: BoardHatFile = boardHat): BoardHatLevel[] {
  return shown(file.status) ? file[island].filter((l) => shown(l.status)) : [];
}

/** Màn góc cờ Hạt (`chess-hat-l1`…) người chơi mở được, kèm loại cờ; màn `draft` (không xem trước) thì `undefined`. */
export function findHatLevel(
  levelId: string,
  file: BoardHatFile = boardHat,
): { island: BoardIsland; level: BoardHatLevel } | undefined {
  for (const island of BOARD_ISLANDS) {
    const level = hatLevels(island, file).find((l) => l.id === levelId);
    if (level) return { island, level };
  }
  return undefined;
}
