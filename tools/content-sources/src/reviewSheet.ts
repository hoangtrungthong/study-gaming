/**
 * Bảng duyệt vùng `draft` cho chủ sản phẩm (D-3, content-sources việc 11.4): mỗi vùng liệt kê từ mới (ở màn dạy từ đó lần
 * đầu), câu (ở màn dùng câu đó lần đầu, kèm khối nhiễu; câu đã dùng ở vùng đã duyệt trước đó thì bỏ), chữ kana, mê cung và trò của từng màn, kèm cột Duyệt / Ghi chú để trống.
 * Xuất Markdown (đọc trên GitHub) và CSV (mở bằng Google Sheets / Excel).
 */
import { gameNamesVi, type Deck, type Region, type SentenceDeck, type Subject } from '@study/content';

export type ReviewKind = 'thẻ' | 'câu' | 'kana' | 'mê cung';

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
}

export interface ReviewSheet {
  subject: Subject;
  regions: number;
  rows: ReviewRow[];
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
  ['approve', 'Duyệt'],
  ['note', 'Ghi chú'],
];

const EMPTY = { reading: '', hanViet: '', emoji: '', meaningVi: '', example: '', exampleVi: '', explainVi: '' };

/** Các dòng duyệt của mọi vùng `draft` của một môn, theo thứ tự vùng rồi thứ tự màn. */
export function buildReviewSheet(
  subject: Subject,
  regions: Region[],
  deck: Deck,
  sentences?: SentenceDeck,
): ReviewSheet {
  const items = new Map(deck.items.map((i) => [i.id, i]));
  const sentenceById = new Map((sentences?.sentences ?? []).map((s) => [s.id, s]));
  const drafts = regions.filter((r) => r.status === 'draft').sort((a, b) => a.order - b.order);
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
      if (level.kana?.length) rows.push({ ...at, ...EMPTY, kind: 'kana', id: level.id, term: level.kana.join(' ') });
      if (level.maze) rows.push({ ...at, ...EMPTY, kind: 'mê cung', id: level.maze, term: level.maze });
    }
  }
  return { subject, regions: drafts.length, rows };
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

/** Thoát ký tự Markdown / HTML để chữ nội dung không thành cột bảng, liên kết hay thẻ HTML. */
const mdCell = (value: string) => value.replace(/[|<>[\]`\\]/g, (ch) => `\\${ch}`).replace(/\r?\n/g, ' ');

/** Markdown: mỗi vùng một mục, bảng thẻ (kèm màn, trò) rồi bảng câu / kana / mê cung; ô Duyệt để ghi "ok" hoặc sửa. */
export function renderReviewMarkdown(sheet: ReviewSheet, date: string): string {
  const out = [
    `# Bảng duyệt vùng draft — ${sheet.subject} — ${date}`,
    '',
    `${sheet.regions} vùng draft, ${sheet.rows.filter((r) => r.kind === 'thẻ').length} thẻ mới, ` +
      `${sheet.rows.filter((r) => r.kind === 'câu').length} câu mới. Sinh bằng \`pnpm content-sources review-sheet ` +
      `${sheet.subject}\` (cùng bản CSV để mở bằng Google Sheets). Mỗi thẻ chỉ ghi ở màn dạy nó lần đầu, mỗi câu ở màn dùng nó lần đầu; màn ôn không ghi lại.`,
    'Ghi "ok" vào cột Duyệt, hoặc ghi cách sửa vào Ghi chú.',
  ];
  const byRegion = new Map<string, ReviewRow[]>();
  for (const row of sheet.rows) byRegion.set(row.regionId, [...(byRegion.get(row.regionId) ?? []), row]);
  for (const [regionId, rows] of byRegion) {
    out.push('', `## ${regionId} — ${rows[0]!.regionTitle}`, '');
    const cards = rows.filter((r) => r.kind === 'thẻ');
    if (cards.length) {
      out.push(
        '| Màn | Trò | Từ | Cách đọc | Hán Việt | Emoji | Nghĩa | Câu ví dụ | Dịch | Giải thích | Duyệt | Ghi chú |',
      );
      out.push('|---|---|---|---|---|---|---|---|---|---|---|---|');
      for (const r of cards) {
        const cells = [
          r.levelId,
          r.game,
          r.term,
          r.reading,
          r.hanViet,
          r.emoji,
          r.meaningVi,
          r.example,
          r.exampleVi,
          r.explainVi,
        ];
        out.push(`| ${cells.map(mdCell).join(' | ')} |  |  |`);
      }
    }
    const others = rows.filter((r) => r.kind !== 'thẻ');
    if (others.length) {
      out.push('', '| Màn | Trò | Loại | Nội dung | Cách đọc | Emoji | Nghĩa | Giải thích | Duyệt | Ghi chú |');
      out.push('|---|---|---|---|---|---|---|---|---|---|');
      for (const r of others) {
        const cells = [r.levelId, r.game, r.kind, r.term, r.reading, r.emoji, r.meaningVi, r.explainVi];
        out.push(`| ${cells.map(mdCell).join(' | ')} |  |  |`);
      }
    }
  }
  return out.join('\n') + '\n';
}
