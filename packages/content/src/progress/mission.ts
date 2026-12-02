import { decks, subjects } from '../decks.js';
import { regions as allRegions } from '../regions.js';
import type { AgeGroup, Region, Subject } from '../types.js';
import type { DayKey, ItemCounter, Mission, MissionTask, ProgressDocV1 } from './types.js';
import { levelStates, type LevelStateInfo } from './unlock.js';

/** Số task màn của nhiệm vụ hôm nay (CC-13). */
export const MISSION_LEVEL_TASKS = 3;

/**
 * Số từ của trận Mưa Chữ ôn tập theo nhóm tuổi (design §4.4: tối đa 8, Mầm 5). `MATCH_CONFIG` / `RAIN_CONFIG` nằm ở
 * `apps/game` (gói này không được import từ `apps`) và không có trường số từ, nên con số được ghi ở đây; muốn đổi thì
 * truyền `reviewCount` vào `makeMission`.
 */
export const REVIEW_ITEM_COUNT: Record<AgeGroup, number> = { mam: 5, choi: 8, cay: 8 };

/** Mã task ổn định: `mergeProgress` hợp `done` theo id mà không lọc, nên hai máy cùng ngày phải ra cùng id. */
export const levelTaskId = (levelId: string): string => `level:${levelId}`;
export const reviewTaskId = (day: DayKey): string => `review:${day}`;

export interface MissionOptions {
  /** Thời điểm tạo, ghi vào `createdAt` (truyền vào để hàm tất định). */
  now: Date;
  /** Thiếu thì lấy nhóm tuổi của hồ sơ. */
  ageGroup?: AgeGroup;
  /** Ghi đè số từ ôn tập của nhóm tuổi. */
  reviewCount?: number;
  /** Bản đồ thay cho nội dung thật (test). */
  regions?: Partial<Record<Subject, Region[]>>;
}

/** Bộ đếm một từ cộng qua mọi máy: mỗi máy chỉ tăng phần của mình (`types.ts`). */
function totalCounters<S extends object>(doc: ProgressDocV1<S>): Map<string, ItemCounter> {
  const out = new Map<string, ItemCounter>();
  for (const counters of Object.values(doc.byDevice)) {
    for (const [id, c] of Object.entries(counters.items)) {
      const old = out.get(id);
      out.set(
        id,
        old
          ? {
              seen: old.seen + c.seen,
              wrong: old.wrong + c.wrong,
              lastDay: old.lastDay > c.lastDay ? old.lastDay : c.lastDay,
            }
          : { ...c },
      );
    }
  }
  return out;
}

const wrongRate = (c: ItemCounter): number => (c.seen > 0 ? c.wrong / c.seen : 0);

/**
 * Từ ôn tập: chỉ từ của bộ từ đảo `subject` (Mưa Chữ chơi một bộ từ, một giọng đọc) đã gặp, xếp tỉ lệ sai giảm dần rồi
 * ngày gặp cuối cũ trước, cuối cùng theo id cho tất định. Chưa gặp từ nào thì lấy từ của màn 1 có từ vựng của đảo.
 */
function reviewItems<S extends object>(
  doc: ProgressDocV1<S>,
  subject: Subject,
  count: number,
  list: Region[],
): string[] {
  const inDeck = new Set(decks[subject].items.map((i) => i.id));
  const seen = [...totalCounters(doc)].filter(([id]) => inDeck.has(id));
  if (seen.length > 0) {
    seen.sort(
      ([a, x], [b, y]) =>
        wrongRate(y) - wrongRate(x) || x.lastDay.localeCompare(y.lastDay) || (a < b ? -1 : a > b ? 1 : 0),
    );
    return seen.slice(0, count).map(([id]) => id);
  }
  // Theo thứ tự bản đồ của `levelStates` (đã bỏ vùng `draft`).
  const byId = new Map(list.flatMap((r) => r.levels).map((l) => [l.id, l]));
  const first = Object.keys(levelStates(doc, subject, list).levels)
    .map((id) => byId.get(id)!)
    .find((l) => (l.items?.length ?? 0) + (l.newWords?.length ?? 0) > 0);
  return [...new Set([...(first?.items ?? []), ...(first?.newWords ?? [])])].slice(0, count);
}

/**
 * Nhiệm vụ hôm nay (CC-13, design §4.4). Đã có `missions[today]` thì trả lại nguyên (không đổi trong ngày). Không thì tạo:
 * 3 task màn, duyệt đảo `lastSubject` trước rồi các đảo còn lại theo `subjects`, lấy màn mở chưa xong, thiếu thì màn đã xong
 * chưa đủ 3 sao, thiếu nữa thì màn đã xong sao thấp nhất; không lặp màn. Thêm 1 task ôn tập (Mưa Chữ, mã `review-<today>`).
 * Tất định, không dùng `Math.random`. Không sửa `doc`: người gọi tự ghi nhiệm vụ trả về vào `doc.missions[today]`.
 */
export function makeMission<S extends object>(
  doc: ProgressDocV1<S>,
  today: DayKey,
  lastSubject: Subject,
  opts: MissionOptions,
): Mission {
  const existing = doc.missions[today];
  if (existing) return existing;

  const order = [lastSubject, ...subjects.filter((s) => s !== lastSubject)];
  const listOf = (s: Subject) => opts.regions?.[s] ?? allRegions[s];
  const all: LevelStateInfo[] = order.flatMap((s) => Object.values(levelStates(doc, s, listOf(s)).levels));
  const open = all.filter((l) => l.state === 'open');
  const notFull = all.filter((l) => l.state === 'done' && l.bestStars! < 3);
  // `sort` ổn định: cùng số sao thì giữ thứ tự đảo / bản đồ.
  const lowest = all.filter((l) => l.state === 'done').sort((a, b) => a.bestStars! - b.bestStars!);
  const picked = [...new Set([...open, ...notFull, ...lowest].map((l) => l.levelId))].slice(0, MISSION_LEVEL_TASKS);

  const ageGroup = opts.ageGroup ?? doc.profile.ageGroup;
  const count = opts.reviewCount ?? REVIEW_ITEM_COUNT[ageGroup];
  const tasks: MissionTask[] = [
    ...picked.map((levelId): MissionTask => ({ id: levelTaskId(levelId), kind: 'level', levelId })),
    { id: reviewTaskId(today), kind: 'review', itemIds: reviewItems(doc, lastSubject, count, listOf(lastSubject)) },
  ];
  return { createdAt: opts.now.toISOString(), tasks, done: [] };
}
