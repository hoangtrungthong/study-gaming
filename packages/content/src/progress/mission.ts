import { deckOf, subjects } from '../decks.js';
import {
  FREE_PLAY_SUFFIX,
  regionsOfSubject,
  freePlayContent,
  gameAllowed,
  isCornerGame,
  playableRegions,
} from '../regions.js';
import { nextTypingLesson } from '../typing.js';
import type { AgeGroup, GameKind, Region, Subject } from '../types.js';
import { totalCounters, wrongRate } from './counters.js';
import { diffDays } from './day.js';
import { REVIEW_PART_SIZE, dueCards } from './review.js';
import type { DayKey, Mission, MissionTask, ProgressDoc } from './types.js';
import { levelStates, openLevelIds, type LevelStateInfo } from './unlock.js';

/**
 * Số task màn của nhiệm vụ hôm nay (CC-13): 2 màn + 1 việc đổi món + 1 ôn (learning-loop LL-Q7). Không có việc đổi món
 * nào thì thêm một màn nữa, nhiệm vụ vẫn 4 việc như trước.
 */
export const MISSION_LEVEL_TASKS = 2;

/** Loại việc đổi món (learning-loop design §4.2). */
export type VarietyKind = 'stars' | 'free' | 'typing';

/**
 * Loại việc đổi món theo nhóm tuổi, theo thứ tự xoay (LL-Q7 (a)): Mầm không có "Ba sao" (không đòi điểm tuyệt đối ở trẻ
 * nhỏ); Hạt không có việc đổi món (Luyện gõ không dành cho Hạt, góc chữ cái không có nhiệm vụ) nên lấy thêm một màn.
 */
export const VARIETY_KINDS: Record<AgeGroup, readonly VarietyKind[]> = {
  hat: [],
  mam: ['free', 'typing'],
  choi: ['stars', 'free', 'typing'],
  cay: ['stars', 'free', 'typing'],
};

/** Một thứ Hai cố định làm gốc đếm ngày (`dayIndex`), để loại việc xoay theo ngày lịch, không theo giờ máy. */
const DAY_ZERO = '2026-01-05';

/**
 * Số từ của task ôn tập theo nhóm tuổi: bằng số thẻ một phần lượt ôn (`REVIEW_PART_SIZE`, SR-Q3). Muốn đổi thì truyền
 * `reviewCount` vào `makeMission`.
 */
export const REVIEW_ITEM_COUNT: Record<AgeGroup, number> = REVIEW_PART_SIZE;

/** Mã task ổn định: `mergeProgress` hợp `done` theo id mà không lọc, nên hai máy cùng ngày phải ra cùng id. */
export const levelTaskId = (levelId: string): string => `level:${levelId}`;
export const reviewTaskId = (day: DayKey): string => `review:${day}`;
export const starsTaskId = (levelId: string): string => `stars:${levelId}`;
export const freeTaskId = (subject: Subject, game: GameKind): string => `free:${subject}-${game}`;
export const typingTaskId = (lessonId: string): string => `typing:${lessonId}`;

/** Mã lượt Chơi tự do của task `free` (`en-match-free`, CC-22): lượt có mã này làm xong task. */
export const freePlayId = (subject: Subject, game: GameKind): string => `${subject}-${game}${FREE_PLAY_SUFFIX}`;

/** Số thứ tự của ngày tính từ một thứ Hai cố định (âm với ngày trước mốc). */
export function dayIndex(today: DayKey): number {
  return diffDays(today, DAY_ZERO);
}

/** Vị trí xoay theo ngày trong danh sách `n` phần tử (`n` > 0), không âm cả với ngày trước mốc. */
const rotate = (today: DayKey, n: number): number => ((dayIndex(today) % n) + n) % n;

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
  const inDeck = new Set(deckOf(subject).items.map((i) => i.id));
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
 * Trò Chơi tự do cho việc đổi món: trò của các màn đã mở ở đảo `subject` theo thứ tự bản đồ, bỏ màn trùm và trò góc, chỉ
 * trò hợp đảo và chơi được với các màn đã mở (như danh sách Chơi tự do trên bản đồ).
 */
function freeGames(openIds: string[], subject: Subject, list: Region[]): GameKind[] {
  const open = new Set(openIds);
  const kinds = list.flatMap((r) => r.levels).flatMap((l) => (open.has(l.id) ? [l.game] : []));
  return [...new Set(kinds)].filter(
    (g) =>
      g !== 'boss' && !isCornerGame(g) && gameAllowed(g, subject) && freePlayContent(subject, g, open, list) !== null,
  );
}

interface VarietyInput {
  today: DayKey;
  ageGroup: AgeGroup;
  subject: Subject;
  /** Màn đã xong chưa đủ 3 sao, theo thứ tự đảo / bản đồ. */
  notFull: string[];
  /** Màn đã chọn làm task màn (không trùng). */
  picked: string[];
  /** Mã màn đã mở hoặc đã xong của đảo `subject`. */
  openIds: string[];
  /** Vùng người chơi thấy của đảo `subject` (Chơi tự do). */
  freeList: Region[];
}

