/** Môn học: tiếng Anh, tiếng Nhật, IT. Chỉ đảo có bộ từ; đảo cờ là `BoardIsland` (spec `chess` CH-Q7 (b)). */
export type Subject = 'en' | 'ja' | 'it';

/** Đảo cờ (spec `chess` design §2): không có bộ từ, mã màn `chess-r1-l1`, `xiangqi-r1-l1`. */
export type BoardIsland = 'chess' | 'xiangqi';

/** Mã đảo cho chỗ chung (bản đồ, mở khoá, sao, trang chủ, báo cáo, đảo gần nhất); chỗ chỉ dành cho bộ từ giữ `Subject`. */
export type IslandId = Subject | BoardIsland;

/**
 * Ngôn ngữ tên quân cờ (spec `chess` CH-Q5): cài đặt "Tên quân: English / 日本語". Đặt ở đây (không ở `board/`) vì cài đặt và
 * tên đảo cờ (`BOARD_ISLAND_META`) dùng cả ở chỗ máy chủ nhập.
 */
export type PieceLang = 'en' | 'ja';

/** Ngôn ngữ của một đoạn được đọc to. */
export type SpeechLang = 'vi' | 'en' | 'ja';

/** Nhóm tuổi: Hạt (khoảng 3–4), Mầm (5–8), Chồi (9–14), Cây (15+). Danh sách đầy đủ ở `AGE_GROUPS` (`ages.ts`). */
export type AgeGroup = 'hat' | 'mam' | 'choi' | 'cay';

/** Cấp CEFR của từ tiếng Anh, theo CEFR-J 1.6 (CS-2). */
export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2'] as const;
export type CefrLevel = (typeof CEFR_LEVELS)[number];

/** Cấp JLPT của từ tiếng Nhật, theo danh sách Waller: ước lượng, không chính thức (CS-3). */
export const JLPT_LEVELS = ['N5', 'N4', 'N3'] as const;
export type JlptLevel = (typeof JLPT_LEVELS)[number];

/** Cấp tự đặt của đảo IT: trẻ em / phổ thông / nhập môn / chuyên nghiệp (CS-17). */
export const IT_LEVELS = ['kids', 'school', 'intro', 'pro'] as const;
export type ItLevel = (typeof IT_LEVELS)[number];

/**
 * Từ loại của từ tiếng Anh, đúng chữ cột `pos` của CEFR-J 1.6. Dùng khi một từ có nhiều từ loại ở nhiều cấp: cấp lấy
 * theo từ loại app dạy (`pnpm content-sources tag-levels`).
 */
export const PARTS_OF_SPEECH = [
  'noun',
  'verb',
  'adjective',
  'adverb',
  'pronoun',
  'determiner',
  'number',
  'preposition',
  'conjunction',
  'interjection',
] as const;
export type PartOfSpeech = (typeof PARTS_OF_SPEECH)[number];

/** Giấy phép câu Tatoeba được dùng (CS-5). */
export const TATOEBA_LICENSES = ['CC BY 2.0 FR', 'CC0'] as const;

/** Nguồn của câu ví dụ lấy từ Tatoeba: id câu, người viết, giấy phép, bản dịch tiếng Việt lấy từ đâu. */
export interface ExampleSource {
  tatoebaId: number;
  author: string;
  license: (typeof TATOEBA_LICENSES)[number];
  /** `tatoeba`: bản dịch tiếng Việt có sẵn trên Tatoeba; `ai`: AI dịch (qua tiếng Anh). */
  viFrom: 'tatoeba' | 'ai';
}

