/**
 * Bảng duyệt vùng `draft` cho chủ sản phẩm (D-3, content-sources việc 11.4): mỗi vùng liệt kê từ mới (ở màn dạy từ đó lần
 * đầu), câu (ở màn dùng câu đó lần đầu, kèm khối nhiễu; câu đã dùng ở vùng đã duyệt trước đó thì bỏ), chữ kana, mê cung và trò
 * của từng màn, kèm cột Duyệt / Ghi chú để trống. Mỗi loại nội dung một bảng Markdown (`REVIEW_TABLES`); nội dung riêng của màn
 * lấy qua `LEVEL_REVIEW_ROWS` để trò mới (phase-2 P2-B) thêm loại nội dung bằng một dòng.
 * Xuất Markdown (đọc trên GitHub) và CSV (mở bằng Google Sheets / Excel).
 */
import {
  bakeryFile,
  bakeryLineText,
  bakeryLineVi,
  bakeryShop,
  bugFile,
  decks,
  DIALOGUE_SPEAKERS,
  dialogueById,
  dialogueFiles,
  gameNamesVi,
  kanjiPartsFile,
  levelSnippets,
  networkFile,
  TOPICS,
  type BakeryFile,
  type BugFile,
  type Deck,
  type DialogueFile,
  type KanjiPartsFile,
  type Level,
  type NetworkFile,
  type Region,
  type SentenceDeck,
  type Subject,
} from '@study/content';
import { storyReviewRows } from './storyReview';

/** Các loại nội dung của bảng duyệt; mỗi loại nằm ở đúng một bảng của `REVIEW_TABLES`. */
export const REVIEW_KINDS = [
  'thẻ',
  'câu',
  'kana',
  'mê cung',
  'mạng',
  'đoạn code',
  'ghép kanji',
  'hình máy',
  'lời thoại',
  'truyện',
  'lựa chọn',
  'tiệm bánh',
] as const;
export type ReviewKind = (typeof REVIEW_KINDS)[number];

export interface ReviewRow {
  regionId: string;
  regionTitle: string;
  levelId: string;
  game: string;
  kind: ReviewKind;
  id: string;
  term: string;
  reading: string;
  hanViet: string;
  emoji: string;
  meaningVi: string;
  example: string;
  exampleVi: string;
  explainVi: string;
  /** Săn Bọ: số dòng có lỗi. */
  bugLine: string;
  /** Nhóm chủ đề của thẻ (P2-Q13): "tên tiếng Việt (mã)", AI gắn, chờ chủ sản phẩm duyệt; dòng không phải thẻ để trống. */
  topic: string;
}

export interface ReviewSheet {
  subject: Subject;
  regions: number;
  rows: ReviewRow[];
  /** Số vùng đã lọc (`--regions`, P2-C); không có là mọi vùng draft. */
  only?: number[];
}

/** Số vùng lớn nhất nhận ở `--regions` / `release` (chặn khoảng quá lớn như `1-999999999`). */
export const MAX_REGION_NUMBER = 999;

/**
 * Đọc danh sách số vùng (`3`, `3-5`, `3,4`; nhiều đối số thì gộp), sắp tăng, bỏ trùng. Trả `undefined` khi có phần không
 * phải số nguyên dương, khoảng ngược (`5-3`) hoặc số lớn hơn `MAX_REGION_NUMBER`.
 */
export function parseRegionNumbers(args: readonly string[]): number[] | undefined {
  const out = new Set<number>();
  const parts = args.flatMap((a) => a.split(','));
  if (!parts.length) return undefined;
  for (const part of parts) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(part.trim());
    const from = Number(m?.[1]);
    const to = Number(m?.[2] ?? m?.[1]);
    if (!m || from < 1 || to < from || to > MAX_REGION_NUMBER) return undefined;
    for (let n = from; n <= to; n++) out.add(n);
  }
  return [...out].sort((a, b) => a - b);
}

/** Chữ hiển thị của danh sách vùng: khoảng liền gộp lại (`3-5`, `3-5,7`). */
export function formatRegionNumbers(list: readonly number[]): string {
  const parts: string[] = [];
  for (let i = 0; i < list.length;) {
    let j = i;
    while (j + 1 < list.length && list[j + 1] === list[j]! + 1) j++;
    parts.push(j > i ? `${list[i]}-${list[j]}` : `${list[i]}`);
    i = j + 1;
  }
  return parts.join(',');
}

