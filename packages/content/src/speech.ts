import { dialogueSegments } from './dialogue.js';
import { phrases, transferPhrases } from './phrases.js';
import { gameAllowed, libraryTopics, tierNameVi } from './regions.js';
import { FINGER_NAMES_VI } from './typing.js';
import { TOPICS } from './types.js';
import type {
  AlphabetLetter,
  AssemblyBoard,
  BugSnippet,
  Deck,
  DecorFile,
  Dialogue,
  Example2,
  GameKind,
  KanaStrokes,
  LearnItem,
  MazeLevel,
  Region,
  SentenceDeck,
  Sentence,
  SpeechLang,
  SpeechSegment,
  Story,
  StoryChoice,
  StoryNode,
} from './types.js';

/** Đoạn đọc riêng từ đang học. Tiếng Nhật đọc theo かな để giọng máy không đọc sai kanji. */
export function termSegment(deck: Deck, item: LearnItem): SpeechSegment {
  return { lang: deck.termLang, text: item.reading ?? item.term };
}

export function viSegment(text: string): SpeechSegment {
  return { lang: 'vi', text };
}

/** Dòng tiếng Việt dịch hoặc giải thích nội dung (khác lời hướng dẫn của Tomo). */
export function translationSegment(text: string): SpeechSegment {
  return { lang: 'vi', text, translation: true };
}

export function hanVietText(hanViet: string): string {
  return `${phrases.hanVietPrefix} ${hanViet.toLocaleLowerCase('vi')}`;
}

/** Câu ví dụ thứ hai (engagement Yêu cầu 2.4): câu (tiếng Nhật đọc theo かな của cả câu), rồi dòng dịch tiếng Việt. */
export function example2Segments(deck: Deck, example: Example2): SpeechSegment[] {
  return [{ lang: deck.termLang, text: example.reading ?? example.text }, translationSegment(example.textVi)];
}

/**
 * Thứ tự Tomo đọc một thẻ kiến thức: từ → nghĩa → Hán Việt → ví dụ → dịch ví dụ → ví dụ thứ hai → dịch → giải thích. Câu ví dụ
 * thứ hai chỉ có khi thẻ đã được gắn `examples2` (`withSecondExample`: từ đã thuộc, file đã duyệt).
 */
export function cardSegments(deck: Deck, item: LearnItem): SpeechSegment[] {
  const out: SpeechSegment[] = [termSegment(deck, item), translationSegment(item.meaningVi)];
  if (item.hanViet) out.push(translationSegment(hanVietText(item.hanViet)));
  if (item.example) out.push({ lang: deck.termLang, text: item.example });
  if (item.exampleVi) out.push(translationSegment(item.exampleVi));
  if (item.examples2) out.push(...example2Segments(deck, item.examples2));
  if (item.explainVi) out.push(translationSegment(item.explainVi));
  return out;
}

export function speechKey(segment: SpeechSegment): string {
  return `${segment.lang}|${segment.text}`;
}

/** Câu gốc (tiếng Nhật đọc theo かな của từng khối) + dòng dịch tiếng Việt. */
export function sentenceSegments(deck: Deck, s: Sentence): SpeechSegment[] {
  const sep = deck.termLang === 'ja' ? '' : ' ';
  const text = s.chunks.map((c, i) => s.readings?.[i] ?? c).join(sep);
  return [{ lang: deck.termLang, text }, translationSegment(s.textVi)];
}

/** Đọc riêng một khối của câu. */
export function chunkSegment(deck: Deck, s: Sentence, index: number): SpeechSegment {
  return { lang: deck.termLang, text: s.readings?.[index] ?? s.chunks[index] ?? '' };
}

/** Tên một chữ kana (giọng Nhật). */
export function kanaSegment(char: string): SpeechSegment {
  return { lang: 'ja', text: char };
}

/**
 * Các chữ khác nhau (viết thường, chỉ chữ) trong đáp án của bộ, theo thứ tự: Đèn Pin của Viết Lại Từ đọc riêng chữ vừa hiện.
 * Tiếng Anh / IT lấy từ `term`; tiếng Nhật lấy từng かな / カナ của cách đọc (`reading ?? term`), kể cả ー và chữ nhỏ.
 */
export function termLetters(deck: Deck): string[] {
  const answer = (item: Deck['items'][number]) => (deck.termLang === 'ja' ? (item.reading ?? item.term) : item.term);
  const letters = new Set(
    deck.items.flatMap((item) => [...answer(item).toLowerCase()].filter((c) => /\p{L}/u.test(c))),
  );
  return [...letters].sort();
}

/**
 * Tên chữ cái (giọng tiếng Anh): đoạn `en|B`, khác đoạn chữ thường `en|b` của Đèn Pin. Mang `say` của chữ (AB-Q15) để
 * danh sách âm thanh đưa chữ đọc thay cho công cụ tạo âm thanh.
 */