export interface LearnItem {
  /** Duy nhất trong toàn bộ nội dung, dạng `<môn>-<slug>`. */
  id: string;
  /** Từ/thuật ngữ đang học, hiển thị to nhất. */
  term: string;
  /** Tiếng Nhật: cách đọc bằng かな. Dùng để đọc to và làm đáp án khi gõ. */
  reading?: string;
  /** Tiếng Nhật: âm Hán Việt của chữ kanji, ví dụ "THỰC". */
  hanViet?: string;
  emoji: string;
  meaningVi: string;
  /** Giải thích ngắn bằng tiếng Việt, được đọc to sau khi trả lời. */
  explainVi?: string;
  example?: string;
  exampleVi?: string;
  /** Các cách gõ khác cũng được chấp nhận. */
  accept?: string[];
  /** Tiếng Anh: cấp CEFR-J 1.6 khi nguồn có từ này. */
  cefr?: CefrLevel;
  /** Tiếng Anh: từ loại app dạy, để chọn cấp CEFR-J khi từ có nhiều từ loại (vd. book = noun). */
  pos?: PartOfSpeech;
  /** Tiếng Nhật: cấp JLPT theo Waller (ước lượng) khi nguồn có từ này. */
  jlpt?: JlptLevel;
  /** IT: cấp tự đặt (CS-17). */
  itLevel?: ItLevel;
  /** Có khi `example` lấy từ Tatoeba (ghi công từng câu, CS-5). */
  exampleSource?: ExampleSource;
  /** Nhóm chủ đề (P2-Q13), mã trong `TOPICS`; cho trò chia nhóm (E1 Thư Viện Bay, I5 Dọn Kho). AI gắn, chủ sản phẩm duyệt. */
  topic?: Topic;
  /**
   * Câu ví dụ thứ hai (engagement Yêu cầu 2.4). Không ghi trong file bộ từ (`validateDeck` báo lỗi): câu nằm ở
   * `data/examples2/<lô>.json` (mỗi lô vùng một file có `status`) và chỉ được gắn vào thẻ lúc hiện, khi từ đã thuộc và file đã
   * duyệt (`withSecondExample`).
   */
  examples2?: Example2;
}

/** Câu ví dụ thứ hai của một từ: câu bằng ngôn ngữ đang học, cách đọc かな (tiếng Nhật), dịch tiếng Việt. */
export interface Example2 {
  text: string;
  /** Tiếng Nhật: cách đọc かな của cả câu (giọng máy đọc theo dòng này, không đọc sai kanji). */
  reading?: string;
  textVi: string;
}

/** Một dòng của file câu ví dụ thứ hai: câu của thẻ `itemId`. */
export interface Example2Entry extends Example2 {
  itemId: string;
}

/**
 * File câu ví dụ thứ hai của một lô vùng (`data/examples2/<lô>.json`, vd. `en-r1`, `en-r2-r5`). AI soạn, chủ sản phẩm duyệt
 * từng file. Thiếu `status` = `reviewed`; `draft` thì người chơi không thấy (trừ bản xem trước `VITE_SHOW_DRAFTS=1`).
 */
export interface Examples2File {
  status?: RegionStatus;
  subject: Subject;
  examples: Example2Entry[];
}

export interface Deck {
  subject: Subject;
  titleVi: string;
  /** Tên đảo bằng ngôn ngữ đang học. */
  titleTarget: string;
  /** Ngôn ngữ của `term` khi đọc to (IT dùng tiếng Anh). */
  termLang: SpeechLang;
  items: LearnItem[];
}

export interface SpeechSegment {
  lang: SpeechLang;
  text: string;
  /** Dòng dịch / giải thích tiếng Việt của nội dung: bị bỏ khi người học tắt tiếng Việt. */
  translation?: boolean;
  /**
   * Chữ đưa cho công cụ tạo âm thanh thay cho `text`, theo giọng tiếng Anh UK / US (alphabet AB-Q15, design §9.3): giọng
   * máy đọc sai một chữ cái đứng riêng thì ghi cách viết đọc đúng. Khoá file vẫn là `lang|text`, phụ đề vẫn là `text`.
   */
  say?: SpokenAs;
}

/** Chữ đọc thay theo giọng tiếng Anh (`voices.json` trường `accent`). */
export type SpokenAs = Partial<Record<'uk' | 'us', string>>;

/** Ba trò chữ cái (spec `alphabet` AB-3): Tô Chữ, Tìm Chữ, Chữ và Hình. Chỉ có trong file chữ cái, không ở màn vùng. */
export const ALPHABET_GAMES = ['trace', 'find', 'picture'] as const;
export type AlphabetGame = (typeof ALPHABET_GAMES)[number];

/** Bốn trò cờ và màn trùm cờ (spec `chess` CH-Q11 (a)): chỉ có ở đảo cờ, `gameAllowed` không cho ở đảo bộ từ. */
export const BOARD_GAMES = ['pieces', 'moves', 'puzzle', 'duel', 'boardboss'] as const;
export type BoardGame = (typeof BOARD_GAMES)[number];