export const REVIEW_COLUMNS: readonly [keyof ReviewRow | 'approve' | 'note', string][] = [
  ['regionId', 'Vùng'],
  ['regionTitle', 'Tên vùng'],
  ['levelId', 'Màn'],
  ['game', 'Trò'],
  ['kind', 'Loại'],
  ['id', 'Mã'],
  ['term', 'Từ / câu'],
  ['reading', 'Cách đọc'],
  ['hanViet', 'Hán Việt'],
  ['emoji', 'Emoji'],
  ['meaningVi', 'Nghĩa'],
  ['example', 'Câu ví dụ'],
  ['exampleVi', 'Dịch ví dụ'],
  ['explainVi', 'Giải thích'],
  ['bugLine', 'Dòng lỗi'],
  ['topic', 'Chủ đề'],
  ['approve', 'Duyệt'],
  ['note', 'Ghi chú'],
];

const EMPTY = {
  reading: '',
  hanViet: '',
  emoji: '',
  meaningVi: '',
  example: '',
  exampleVi: '',
  explainVi: '',
  bugLine: '',
  topic: '',
};

/** Phần riêng của một dòng nội dung màn: loại, mã, nội dung; cột khác thiếu thì để trống. */
export type LevelReviewRow = Pick<ReviewRow, 'kind' | 'id' | 'term'> & Partial<typeof EMPTY>;

/**
 * Code của một đoạn Săn Bọ trên một ô: dòng đánh số, nối bằng ⏎ (ô Markdown không xuống dòng được), thụt lề đầu dòng đổi thành
 * `·` để còn thấy (Markdown gộp dấu cách).
 */
export function snippetCell(lines: readonly string[]): string {
  return lines.map((line, i) => `${i + 1}: ${line.replace(/^ +/, (m) => '·'.repeat(m.length))}`).join(' ⏎ ');
}

/** Dòng duyệt của các đoạn code Săn Bọ của màn (phase-2 I3). */
export function snippetReviewRows(level: Level, file: BugFile = bugFile): LevelReviewRow[] {
  return levelSnippets(level, file).map((s) => ({
    kind: 'đoạn code',
    id: s.id,
    term: snippetCell(s.lines),
    bugLine: String(s.bugLine),
    explainVi: s.explainVi,
  }));
}

/**
 * Nội dung riêng của màn (ngoài thẻ mới và câu) ghi vào bảng duyệt, mỗi loại nội dung một hàm (phase-2 design §4.1). Trò mới
 * có loại nội dung mới (P2-B) thêm một hàm ở đây, thêm loại vào `REVIEW_KINDS` và vào một bảng của `REVIEW_TABLES`.
 */
export const LEVEL_REVIEW_ROWS: readonly ((level: Level) => LevelReviewRow[])[] = [
  (level) => (level.kana?.length ? [{ kind: 'kana', id: level.id, term: level.kana.join(' ') }] : []),
  (level) => (level.maze ? [{ kind: 'mê cung', id: level.maze, term: level.maze }] : []),
  (level) => (level.network ? [networkReviewRow(level.network)] : []),
  (level) => snippetReviewRows(level),
  (level) => kanjiReviewRows(level),
  (level) => (level.board ? [{ kind: 'hình máy', id: level.board, term: level.board }] : []),
  (level) => dialogueReviewRows(level),
  (level) => (level.game === 'bakery' ? [bakeryReviewRow()] : []),
];

/** Một câu kèm cách đọc (tiếng Nhật có kanji): `山です。 (やまです。)`. */
const withReading = (text: string, reading?: string) => (reading ? `${text} (${reading})` : text);

/**
 * Dòng duyệt của các lời thoại Ai Nói Gì của màn (phase-2 G6), lấy cả file còn `draft`: `term` là "nhân vật: lời", `reading`
 * cách đọc của lời, `meaningVi` dịch lời, `example` / `exampleVi` / `emoji` câu đáp đúng, `explainVi` các câu đáp sai. Mã không
 * có trong file thì chỉ ghi mã (`validateDialogueLevels` báo lỗi).
 */
