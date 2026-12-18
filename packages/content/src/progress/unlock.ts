import releasedData from '../../data/released-level-ids.json' with { type: 'json' };
import { contentOverlay } from '../contentOverlay.js';
import { islandTiers, regionsOfIsland } from '../islands.js';
import { draftRegionsShown, isDraftRegion, visibleRegions } from '../regions.js';
import type { AnyRegion, IslandId, Level, Subject } from '../types.js';
import type { LevelProgress, ProgressDoc } from './types.js';

/**
 * Trạng thái một màn / vùng / tầng trên bản đồ. `skipped` chỉ có ở màn: màn thường của vùng đã vượt (engagement EN-Q20 (a)),
 * mở để chơi, chưa có sao.
 */
export type UnlockState = 'locked' | 'open' | 'done' | 'skipped';

export interface LevelStateInfo {
  levelId: string;
  regionId: string;
  tier: string;
  state: UnlockState;
  /** Chỉ có khi màn đã xong. */
  bestStars?: LevelProgress['bestStars'];
  /** Chỉ có ở màn trùm (`kind: 'boss'`, phase-2 design §5.3): không tính "vùng xong", không là cổng, "Chơi tiếp" bỏ qua. */
  boss?: true;
}

export interface RegionStateInfo {
  regionId: string;
  tier: string;
  /** `done` khi mọi màn của vùng đã xong, không tính màn trùm (phase-2 design §5.3). */
  state: UnlockState;
  levels: LevelStateInfo[];
}

export interface TierStateInfo {
  tier: string;
  /** `done` khi tầng có vùng và mọi vùng đã xong. */
  state: UnlockState;
  regions: RegionStateInfo[];
}

/**
 * Trạng thái bản đồ của một đảo. `I` là kiểu mã đảo: mặc định `Subject` cho chỗ chỉ dành cho bộ từ (Thử vượt, bản đồ đảo bộ
 * từ); `levelStates` của đảo cờ trả `IslandStates<BoardIsland>` (spec `chess` design §2.2).
 */
export interface IslandStates<I extends IslandId = Subject> {
  /** Mã đảo (môn bộ từ hoặc đảo cờ). */
  subject: I;
  tiers: TierStateInfo[];
  /** levelId → trạng thái, chỉ gồm màn của vùng người chơi thấy. */
  levels: Record<string, LevelStateInfo>;
  regions: Record<string, RegionStateInfo>;
  /**
   * Màn mở đầu tiên chưa xong theo thứ tự bản đồ (nút "chơi tiếp", "Màn tiếp"), bỏ qua màn trùm (phase-2 B-3); không còn thì
   * màn đã vượt (`skipped`) đầu tiên; hết cả hai thì `null`.
   */
  nextLevelId: string | null;
}

type Done = ProgressDoc['levels'];
/** Màn đã qua khi xét cổng: màn đã xong và màn thường của vùng đã vượt (chủ sản phẩm chốt 2026-12-15: vượt B mở luôn C). */
type Cleared = Readonly<Record<string, unknown>>;

/**
 * Màn trùm (phase-2 design §5, P2-Q18 (a)): màn thứ 7 `kind: 'boss'` cuối vùng, không bắt buộc. Không tính vào "vùng xong",
 * không bao giờ là màn cổng, "Chơi tiếp" / "Màn tiếp" bỏ qua (B-3); vẫn mở khi màn trước nó xong như màn thường.
 */
export const isBossLevel = (level: Pick<Level, 'kind'>): boolean => level.kind === 'boss';

function regionState(region: AnyRegion, tier: string, reached: boolean, done: Done, skipped: boolean): RegionStateInfo {
  // Xem trước bản nháp (`showDraftRegions`): mọi màn của vùng `draft` mở sẵn để chủ sản phẩm duyệt màn bất kỳ.
  const preview = draftRegionsShown() && isDraftRegion(region);
  // Vùng có màn đã xong luôn hiện mở: nội dung chèn vùng mới phía trước không được khoá lại tiến độ cũ (Yêu cầu 4.2).
  const open = preview || reached || skipped || region.levels.some((l) => done[l.id]);
  let prevDone = false;
  const levels = region.levels.map((level, i): LevelStateInfo => {
    const progress = done[level.id];
    const base = { levelId: level.id, regionId: region.id, tier };
    // Vùng đã vượt: màn thường chưa chơi là `skipped`; màn trùm giữ luật cũ, mở vì màn trước nó đã vượt (design §5).
    const jumped = skipped && !isBossLevel(level) && !progress;
    const state: UnlockState = progress
      ? 'done'
      : jumped
        ? 'skipped'
        : preview || (i === 0 ? open : prevDone)
          ? 'open'
          : 'locked';
    prevDone = progress !== undefined || jumped;
    const info: LevelStateInfo = progress ? { ...base, state, bestStars: progress.bestStars } : { ...base, state };
    return isBossLevel(level) ? { ...info, boss: true } : info;
  });
  // Màn trùm không bắt buộc: vùng đã xong 6 màn thường vẫn `done` khi thêm màn trùm (Yêu cầu 6.2).
  const state: UnlockState = levels.every((l) => l.boss || l.state === 'done') ? 'done' : open ? 'open' : 'locked';
  return { regionId: region.id, tier, state, levels };
}