export function letterNameSegment(letter: AlphabetLetter): SpeechSegment {
  return letter.say ? { lang: 'en', text: letter.upper, say: letter.say } : { lang: 'en', text: letter.upper };
}

/** "B … ball" (AB-4, design §9.2): tên chữ, âm (nếu có), từ ví dụ, rồi nghĩa tiếng Việt (dòng dịch). */
export function letterSegments(letter: AlphabetLetter): SpeechSegment[] {
  return [
    letterNameSegment(letter),
    ...(letter.phoneme ? [{ lang: 'en' as const, text: letter.phoneme }] : []),
    { lang: 'en', text: letter.word.term },
    translationSegment(letter.word.meaningVi),
  ];
}

/** Đoạn "is for" ghép giữa tên chữ và từ ví dụ. */
export const IS_FOR: SpeechSegment = { lang: 'en', text: 'is for' };

/** "A is for apple" (Chữ và Hình, design §7.3): ba đoạn tạo sẵn ghép lại. */
export function letterIntroSegments(letter: AlphabetLetter): SpeechSegment[] {
  return [letterNameSegment(letter), IS_FOR, { lang: 'en', text: letter.word.term }];
}

/** Đoạn "Find" của lời mời Tìm Chữ ("Find B!", AB-Q7). */
export const FIND: SpeechSegment = { lang: 'en', text: 'Find' };

/** Câu chào ba thứ tiếng của cảnh mở đầu (kịch bản mục 3), đọc giữa hai câu tiếng Việt của Tomo. */
export const introGreetings: SpeechSegment[] = [
  { lang: 'en', text: 'Hello?' },
  { lang: 'ja', text: 'こんにちは?' },
];

/**
 * Câu "Nghe thử" của màn Cài đặt cho từng ngôn ngữ. Có trong danh sách tạo sẵn để nghe thử đúng giọng tạo sẵn (giọng Anh /
 * Mỹ của tiếng Anh), không phải giọng của máy.
 */
export const voiceSamples: Record<SpeechLang, SpeechSegment> = {
  vi: viSegment(phrases.correct),
  en: { lang: 'en', text: 'Hello, how are you?' },
  ja: { lang: 'ja', text: 'こんにちは' },
};

/** Tên vùng như màn đảo đọc: tên tiếng Việt rồi tên bằng ngôn ngữ của đảo. */
export function regionTitleSegments(deck: Deck, region: Region): SpeechSegment[] {
  return [viSegment(region.titleVi), { lang: deck.termLang, text: region.titleTarget }];
}

/**
 * Tên tiếng Việt của các trò (giống `nameVi` trong `apps/game/src/games/registry.ts`, test bên game giữ hai nơi khớp nhau).
 * Tomo đọc tên trò khi nhóm Mầm chạm trò còn khoá ở Chơi tự do.
 */
export const gameNamesVi: Record<GameKind, string> = {
  match: 'Ghép Đôi',
  rain: 'Mưa Chữ',
  star: 'Hứng Sao',
  listen: 'Nghe Chọn',
  memory: 'Lật Thẻ Nhớ',
  sentence: 'Xếp Câu',
  write: 'Viết Lại Từ',
  kana: 'Vẽ Kana',
  maze: 'Đưa Bit Về Nhà',
  trace: 'Tô Chữ',
  find: 'Tìm Chữ',
  picture: 'Chữ và Hình',
  typing: 'Luyện Gõ',
  truefalse: 'Đúng Sai Siêu Tốc',
  blank: 'Điền Chỗ Trống',
  network: 'Gửi Thư Qua Mạng',
  binary: 'Đèn Nhị Phân',
  bug: 'Săn Bọ',
  kanji: 'Ghép Bộ Kanji',
  assemble: 'Phòng Lắp Máy',
  boss: 'Màn Trùm',
  dialog: 'Ai Nói Gì',
  sort: 'Dọn Kho Của Byte',
  story: 'Truyện Nghe Chọn Nhánh',
  bakery: 'Tiệm Bánh Ông Haru',
  library: 'Thư Viện Bay',
  // Trò cờ (spec `chess` design §7.1)
  pieces: 'Nhận Mặt Quân',
  moves: 'Tập Đi Quân',
  puzzle: 'Câu Đố Cờ',
  duel: 'Ván Với Máy',
  boardboss: 'Trùm Cờ',
};

/** Số đọc bằng một file tạo sẵn: 0…100 (số màn, sao, việc còn lại, vé nghỉ, chuỗi ngày thường gặp). */
export const SPOKEN_NUMBER_MAX = 100;