export function dialogueReviewRows(
  level: Level,
  files: Partial<Record<Subject, DialogueFile>> = dialogueFiles,
): LevelReviewRow[] {
  return (level.dialogues ?? []).map((id) => {
    const d = dialogueById(id, files);
    if (!d) return { kind: 'lời thoại', id, term: id };
    const right = d.choices.find((c) => c.correct);
    const name = DIALOGUE_SPEAKERS[d.speaker]?.nameVi ?? d.speaker;
    return {
      kind: 'lời thoại',
      id,
      term: `${name}: ${d.line}`,
      reading: d.reading ?? '',
      meaningVi: d.lineVi,
      emoji: right?.emoji ?? '',
      example: right ? withReading(right.text, right.reading) : '',
      exampleVi: right?.textVi ?? '',
      explainVi: d.choices
        .filter((c) => !c.correct)
        .map((c) => `${c.emoji} ${withReading(c.text, c.reading)} (${c.textVi})`)
        .join('; '),
    };
  });
}

/**
 * Dòng duyệt của màn Ghép Bộ Kanji (phase-2 J3): mỗi chữ của `kanjiSet` một dòng, phép ghép "人 + 木 = 休", âm On / Kun, Hán
 * Việt, nghĩa, câu dễ nhớ. Đọc cả bảng ghép còn `draft` (đang chờ duyệt); chữ không có trong bảng thì ghi rõ để người duyệt thấy.
 */
export function kanjiReviewRows(level: Level, file: KanjiPartsFile = kanjiPartsFile): LevelReviewRow[] {
  return (level.kanjiSet ?? []).map((k) => {
    const entry = file.kanji.find((e) => e.kanji === k);
    if (!entry) return { kind: 'ghép kanji', id: k, term: `${k} (chưa có trong bảng ghép)` };
    return {
      kind: 'ghép kanji',
      id: k,
      term: `${entry.parts.join(' + ')} = ${k}`,
      reading: [entry.on, entry.kun].filter(Boolean).join(' / '),
      hanViet: entry.hanViet,
      emoji: entry.emoji,
      meaningVi: entry.meaningVi,
      explainVi: entry.explainVi,
    };
  });
}

/** Dòng nội dung gắn với vùng chứ không với một màn (truyện, phase-2 E3); tự ghi màn và trò. */
export type RegionReviewRow = LevelReviewRow & Pick<ReviewRow, 'levelId' | 'game'>;

/** Nội dung riêng của vùng ghi vào bảng duyệt, sau các màn của vùng; mỗi loại nội dung một hàm. */
export const REGION_REVIEW_ROWS: readonly ((region: Region) => RegionReviewRow[])[] = [
  (region) => storyReviewRows(region),
];

export interface ReviewTable {
  /** Các loại nội dung ghi vào bảng này. */
  kinds: readonly ReviewKind[];
  /** Cột của bảng Markdown theo thứ tự; cột Duyệt / Ghi chú luôn thêm ở cuối. */
  columns: readonly [keyof ReviewRow, string][];
}

/**
 * Bảng Markdown của mỗi vùng, theo loại nội dung (phase-2 design §4.1): bảng thẻ có cột của thẻ; câu, kana, mê cung chung một
 * bảng. Loại nội dung mới cần cột khác thì thêm một bảng (và cột vào `ReviewRow`, `REVIEW_COLUMNS` cho CSV).
 */
