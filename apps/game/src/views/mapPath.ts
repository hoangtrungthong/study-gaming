import type { LevelStateInfo, RegionStateInfo, TierStateInfo } from '@study/content';

/**
 * Đường đi trên bản đồ đảo (spec ui-redesign Yêu cầu 7, UI-6): mọi tầng nối thành một con đường cuộn dọc, mỗi vùng một
 * khúc, mỗi màn một điểm; lượt ôn là một điểm chen trên đường. Hàm thuần để test, `IslandView.vue` chỉ vẽ.
 */

/** Một điểm trên đường: một màn (số thứ tự trong vùng, đếm từ 1) hoặc lượt ôn. */
export type PathStop =
  { kind: 'level'; level: LevelStateInfo; n: number; offset: number } | { kind: 'review'; offset: number };

export interface PathRegion {
  region: RegionStateInfo;
  /** Nhóm màn chữ cái "ABC" của Mầm (alphabet AB-Q9 (a)), đứng trước khúc của vùng chứa nó; số màn đếm riêng từ 1. */
  abc?: true;
  stops: PathStop[];
  /** Số điểm đầu khúc đã đi qua (màn xong, hoặc lượt ôn đứng trước "bạn ở đây"): phần đường tô đậm. */
  reached: number;
  /** Nét SVG cả khúc và phần đã đi (`trailD`), tính sẵn để lần vẽ lại (Tomo nói, nút nổi) không phải tính lại. */
  trail: string;
  trailDone: string;
}

export interface PathTier {
  tier: TierStateInfo;
  /** Tầng khoá chỉ hiện biển tên, không vẽ các vùng bên trong. */
  regions: PathRegion[];
}

/** Độ lệch ngang của các điểm (−1 trái … 1 phải), lặp lại suốt con đường để đường uốn lượn liền mạch qua các vùng. */
export const WAVE = [0, 0.55, 0.85, 0.55, 0, -0.55, -0.85, -0.55] as const;

/** Độ lệch ngang lớn nhất của tâm điểm, tính theo % bề rộng cột đường đi. */
export const SWING = 30;

/**
 * Nhóm "ABC" dựng như một vùng (cùng mã vùng chứa): xong hết thì `done`, không thì `open` (màn đầu luôn mở, AB-Q9 (a)
 * không bắt buộc nên không khoá theo vùng).
 */
function abcRegion(abc: readonly LevelStateInfo[]): RegionStateInfo {
  const first = abc[0]!;
  const state = abc.every((l) => l.state === 'done') ? 'done' : 'open';
  return { regionId: first.regionId, tier: first.tier, state, levels: [...abc] };
}

/**
 * Dựng con đường của một đảo. Lượt ôn đứng ngay trước điểm "bạn ở đây" (`nextLevelId`); xong hết đảo thì đứng cuối đường.
 * Tầng khoá không có vùng nào trên đường. `abc`: màn chữ cái của Mầm (`islandAbc`), thành một khúc riêng ngay trước khúc
 * của vùng chứa (đầu `en-r1`); rỗng thì đường như cũ.
 */
export function buildPath(
  tiers: readonly TierStateInfo[],
  nextLevelId: string | null,
  abc: readonly LevelStateInfo[] = [],
): PathTier[] {
  let i = 0;
  const offset = () => WAVE[i++ % WAVE.length]!;
  const segment = (region: RegionStateInfo): PathRegion => {
    const stops: PathStop[] = [];
    region.levels.forEach((level, k) => {
      if (level.levelId === nextLevelId) stops.push({ kind: 'review', offset: offset() });
      stops.push({ kind: 'level', level, n: k + 1, offset: offset() });
    });
    return { region, stops, reached: 0, trail: '', trailDone: '' };
  };
  const host = abc[0]?.regionId;
  const path = tiers.map((tier): PathTier => ({
    tier,
    regions:
      tier.state === 'locked'
        ? []
        : tier.regions.flatMap((region) =>
            region.regionId === host
              ? [{ ...segment(abcRegion(abc)), abc: true as const }, segment(region)]
              : [segment(region)],
          ),
  }));
  const shown = path.flatMap((t) => t.regions);
  if (nextLevelId === null && shown.length > 0) {
    const last = shown.at(-1)!;
    last.stops.push({ kind: 'review', offset: offset() });
  }
  for (const r of shown) {
    r.reached = reachedCount(r.stops);
    r.trail = trailD(r.stops);
    r.trailDone = trailD(r.stops, 0, r.reached + 1);
  }
  return path;
}

/** Số điểm đầu khúc đã qua: dừng ở màn đầu tiên chưa xong (lượt ôn đứng trước nó tính là đã qua). */
function reachedCount(stops: readonly PathStop[]): number {
  const stop = stops.findIndex((s) => s.kind === 'level' && s.level.state !== 'done');
  return stop === -1 ? stops.length : stop;
}

/** Hoành độ (0…100, % bề rộng cột) của tâm một điểm. */
export const stopX = (offset: number): number => 50 + offset * SWING;

/**
 * Nét đường SVG nối các điểm `from`…`to − 1` của một khúc, trong khung `0 0 100 <số điểm>` (mỗi điểm một hàng cao 1 đơn vị,
 * tâm ở giữa hàng). Đường cong bezier dọc để khúc quanh mềm. Ít hơn hai điểm thì rỗng.
 */
export function trailD(stops: readonly PathStop[], from = 0, to = stops.length): string {
  const points = stops.slice(from, to).map((s, k) => [stopX(s.offset), from + k + 0.5] as const);
  if (points.length < 2) return '';
  const [x0, y0] = points[0]!;
  const curves = points.slice(1).map(([x, y], k) => {
    const [px, py] = points[k]!;
    return `C ${px} ${py + 0.5} ${x} ${y - 0.5} ${x} ${y}`;
  });
  return [`M ${x0} ${y0}`, ...curves].join(' ');
}

/**
 * Dời điểm sang trái / phải bằng padding (% theo bề rộng cột, không phải theo nút), nên hàng vẫn rộng đúng bằng cột và
 * trang không trượt ngang. Tâm điểm lệch `offset × SWING` %.
 */
export function stopStyle(offset: number): { paddingLeft: string; paddingRight: string } {
  const pad = Math.abs(offset) * SWING * 2;
  return offset >= 0 ? { paddingLeft: `${pad}%`, paddingRight: '0%' } : { paddingLeft: '0%', paddingRight: `${pad}%` };
}