/**
 * Các trò chơi (kịch bản mục 5). `match` = Ghép Đôi (G1), `rain` = Mưa Chữ (W2). `typing` = Luyện gõ (phase-2 P2-A): chỉ ở
 * góc Luyện Gõ, không ở màn vùng. `truefalse` = Đúng / Sai Siêu Tốc (phase-2 G7). `binary` = Đèn Nhị Phân (I2, phase-2
 * P2-B): số sinh trong luật, không cần nội dung. `boss` = màn trùm (phase-2 design §5): chỉ là màn 7 của vùng, luôn đi cùng
 * `kind: 'boss'`, không có ở Chơi tự do (`gamesFor`). `sort` = Dọn Kho Của Byte (phase-2 I5, chia thẻ theo `LearnItem.topic`).
 * P2-B): số sinh trong luật, không cần nội dung. `library` = Thư Viện Bay (phase-2 E1).
 */
export type GameKind =
  | 'match'
  | 'rain'
  | 'star'
  | 'sentence'
  | 'listen'
  | 'memory'
  | 'write'
  | 'kana'
  | 'maze'
  | 'typing'
  | 'binary'
  | AlphabetGame
  | 'truefalse'
  | 'blank'
  | 'network'
  | 'bug'
  | 'kanji'
  | 'assemble'
  | 'boss'
  | 'dialog'
  | 'sort'
  | 'story'
  | 'bakery'
  | 'library'
  | BoardGame;

/** Một vùng (chương) của đảo, mã `<môn>-r<số>`. */
export interface Region {
  id: string;
  subject: Subject;
  order: number;
  titleVi: string;
  titleTarget: string;
  /** Tầng của đảo (`TIERS[subject]`); thiếu = tầng đầu. */
  tier?: string;
  /** Thiếu = `reviewed`; vùng `draft` không hiện cho người chơi (CC-23). */
  status?: RegionStatus;
  levels: Level[];
}

export type RegionStatus = 'draft' | 'reviewed';

/** Một màn: một trò với một tập nội dung, mã `<vùng>-l<số>`. */
export interface Level {
  id: string;
  game: GameKind;
  /**
   * Màn trùm cuối vùng (CC-9, phase-2 P2-Q18): không bắt buộc; có thì là màn 7 `<vùng>-l7` với `game: 'boss'`, không có nội
   * dung riêng (lấy từ 6 màn của vùng lúc chạy).
   */
  kind?: 'boss';
  /** Id `LearnItem` (Ghép Đôi, Mưa Chữ, Hứng Sao, Nghe Chọn, Lật Thẻ, Viết Lại Từ). */
  items?: string[];
  /** Id `Sentence` (Xếp Câu, Nghe Chọn bằng câu). */
  sentences?: string[];
  /** Các chữ kana để tô (Vẽ Kana). */
  kana?: string[];
  /** Id `MazeLevel` (Đưa Bit Về Nhà). */
  maze?: string;
  /** Id `AssemblyBoard` (Phòng Lắp Máy). */
  board?: string;
  /** Chữ cái của màn chữ cái (chữ hoa, `AlphabetLetter.upper`): Tô Chữ, Tìm Chữ, Chữ và Hình. */
  letters?: string[];
  /** Tìm Chữ hỏi chữ thường (lượt chữ thường sau chữ Z, AB-Q4); thiếu = chữ hoa. */
  letterCase?: 'lower';
  /** Từ mới của màn: có thì sau trò chính chuyển sang Viết Lại Từ với các từ này. */
  newWords?: string[];
  /** Id `BugSnippet` (Săn Bọ, phase-2 I3). */
  snippets?: string[];
  /** Id `NetworkMap` (Gửi Thư Qua Mạng, phase-2 I6). */
  network?: string;
  /** Chữ kanji để ghép (Ghép Bộ Kanji, phase-2 J3): mỗi chữ có dòng trong `data/kanji-parts/ja.json`. */
  kanjiSet?: string[];
  /** Id `Dialogue` (Ai Nói Gì, phase-2 G6). */
  dialogues?: string[];
  /** Id `Story` (Truyện Nghe Chọn Nhánh, phase-2 E3). */
  story?: string;
  /** Đảo cờ: id bài học (`lessons.json`) của màn 1. Không dùng `board` (đã là id `AssemblyBoard`). */
  lesson?: string;
  /** Đảo cờ: id các bài tập đi (`drills.json`) của Nhận Mặt Quân, Tập Đi Quân. */
  drills?: string[];
  /** Đảo cờ: id câu đố (`puzzles.json`) của Câu Đố Cờ, màn trùm cờ. */
  puzzles?: string[];
  /** Đảo cờ: id thế cờ đánh với máy (`duels.json`) của Ván Với Máy, thế cuối của màn trùm cờ. */
  duel?: string;
}

