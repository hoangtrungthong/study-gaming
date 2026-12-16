import { numberSegments, phrases, viSegment, type DayKey, type SpeechSegment } from '@study/content';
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
      if (Array.isArray(keys)) seen[id] = keys.filter((k): k is string => typeof k === 'string');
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
 * Ghi rương `key` đã mở. Chỉ giữ khoá của ngày `today` (rương cũ không bao giờ hiện lại), nên danh sách không lớn dần.
 * Bộ nhớ đầy / bị chặn thì bỏ qua: rương chỉ hiện lại lần mở sau.
 */
export function markChestSeen(profileId: string, key: string, today: DayKey, storage = safeLocalStorage()): void {
  const seen = readSeen(storage);
  const keep = (seen[profileId] ?? []).filter((k) => k.endsWith(today) && k !== key);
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
