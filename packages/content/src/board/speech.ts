import { BOARD_ISLANDS } from '../islands.js';
import { viSegment } from '../speech.js';
import type { BoardIsland, PieceLang, SpeechSegment } from '../types.js';
import { boardData, type BoardIslandData } from './data.js';
import { pieceName, pieceReading, piecesOf, type PieceSide } from './pieces.js';
import type { PieceCode } from './types.js';

/**
 * Câu đọc của đảo cờ (spec `chess` design §11): tên quân và lời của dữ liệu cờ, để `pnpm speech-list` tạo sẵn âm thanh.
 * `speech.ts` không nhập file này (máy chủ không được nhập `board/`, design §1); `scripts/export-speech-list.ts` nhập rồi đưa
 * vào `collectSpeech` qua `ExtraSpeech.board`.
 */

const PIECE_LANGS: readonly PieceLang[] = ['en', 'ja'];
const SIDES: readonly PieceSide[] = ['w', 'b'];

/**
 * Đoạn đọc tên một quân theo `pieceLabel`: cờ vua chỉ tên ngoại ngữ (CH-4); cờ tướng tên Việt (giọng Việt) rồi tên ngoại ngữ,
 * "Xe – Chariot" (CH-Q6). Tiếng Nhật đọc theo kana.
 */
export function pieceSegments(
  island: BoardIsland,
  code: PieceCode,
  lang: PieceLang,
  side: PieceSide = 'w',
): SpeechSegment[] {
  const foreign: SpeechSegment = { lang, text: pieceReading(island, code, lang, side) };
  return island === 'chess' ? [foreign] : [viSegment(pieceName(island, code, 'vi')), foreign];
}

/**
 * Tên mọi quân của hai loại cờ: tên Việt (lời giải thích của cờ vua, nửa đầu tên quân cờ tướng), tên tiếng Anh, tên tiếng
 * Nhật của cả hai bên (Tướng, Tốt cờ tướng khác tên ở hai bên). Gom cả tên cờ tướng còn nháp để chủ sản phẩm nghe khi duyệt.
 */
export function pieceNameSpeech(): SpeechSegment[] {
  return BOARD_ISLANDS.flatMap((island) =>
    piecesOf(island).flatMap((code) => [
      viSegment(pieceName(island, code, 'vi')),
      ...PIECE_LANGS.flatMap((lang) =>
        SIDES.map((side): SpeechSegment => ({ lang, text: pieceReading(island, code, lang, side) })),
      ),
    ]),
  );
}

/**
 * Lời trong dữ liệu của hai đảo cờ: tên vùng, lời từng bước bài học (`sayVi`), giải thích câu đố (`explainVi`), lời mở thế
 * đánh với máy (`introVi`). Gom cả file còn `draft`, như file chữ cái, để chủ sản phẩm nghe khi duyệt.
 */
export function boardDataSpeech(data: Readonly<Record<BoardIsland, BoardIslandData>> = boardData): SpeechSegment[] {
  return BOARD_ISLANDS.flatMap((island) => {
    const d = data[island];
    return [
      ...d.regions.regions.map((r) => r.titleVi),
      ...d.lessons.lessons.flatMap((l) => l.steps.map((s) => s.sayVi)),
      ...d.puzzles.puzzles.map((p) => p.explainVi),
      ...d.duels.duels.map((x) => x.introVi),
    ].map(viSegment);
  });
}

/** Mọi đoạn của đảo cờ cho danh sách âm thanh tạo sẵn (`ExtraSpeech.board`). */
export function boardSpeech(data: Readonly<Record<BoardIsland, BoardIslandData>> = boardData): SpeechSegment[] {
  return [...pieceNameSpeech(), ...boardDataSpeech(data)];
}
