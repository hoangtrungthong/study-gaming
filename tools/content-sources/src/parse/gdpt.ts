import { parseCsvRecords } from '../csv';
import type { GdptTerm } from '../types';

/**
 * Chương trình GDPT 2018 môn Tin học (TT 32/2018/TT-BGDĐT) chỉ có bản PDF, không có bản máy đọc được, nên thuật ngữ
 * được chép tay vào CSV, mỗi dòng một thuật ngữ:
 *
 * `grade,strand,term,english,reference`
 * - `grade`: lớp 3–12
 * - `strand`: mạch nội dung như trong chương trình (vd. "A. Máy tính và cộng đồng")
 * - `term`: thuật ngữ đúng chữ trong văn bản chương trình (không lấy từ SGK — có bản quyền)
 * - `english`: thuật ngữ tiếng Anh tương ứng (người soạn điền, có thể trống)
 * - `reference`: chỗ trong văn bản (trang / mục) để người duyệt mở lại
 *
 * Trả về các dòng hợp lệ và lỗi từng dòng (số dòng tính cả tiêu đề).
 */
export function parseGdpt(csv: string): { terms: GdptTerm[]; errors: string[] } {
  const terms: GdptTerm[] = [];
  const errors: string[] = [];
  parseCsvRecords(csv).forEach((row, i) => {
    const line = i + 2;
    const grade = Number(row['grade']);
    const term = row['term'] ?? '';
    if (!Number.isInteger(grade) || grade < 3 || grade > 12) errors.push(`dòng ${line}: lớp phải từ 3 đến 12`);
    else if (!term) errors.push(`dòng ${line}: thiếu thuật ngữ`);
    else if (!row['reference']) errors.push(`dòng ${line}: thiếu chỗ trích trong văn bản`);
    else {
      terms.push({
        grade,
        strand: row['strand'] ?? '',
        term,
        english: row['english'] ?? '',
        reference: row['reference'],
      });
    }
  });
  return { terms, errors };
}
