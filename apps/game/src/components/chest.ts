import { numberSegments, phrases, viSegment, type SpeechSegment, type WeekProgress } from '@study/content';
import { safeLocalStorage } from '../ads/storage';

/** Rương đã xem trên máy này (learning-loop design §5.4): hồ sơ → khoá rương đã mở. Không đồng bộ. */
export const CHEST_SEEN_KEY = 'tomo.chest.seen.v1';

type Seen = Record<string, string[]>;

function readSeen(storage: Storage | null): Seen {
  try {
    const raw: unknown = JSON.parse(storage?.getItem(CHEST_SEEN_KEY) ?? '{}');
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
    const seen: Seen = {};
    for (const [id, keys] of Object.entries(raw)) {
      // `__proto__` từ chuỗi bị sửa tay sẽ đổi prototype của `seen` thay vì thêm một hồ sơ
      if (Array.isArray(keys) && id !== '__proto__') seen[id] = keys.filter((k): k is string => typeof k === 'string');
    }
    return seen;
  } catch {
    // Chuỗi hỏng: coi như chưa xem rương nào (rương hôm nay hiện lại một lần, không mất gì)
    return {};
  }
}

/** Rương `key` của hồ sơ đã mở trên máy này chưa. */
export function chestSeen(profileId: string, key: string, storage = safeLocalStorage()): boolean {
  return readSeen(storage)[profileId]?.includes(key) ?? false;
}

/**
 * Ghi rương `key` đã mở. Chỉ giữ các khoá còn hiện được (`current`: rương hôm nay và rương tuần này, rương cũ không bao giờ
 * hiện lại), nên danh sách không lớn dần. Bộ nhớ đầy / bị chặn thì bỏ qua: rương chỉ hiện lại lần mở sau.
 */
export function markChestSeen(
  profileId: string,
  key: string,
  current: readonly string[],
  storage = safeLocalStorage(),
): void {
  const seen = readSeen(storage);
  const keep = (seen[profileId] ?? []).filter((k) => current.includes(k) && k !== key);
  seen[profileId] = [...keep, key];
  try {
    storage?.setItem(CHEST_SEEN_KEY, JSON.stringify(seen));
  } catch {
    // bỏ qua (xem comment trên)
  }
}

/** Lời Tomo tặng quà: "Bạn đã xong nhiệm vụ hôm nay! Tomo tặng bạn <n> Đèn Pin." (design §9). */
export function chestSegments(hints: number): SpeechSegment[] {
  return [viSegment(phrases.chestOpen), ...numberSegments(hints), viSegment(phrases.chestHints)];
}

/**
 * Lời rương tuần: "Cả tuần bạn chăm quá! Rương tuần có <n> Đèn Pin." rồi "Thêm một món đồ mới cho Nhà của Tomo: <tên>" nếu
 * rương có đồ của tuần (design §9, việc 9.2).
 */
export function weekChestSegments(hints: number, decorName?: string): SpeechSegment[] {
  return [
    viSegment(phrases.weekChestOpen),
    ...numberSegments(hints),
    viSegment(phrases.chestHints),
    ...(decorName ? [viSegment(phrases.weekChestDecor), viSegment(decorName)] : []),
  ];
}

/**
 * Lời tiến độ tuần (design §6.4, §9): đã mở rương tuần thì khen; chưa thì "Tuần này bạn đã xong <n> ngày. Còn <m> ngày nữa là
 * mở rương tuần." Không đếm ngược giờ, không câu "sắp hết tuần" (Yêu cầu 8.3).
 */
export function weekSegments(week: WeekProgress): SpeechSegment[] {
  if (week.claimed) return [viSegment(phrases.weekDone)];
  return [
    viSegment(phrases.weekProgress),
    ...numberSegments(week.done),
    viSegment(phrases.weekProgressDays),
    ...numberSegments(Math.max(0, week.goal - week.done)),
    viSegment(phrases.weekProgressLeft),
  ];
}
