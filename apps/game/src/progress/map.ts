import {
  canTrySkip,
  dailyLeft,
  dayKey,
  dueCards,
  emptyProgress,
  freePlayContent,
  gameAllowed,
  isCornerGame,
  islandNext,
  levelStates,
  mapAlphabetStates,
  openLevelIds,
  planReview,
  regions,
  skipAllowed,
  skipTarget,
  subjects,
  taskExists,
  type IslandStates,
  type MissionTask,
  type LevelStateInfo,
  type ReviewOptions,
  type Region,
  type ReviewPlan,
  type Subject,
} from '@study/content';
import { games } from '../games/registry';
import { settings } from '../settings';
import { now } from './clock';
import { activeDoc } from './store';

// Chưa có hồ sơ (không mở được kho tiến độ): bản đồ như hồ sơ mới, chỉ màn 1 mở; không có thẻ ôn.
const NO_PROGRESS = emptyProgress({
  profileId: '',
  deviceId: '',
  now: new Date(0),
  ageGroup: 'choi',
  avatar: '',
  settings: {},
});

const doc = () => activeDoc.value ?? NO_PROGRESS;

/** Trạng thái bản đồ một đảo của hồ sơ đang chơi (đọc `activeDoc`, dùng được trong `computed`). */
export function islandStates(subject: Subject): IslandStates {
  return levelStates(doc(), subject);
}

/** Màn chữ cái trên bản đồ đảo của hồ sơ đang chơi: nhóm "ABC" chỉ Mầm thấy (alphabet AB-Q9 (a)). */
export function islandAbc(subject: Subject): LevelStateInfo[] {
  return mapAlphabetStates(doc(), subject, settings.ageGroup);
}

/**
 * Điểm "bạn ở đây" của bản đồ (AB-Q9 (a)): có nhóm "ABC" (Mầm, file chữ cái hiện) thì theo `islandNext` (chưa xong màn từ
 * nào của đảo thì là màn chữ cái tiếp theo); không thì màn chơi tiếp như cũ. Hạt mở bản đồ thường khi góc chữ cái chưa bật
 * (file `draft`), nên không đi qua nhánh Hạt của `islandNext` (nhánh đó chỉ trả màn chữ cái).
 */
export function islandHere(subject: Subject): string | null {
  return islandAbc(subject).length > 0
    ? islandNext(doc(), subject, settings.ageGroup)
    : islandStates(subject).nextLevelId;
}

/** Kế hoạch lượt ôn của hồ sơ đang chơi ở đảo `subject`, hôm nay theo `clock` (review-srs design §4.2). */
export function reviewPlan(subject: Subject, opts?: ReviewOptions): ReviewPlan {
  return planReview(doc(), subject, dayKey(now()), settings.ageGroup, opts);
}

export interface ReviewStatus {
  /** Số thẻ đến hạn của đảo. */
  due: number;
  /** Số thẻ còn được ôn hôm nay (trần ngày, SR-Q3). */
  left: number;
}

/** Số thẻ đến hạn của đảo và số còn được ôn hôm nay (nút "Ôn" trên bản đồ, SR-Q2). */
export function reviewStatus(subject: Subject): ReviewStatus {
  const today = dayKey(now());
  return { due: dueCards(doc(), subject, today).length, left: dailyLeft(doc(), today, settings.ageGroup) };
}

/** Trạng thái nút "Ôn": `open` có thẻ đến hạn và còn trần ngày; `none` chưa có thẻ đến hạn; `full` hôm nay đã ôn đủ (SR-Q3). */
export type ReviewState = 'open' | 'none' | 'full';
export function reviewState(status: ReviewStatus): ReviewState {
  if (status.due === 0) return 'none';
  return status.left === 0 ? 'full' : 'open';
}

/** Tổng số thẻ đến hạn hôm nay ở mọi đảo (lời khen khi ôn hết, SR-Q8). */
export function dueToday(): number {
  const today = dayKey(now());
  return subjects.reduce((sum, s) => sum + dueCards(doc(), s, today).length, 0);
}

/**
 * Vùng có nút "Thử vượt" trên bản đồ đảo (engagement Yêu cầu 3.1): chỉ Chồi / Cây có hồ sơ, vùng khoá đầu tiên đủ từ
 * (`skipTarget`), chưa vượt và hôm nay chưa thử (mọi máy, EN-Q22 (a)). Không có thì `null`.
 */
export function islandSkip(subject: Subject, states: IslandStates = islandStates(subject)): Region | null {
  const current = activeDoc.value;
  if (!current || !skipAllowed(settings.ageGroup)) return null;
  const target = skipTarget(states, regions[subject]);
  return target && canTrySkip(current, target.id, dayKey(now())) ? target : null;
}

/**
 * Việc nhiệm vụ mở được ở bản app này cho hồ sơ đang chơi (learning-loop design §4.4): như `taskExists` của nội dung, thêm
 * điều kiện của `App.vue` — "Chơi tự do" cần trò có ở bản này, hợp đảo, không phải trò góc và có nội dung với các màn đã mở
 * (`playFreeIn`); "Luyện gõ" không dành cho Hạt (`playTyping`). Việc không mở được tính là xong ("Đã đổi bài"), để nút Chơi
 * không đứng mãi ở một việc bấm không ra gì (nhiệm vụ đồng bộ từ bản app khác, hồ sơ đổi nhóm tuổi giữa ngày).
 */
export function missionTaskOpens(task: MissionTask): boolean {
  if (!taskExists(task)) return false;
  if (task.kind === 'typing') return settings.ageGroup !== 'hat';
  if (task.kind !== 'free') return true;
  const { subject, game } = task;
  return (
    games.some((g) => g.kind === game) &&
    gameAllowed(game, subject) &&
    !isCornerGame(game) &&
    freePlayContent(subject, game, openLevelIds(islandStates(subject))) !== null
  );
}
