import type { AgeGroup } from '@study/content';
import type { AssembleConfig } from './assemble/AssembleGame';
import type { BlankConfig } from './blank/BlankGame';
import type { BinaryConfig } from './binary/BinaryGame';
import type { KanjiConfig } from './kanji/KanjiGame';
import type { BossConfig } from './boss/BossGame';
import type { LibraryConfig } from './library/LibraryGame';
import type { SortConfig } from './sort/SortGame';
import type { TypingConfig } from './typing/TypingGame';
import type { NetworkOptions } from './network/NetworkGame';
import type { BugConfig } from './bug/BugGame';
import type { DialogConfig } from './dialog/DialogGame';
import type { StoryConfig } from './story/StoryGame';
import type { BakeryOptions } from './bakery/BakeryGame';

export interface RainConfig {
  /** Số hạt mưa tối đa cùng lúc. */
  maxDrops: number;
  /** Giây giữa hai lần sinh hạt mưa. */
  spawnEvery: number;
  /** Tốc độ rơi lúc đầu, tính bằng phần chiều cao khung chơi mỗi giây. */
  speed: number;
  /** Tốc độ tăng thêm mỗi phút chơi (0.3 = +30%/phút). */
  speedUpPerMinute: number;
  /** Số chậu hoa (mạng). */
  lives: number;
  /** Thời lượng một trận, giây. */
  duration: number;
}

export interface MatchConfig {
  /** Số cặp trong một màn Ghép Đôi. */
  pairs: number;
}

export const RAIN_CONFIG: Record<AgeGroup, RainConfig> = {
  hat: { maxDrops: 1, spawnEvery: 3, speed: 0.06, speedUpPerMinute: 0, lives: 5, duration: 90 },
  mam: { maxDrops: 1, spawnEvery: 3, speed: 0.06, speedUpPerMinute: 0, lives: 5, duration: 90 },
  choi: { maxDrops: 2, spawnEvery: 2.5, speed: 0.09, speedUpPerMinute: 0.2, lives: 5, duration: 75 },
  cay: { maxDrops: 3, spawnEvery: 2, speed: 0.12, speedUpPerMinute: 0.3, lives: 5, duration: 60 },
};

export const MATCH_CONFIG: Record<AgeGroup, MatchConfig> = {
  hat: { pairs: 3 },
  mam: { pairs: 3 },
  choi: { pairs: 4 },
  cay: { pairs: 5 },
};

/** Hứng Sao (G2). */
export interface StarConfig {
  rounds: number;
  /** Số sao sai rơi cùng sao đúng. */
  wrongStars: number;
  /** Tốc độ rơi, phần chiều cao khung chơi mỗi giây. */
  speed: number;
}

/** Xếp Câu (G3). */
export interface SentenceConfig {
  /** Số khối tối đa của câu dùng cho nhóm này. */
  maxChunks: number;
  sentences: number;
  /** Có thêm 1 khối nhiễu. */
  distractor: boolean;
}

/** Nghe Chọn (G4): `picture` chỉ hình, `both` hình + chữ, `text` chỉ chữ. */
export interface ListenConfig {
  options: number;
  rounds: number;
  mode: 'picture' | 'both' | 'text';
}

/** Lật Thẻ Nhớ (G5). */
export interface MemoryConfig {
  pairs: number;
  /** Mili giây trước khi úp lại hai thẻ không khớp. */
  flipBackMs: number;
}

/** Viết Lại Từ (W1): mức mặc định khi chưa có dữ liệu tiến độ. */
export type WriteLevel = 'copy' | 'recall' | 'dictation';
export interface WriteConfig {
  defaultLevel: WriteLevel;
  /** Dùng bàn phím ảo chữ to thay bàn phím máy. */
  virtualKeyboard: boolean;
}

/** Vẽ Kana (J1). */
export interface KanaConfig {
  /** Ngưỡng sai lệch, tính theo phần cạnh khung (0,2 = 20%). */
  tolerance: number;
  /** Luôn hiện mũi tên (Cây chỉ hiện sau khi vẽ sai). */
  arrowsAlways: boolean;
}