/**
 * Đoạn đọc một số nguyên không âm, chỉ dùng các file tạo sẵn: 0…100 một đoạn; 101…999 ghép "N trăm" + phần lẻ (lẻ dưới 10
 * thì thêm "linh"), vd. 205 → "200", "linh", "5". Từ 1000 trở lên (chuỗi ngày gần 3 năm) đọc cả số bằng giọng của máy.
 */
export function numberSegments(n: number): SpeechSegment[] {
  if (n <= SPOKEN_NUMBER_MAX || n >= 1000) return [viSegment(String(n))];
  const hundreds = Math.floor(n / 100) * 100;
  const rest = n % 100;
  if (rest === 0) return [viSegment(String(hundreds))];
  const tail = viSegment(String(rest));
  return rest < 10
    ? [viSegment(String(hundreds)), viSegment(phrases.numberZeroTens), tail]
    : [viSegment(String(hundreds)), tail];
}

/** Mọi số `numberSegments` có thể đọc bằng file tạo sẵn: 0…100 và 200…900. */
export function spokenNumbers(): number[] {
  const out = Array.from({ length: SPOKEN_NUMBER_MAX + 1 }, (_, i) => i);
  for (let h = 200; h < 1000; h += 100) out.push(h);
  return out;
}

/** Tên truyện (giọng tiếng Anh) + dòng dịch (phase-2 E3). */
export function storyTitleSegments(story: Story): SpeechSegment[] {
  return [{ lang: 'en', text: story.title }, translationSegment(story.titleVi)];
}

/** Một đoạn truyện: câu tiếng Anh, dòng dịch, rồi câu hỏi của Tomo khi là chỗ rẽ. */
export function storyNodeSegments(node: StoryNode): SpeechSegment[] {
  const out: SpeechSegment[] = [{ lang: 'en', text: node.text }, translationSegment(node.textVi)];
  if (node.askVi) out.push(viSegment(node.askVi));
  return out;
}

/** Một lựa chọn: câu tiếng Anh + dòng dịch. */
export function storyChoiceSegments(choice: StoryChoice): SpeechSegment[] {
  return [{ lang: 'en', text: choice.text }, translationSegment(choice.textVi)];
}

/** Mọi đoạn đọc của một truyện, cho danh sách âm thanh tạo sẵn. */
export function storySpeech(story: Story): SpeechSegment[] {
  return [
    ...storyTitleSegments(story),
    ...story.nodes.flatMap((n) => [...storyNodeSegments(n), ...(n.choices ?? []).flatMap(storyChoiceSegments)]),
  ];
}

/** Nội dung thêm ngoài bộ từ cần tạo sẵn âm thanh. */
export interface ExtraSpeech {
  sentenceDecks?: { deck: Deck; sentences: SentenceDeck }[];
  mazes?: MazeLevel[];
  kana?: KanaStrokes[];
  /** Vùng của từng đảo (tên vùng trên bản đồ). */
  regions?: { deck: Deck; regions: Region[] }[];
  /** Mã tầng (A1, N5…): gom tên tiếng Việt của tầng (`tierNameVi`), như Tomo đọc ở nút tầng (CC-25). */
  tiers?: string[];
  /** Chữ cái của góc chữ cái (spec `alphabet` §9.4): tên chữ (kèm `say`), âm, từ ví dụ, nghĩa, "is for", "Find". */
  alphabet?: AlphabetLetter[];
  /** Đoạn code Săn Bọ (phase-2 I3): lời giải thích lỗi Tomo đọc. Code không đọc. */
  bugs?: BugSnippet[];
  /** Ghép Bộ Kanji (phase-2 J3): đề, câu ghép, âm On / Kun, câu dễ nhớ, tên bộ phận (`kanjiSpeech`). */
  kanji?: SpeechSegment[];
  /** Hình máy của Phòng Lắp Máy: tên máy Tomo đọc khi mở màn (tên linh kiện là thẻ của bộ từ). */
  assembly?: AssemblyBoard[];
  /** Lời thoại Ai Nói Gì (phase-2 G6) của từng đảo: lời nhân vật, câu đáp đúng, kèm dòng dịch. */
  dialogues?: { deck: Deck; dialogues: Dialogue[] }[];
  /** Truyện (phase-2 E3): tên truyện, từng đoạn, câu hỏi của Tomo, từng lựa chọn, mỗi câu kèm dòng dịch. */
  stories?: Story[];
  /** Tiệm Bánh (phase-2 J2): lời Ông Haru và câu khách món × số đếm (`bakerySpeech`). */
  bakery?: SpeechSegment[];
  /** Nhà của Tomo (phase-2 design §7.2): tên ô và tên đồ Tomo đọc khi chạm (gom cả đồ của vùng còn `draft` để nghe duyệt). */
  decor?: DecorFile;
  /** Câu ví dụ thứ hai (engagement Yêu cầu 2.4, `examples2Speech`): câu và dòng dịch, gom cả file còn `draft` để nghe duyệt. */
  examples2?: SpeechSegment[];
  /**
   * Đảo cờ (spec `chess` design §11): tên quân en / ja / vi và lời của dữ liệu cờ (`boardSpeech` ở `board/speech.ts`). Nhận
   * đoạn đã gom vì file này không được nhập `board/` (máy chủ nhập `speech.ts`, design §1).
   */
  board?: SpeechSegment[];
}