/** Thứ tự phát hành của các mã màn (`data/released-level-ids.json`, chỉ nối thêm vào cuối). */
export const releasedLevelIds: readonly string[] = releasedData.levelIds;

/**
 * Thứ tự phát hành hiệu lực: `releasedLevelIds` của app, rồi `levelIds` của từng gói nội dung đã cài theo `seq`, bỏ mã đã có
 * (engagement design §8.6). Luật mở vùng / màn đọc danh sách này.
 */
export function effectiveReleasedLevelIds(): readonly string[] {
  return contentOverlay()?.releasedLevelIds ?? releasedLevelIds;
}

/**
 * Điều kiện mở vùng / tầng sau: "màn cổng" của phần trước đã xong. Màn cổng là màn cuối (theo bản đồ) của `before` được phát
 * hành trước màn đầu `first` của vùng / tầng sau; màn nối thêm vào cuối vùng / tầng trước ở bản sau không thành cổng mới, nên
 * vùng / tầng sau đã mở không bị khoá lại (Yêu cầu 4.2). Không có màn nào như vậy (mã chưa phát hành) thì cổng là màn cuối.
 * Màn trùm không bao giờ là cổng, kể cả khi phát hành cùng lô với vùng (phase-2 design §5.3).
 */
function gatePassed(
  before: readonly Level[],
  first: Level | undefined,
  done: Cleared,
  order: ReadonlyMap<string, number>,
): boolean {
  const at = (id: string) => order.get(id) ?? Infinity;
  const limit = first ? at(first.id) : Infinity;
  const normal = before.filter((l) => !isBossLevel(l));
  const gate = normal.filter((l) => at(l.id) < limit).at(-1) ?? normal.at(-1)!;
  return done[gate.id] !== undefined;
}

/**
 * Trạng thái các tầng của một đảo (CC-23, design §4.3). Tầng đầu mở; tầng `t` mở khi màn cuối của vùng cuối tầng `t − 1`
 * đã xong. Trong tầng: vùng đầu mở khi tầng mở, vùng `k` mở khi màn cuối vùng `k − 1` xong; màn đầu mở khi vùng mở, màn `i`
 * mở khi màn `i − 1` xong. Màn có trong `doc.levels` luôn là `done`. Bỏ vùng `draft` (trừ bản xem trước, `showDraftRegions`: vùng
 * `draft` hiện, mở hết màn, không làm cổng) và vùng không có màn. Không đọc nhóm
 * tuổi: đổi nhóm không đổi trạng thái (CC-12). Không lưu cờ "đã mở": luôn tính lại từ gói tiến độ.
 *
 * "Màn cuối" ở đây là màn cuối được phát hành trước màn đầu của vùng / tầng sau (`gatePassed`, theo thứ tự trong
 * `released`): nội dung nối màn vào cuối vùng `k − 1` hoặc nối vùng vào cuối tầng `t − 1` không khoá lại vùng `k` / tầng
 * `t` đã mở mà chưa chơi (Yêu cầu 4.2). Vì vậy `released-level-ids.json` chỉ được nối mã mới vào cuối, không sắp lại.
 * "Màn cuối" không bao giờ là màn trùm (`isBossLevel`): màn trùm mở khi màn trước nó xong nhưng không chặn vùng / tầng sau.
 */