export const REVIEW_TABLES: readonly ReviewTable[] = [
  {
    kinds: ['thẻ'],
    columns: [
      ['levelId', 'Màn'],
      ['game', 'Trò'],
      ['term', 'Từ'],
      ['reading', 'Cách đọc'],
      ['hanViet', 'Hán Việt'],
      ['emoji', 'Emoji'],
      ['meaningVi', 'Nghĩa'],
      ['example', 'Câu ví dụ'],
      ['exampleVi', 'Dịch'],
      ['explainVi', 'Giải thích'],
      ['topic', 'Chủ đề'],
    ],
  },
  {
    kinds: ['câu', 'kana', 'mê cung', 'hình máy'],
    columns: [
      ['levelId', 'Màn'],
      ['game', 'Trò'],
      ['kind', 'Loại'],
      ['term', 'Nội dung'],
      ['reading', 'Cách đọc'],
      ['emoji', 'Emoji'],
      ['meaningVi', 'Nghĩa'],
      ['explainVi', 'Giải thích'],
    ],
  },
  // Ai Nói Gì (phase-2 G6): lời nhân vật và các câu đáp
  {
    kinds: ['lời thoại'],
    columns: [
      ['levelId', 'Màn'],
      ['game', 'Trò'],
      ['id', 'Mã'],
      ['term', 'Lời nhân vật'],
      ['reading', 'Cách đọc'],
      ['meaningVi', 'Dịch'],
      ['emoji', 'Hình câu đúng'],
      ['example', 'Câu đáp đúng'],
      ['exampleVi', 'Dịch câu đáp'],
      ['explainVi', 'Câu đáp sai'],
    ],
  },
  // Gửi Thư Qua Mạng (phase-2 I6): đường thư đi (thuật ngữ, nghĩa) và các nút không nằm trên đường
  {
    kinds: ['mạng'],
    columns: [
      ['levelId', 'Màn'],
      ['game', 'Trò'],
      ['id', 'Mã bản đồ'],
      ['term', 'Đường thư đi'],
      ['meaningVi', 'Nghĩa'],
      ['explainVi', 'Nút khác'],
    ],
  },
  {
    kinds: ['đoạn code'],
    columns: [
      ['levelId', 'Màn'],
      ['game', 'Trò'],
      ['id', 'Mã'],
      ['term', 'Code'],
      ['bugLine', 'Dòng lỗi'],
      ['explainVi', 'Giải thích'],
    ],
  },
  // Ghép Bộ Kanji (phase-2 J3): phép ghép, cách đọc, Hán Việt, câu dễ nhớ
  {
    kinds: ['ghép kanji'],
    columns: [
      ['levelId', 'Màn'],
      ['game', 'Trò'],
      ['term', 'Phép ghép'],
      ['reading', 'On / Kun'],
      ['hanViet', 'Hán Việt'],
      ['emoji', 'Emoji'],
      ['meaningVi', 'Nghĩa'],
      ['explainVi', 'Câu dễ nhớ'],
    ],
  },
  {
    kinds: ['truyện', 'lựa chọn'],
    columns: [
      ['levelId', 'Màn'],
      ['kind', 'Loại'],
      ['id', 'Mã'],
      ['term', 'Nội dung'],
      ['emoji', 'Emoji'],
      ['meaningVi', 'Dịch'],
      ['explainVi', 'Tomo hỏi'],
    ],
  },
  // Tiệm Bánh (phase-2 J2): thực đơn, số đếm và một câu khách mẫu
  {
    kinds: ['tiệm bánh'],
    columns: [
      ['levelId', 'Màn'],
      ['game', 'Trò'],
      ['term', 'Món'],
      ['emoji', 'Emoji'],
      ['meaningVi', 'Nghĩa'],
      ['reading', 'Số đếm'],
      ['example', 'Câu khách mẫu'],
      ['exampleVi', 'Dịch'],
    ],
  },
];

/**
 * Dòng duyệt của một bản đồ mạng (phase-2 I6): `term` là đường thư đi theo thuật ngữ, `meaningVi` theo nghĩa tiếng Việt,
 * `explainVi` các nút không nằm trên đường. Bản đồ không có trong file thì chỉ ghi mã (`validateNetworkLevels` báo lỗi).
 */
export function networkReviewRow(id: string, file: NetworkFile = networkFile, deck: Deck = decks.it): LevelReviewRow {
  const map = file.networks.find((n) => n.id === id);
  if (!map) return { kind: 'mạng', id, term: id };
  const item = (nodeId: string) => {
    const itemId = map.nodes.find((n) => n.id === nodeId)?.itemId;
    return deck.items.find((i) => i.id === itemId);
  };
  const names = (ids: string[], key: 'term' | 'meaningVi') => ids.map((n) => item(n)?.[key] ?? n);
  const others = map.nodes.filter((n) => !map.path.includes(n.id)).map((n) => n.id);
  return {
    kind: 'mạng',
    id,
    term: names(map.path, 'term').join(' → '),
    meaningVi: names(map.path, 'meaningVi').join(' → '),
    explainVi: names(others, 'term').join(', '),
  };
}

/**
 * Dòng duyệt của màn Tiệm Bánh (phase-2 J2): món của thực đơn (từ, emoji, nghĩa), các số đếm, và câu khách mẫu với món đầu
 * + số lớn nhất. Đọc cả thực đơn còn `draft` (đang chờ duyệt).
 */