/**
 * Vùng của đảo cờ (spec `chess` design §2.1): không có `subject`, `titleTarget` (tên ngoại ngữ suy từ cài đặt "Tên quân"),
 * `tier` (đảo cờ một tầng, `BOARD_TIER`).
 */
export interface BoardRegion extends Omit<Region, 'subject' | 'titleTarget' | 'tier'> {
  island: BoardIsland;
}

/** Vùng của đảo bất kỳ: đảo bộ từ (`Region`) hoặc đảo cờ (`BoardRegion`). */
export type AnyRegion = Region | BoardRegion;

/** Một câu cho Xếp Câu, chia thành các khối. */
export interface Sentence {
  id: string;
  chunks: string[];
  /** Tiếng Nhật: cách đọc かな của từng khối có kanji (`null` khi khối không có kanji). */
  readings?: (string | null)[];
  textVi: string;
  emoji?: string;
  /** Các thứ tự khối khác cũng đúng. */
  accept?: string[][];
  /** Khối nhiễu (nhóm Cây). */
  distractors?: string[];
}

/** Bộ câu của một môn. */
export interface SentenceDeck {
  subject: Subject;
  sentences: Sentence[];
}

/** Nét của một chữ kana: mỗi nét là dãy điểm đã lấy mẫu, toạ độ trong khung 0–109. */
/** Một hình để tô (Vẽ Kana, Tô Chữ): chữ kana, chữ hoa hoặc chữ thường; mỗi nét là dãy điểm trong khung 109 × 109. */
export interface TraceChar {
  char: string;
  strokes: [number, number][][];
}

export interface KanaStrokes extends TraceChar {
  romaji: string;
}

/** Một chữ cái (spec `alphabet` §4.1). */
export interface AlphabetLetter {
  /** 'A'…'Z'. */
  upper: string;
  lower: string;
  /** Từ ví dụ có hình (AB-Q8). */
  word: { term: string; emoji: string; meaningVi: string };
  /** Chữ đưa cho công cụ tạo âm thanh khi giọng máy đọc tên chữ sai (AB-Q15), theo giọng; thiếu = đọc `upper`. */
  say?: SpokenAs;
  /** Âm đơn lẻ (AB-4): để trống tới khi có giọng thu thật. */
  phoneme?: string;
}

/** File chữ cái của một môn (`data/alphabet/<môn>.json`): chữ và các màn chữ cái, hiện ở đầu vùng `regionId` (AB-5). */
export interface AlphabetFile {
  /** Thiếu = `reviewed`; `draft` thì không hiện, không phát hành (như vùng `draft`). */
  status?: RegionStatus;
  regionId: string;
  letters: AlphabetLetter[];
  levels: Level[];
}

export type BlockKind = 'forward' | 'left' | 'right' | 'repeat';

/** Một khối lệnh trong chương trình. `repeat` chứa khối con. */
export type Block =
  { kind: 'forward' } | { kind: 'left' } | { kind: 'right' } | { kind: 'repeat'; times: number; body: Block[] };

/** Một mê cung cho Đưa Bit Về Nhà. */
export interface MazeLevel {
  id: string;
  /** `#` tường · `.` đường · `S` Bit kèm hướng ở ô kế bên trong chuỗi `dir` · `H` nhà. */
  grid: string[];
  /** Hướng xuất phát của Bit: `^` lên, `>` phải, `v` xuống, `<` trái. */
  dir: '^' | '>' | 'v' | '<';
  blocks: BlockKind[];
  maxBlocks: number;
  /** Số khối của lời giải ngắn nhất (validateMaze kiểm). */
  optimal: number;
  /** Lời giải mẫu, bắt buộc khi có khối lặp (validateMaze chạy để chắc tới nhà và đúng `optimal`). */
  solution?: Block[];
  hintVi: string;
}