/** Đưa Bit Về Nhà (I1). */
export interface MazeConfig {
  /** Mili giây mỗi bước khi phát lại chương trình. */
  stepMs: number;
  /** Cho phép khối lặp nằm trong khối lặp. */
  nestedRepeat: boolean;
}

export const STAR_CONFIG: Record<AgeGroup, StarConfig> = {
  hat: { rounds: 5, wrongStars: 1, speed: 0.08 },
  mam: { rounds: 5, wrongStars: 1, speed: 0.08 },
  choi: { rounds: 8, wrongStars: 2, speed: 0.11 },
  cay: { rounds: 10, wrongStars: 3, speed: 0.14 },
};

export const SENTENCE_CONFIG: Record<AgeGroup, SentenceConfig> = {
  hat: { maxChunks: 3, sentences: 4, distractor: false },
  mam: { maxChunks: 3, sentences: 4, distractor: false },
  choi: { maxChunks: 5, sentences: 5, distractor: false },
  cay: { maxChunks: 8, sentences: 6, distractor: true },
};

export const LISTEN_CONFIG: Record<AgeGroup, ListenConfig> = {
  hat: { options: 3, rounds: 5, mode: 'picture' },
  mam: { options: 3, rounds: 5, mode: 'picture' },
  choi: { options: 4, rounds: 8, mode: 'both' },
  cay: { options: 4, rounds: 10, mode: 'text' },
};

export const MEMORY_CONFIG: Record<AgeGroup, MemoryConfig> = {
  hat: { pairs: 3, flipBackMs: 1800 },
  mam: { pairs: 3, flipBackMs: 1800 },
  choi: { pairs: 6, flipBackMs: 1200 },
  cay: { pairs: 8, flipBackMs: 1200 },
};

export const WRITE_CONFIG: Record<AgeGroup, WriteConfig> = {
  hat: { defaultLevel: 'copy', virtualKeyboard: true },
  mam: { defaultLevel: 'copy', virtualKeyboard: true },
  choi: { defaultLevel: 'recall', virtualKeyboard: false },
  cay: { defaultLevel: 'recall', virtualKeyboard: false },
};

export const KANA_CONFIG: Record<AgeGroup, KanaConfig> = {
  hat: { tolerance: 0.2, arrowsAlways: true },
  mam: { tolerance: 0.2, arrowsAlways: true },
  choi: { tolerance: 0.15, arrowsAlways: true },
  cay: { tolerance: 0.1, arrowsAlways: false },
};

export const MAZE_CONFIG: Record<AgeGroup, MazeConfig> = {
  hat: { stepMs: 600, nestedRepeat: false },
  mam: { stepMs: 600, nestedRepeat: false },
  choi: { stepMs: 400, nestedRepeat: false },
  cay: { stepMs: 400, nestedRepeat: true },
};

/** Tô Chữ (alphabet design §7.1): ngưỡng như Vẽ Kana, Hạt dễ hơn Mầm. */
export const TRACE_CONFIG: Record<AgeGroup, KanaConfig> = {
  hat: { tolerance: 0.25, arrowsAlways: true },
  mam: { tolerance: 0.2, arrowsAlways: true },
  choi: { tolerance: 0.15, arrowsAlways: true },
  cay: { tolerance: 0.1, arrowsAlways: false },
};

/** Tìm Chữ / Chữ và Hình (alphabet design §7.2, §7.3). */
export interface LetterChoiceConfig {
  /** Số lựa chọn tối đa; ít chữ đã học hơn thì bằng số chữ đã học (nhóm đầu 2 lựa chọn, AB-Q2). */
  maxOptions: number;
  /** Mỗi chữ của màn hỏi mấy lượt. */
  timesEach: number;
}

export const FIND_CONFIG: Record<AgeGroup, LetterChoiceConfig> = {
  hat: { maxOptions: 3, timesEach: 2 },
  mam: { maxOptions: 3, timesEach: 2 },
  choi: { maxOptions: 4, timesEach: 2 },
  cay: { maxOptions: 4, timesEach: 2 },
};

