import { findPlayableLevel } from '../regions.js';
import type { AgeGroup, DecorFile } from '../types.js';
import { typingLesson } from '../typing.js';
import { addDays } from './day.js';
import { decorFile, nextWeekDecor } from './decor.js';
import type { DayKey, Mission, MissionTask, ProgressDoc, RewardClaim } from './types.js';
import { WEEK_CLAIM_PREFIX, weekDays, weekStart } from './week.js';

/** Việc nhiệm vụ mở được không: mặc định `taskExists` của nội dung; app truyền `missionTaskOpens` (LL-Q19). */
export type TaskCheck = (task: MissionTask) => boolean;

/**
 * Đích của task còn trong nội dung (learning-loop design §4.4): màn của `level` / `stars` còn mở được (như `playLevel` của
 * app: không còn trên bản đồ, hoặc vùng trở lại `draft`, thì không mở được), bài của `typing` còn có. `free` không cần kiểm
 * (màn đã mở không mất), `review` luôn chơi được (trò tính lúc bấm Chơi).
 */
export function taskExists(task: MissionTask): boolean {
  switch (task.kind) {
    case 'level':
    case 'stars':
      return findPlayableLevel(task.levelId) !== undefined;
    case 'typing':
      return typingLesson(task.levelId) !== undefined;
    default:
      return true;
  }
}

/** Task đã đổi bài: đích không còn trong nội dung nên không mở được; tính là xong, thẻ nhiệm vụ hiện mờ "Đã đổi bài". */
export function taskGone(task: MissionTask, exists: TaskCheck = taskExists): boolean {
  return !exists(task);
}

/**
 * Nhiệm vụ đã xong (learning-loop design §4.4): mọi task có `id` trong `done`, hoặc đã đổi bài (`taskGone`). Nhờ vậy màn bị
 * gỡ khỏi bản đồ không khoá nhiệm vụ (thưởng Hạt Sáng `dayXp` của engagement, rương ngày) mãi. Nhiệm vụ không có hoặc
 * không có task nào thì chưa xong. Thẻ nhiệm vụ, rương và thưởng Hạt Sáng dùng cùng một `exists` (LL-Q19).
 */
export function missionComplete(mission: Mission | undefined, exists: TaskCheck = taskExists): boolean {
  return (
    mission !== undefined &&
    mission.tasks.length > 0 &&
    mission.tasks.every((t) => mission.done.includes(t.id) || !exists(t))
  );
}

/** Đèn Pin của rương ngày theo nhóm (LL-Q8). Hạt không có rương (LL-Q15). Không vượt `CLAIM_HINTS_MAX` (test). */
export const DAY_CHEST_HINTS: Record<AgeGroup, number> = { hat: 0, mam: 1, choi: 1, cay: 1 };

/**
 * Số ngày gần nhất (tính cả hôm nay) còn nhận bù rương: bằng số ngày `recordLevel` giữ nhiệm vụ (design §5.2). Gộp gói của máy
 * khác có thể mang lại nhiệm vụ cũ hơn; những ngày đó không nhận.
 */
export const CLAIM_DAYS = 14;

/** Khoá rương ngày trong `claims` (design §3.1): hai máy nhận cùng ngày ra cùng khoá, gộp còn một. */
export const dayClaimKey = (day: DayKey) => `day:${day}`;

/** Đèn Pin của rương tuần theo nhóm (LL-Q12). Hạt không có nhiệm vụ tuần (LL-Q15). Không vượt `CLAIM_HINTS_MAX` (test). */
export const WEEK_CHEST_HINTS: Record<AgeGroup, number> = { hat: 0, mam: 3, choi: 3, cay: 3 };

/** Mục tiêu tuần: số ngày nhận rương ngày trong tuần (LL-Q11). Hạt 0 = không có nhiệm vụ tuần. */
export const WEEK_GOAL: Record<AgeGroup, number> = { hat: 0, mam: 3, choi: 4, cay: 4 };

/** Khoá rương tuần trong `claims` (design §3.1): `week:<DayKey thứ Hai>` (LL-Q13). */
export const weekClaimKey = (monday: DayKey) => `${WEEK_CLAIM_PREFIX}${monday}`;

/** Tiến độ một tuần (design §6.2). */
export interface WeekProgress {
  monday: DayKey;
  /** Ô thứ Hai → Chủ nhật: ngày đó đã nhận rương ngày (và không sau `today`). */
  days: boolean[];
  done: number;
  goal: number;
  /** Đã nhận rương tuần. */
  claimed: boolean;
}