export function bakeryReviewRow(file: BakeryFile = bakeryFile, deck: Deck = decks.ja): LevelReviewRow {
  const shop = bakeryShop(deck, { ...file, status: 'reviewed' })!;
  const food = shop.menu[0];
  const counter = shop.counters.at(-1);
  const sample = food && counter;
  return {
    kind: 'tiệm bánh',
    id: 'bakery/ja',
    term: shop.menu.map((i) => i.term).join(', '),
    emoji: shop.menu.map((i) => i.emoji).join(' '),
    meaningVi: shop.menu.map((i) => i.meaningVi).join(', '),
    reading: shop.counters.map((i) => i.reading ?? i.term).join(', '),
    example: sample ? bakeryLineText(food, counter) : '',
    exampleVi: sample ? bakeryLineVi(food, shop.counters.length) : '',
  };
}

/**
 * Các dòng duyệt của các vùng `draft` của một môn, theo thứ tự vùng rồi thứ tự màn. `only` (số vùng, P2-C duyệt theo lô):
 * chỉ lấy các vùng đó; vùng không có hoặc không còn `draft` thì báo lỗi để không duyệt nhầm lô.
 */
export function buildReviewSheet(
  subject: Subject,
  regions: Region[],
  deck: Deck,
  sentences?: SentenceDeck,
  only?: readonly number[],
): ReviewSheet {
  const items = new Map(deck.items.map((i) => [i.id, i]));
  const sentenceById = new Map((sentences?.sentences ?? []).map((s) => [s.id, s]));
  if (only) {
    const draftOrders = new Set(regions.filter((r) => r.status === 'draft').map((r) => r.order));
    const bad = only.filter((n) => !draftOrders.has(n));
    if (bad.length) throw new Error(`${subject}: không có vùng draft ${bad.map((n) => `${subject}-r${n}`).join(', ')}`);
  }
  const drafts = regions
    .filter((r) => r.status === 'draft' && (!only || only.includes(r.order)))
    .sort((a, b) => a.order - b.order);
  // Câu đã dùng ở vùng đã duyệt đứng trước vùng draft đầu tiên: không ghi lại để duyệt
  const firstDraft = drafts[0]?.order ?? Infinity;
  const seenSentences = new Set<string>(
    regions
      .filter((r) => r.status !== 'draft' && r.order < firstDraft)
      .flatMap((r) => r.levels.flatMap((l) => l.sentences ?? [])),
  );
  const rows: ReviewRow[] = [];

  for (const region of drafts) {
    const base = { regionId: region.id, regionTitle: `${region.titleVi} — ${region.titleTarget}` };
    for (const level of region.levels) {
      const at = { ...base, levelId: level.id, game: gameNamesVi[level.game] };
      for (const id of level.newWords ?? []) {
        const item = items.get(id);
        if (!item) throw new Error(`${level.id}: không có thẻ ${id} trong ${subject}.json`);
        rows.push({
          ...at,
          kind: 'thẻ',
          id,
          term: item.term,
          reading: item.reading ?? '',
          hanViet: item.hanViet ?? '',
          emoji: item.emoji,
          meaningVi: item.meaningVi,
          example: item.example ?? '',
          exampleVi: item.exampleVi ?? '',
          explainVi: item.explainVi ?? '',
          bugLine: '',
          // Mã lạ (chưa qua validateDeck) thì ghi nguyên mã để chủ sản phẩm thấy
          topic: !item.topic
            ? ''
            : Object.hasOwn(TOPICS, item.topic)
              ? `${TOPICS[item.topic]} (${item.topic})`
              : item.topic,
        });
      }
      for (const id of level.sentences ?? []) {
        if (seenSentences.has(id)) continue;
        seenSentences.add(id);
        const sentence = sentenceById.get(id);
        if (!sentence) throw new Error(`${level.id}: không có câu ${id} trong sentences/${subject}.json`);
        const readings = sentence.readings ?? [];
        rows.push({
          ...at,
          ...EMPTY,
          kind: 'câu',
          id,
          term: sentence.chunks.join(subject === 'ja' ? '' : ' '),
          // Tiếng Nhật: câu đọc bằng かな (khối không có kanji giữ nguyên); câu không có kanji thì để trống
          reading: readings.some((r) => r) ? sentence.chunks.map((c, k) => readings[k] ?? c).join('') : '',
          emoji: sentence.emoji ?? '',
          meaningVi: sentence.textVi,
          explainVi: sentence.distractors?.length ? `Khối nhiễu: ${sentence.distractors.join(', ')}` : '',
        });
      }
      for (const rowsOf of LEVEL_REVIEW_ROWS) for (const row of rowsOf(level)) rows.push({ ...at, ...EMPTY, ...row });
    }
    for (const rowsOf of REGION_REVIEW_ROWS) for (const row of rowsOf(region)) rows.push({ ...base, ...EMPTY, ...row });
  }
  return { subject, regions: drafts.length, rows, ...(only ? { only: [...only] } : {}) };
}