export const PICTURE_CONFIG: Record<AgeGroup, LetterChoiceConfig> = {
  hat: { maxOptions: 3, timesEach: 2 },
  mam: { maxOptions: 3, timesEach: 2 },
  choi: { maxOptions: 3, timesEach: 2 },
  cay: { maxOptions: 3, timesEach: 2 },
};

/**
 * Luyện gõ (phase-2 design §2.2, A-2): bài phím 20 chữ, bài từ 6 từ; Mầm 12 / 4. Khoá `hat` chỉ để đủ kiểu: Hạt không vào
 * góc Luyện Gõ (AB-2).
 */
export const TYPING_CONFIG: Record<AgeGroup, TypingConfig> = {
  hat: { keyTurns: 12, wordTurns: 4 },
  mam: { keyTurns: 12, wordTurns: 4 },
  choi: { keyTurns: 20, wordTurns: 6 },
  cay: { keyTurns: 20, wordTurns: 6 },
};

/**
 * Đúng / Sai Siêu Tốc (G7, phase-2 design §4.2): số câu và cách hiện nghĩa như Nghe Chọn (`picture` chỉ hình, `both` hình +
 * chữ, `text` chỉ chữ). Số câu là đề xuất, chỉnh sau khi thử. Khoá `hat` chỉ để đủ kiểu: Hạt không vào bản đồ.
 */
export interface TrueFalseConfig {
  rounds: number;
  mode: 'picture' | 'both' | 'text';
}

export const TRUEFALSE_CONFIG: Record<AgeGroup, TrueFalseConfig> = {
  hat: { rounds: 6, mode: 'picture' },
  mam: { rounds: 6, mode: 'picture' },
  choi: { rounds: 8, mode: 'both' },
  cay: { rounds: 10, mode: 'text' },
};

/**
 * Điền Chỗ Trống (G8, phase-2 design §4.2): Mầm 4 câu 3 lựa chọn, Chồi 5 câu 3 lựa chọn, Cây 6 câu 4 lựa chọn có khối nhiễu
 * soạn sẵn (`distractors`, như Xếp Câu). Khoá `hat` chỉ để đủ kiểu: Hạt không vào bản đồ (AB-2).
 */
export const BLANK_CONFIG: Record<AgeGroup, BlankConfig> = {
  hat: { rounds: 4, options: 3, distractors: false },
  mam: { rounds: 4, options: 3, distractors: false },
  choi: { rounds: 5, options: 3, distractors: false },
  cay: { rounds: 6, options: 4, distractors: true },
};

/**
 * Đèn Nhị Phân (I2, phase-2 design §4.2): Mầm 3 bóng (số 1–7), Chồi 4 → 6 bóng tăng dần, Cây 8 bóng (số 1–255). Số lượt và
 * hiện tổng là đề xuất, chỉnh sau khi thử. Cây không thấy tổng: tự cộng. Khoá `hat` như Mầm: Hạt không có bản đồ, nhưng vẫn
 * vào được đảo khi góc chữ cái chưa bật.
 */
export const BINARY_CONFIG: Record<AgeGroup, BinaryConfig> = {
  hat: { bulbs: [3, 3, 3, 3, 3], showSum: true },
  mam: { bulbs: [3, 3, 3, 3, 3], showSum: true },
  choi: { bulbs: [4, 4, 5, 5, 6, 6], showSum: true },
  cay: { bulbs: [8, 8, 8, 8, 8, 8], showSum: false },
};

/** Gửi Thư Qua Mạng (phase-2 I6). */
export interface NetworkConfig extends NetworkOptions {
  /** Ô nút hiện thuật ngữ tiếng Anh (`term`) cạnh hình. */
  showTerm: boolean;
}

/**
 * Gửi Thư Qua Mạng (phase-2 I6): số nút nhiễu bày cạnh các nút của đường; Mầm thấy hình + nghĩa, Chồi / Cây thấy thêm thuật
 * ngữ tiếng Anh. Khoá `hat` chỉ để đủ kiểu: Hạt không có bản đồ (AB-2).
 */
export const NETWORK_CONFIG: Record<AgeGroup, NetworkConfig> = {
  hat: { extraNodes: 1, showTerm: false },
  mam: { extraNodes: 1, showTerm: false },
  choi: { extraNodes: 2, showTerm: true },
  cay: { extraNodes: 4, showTerm: true },
};