/**
 * Việc đổi món (learning-loop design §4.2): bắt đầu ở loại thứ `dayIndex % n` của nhóm tuổi, lấy loại đầu tiên có ứng
 * viên. Không loại nào có thì `null` (người gọi thêm một màn).
 */
function pickVariety<S extends object>(doc: ProgressDoc<S>, input: VarietyInput): MissionTask | null {
  const kinds = VARIETY_KINDS[input.ageGroup];
  const start = kinds.length > 0 ? rotate(input.today, kinds.length) : 0;
  for (let i = 0; i < kinds.length; i++) {
    const kind = kinds[(start + i) % kinds.length]!;
    if (kind === 'stars') {
      const levelId = input.notFull.find((id) => !input.picked.includes(id));
      if (levelId) return { id: starsTaskId(levelId), kind, levelId };
    } else if (kind === 'free') {
      // Trò xoay theo số vòng loại việc đã qua (không theo `dayIndex` thẳng): ngày đến lượt "Chơi tự do" luôn cùng số dư
      // theo số loại, chia thẳng thì một số trò không bao giờ được chọn
      const list = freeGames(input.openIds, input.subject, input.freeList);
      const turn = Math.floor(dayIndex(input.today) / kinds.length);
      const game = list[((turn % list.length) + list.length) % list.length];
      if (game) return { id: freeTaskId(input.subject, game), kind, subject: input.subject, game };
    } else {
      const levelId = nextTypingLesson(doc);
      if (levelId) return { id: typingTaskId(levelId), kind, levelId };
    }
  }
  return null;
}

/**
 * Nhiệm vụ hôm nay (CC-13, design §4.4; learning-loop design §4.2). Đã có `missions[today]` thì trả lại nguyên (không đổi
 * trong ngày). Không thì tạo: 2 task màn, duyệt đảo `lastSubject` trước rồi các đảo còn lại theo `subjects`, lấy màn mở
 * chưa xong (rồi màn đã vượt, engagement), thiếu thì màn đã xong chưa đủ 3 sao, thiếu nữa thì màn đã xong sao thấp nhất;
 * không lặp màn. Rồi 1 việc đổi món (`pickVariety`: Ba sao, Chơi tự do hoặc Luyện gõ, xoay theo ngày); không có thì thêm một màn nữa theo luật trên.
 * Thêm 1 task ôn tập: thẻ đến hạn của đảo `lastSubject` (SR-Q2); không có thẻ đến hạn thì từ hay sai (`reviewItems`) để
 * nhiệm vụ luôn có 4 việc. Trò của lượt ôn tính lúc bấm Chơi (`planReview`), nên nhiệm vụ tạo ở máy này vẫn chơi được ở
 * máy kia.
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
  const listOf = (s: Subject) => opts.regions?.[s] ?? regionsOfSubject(s);
  const all: LevelStateInfo[] = order.flatMap((s) => Object.values(levelStates(doc, s, listOf(s)).levels));
  // Màn đã vượt như màn mở, sau các màn mở (cùng thứ tự với "Chơi tiếp"; engagement chốt 2026-12-15)
  const open = [...all.filter((l) => l.state === 'open'), ...all.filter((l) => l.state === 'skipped')];
  const notFull = all.filter((l) => l.state === 'done' && l.bestStars! < 3);
  // `sort` ổn định: cùng số sao thì giữ thứ tự đảo / bản đồ.
  const lowest = all.filter((l) => l.state === 'done').sort((a, b) => a.bestStars! - b.bestStars!);
  const candidates = [...new Set([...open, ...notFull, ...lowest].map((l) => l.levelId))];
  const picked = candidates.slice(0, MISSION_LEVEL_TASKS);

  const ageGroup = opts.ageGroup ?? doc.profile.ageGroup;
  const count = opts.reviewCount ?? REVIEW_ITEM_COUNT[ageGroup];
  const list = listOf(lastSubject);
  const variety = pickVariety(doc, {
    today,
    ageGroup,
    subject: lastSubject,
    notFull: notFull.map((l) => l.levelId),
    picked,
    openIds: openLevelIds(levelStates(doc, lastSubject, list)),
    freeList: opts.regions?.[lastSubject] ?? playableRegions(lastSubject),
  });
  const levels = variety ? picked : candidates.slice(0, MISSION_LEVEL_TASKS + 1);
  const due = dueCards(doc, lastSubject, today).slice(0, count);
  const tasks: MissionTask[] = [
    ...levels.map((levelId): MissionTask => ({ id: levelTaskId(levelId), kind: 'level', levelId })),
    ...(variety ? [variety] : []),
    {
      id: reviewTaskId(today),
      kind: 'review',
      itemIds: due.length > 0 ? due : reviewItems(doc, lastSubject, count, list),
    },
  ];
  return { createdAt: opts.now.toISOString(), tasks, done: [] };
}
