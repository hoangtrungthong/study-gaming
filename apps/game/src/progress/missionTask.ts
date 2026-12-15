import {
  freePlayContent,
  gameAllowed,
  isCornerGame,
  levelStates,
  openLevelIds,
  taskExists,
  type AgeGroup,
  type MissionTask,
  type ProgressDoc,
  type TaskCheck,
} from '@study/content';
import { games } from '../games/registry';

/**
 * Việc nhiệm vụ mở được ở bản app này cho hồ sơ `doc` nhóm `ageGroup` (learning-loop design §4.4): như `taskExists` của nội
 * dung, thêm điều kiện của `App.vue` — "Chơi tự do" cần trò có ở bản này, hợp đảo, không phải trò góc và có nội dung với các
 * màn đã mở (`playFreeIn`); "Luyện gõ" không dành cho Hạt (`playTyping`). Thẻ nhiệm vụ, rương ngày và thưởng Hạt Sáng dùng
 * chung hàm này (LL-Q19). Tách khỏi `map.ts` để `store.ts` dùng được với gói đang ghi mà không vòng import.
 */
export function taskOpensFor(doc: ProgressDoc<object>, ageGroup: AgeGroup): TaskCheck {
  return (task: MissionTask) => {
    if (!taskExists(task)) return false;
    if (task.kind === 'typing') return ageGroup !== 'hat';
    if (task.kind !== 'free') return true;
    const { subject, game } = task;
    return (
      games.some((g) => g.kind === game) &&
      gameAllowed(game, subject) &&
      !isCornerGame(game) &&
      freePlayContent(subject, game, openLevelIds(levelStates(doc, subject))) !== null
    );
  };
}