/** Ô bắt đầu bằng = + - @ (cả dạng toàn khổ), tab, CR: Sheets / Excel coi là công thức → thêm `'` để giữ là chữ. */
const FORMULA_START = /^[=+\-@\t\r＝＋－＠]/;

const csvCell = (raw: string) => {
  const value = FORMULA_START.test(raw) ? `'${raw}` : raw;
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
};

/** CSV RFC 4180 có BOM (Excel đọc đúng UTF-8), một dòng tiêu đề + một dòng mỗi mục; cột Duyệt / Ghi chú để trống. */
export function renderReviewCsv(sheet: ReviewSheet): string {
  const lines = [REVIEW_COLUMNS.map(([, label]) => label)];
  for (const row of sheet.rows) {
    lines.push(REVIEW_COLUMNS.map(([key]) => (key === 'approve' || key === 'note' ? '' : row[key])));
  }
  return '﻿' + lines.map((cells) => cells.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/**
 * Thoát ký tự Markdown / HTML để chữ nội dung không thành cột bảng, liên kết, thẻ HTML hay chữ đậm / nghiêng (code Săn Bọ có
 * `__init__`, `a * b`).
 */
const mdCell = (value: string) => value.replace(/[|<>[\]`\\*_~&]/g, (ch) => `\\${ch}`).replace(/\r?\n/g, ' ');

/**
 * Markdown: mỗi vùng một mục, mỗi bảng của `REVIEW_TABLES` có dòng thì ghi (thẻ rồi câu / kana / mê cung); ô Duyệt để ghi "ok"
 * hoặc sửa.
 */
export function renderReviewMarkdown(sheet: ReviewSheet, date: string): string {
  const only = sheet.only ? ` --regions ${formatRegionNumbers(sheet.only)}` : '';
  const out = [
    `# Bảng duyệt vùng draft — ${sheet.subject}${sheet.only ? ` — vùng ${formatRegionNumbers(sheet.only)}` : ''} — ${date}`,
    '',
    `${sheet.regions} vùng draft, ${sheet.rows.filter((r) => r.kind === 'thẻ').length} thẻ mới, ` +
      `${sheet.rows.filter((r) => r.kind === 'câu').length} câu mới. Sinh bằng \`pnpm content-sources review-sheet ` +
      `${sheet.subject}${only}\` (cùng bản CSV để mở bằng Google Sheets). Mỗi thẻ chỉ ghi ở màn dạy nó lần đầu, mỗi câu ở màn dùng nó lần đầu; màn ôn không ghi lại.`,
    'Ghi "ok" vào cột Duyệt, hoặc ghi cách sửa vào Ghi chú.',
    'Cột Chủ đề do AI gắn (P2-Q13), chờ chủ sản phẩm duyệt: sửa thì ghi nhóm khác vào Ghi chú. Các nhóm: ' +
      `${Object.entries(TOPICS)
        .map(([code, label]) => `${label} (${code})`)
        .join(', ')}.`,
  ];
  const byRegion = new Map<string, ReviewRow[]>();
  for (const row of sheet.rows) byRegion.set(row.regionId, [...(byRegion.get(row.regionId) ?? []), row]);
  for (const [regionId, rows] of byRegion) {
    out.push('', `## ${regionId} — ${rows[0]!.regionTitle}`);
    for (const table of REVIEW_TABLES) {
      const list = rows.filter((r) => table.kinds.includes(r.kind));
      if (!list.length) continue;
      out.push('');
      const labels = [...table.columns.map(([, label]) => label), 'Duyệt', 'Ghi chú'];
      out.push(`| ${labels.join(' | ')} |`, `|${labels.map(() => '---').join('|')}|`);
      for (const r of list) out.push(`| ${table.columns.map(([key]) => mdCell(r[key])).join(' | ')} |  |  |`);
    }
  }
  return out.join('\n') + '\n';
}