/**
 * Săn Bọ (phase-2 I3): số đoạn code mỗi lượt. Đề xuất, chờ chủ sản phẩm chốt nhóm tuổi chơi (P2-Q17 (a) chỉ nói Python cho
 * Cây). Khoá `hat` chỉ để đủ kiểu: Hạt không vào bản đồ (AB-2).
 */
export const BUG_CONFIG: Record<AgeGroup, BugConfig> = {
  hat: { rounds: 3 },
  mam: { rounds: 3 },
  choi: { rounds: 4 },
  cay: { rounds: 5 },
};

/**
 * Ghép Bộ Kanji (J3, phase-2 design §4.2): Mầm 3 chữ, 1 ô nhiễu, thấy chữ cần ghép; Chồi 4 chữ, 2 ô nhiễu; Cây 5 chữ, 3 ô nhiễu,
 * không thấy chữ (chỉ âm Hán Việt, nghĩa, emoji), ghép xong mới hiện. Số chữ, số ô là đề xuất, chỉnh sau khi thử. Khoá `hat`
 * chỉ để đủ kiểu: Hạt không vào bản đồ (AB-2).
 */
export const KANJI_CONFIG: Record<AgeGroup, KanjiConfig> = {
  hat: { rounds: 3, extra: 1, showKanji: true },
  mam: { rounds: 3, extra: 1, showKanji: true },
  choi: { rounds: 4, extra: 2, showKanji: true },
  cay: { rounds: 5, extra: 3, showKanji: false },
};

/**
 * Phòng Lắp Máy (I4, phase-2 design §4.2): Mầm lắp 3 linh kiện, ô trống có hình mờ của linh kiện; Chồi lắp 5, ô trống ghi
 * nghĩa tiếng Việt, khay có 1 linh kiện nhiễu; Cây lắp hết (tối đa 6), linh kiện chỉ có chữ, 2 linh kiện nhiễu. Số là đề xuất,
 * chỉnh sau khi thử. Khoá `hat` chỉ để đủ kiểu: Hạt không vào bản đồ (AB-2).
 */
export const ASSEMBLE_CONFIG: Record<AgeGroup, AssembleConfig> = {
  hat: { parts: 3, clue: 'emoji', partEmoji: true, distractors: 0 },
  mam: { parts: 3, clue: 'emoji', partEmoji: true, distractors: 0 },
  choi: { parts: 5, clue: 'meaning', partEmoji: true, distractors: 1 },
  cay: { parts: 6, clue: 'meaning', partEmoji: false, distractors: 2 },
};

/**
 * Màn trùm (phase-2 design §5.2, P2-Q19 (a)): Chồi / Cây 3 đợt trò của vùng + Mưa Chữ; Mầm bản ngắn 2 đợt + Mưa Chữ (Mầm vốn
 * chỉ 1 hạt mưa một lúc, `RAIN_CONFIG.mam`). Số lượt mỗi đợt và giây của đợt mưa là **đề xuất** (trận khoảng 3 phút với Mầm,
 * 3–5 phút với Chồi / Cây), chỉnh sau khi chủ sản phẩm chơi thử. Hạt không có màn trùm (không có bản đồ, AB-2): 0 đợt.
 */
export const BOSS_CONFIG: Record<AgeGroup, BossConfig> = {
  hat: { waves: 0, rounds: 0, rainSeconds: 0 },
  mam: { waves: 2, rounds: 4, rainSeconds: 45 },
  choi: { waves: 3, rounds: 5, rainSeconds: 60 },
  cay: { waves: 3, rounds: 6, rainSeconds: 60 },
};

/**
 * Ai Nói Gì (G6, phase-2 design §4.2): số lời thoại mỗi lượt, số câu đáp và cách hiện câu đáp. Mầm chọn bằng hình (design),
 * Chồi hình + chữ, Cây chỉ chữ; số lượt, số câu đáp là đề xuất, chỉnh sau khi thử. Khoá `hat` chỉ để đủ kiểu: Hạt không vào
 * bản đồ.
 */