/** Một đoạn code của Săn Bọ (phase-2 I3, design §4.3): code chỉ hiện thành chữ, không bao giờ chạy. */
export interface BugSnippet {
  id: string;
  /** Ngôn ngữ code (P2-Q17 (a): Python). */
  lang: 'python';
  /** Các dòng code, thụt lề bằng dấu cách. */
  lines: string[];
  /** Số thứ tự dòng có lỗi, đếm từ 1 như số dòng hiện trên màn. */
  bugLine: number;
  /** Tomo đọc khi người chơi chạm đúng dòng lỗi. */
  explainVi: string;
}

/** File đoạn code Săn Bọ (`data/bugs/it.json`). `status` thiếu = `reviewed`; còn `draft` thì vùng đã duyệt không dùng được. */
export interface BugFile {
  status?: RegionStatus;
  snippets: BugSnippet[];
}
/** Một nút trên bản đồ mạng (Gửi Thư Qua Mạng, phase-2 I6): mã riêng trong bản đồ, trỏ tới thẻ IT (máy tính, wifi…). */
export interface NetworkNode {
  id: string;
  itemId: string;
}

/** Một bản đồ mạng (phase-2 design §4.3): các nút và đường gói tin đi từ nút đầu tới đích, theo thứ tự. */
export interface NetworkMap {
  id: string;
  nodes: NetworkNode[];
  /** Mã nút theo thứ tự gói tin đi: phần tử đầu là nơi gửi, phần tử cuối là đích. */
  path: string[];
}

/**
 * File bản đồ mạng (`data/networks/<môn>.json`). Thiếu `status` = `reviewed`; `draft` (như file mẫu chờ tầng IT sau,
 * P2-Q17) thì người chơi không thấy, vùng đã duyệt không được dùng.
 */
export interface NetworkFile {
  status?: RegionStatus;
  networks: NetworkMap[];
}
/**
 * Nhóm chủ đề cố định của từ (phase-2 P2-Q13, design §4.3): mã tiếng Anh → tên tiếng Việt. Nhóm chung cho en / ja, nhóm IT
 * (`hardware` … `safety`) cho it; `function` là từ chức năng (mạo từ, đại từ, giới từ…) như `FUNCTION_TOPIC` của
 * content-sources. `validateDeck` báo lỗi khi `topic` không có trong danh sách.
 */
export const TOPICS = {
  animal: 'Con vật',
  food: 'Đồ ăn, đồ uống',
  color: 'Màu sắc',
  nature: 'Thiên nhiên',
  family: 'Gia đình',
  people: 'Con người',
  number: 'Con số',
  greeting: 'Lời chào',
  household: 'Đồ dùng trong nhà',
  school: 'Trường lớp',
  vehicle: 'Xe cộ',
  place: 'Nơi chốn',
  play: 'Vui chơi',
  time: 'Thời gian',
  action: 'Hoạt động',
  describe: 'Tính chất',
  function: 'Từ chức năng',
  hardware: 'Phần cứng',
  software: 'Phần mềm',
  coding: 'Lập trình',
  network: 'Mạng, internet',
  data: 'Dữ liệu',
  safety: 'An toàn thông tin',
} as const;
export type Topic = keyof typeof TOPICS;

/** Một bộ phận dùng để ghép kanji (Ghép Bộ Kanji, phase-2 J3): âm Hán Việt (chữ in hoa như `LearnItem.hanViet`) và nghĩa. */
export interface KanjiPartName {
  hanViet: string;
  meaningVi: string;
}

/** Một chữ kanji ghép được từ các bộ phận (design §4.3, P2-Q16 (a)): 人 + 木 = 休. */
export interface KanjiPart {
  kanji: string;
  /** Các bộ phận theo thứ tự viết (trái → phải, trên → dưới); mỗi bộ phận có tên ở `KanjiPartsFile.names`. */
  parts: string[];
  /** Âm Hán Việt, chữ in hoa như `LearnItem.hanViet`. */
  hanViet: string;
  meaningVi: string;
  emoji: string;
  /** Âm On chính (カタカナ). */
  on: string;
  /** Âm Kun chính (ひらがな), thiếu khi chữ ít dùng một mình. */
  kun?: string;
  /** Câu dễ nhớ vì sao các bộ phận ghép thành chữ này. */
  explainVi: string;
  /** Id `LearnItem` của bộ tiếng Nhật viết đúng chữ này (khi có): âm Hán Việt phải khớp. */
  itemId?: string;
}

