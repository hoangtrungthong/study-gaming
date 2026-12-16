import { findPlayableLevel } from '../regions.js';
import { typingLesson } from '../typing.js';
import type { Mission, MissionTask } from './types.js';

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
export function taskGone(task: MissionTask, exists: (task: MissionTask) => boolean = taskExists): boolean {
  return !exists(task);
}

/**
 * Nhiệm vụ đã xong (learning-loop design §4.4): mọi task có `id` trong `done`, hoặc đã đổi bài (`taskGone`). Nhờ vậy màn bị
 * gỡ khỏi bản đồ không khoá nhiệm vụ (thưởng Hạt Sáng `dayXp` của engagement, rương ngày của việc 6) mãi. Nhiệm vụ không
 * có hoặc không có task nào thì chưa xong.
 */
export function missionComplete(
  mission: Mission | undefined,
  exists: (task: MissionTask) => boolean = taskExists,
): boolean {
  return (
    mission !== undefined &&
    mission.tasks.length > 0 &&
    mission.tasks.every((t) => mission.done.includes(t.id) || !exists(t))
  );
}
