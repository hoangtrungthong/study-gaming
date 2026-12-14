import bugsIt from '../data/bugs/it.json' with { type: 'json' };
import type { BugFile, BugSnippet, Level } from './types.js';

/**
 * File đoạn code Săn Bọ (phase-2 I3). Hiện chỉ có đoạn mẫu, `status: 'draft'`: nội dung thật chờ tầng IT sau (P2-Q17), vùng
 * đã duyệt không dùng được đoạn của file còn `draft` (`validateRegions`).
 */
export const bugFile: BugFile = bugsIt as BugFile;

/** Số ký tự tối đa một dòng code: vừa khung 390 px mà không phải cuộn ngang (đề xuất, chờ chủ sản phẩm chốt). */
export const BUG_LINE_MAX = 32;
/** Số dòng tối đa một đoạn code. */
export const BUG_LINES_MAX = 10;
/** Số ký tự tối đa của lời giải thích: khoảng 15 giây đọc (`docs/ai/40-conventions.md` mục 5). */
export const BUG_EXPLAIN_MAX = 200;

/** Các đoạn code của màn theo thứ tự `level.snippets`; id không có trong file thì bỏ. */
export function levelSnippets(level: Level, file: BugFile = bugFile): BugSnippet[] {
  return (level.snippets ?? [])
    .map((id) => file.snippets.find((s) => s.id === id))
    .filter((s): s is BugSnippet => s !== undefined);
}

/**
 * Kiểm file đoạn code Săn Bọ: id `it-bug-<slug>` không trùng (đoạn mẫu `-sample-` chỉ ở file `draft`), code Python, 2…`BUG_LINES_MAX` dòng (ít nhất 2 dòng có chữ),
 * mỗi dòng không quá `BUG_LINE_MAX` ký tự và không có tab, `bugLine` trỏ tới một dòng có chữ, có lời giải thích vừa đọc.
 */
export function validateBugFile(file: BugFile): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  if (file.status !== undefined && file.status !== 'draft' && file.status !== 'reviewed')
    errors.push('bugs: status phải là draft hoặc reviewed');
  for (const s of file.snippets) {
    const where = `bugs/${s.id}`;
    if (!/^it-bug-[a-z0-9]+(-[a-z0-9]+)*$/.test(s.id)) errors.push(`${where}: id phải có dạng it-bug-<slug>`);
    if (ids.has(s.id)) errors.push(`${where}: trùng id`);
    if (s.id.includes('-sample-') && file.status !== 'draft') errors.push(`${where}: đoạn mẫu chỉ ở file draft`);
    ids.add(s.id);
    if (s.lang !== 'python') errors.push(`${where}: lang phải là python`);
    if (s.lines.length > BUG_LINES_MAX) errors.push(`${where}: quá ${BUG_LINES_MAX} dòng`);
    if (s.lines.filter((l) => l.trim()).length < 2) errors.push(`${where}: cần ít nhất 2 dòng có code`);
    s.lines.forEach((line, i) => {
      if (line.includes('\t')) errors.push(`${where}: dòng ${i + 1} thụt lề bằng tab, dùng dấu cách`);
      if ([...line].length > BUG_LINE_MAX) errors.push(`${where}: dòng ${i + 1} dài quá ${BUG_LINE_MAX} ký tự`);
    });
    if (!Number.isInteger(s.bugLine) || s.bugLine < 1 || s.bugLine > s.lines.length)
      errors.push(`${where}: bugLine phải từ 1 tới ${s.lines.length}`);
    else if (!s.lines[s.bugLine - 1]!.trim()) errors.push(`${where}: bugLine trỏ vào dòng trống`);
    if (!s.explainVi?.trim()) errors.push(`${where}: thiếu explainVi`);
    else if (s.explainVi.length > BUG_EXPLAIN_MAX) errors.push(`${where}: explainVi dài quá ${BUG_EXPLAIN_MAX} ký tự`);
  }
  return errors;
}