/**
 * File bảng ghép kanji (`data/kanji-parts/ja.json`, phase-2 J3). Thiếu `status` = `reviewed`; còn `draft` thì người chơi không
 * thấy (trừ bản xem trước), vùng đã duyệt không được có màn Ghép Bộ Kanji.
 */
export interface KanjiPartsFile {
  status?: RegionStatus;
  /** Tên của mọi bộ phận dùng trong `kanji`, theo chữ của bộ phận. */
  names: Record<string, KanjiPartName>;
  kanji: KanjiPart[];
}
/** Một ô trên hình máy của Phòng Lắp Máy: linh kiện (id `LearnItem` IT) và tâm ô, toạ độ % của khung (0–100). */
export interface AssemblySlot {
  itemId: string;
  x: number;
  y: number;
}

/** Một hình máy để lắp (Phòng Lắp Máy, phase-2 design §4.3). */
export interface AssemblyBoard {
  id: string;
  /** Tên máy, Tomo đọc khi mở màn. */
  titleVi: string;
  /** Emoji mờ làm nền khung (tạm thay hình máy tới khi có hình hoạ sĩ). */
  emoji: string;
  slots: AssemblySlot[];
}

/** File hình máy của một môn (`data/assembly/<môn>.json`). */
export interface AssemblyFile {
  /** Thiếu = `reviewed`; `draft` thì màn không mở được (trừ xem trước), như vùng `draft`. */
  status?: RegionStatus;
  boards: AssemblyBoard[];
}

/** Một câu đáp của Ai Nói Gì (phase-2 G6): đúng một câu đáp của lời thoại có `correct: true`. */
export interface DialogueChoice {
  /** Câu đáp bằng ngôn ngữ đang học. */
  text: string;
  /** Tiếng Nhật: cách đọc かな của cả câu khi `text` có kanji (giọng máy đọc theo đây). */
  reading?: string;
  textVi: string;
  /** Hình của câu đáp: Mầm chọn bằng hình (design §4.2), nên câu đáp nào cũng có và không trùng trong một lời thoại. */
  emoji: string;
  correct: boolean;
}

/** Một lời thoại của Ai Nói Gì (phase-2 G6, design §4.3): nhân vật nói một câu, người chơi chọn câu đáp hợp. */
export interface Dialogue {
  /** `<môn>-dlg-<slug>`. */
  id: string;
  /** Vùng có các từ mà lời thoại dùng: màn chỉ được dùng lời thoại của vùng mình hoặc vùng trước. */
  regionId: string;
  /** Mã nhân vật nói (`DIALOGUE_SPEAKERS`). */
  speaker: string;
  line: string;
  /** Tiếng Nhật: cách đọc かな của cả câu khi `line` có kanji. */
  reading?: string;
  lineVi: string;
  choices: DialogueChoice[];
}

/**
 * File lời thoại của một môn (`data/dialogues/<môn>.json`). Thiếu `status` = `reviewed`; `draft` thì người chơi không thấy (trừ
 * bản xem trước), vùng đã duyệt không được dùng.
 */
export interface DialogueFile {
  status?: RegionStatus;
  subject: Subject;
  dialogues: Dialogue[];
}

/** Một lựa chọn ở chỗ rẽ của truyện (phase-2 E3, design §4.3). */
export interface StoryChoice {
  /** Câu tiếng Anh của lựa chọn (Chồi / Cây chọn bằng câu). */
  text: string;
  textVi: string;
  /** Hình của lựa chọn (Mầm chọn bằng hình, P2-Q14). */
  emoji?: string;
  /** Đoạn kế tiếp. Lựa chọn sai trỏ về chính chỗ rẽ: nhân vật hỏi lại (P2-Q14 (a)). */
  next: string;
  correct: boolean;
}

