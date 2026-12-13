/**
 * Dòng duyệt truyện (phase-2 E3) cho bảng duyệt vùng `draft`: truyện gắn với vùng (`Story.regionId`, một truyện mỗi vùng), chưa
 * chắc đã có màn trỏ tới, nên ghi theo vùng chứ không theo màn. Mỗi truyện: một dòng tên, một dòng mỗi đoạn (kèm câu Tomo hỏi ở
 * chỗ rẽ), một dòng mỗi lựa chọn (✓ đúng → đoạn kế, ✗ sai → hỏi lại).
 */
import { gameNamesVi, storyFile, type Region, type StoryFile } from '@study/content';
import type { RegionReviewRow } from './reviewSheet';

export function storyReviewRows(region: Region, file: StoryFile = storyFile): RegionReviewRow[] {
  const rows: RegionReviewRow[] = [];
  for (const story of file.stories.filter((s) => s.regionId === region.id)) {
    const at = {
      levelId: region.levels.find((l) => l.story === story.id)?.id ?? '—',
      game: gameNamesVi.story,
    };
    rows.push({ ...at, kind: 'truyện', id: story.id, term: story.title, meaningVi: story.titleVi });
    for (const node of story.nodes) {
      const id = `${story.id}/${node.id}`;
      rows.push({ ...at, kind: 'truyện', id, term: node.text, meaningVi: node.textVi, explainVi: node.askVi ?? '' });
      (node.choices ?? []).forEach((c, i) =>
        rows.push({
          ...at,
          kind: 'lựa chọn',
          id: `${id}/${i + 1}`,
          term: c.correct ? `✓ ${c.text} → ${c.next}` : `✗ ${c.text} (hỏi lại)`,
          emoji: c.emoji ?? '',
          meaningVi: c.textVi,
        }),
      );
    }
  }
  return rows;
}
