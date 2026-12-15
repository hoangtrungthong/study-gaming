import { decks, subjects } from '../decks.js';
import { regions as allRegions } from '../regions.js';
import type { AgeGroup, Region, Subject } from '../types.js';
import { totalCounters, wrongRate } from './counters.js';
import { REVIEW_PART_SIZE, dueCards } from './review.js';
import type { DayKey, Mission, MissionTask, ProgressDoc } from './types.js';
import { levelStates, type LevelStateInfo } from './unlock.js';

/** Số task màn của nhiệm vụ hôm nay (CC-13). */
export const MISSION_LEVEL_TASKS = 3;

/**
 * Số từ của task ôn tập theo nhóm tuổi: bằng số thẻ một phần lượt ôn (`REVIEW_PART_SIZE`, SR-Q3). Muốn đổi thì truyền
 * `reviewCount` vào `makeMission`.
 */
export const REVIEW_ITEM_COUNT: Record<AgeGroup, number> = REVIEW_PART_SIZE;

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

/**
 * Từ ôn tập: chỉ từ của bộ từ đảo `subject` (Mưa Chữ chơi một bộ từ, một giọng đọc) đã gặp, xếp tỉ lệ sai giảm dần rồi
 * ngày gặp cuối cũ trước, cuối cùng theo id cho tất định. Chưa gặp từ nào thì lấy từ của màn 1 có từ vựng của đảo.
 */
function reviewItems<S extends object>(doc: ProgressDoc<S>, subject: Subject, count: number, list: Region[]): string[] {
  const inDeck = new Set(decks[subject].items.map((i) => i.id));
  const seen = [...totalCounters(doc.byDevice)].filter(([id]) => inDeck.has(id));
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
 * 3 task màn, duyệt đảo `lastSubject` trước rồi các đảo còn lại theo `subjects`, lấy màn mở chưa xong (rồi màn đã vượt), thiếu thì màn đã xong
 * chưa đủ 3 sao, thiếu nữa thì màn đã xong sao thấp nhất; không lặp màn. Thêm 1 task ôn tập: thẻ đến hạn của đảo
 * `lastSubject` (SR-Q2); không có thẻ đến hạn thì từ hay sai (`reviewItems`) để nhiệm vụ luôn có 4 việc. Trò của lượt ôn
 * tính lúc bấm Chơi (`planReview`), nên nhiệm vụ tạo ở máy này vẫn chơi được ở máy kia.
 * Tất định, không dùng `Math.random`. Không sửa `doc`: người gọi tự ghi nhiệm vụ trả về vào `doc.missions[today]`.
 */
export function makeMission<S extends object>(
  doc: ProgressDoc<S>,
  today: DayKey,
  lastSubject: Subject,
  opts: MissionOptions,
): Mission {
  const existing = doc.missions[today];
  if (existing) return existing;

  const order = [lastSubject, ...subjects.filter((s) => s !== lastSubject)];
  const listOf = (s: Subject) => opts.regions?.[s] ?? allRegions[s];
  const all: LevelStateInfo[] = order.flatMap((s) => Object.values(levelStates(doc, s, listOf(s)).levels));
  // Màn đã vượt như màn mở, sau các màn mở (cùng thứ tự với "Chơi tiếp"; engagement chốt 2026-12-15)
  const open = [...all.filter((l) => l.state === 'open'), ...all.filter((l) => l.state === 'skipped')];
  const notFull = all.filter((l) => l.state === 'done' && l.bestStars! < 3);
  // `sort` ổn định: cùng số sao thì giữ thứ tự đảo / bản đồ.
  const lowest = all.filter((l) => l.state === 'done').sort((a, b) => a.bestStars! - b.bestStars!);
  const picked = [...new Set([...open, ...notFull, ...lowest].map((l) => l.levelId))].slice(0, MISSION_LEVEL_TASKS);

  const ageGroup = opts.ageGroup ?? doc.profile.ageGroup;
  const count = opts.reviewCount ?? REVIEW_ITEM_COUNT[ageGroup];
  const list = listOf(lastSubject);
  const due = dueCards(doc, lastSubject, today).slice(0, count);
  const tasks: MissionTask[] = [
    ...picked.map((levelId): MissionTask => ({ id: levelTaskId(levelId), kind: 'level', levelId })),
    {
      id: reviewTaskId(today),
      kind: 'review',
      itemIds: due.length > 0 ? due : reviewItems(doc, lastSubject, count, list),
    },
  ];
  return { createdAt: opts.now.toISOString(), tasks, done: [] };
}