/** Một đoạn truyện. Có `choices` là chỗ rẽ; không có là đoạn kết. */
export interface StoryNode {
  id: string;
  /** Câu tiếng Anh, đọc bằng giọng tạo sẵn; chỉ dùng từ đã học tới vùng của truyện. */
  text: string;
  textVi: string;
  /** Câu Tomo hỏi ở chỗ rẽ (tiếng Việt, đọc bằng `viSegment`). Bắt buộc khi có `choices` (đề xuất, chờ chủ sản phẩm chốt). */
  askVi?: string;
  choices?: StoryChoice[];
}

/** Một truyện, gắn với một vùng (một truyện mỗi vùng từ vùng 3, P2-Q14). Đoạn đầu của `nodes` là đoạn mở truyện. */
export interface Story {
  id: string;
  regionId: string;
  /** Tên truyện (tiếng Anh / tiếng Việt), hiện trên đầu màn và trong bảng duyệt. */
  title: string;
  titleVi: string;
  nodes: StoryNode[];
}

/** File truyện (`data/stories/en.json`). Thiếu `status` = `reviewed`; `draft` thì người chơi không thấy, vùng đã duyệt không dùng được. */
export interface StoryFile {
  status?: RegionStatus;
  stories: Story[];
}

/**
 * File thực đơn Tiệm Bánh Ông Haru (`data/bakery/ja.json`, phase-2 J2, design §4.3, P2-Q15). Đơn của khách sinh lúc chơi từ
 * món × số đếm ("〜を 〜つ ください"). Thiếu `status` = `reviewed`; còn `draft` thì người chơi không thấy (trừ bản xem trước),
 * vùng đã duyệt không được có màn Tiệm Bánh.
 */
export interface BakeryFile {
  status?: RegionStatus;
  /** Id `LearnItem` món bán ở tiệm (có emoji). */
  menu: string[];
  /** Id `LearnItem` số đếm đồ vật theo thứ tự: phần tử thứ i là số i + 1 (ひとつ, ふたつ…). */
  counters: string[];
}

/**
 * Nguồn của một đồ trang trí theo vùng (phase-2 P2-Q25, D-1): `region` xong vùng, `boss` thắng màn trùm, `bonus` thưởng nhân
 * đôi (quảng cáo có thưởng, người đã mua, Mầm nhận luôn).
 */
export const DECOR_SOURCES = ['region', 'boss', 'bonus'] as const;
export type DecorSource = (typeof DECOR_SOURCES)[number];
/** Nguồn của đồ "của tuần" (learning-loop LL-Q12): nhận ở rương tuần theo thứ tự trong file, không thuộc vùng nào. */
export const WEEK_DECOR_SOURCE = 'week';
/** Mã đồ của tuần (learning-loop việc 9.2): `week-<n>`, n từ 1. */
export const WEEK_DECOR_ID = /^week-[1-9]\d*$/;

/** Một ô cố định trong phòng của Tomo (P2-Q26). `id` là `SlotId` lưu trong `decor.room` của gói tiến độ. */
export interface DecorSlot {
  id: string;
  nameVi: string;
}

interface DecorItemBase {
  id: string;
  /** Hình tạm (Twemoji đóng gói, P2-Q27) tới khi có `art`. */
  emoji: string;
  nameVi: string;
  /** Ô bày được đồ này. */
  slot: string;
  /** Hình của hoạ sĩ (đường trong `public/`), thêm ở việc 19.4. */
  art?: string;
}

/** Đồ của một vùng (phase-2 design §7.1). Mã `<vùng>-<nguồn>`, không đổi sau khi phát hành (lưu trong gói tiến độ). */
export interface RegionDecorItem extends DecorItemBase {
  regionId: string;
  source: DecorSource;
}

/**
 * Đồ "của tuần" (learning-loop LL-Q12, việc 9.2): mã `week-<n>`, không đổi sau khi phát hành (ghi trong `claims[week:…].decor`
 * của gói tiến độ). Rương tuần cho đồ kế tiếp chưa có theo thứ tự trong file.
 */
export interface WeekDecorItem extends DecorItemBase {
  source: typeof WEEK_DECOR_SOURCE;
  regionId?: undefined;
}

/** Một đồ trang trí: của vùng hoặc của tuần. */
export type DecorItem = RegionDecorItem | WeekDecorItem;

/** `data/decor.json`: các ô của phòng, đồ của từng vùng và đồ của tuần. */
export interface DecorFile {
  slots: DecorSlot[];
  items: DecorItem[];
}
