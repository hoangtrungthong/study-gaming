import { subjects } from './decks.js';
import { BOARD_TIER, allIslandRegions, tiersOf } from './regions.js';
import type {
  AnyRegion,
  BoardIsland,
  BoardRegion,
  IslandId,
  PieceLang,
  Region,
  RegionStatus,
  Subject,
} from './types.js';

/** Các đảo bộ từ theo thứ tự (cùng `subjects`). */
export const SUBJECTS: readonly Subject[] = subjects;

/** Các đảo cờ theo thứ tự (spec `chess` design §2.1). */
export const BOARD_ISLANDS: readonly BoardIsland[] = ['chess', 'xiangqi'];

/** Mọi đảo theo thứ tự lưới trang chủ (CH-Q30): ba đảo bộ từ rồi hai đảo cờ. */
export const ISLANDS: readonly IslandId[] = [...SUBJECTS, ...BOARD_ISLANDS];

/** Chuỗi là mã đảo bộ từ (`en`, `ja`, `it`). */
export function isSubject(id: unknown): id is Subject {
  return (SUBJECTS as readonly unknown[]).includes(id);
}

/** Chuỗi là mã đảo cờ (`chess`, `xiangqi`). */
export function isBoardIsland(id: unknown): id is BoardIsland {
  return (BOARD_ISLANDS as readonly unknown[]).includes(id);
}

/** Chuỗi là mã đảo bất kỳ (`ISLANDS`). */
export function isIslandId(id: unknown): id is IslandId {
  return (ISLANDS as readonly unknown[]).includes(id);
}

/**
 * Đảo của một mã theo tiền tố `<đảo>-`: mã màn (`en-r1-l1`, `en-r1-abc1`, `en-match-free`, `chess-r1-l1`, `chess-hat-l1`) và
 * mã nội dung (`ja-mizu`, `en-dlg-…`). Không có tiền tố đảo (`typing-l1`, `review-…`) thì `null`. Chỗ chỉ dành cho bộ từ lọc
 * thêm `isSubject`.
 */
export function islandOfLevel(levelId: string): IslandId | null {
  return ISLANDS.find((id) => levelId.startsWith(`${id}-`)) ?? null;
}

/** Vùng hiệu lực của một đảo (kể cả `draft`): đảo bộ từ như `regionsOfSubject`, đảo cờ từ `boardRegions`. */
export function regionsOfIsland(id: Subject): Region[];
export function regionsOfIsland(id: BoardIsland): BoardRegion[];
export function regionsOfIsland(id: IslandId): AnyRegion[];
export function regionsOfIsland(id: IslandId): AnyRegion[] {
  return allIslandRegions()[id];
}

/** Vùng của đảo cờ (có `island`, không có `subject`). */
export function isBoardRegion(region: AnyRegion): region is BoardRegion {
  return 'island' in region;
}

/** Đảo của một vùng. */
export function islandOf(region: AnyRegion): IslandId {
  return isBoardRegion(region) ? region.island : region.subject;
}

/** Các tầng của một đảo theo thứ tự: đảo bộ từ theo `TIERS`, đảo cờ một tầng `BOARD_TIER`. */
export function islandTiers(id: IslandId): readonly string[] {
  return isBoardIsland(id) ? [BOARD_TIER] : tiersOf(id);
}

/** Nhân vật dẫn đảo cờ (design §9.5): nói thay Tomo ở bài học và câu đố. Chưa có hoạ sĩ nên dùng emoji (CH-Q29). */
export interface BoardCharacter {
  emoji: string;
  nameVi: string;
  /** Lời chào ở đầu bản đồ đảo (tiếng Việt, được đọc to). */
  lines: readonly string[];
}

/** Tên, biểu tượng, nhân vật của một đảo cờ. */
export interface BoardIslandMeta {
  /** Còn `draft` tới khi chủ sản phẩm duyệt tên, lời, biểu tượng (CH-Q29, việc 5.3). */
  status: RegionStatus;
  titleVi: string;
  /** Tên đảo bằng ngoại ngữ theo cài đặt "Tên quân" (`PieceLang`, CH-Q5). */
  title: Record<PieceLang, string>;
  /** Biểu tượng trên trang chủ. */
  icon: string;
  character: BoardCharacter;
}

/**
 * Tên, biểu tượng, nhân vật của hai đảo cờ (design §3.5). **Nháp**: tên đảo tạm, tên ngoại ngữ, biểu tượng, tên và lời nhân
 * vật đều chờ chủ sản phẩm duyệt (CH-Q29). Emoji ở đây chưa vào `EmojiSources` (`emoji.ts`): thêm khi đảo cờ hiện cho người
 * chơi, để `pnpm twemoji` tải SVG.
 */
export const BOARD_ISLAND_META: Readonly<Record<BoardIsland, BoardIslandMeta>> = {
  chess: {
    status: 'draft',
    titleVi: 'Đảo Cờ Vua',
    title: { en: 'Chess Island', ja: 'チェスの島' },
    icon: '♞',
    character: { emoji: '🦉', nameVi: 'Cú Kỳ', lines: ['Chào bé, mình là Cú Kỳ. Cùng học cờ vua nhé!'] },
  },
  xiangqi: {
    status: 'draft',
    titleVi: 'Đảo Cờ Tướng',
    title: { en: 'Xiangqi Island', ja: 'シャンチーの島' },
    icon: '🐲',
    character: { emoji: '🐲', nameVi: 'Rồng Pháo', lines: ['Chào bé, mình là Rồng Pháo. Cùng học cờ tướng nhé!'] },
  },
};