export const DIALOG_CONFIG: Record<AgeGroup, DialogConfig> = {
  hat: { rounds: 4, choices: 2, mode: 'picture' },
  mam: { rounds: 4, choices: 2, mode: 'picture' },
  choi: { rounds: 5, choices: 3, mode: 'both' },
  cay: { rounds: 6, choices: 4, mode: 'text' },
};

/**
 * Dọn Kho Của Byte (I5, phase-2 design §4.2 "2–3 giỏ"; số thẻ là đề xuất): Mầm 2 giỏ 6 thẻ có hình, Chồi 3 giỏ 8 thẻ có
 * hình, Cây 3 giỏ 10 thẻ chỉ có từ. Khoá `hat` chỉ để đủ kiểu: Hạt không vào bản đồ (AB-2).
 */
export const SORT_CONFIG: Record<AgeGroup, SortConfig> = {
  hat: { bins: 2, cards: 6, picture: true },
  mam: { bins: 2, cards: 6, picture: true },
  choi: { bins: 3, cards: 8, picture: true },
  cay: { bins: 3, cards: 10, picture: false },
};

/**
 * Truyện Nghe Chọn Nhánh (phase-2 E3, P2-Q14 (a)): Mầm chọn bằng hình, Chồi / Cây chọn bằng câu. Khoá `hat` chỉ để đủ kiểu: Hạt
 * không vào bản đồ (AB-2).
 */
export const STORY_CONFIG: Record<AgeGroup, StoryConfig> = {
  hat: { choices: 'picture' },
  mam: { choices: 'picture' },
  choi: { choices: 'text' },
  cay: { choices: 'text' },
};

/**
 * Tiệm Bánh Ông Haru (phase-2 J2, P2-Q15 (a)): Mầm 1 món số 1–3, Chồi 1 món 1–5, Cây 2 món 1–10 (thực đơn hiện chỉ tới ここのつ
 * thì tới 9). Phụ đề ở 2 khách đầu (kịch bản §8). Số khách, số món trên kệ là đề xuất, chỉnh sau khi thử. `showTerm`: tên món
 * bằng chữ Nhật dưới hình (Mầm chưa đọc được, chỉ hình). Khoá `hat` chỉ để đủ kiểu: Hạt không vào bản đồ (AB-2).
 */
export interface BakeryConfig extends BakeryOptions {
  subtitles: number;
  showTerm: boolean;
}

export const BAKERY_CONFIG: Record<AgeGroup, BakeryConfig> = {
  hat: { customers: 4, shelf: 3, lines: 1, maxCount: 3, subtitles: 2, showTerm: false },
  mam: { customers: 4, shelf: 3, lines: 1, maxCount: 3, subtitles: 2, showTerm: false },
  choi: { customers: 5, shelf: 4, lines: 1, maxCount: 5, subtitles: 2, showTerm: true },
  cay: { customers: 5, shelf: 6, lines: 2, maxCount: 10, subtitles: 2, showTerm: true },
};

/**
 * Thư Viện Bay (E1, phase-2 design §4.2: "Mầm 1 nhóm, chậm"). Mầm cả màn tìm một nhóm, ít sách, bay chậm, bìa chỉ có hình;
 * Chồi / Cây mỗi lượt một nhóm, nhiều sách hơn, bay nhanh hơn, Cây bìa chỉ có từ. Số lượt, số sách, tốc độ là đề xuất, chỉnh
 * sau khi thử. Không đếm giờ: sách bay vòng lại, không mất. Khoá `hat` chỉ để đủ kiểu: Hạt không vào bản đồ (AB-2).
 */
export const LIBRARY_CONFIG: Record<AgeGroup, LibraryConfig> = {
  hat: { rounds: 3, books: 4, targets: 2, oneTopic: true, crossSeconds: 16, mode: 'picture' },
  mam: { rounds: 3, books: 4, targets: 2, oneTopic: true, crossSeconds: 16, mode: 'picture' },
  choi: { rounds: 4, books: 6, targets: 2, oneTopic: false, crossSeconds: 11, mode: 'both' },
  cay: { rounds: 5, books: 8, targets: 3, oneTopic: false, crossSeconds: 8, mode: 'text' },
};
