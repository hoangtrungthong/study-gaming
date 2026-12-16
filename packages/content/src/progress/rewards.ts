import { findPlayableLevel } from '../regions.js';
import type { AgeGroup } from '../types.js';
import { typingLesson } from '../typing.js';
import { addDays } from './day.js';
import type { DayKey, Mission, MissionTask, ProgressDoc } from './types.js';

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

export interface ClaimContext {
  today: DayKey;
  now: Date;
  ageGroup: AgeGroup;
  /** Việc mở được không; app truyền `missionTaskOpens` như thẻ nhiệm vụ (LL-Q19). */
  exists?: TaskCheck;
}

/**
 * Nhận mọi rương ngày đủ điều kiện mà chưa nhận (learning-loop design §5.2, phần ngày): ngày có nhiệm vụ (gói giữ 14 ngày),
 * không sau `today` (đồng hồ từng bị chỉnh tới, LL-Q14), nhiệm vụ xong hết (`missionComplete`) và chưa có khoá
 * `day:<ngày>`; chỉ `CLAIM_DAYS` ngày gần nhất. Hạt không nhận (LL-Q15). Không sửa `doc`; không có gì mới thì trả đúng `doc` (người gọi khỏi lưu).
 * Việc bị Đèn Năng Lượng chặn (Cây hết đèn) chưa có trong `done` nên rương chờ tới khi làm thật (LL-Q20).
 */
export function claimRewards<S extends object>(doc: ProgressDoc<S>, ctx: ClaimContext): ProgressDoc<S> {
  if (DAY_CHEST_HINTS[ctx.ageGroup] === 0) return doc;
  const at = ctx.now.toISOString();
  const oldest = addDays(ctx.today, 1 - CLAIM_DAYS);
  let claims = doc.claims;
  for (const [day, mission] of Object.entries(doc.missions)) {
    const key = dayClaimKey(day);
    if (day > ctx.today || day < oldest || claims?.[key] || !missionComplete(mission, ctx.exists)) continue;
    claims = { ...claims, [key]: { at, hints: DAY_CHEST_HINTS[ctx.ageGroup] } };
  }
  return claims === doc.claims ? doc : { ...doc, claims };
}