/** Mọi đoạn cần tạo sẵn âm thanh, không trùng, theo thứ tự ổn định. */
export function collectSpeech(decks: Deck[], extra: ExtraSpeech = {}): SpeechSegment[] {
  const seen = new Map<string, SpeechSegment>();
  const add = (s: SpeechSegment) => {
    if (s.text.trim() === '') return;
    const key = speechKey(s);
    const had = seen.get(key);
    // Cùng khoá đã có từ chỗ khác (vd. từ "I" của bộ từ) mà chưa có chữ đọc thay: giữ `say` của chữ cái.
    if (!had) seen.set(key, s.say ? { lang: s.lang, text: s.text, say: s.say } : { lang: s.lang, text: s.text });
    else if (s.say && !had.say) had.say = s.say;
  };
  for (const text of Object.values(phrases)) {
    if (text !== phrases.hanVietPrefix) add(viSegment(text));
  }
  Object.values(transferPhrases).forEach((text) => add(viSegment(text)));
  introGreetings.forEach(add);
  Object.values(voiceSamples).forEach(add);
  Object.values(gameNamesVi).forEach((name) => add(viSegment(name)));
  // Luyện gõ: lần đầu gặp phím mới Tomo nói ngón phụ trách ("ngón trỏ trái", phase-2 design §2.4)
  Object.values(FINGER_NAMES_VI).forEach((name) => add(viSegment(name)));
  spokenNumbers().forEach((n) => add(viSegment(String(n))));
  for (const deck of decks) {
    // Tên đảo: nhóm Mầm nghe khi chạm đảo ở trang chủ (Yêu cầu 11.2).
    add(viSegment(deck.titleVi));
    // Dọn Kho Của Byte: Tomo đọc tên giỏ (tên nhóm chủ đề) của đảo có trò này (phase-2 I5)
    if (gameAllowed('sort', deck.subject)) {
      for (const item of deck.items) if (item.topic) add(viSegment(TOPICS[item.topic]));
    }
    // Thư Viện Bay: Tomo đọc tên nhóm cần tìm sau `phrases.libraryFind` (phase-2 E1), chỉ nhóm dùng được ở trò
    if (gameAllowed('library', deck.subject)) {
      for (const topic of libraryTopics(deck.items)) add(viSegment(TOPICS[topic]));
    }
    for (const item of deck.items) cardSegments(deck, item).forEach(add);
  }
  // Đèn Pin của Viết Lại Từ đọc riêng chữ cái vừa hiện.
  for (const deck of decks) termLetters(deck).forEach((text) => add({ lang: deck.termLang, text }));
  for (const { deck, sentences } of extra.sentenceDecks ?? []) {
    for (const sentence of sentences.sentences) {
      sentenceSegments(deck, sentence).forEach(add);
      sentence.chunks.forEach((_, i) => add(chunkSegment(deck, sentence, i)));
      for (const d of sentence.distractors ?? []) add({ lang: deck.termLang, text: d });
    }
  }
  for (const maze of extra.mazes ?? []) add(viSegment(maze.hintVi));
  for (const board of extra.assembly ?? []) add(viSegment(board.titleVi));
  for (const k of extra.kana ?? []) add(kanaSegment(k.char));
  for (const { deck, regions } of extra.regions ?? []) {
    for (const region of regions) regionTitleSegments(deck, region).forEach(add);
  }
  for (const tier of extra.tiers ?? []) add(viSegment(tierNameVi(tier)));
  if (extra.alphabet?.length) [FIND, IS_FOR].forEach(add);
  for (const letter of extra.alphabet ?? []) letterSegments(letter).forEach(add);
  for (const snippet of extra.bugs ?? []) add(viSegment(snippet.explainVi));
  (extra.kanji ?? []).forEach(add);
  for (const { deck, dialogues } of extra.dialogues ?? []) {
    for (const d of dialogues) dialogueSegments(deck, d).forEach(add);
  }
  for (const story of extra.stories ?? []) storySpeech(story).forEach(add);
  (extra.bakery ?? []).forEach(add);
  for (const slot of extra.decor?.slots ?? []) add(viSegment(slot.nameVi));
  for (const item of extra.decor?.items ?? []) add(viSegment(item.nameVi));
  (extra.examples2 ?? []).forEach(add);
  (extra.board ?? []).forEach(add);
  return [...seen.values()];
}

export const speechLangs: SpeechLang[] = ['vi', 'en', 'ja'];
