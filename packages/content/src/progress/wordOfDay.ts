import { deckOf } from '../decks.js';
import { playableDeck, playableRegions, regionsOfSubject } from '../regions.js';
import type { LearnItem, Region, Subject } from '../types.js';
import type { DayKey, ProgressDoc } from './types.js';

/** Băm FNV-1a 32 bit: cùng chuỗi cho cùng số trên mọi máy. */
export function hashText(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/**
 * `count` mã có số băm `seed|mã` nhỏ nhất (băm xếp hạng): thêm mã mới chỉ đổi kết quả khi chính mã đó lọt vào, nên kết quả gần
 * như không đổi khi danh sách lớn dần (chơi thêm màn, đồng bộ máy khác).
 */
export function pickStable(ids: readonly string[], seed: string, count: number): string[] {
  return ids
    .map((id) => ({ id, rank: hashText(`${seed}|${id}`) }))
    .sort((a, b) => a.rank - b.rank || (a.id < b.id ? -1 : 1))
    .slice(0, count)
    .map((x) => x.id);
}

/**
 * Từ của ngày của một đảo (engagement Yêu cầu 2.1, design §4): một từ đã gặp (đã có thẻ ôn) của đảo, chọn theo băm xếp hạng
 * với `profileId + today` (`pickStable`), nên mọi máy của hồ sơ thấy cùng một từ mà không cần lưu gì, và gặp thêm từ trong ngày
 * hầu như không đổi từ đang hiện. Chưa gặp từ nào thì lấy từ đầu tiên của màn đầu tiên trong vùng mở đầu tiên. Chỉ dùng thẻ
 * người chơi được thấy (vùng đã duyệt).
 */
export function wordOfDay(
  doc: Pick<ProgressDoc<object>, 'profileId' | 'srs'>,
  subject: Subject,
  today: DayKey,
  list: Region[] = regionsOfSubject(subject),
): LearnItem | null {
  const items = playableDeck(subject, deckOf(subject), list).items;
  const seen = items.filter((i) => Object.hasOwn(doc.srs, i.id)).map((i) => i.id);
  const [picked] = pickStable(seen, `${doc.profileId}|${today}`, 1);
  if (picked !== undefined) return items.find((i) => i.id === picked)!;
  const first = playableRegions(subject, list)[0]?.levels[0];
  const id = first?.newWords?.[0] ?? first?.items?.[0];
  return items.find((i) => i.id === id) ?? null;
}