/**
 * Tiến độ của tuần chứa `today` (design §6.2), hoặc của tuần bắt đầu từ `monday` nếu có: tính lại từ `claims` (không lưu số
 * đếm, Yêu cầu 6.2) nên gộp `claims` đúng thì tiến độ đúng. Rương của ngày sau `today` (đồng hồ từng chỉnh tới) không tính
 * (LL-Q14). Mục tiêu theo nhóm tuổi lúc tính (Yêu cầu 7.2).
 */
export function weekProgress<S extends object>(
  doc: Pick<ProgressDoc<S>, 'claims'>,
  today: DayKey,
  ageGroup: AgeGroup,
  monday: DayKey = weekStart(today),
): WeekProgress {
  const days = weekDays(monday).map((d) => d <= today && doc.claims?.[dayClaimKey(d)] !== undefined);
  return {
    monday,
    days,
    done: days.filter(Boolean).length,
    goal: WEEK_GOAL[ageGroup],
    claimed: doc.claims?.[weekClaimKey(monday)] !== undefined,
  };
}

export interface ClaimContext {
  today: DayKey;
  now: Date;
  ageGroup: AgeGroup;
  /** Việc mở được không; app truyền `missionTaskOpens` như thẻ nhiệm vụ (LL-Q19). */
  exists?: TaskCheck;
  /** Danh sách đồ (đồ của tuần, việc 9.2); thiếu thì `data/decor.json`. */
  decor?: DecorFile;
}

/**
 * Nhận mọi rương đủ điều kiện mà chưa nhận (learning-loop design §5.2). Hạt không nhận (LL-Q15). Không sửa `doc`; không có
 * gì mới thì trả đúng `doc` (người gọi khỏi lưu).
 *
 * - Rương ngày: ngày có nhiệm vụ (gói giữ 14 ngày), không sau `today` (đồng hồ từng bị chỉnh tới, LL-Q14), nhiệm vụ xong hết
 *   (`missionComplete`) và chưa có khoá `day:<ngày>`; chỉ `CLAIM_DAYS` ngày gần nhất. Việc bị Đèn Năng Lượng chặn (Cây hết
 *   đèn) chưa có trong `done` nên rương chờ tới khi làm thật (LL-Q20).
 * - Rương tuần (sau rương ngày, để ngày vừa nhận được tính): tuần này và tuần trước (tuần trước đủ nhờ gộp gói của máy khác
 *   sau thứ Hai vẫn nhận bù), đủ `WEEK_GOAL` ngày và chưa có khoá `week:<thứ Hai>` (LL-Q11, LL-Q12). Rương tuần có thêm món
 *   đồ của tuần kế tiếp chưa có (`nextWeekDecor`, việc 9.2); hết danh sách thì chỉ Đèn Pin (LL-W2).
 */
export function claimRewards<S extends object>(doc: ProgressDoc<S>, ctx: ClaimContext): ProgressDoc<S> {
  if (DAY_CHEST_HINTS[ctx.ageGroup] === 0) return doc;
  const at = ctx.now.toISOString();
  const oldest = addDays(ctx.today, 1 - CLAIM_DAYS);
  let claims: Record<string, RewardClaim> | undefined = doc.claims;
  for (const [day, mission] of Object.entries(doc.missions)) {
    const key = dayClaimKey(day);
    if (day > ctx.today || day < oldest || claims?.[key] || !missionComplete(mission, ctx.exists)) continue;
    claims = { ...claims, [key]: { at, hints: DAY_CHEST_HINTS[ctx.ageGroup] } };
  }
  const thisWeek = weekStart(ctx.today);
  for (const monday of [addDays(thisWeek, -7), thisWeek]) {
    const week = weekProgress({ claims }, ctx.today, ctx.ageGroup, monday);
    if (week.claimed || week.done < week.goal) continue;
    const claim: RewardClaim = { at, hints: WEEK_CHEST_HINTS[ctx.ageGroup] };
    const item = nextWeekDecor({ ...doc, claims }, ctx.decor ?? decorFile);
    if (item) claim.decor = [item];
    claims = { ...claims, [weekClaimKey(monday)]: claim };
  }
  return claims === doc.claims ? doc : { ...doc, claims };
}
