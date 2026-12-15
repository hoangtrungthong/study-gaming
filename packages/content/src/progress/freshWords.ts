import type { GameKind, Level } from '../types.js';
import type { DayKey, ProgressDoc } from './types.js';

/** Số từ Chơi tự do giữ lại (engagement Yêu cầu 2.2): đủ cho trò cần nhiều từ nhất (10 lượt) cộng đáp án nhiễu. */
export const FREE_STALE_POOL = 12;

/** Trò cần đủ nhóm chủ đề (Dọn Kho, Thư Viện Bay): cắt bớt từ có thể làm thiếu nhóm, nên giữ nguyên. */
const KEEP_ALL: readonly GameKind[] = ['sort', 'library'];

/** Ngày gặp gần nhất của từ trên mọi máy; chưa gặp thì `undefined`. */
function lastSeen(doc: Pick<ProgressDoc<object>, 'byDevice'>, id: string): DayKey | undefined {
  let last: DayKey | undefined;
  for (const counters of Object.values(doc.byDevice)) {
    const day = Object.hasOwn(counters.items, id) ? counters.items[id]!.lastDay : undefined;
    if (day !== undefined && (last === undefined || day > last)) last = day;
  }
  return last;
}

function shuffled<T>(list: readonly T[], rng: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * Từ lâu chưa gặp đứng trước (engagement design §4): xếp theo ngày gặp gần nhất cũ nhất trước, từ chưa gặp xếp cuối; trong
 * nhóm cùng ngày thì xáo bằng `rng` để mỗi lượt khác nhau.
 */
export function staleFirst(
  ids: readonly string[],
  doc: Pick<ProgressDoc<object>, 'byDevice'>,
  rng: () => number,
): string[] {
  const groups = new Map<string, string[]>();
  for (const id of new Set(ids)) {
    const key = lastSeen(doc, id) ?? '~';
    groups.set(key, [...(groups.get(key) ?? []), id]);
  }
  return [...groups.keys()].sort().flatMap((key) => shuffled(groups.get(key)!, rng));
}

/**
 * Nội dung Chơi tự do của trò từ vựng chỉ giữ `FREE_STALE_POOL` từ lâu chưa gặp nhất (Yêu cầu 2.2), trò vẫn xoay và tự chọn
 * trong số đó. Màn ít từ hơn, không có danh sách từ, hoặc trò cần đủ nhóm chủ đề thì giữ nguyên.
 */
export function freshFreePlay(
  level: Level,
  doc: Pick<ProgressDoc<object>, 'byDevice'>,
  rng: () => number,
  size = FREE_STALE_POOL,
): Level {
  if (KEEP_ALL.includes(level.game) || !level.items || level.items.length <= size) return level;
  return { ...level, items: staleFirst(level.items, doc, rng).slice(0, size) };
}