export function tierStates<S extends object>(
  doc: ProgressDoc<S>,
  island: IslandId,
  list: readonly AnyRegion[] = regionsOfIsland(island),
  released: readonly string[] = effectiveReleasedLevelIds(),
): TierStateInfo[] {
  const done = doc.levels;
  const order = new Map(released.map((id, i) => [id, i]));
  // Vùng đã vượt (engagement design §5): vùng `draft` không vượt được, nên chỉ tính vùng đã duyệt.
  const skipped = (r: AnyRegion) => !isDraftRegion(r) && doc.skips !== undefined && Object.hasOwn(doc.skips, r.id);
  const cleared: Record<string, unknown> = { ...done };
  for (const r of list.filter(skipped)) for (const l of r.levels) if (!isBossLevel(l)) cleared[l.id] ??= true;
  // Màn của tầng có vùng gần nhất phía trước (tầng đầu luôn tới được); tầng rỗng cho đi qua, không chặn tầng sau.
  let prevTier: Level[] | null = null;
  return islandTiers(island).map((tier): TierStateInfo => {
    const visible = visibleRegions(list, tier)
      .filter((r) => r.levels.length > 0)
      .sort((a, b) => a.order - b.order);
    // Cổng chỉ tính vùng đã duyệt: vùng `draft` (chỉ thấy ở bản xem trước) không khoá / mở vùng, tầng khác, nên bản xem
    // trước khoá / mở vùng đã duyệt đúng như bản phát hành. Bản thường không có vùng `draft` ở đây: `real` là `visible`.
    const real = visible.filter((r) => !isDraftRegion(r));
    const reached = prevTier === null || gatePassed(prevTier, real[0]?.levels[0], cleared, order);
    if (visible.length === 0) return { tier, state: reached ? 'open' : 'locked', regions: [] };
    const tierOpen = reached || real.some((r) => skipped(r) || r.levels.some((l) => done[l.id]));
    const regions = visible.map((region, k) => {
      const before = visible
        .slice(0, k)
        .filter((r) => !isDraftRegion(r))
        .flatMap((r) => r.levels);
      const open = before.length === 0 ? tierOpen : gatePassed(before, region.levels[0], cleared, order);
      return regionState(region, tier, open, done, skipped(region));
    });
    if (real.length > 0) prevTier = real.flatMap((r) => r.levels);
    const state: UnlockState = regions.every((r) => r.state === 'done') ? 'done' : tierOpen ? 'open' : 'locked';
    return { tier, state, regions };
  });
}

/** Trạng thái từng màn, vùng, tầng của một đảo (bộ từ hoặc cờ) và màn nên chơi tiếp (design §4.3). */
export function levelStates<S extends object, I extends IslandId>(
  doc: ProgressDoc<S>,
  island: I,
  list: readonly AnyRegion[] = regionsOfIsland(island),
  released: readonly string[] = effectiveReleasedLevelIds(),
): IslandStates<I> {
  const tiers = tierStates(doc, island, list, released);
  const regions: Record<string, RegionStateInfo> = {};
  const levels: Record<string, LevelStateInfo> = {};
  let next: string | null = null;
  let jumped: string | null = null;
  for (const region of tiers.flatMap((t) => t.regions)) {
    regions[region.regionId] = region;
    for (const level of region.levels) {
      levels[level.levelId] = level;
      if (next === null && level.state === 'open' && !level.boss) next = level.levelId;
      if (jumped === null && level.state === 'skipped') jumped = level.levelId;
    }
  }
  // Hết màn mở chưa xong thì tới màn đã vượt đầu tiên (chủ sản phẩm chốt 2026-12-15), để còn nhận đồ, rương của vùng đó.
  return { subject: island, tiers, levels, regions, nextLevelId: next ?? jumped };
}

/** Màn mở đầu tiên chưa xong của đảo, bỏ qua màn trùm (B-3); hết màn thì `null`. */
export function nextLevelId<S extends object>(
  doc: ProgressDoc<S>,
  island: IslandId,
  list: readonly AnyRegion[] = regionsOfIsland(island),
  released: readonly string[] = effectiveReleasedLevelIds(),
): string | null {
  return levelStates(doc, island, list, released).nextLevelId;
}

/** Mã các màn đã mở hoặc đã xong (nội dung Chơi tự do, CC-22). */
export function openLevelIds(states: IslandStates<IslandId>): string[] {
  return Object.values(states.levels)
    .filter((l) => l.state !== 'locked')
    .map((l) => l.levelId);
}

/**
 * Màn ngay sau `levelId` theo thứ tự bản đồ (sang vùng sau khi hết vùng) nếu màn đó đã mở hoặc đã xong: nút "Màn tiếp"
 * (Yêu cầu 5.2). Bỏ qua màn trùm (B-3: trùm chỉ mời ở màn nhận đồ cuối vùng và nút riêng trên bản đồ), nên màn 6 và màn trùm
 * đều đi tiếp sang màn đầu vùng sau. Màn cuối, màn sau còn khoá, hoặc `levelId` không có trên bản đồ thì `null`.
 */
export function levelAfter(states: IslandStates<IslandId>, levelId: string): string | null {
  const order = Object.values(states.levels);
  const i = order.findIndex((l) => l.levelId === levelId);
  const next = i < 0 ? undefined : order.slice(i + 1).find((l) => !l.boss);
  return next && next.state !== 'locked' ? next.levelId : null;
}
