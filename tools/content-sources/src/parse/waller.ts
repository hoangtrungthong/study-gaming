import type { JlptLevel } from '@study/content';
import { stripTags } from '../text';
import type { WallerKanji, WallerWord } from '../types';

/** Các dòng `<tr>` của bảng dữ liệu (bảng có `border="1"`), mỗi dòng là mảng chữ của các ô `<td>`. */
function tableRows(html: string): string[][] {
  const start = html.search(/<table[^>]*border="1"/i);
  if (start < 0) return [];
  const end = html.indexOf('</table>', start);
  const table = html.slice(start, end < 0 ? undefined : end);
  const rows: string[][] = [];
  for (const [, row] of table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...row!.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(([, cell]) => stripTags(cell!));
    if (cells.length > 0) rows.push(cells);
  }
  return rows;
}

/** Trang từ vựng Waller (bản lưu trữ tanos.co.uk): cột Kanji, Hiragana, English. */
export function parseWallerVocab(html: string, level: JlptLevel): WallerWord[] {
  return tableRows(html)
    .filter((cells) => cells.length >= 3 && cells[1])
    .map(([kanji, kana, english]) => ({ level, kanji: kanji!, kana: kana!, english: english! }));
}

/** Trang kanji Waller: cột Kanji, Onyomi, Kunyomi, English. Cách đọc ngăn bằng khoảng trắng. */
export function parseWallerKanji(html: string, level: JlptLevel): WallerKanji[] {
  const split = (text: string) => text.split(' ').filter((r) => r && r !== '-');
  return tableRows(html)
    .filter((cells) => cells.length >= 4 && cells[0])
    .map(([kanji, on, kun, english]) => ({
      level,
      kanji: kanji!,
      onyomi: split(on!),
      kunyomi: split(kun!),
      english: english!,
    }));
}

/** Các dạng của một ô (Waller đôi khi ghi nhiều dạng: "会う、逢う", "あう / あいます", "じゅう とお", "見る 観る"). */
export function wallerForms(cell: string): string[] {
  return cell
    .split(/[、,;/\s]/)
    .map((f) => f.trim())
    .filter(Boolean);
}
