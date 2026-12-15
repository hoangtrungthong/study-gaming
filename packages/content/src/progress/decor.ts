import decorData from '../../data/decor.json' with { type: 'json' };
import { regions as allRegions } from '../regions.js';
import type { DecorFile, DecorItem, Region } from '../types.js';
import { REGION_SHAPE } from '../validate.js';
import type { DecorState, EditStamp, Iso, ProgressDoc, SlotId } from './types.js';
import { MISSING_STAMP_AT } from './migrate.js';

/** Ô của phòng và đồ của từng vùng (`data/decor.json`, phase-2 design §7.1). */
export const decorFile: DecorFile = decorData as DecorFile;

/** Mọi vùng của ba đảo (kể cả `draft`): đồ của vùng chưa duyệt không ai có được vì không ai chơi xong vùng đó. */
const everyRegion = (Object.values(allRegions) as Region[][]).flat();

/** Mã màn trùm của vùng (phase-2 design §5): màn 7. Đọc thẳng từ `levels`, không cần dữ liệu màn trùm đã có. */
const bossLevelOf = (regionId: string) => `${regionId}-l7`;

/**
 * Vùng xong để nhận đồ: xong 6 màn thường đầu của vùng (`REGION_SHAPE.levels`, design §7.1 "vùng xong 6 màn"); màn trùm
 * không tính (design §5.3). Chỉ đếm 6 màn đầu để bản nội dung sau nối thêm màn vào cuối vùng không lấy lại đồ đã có (Yêu
 * cầu 8.3). Khác `regionState(...).state === 'done'` (`unlock.ts`, tính mọi màn): màn nhận đồ (việc 19.2) so `ownedDecor`
 * trước / sau lượt chơi.
 */
function regionDone(region: Region, levels: ProgressDoc<object>['levels']): boolean {
  const normal = region.levels
    .filter((l) => l.kind !== 'boss' && l.id !== bossLevelOf(region.id))
    .slice(0, REGION_SHAPE.levels);
  return normal.length > 0 && normal.every((l) => levels[l.id] !== undefined);
}

/**
 * Mã các đồ hồ sơ đã có, theo thứ tự trong file (phase-2 design §7.1, P2-Q25). Đồ vùng / trùm không lưu "đã có": đồ `region`
 * khi xong mọi màn thường của vùng, đồ `boss` khi có `levels[<vùng>-l7]`; đồ `bonus` khi có trong `decor.bonus`. Vì suy
 * từ `levels` (gộp theo max) và `decor.bonus` (gộp bằng hợp), gộp gói không bao giờ làm mất đồ (Yêu cầu 8.3).
 */
export function ownedDecor<S extends object>(
  doc: ProgressDoc<S>,
  file: DecorFile = decorFile,
  regionList: readonly Region[] = everyRegion,
): string[] {
  const byId = new Map(regionList.map((r) => [r.id, r]));
  const bonus = doc.decor?.bonus ?? {};
  return file.items
    .filter((item) => {
      if (item.source === 'bonus') return bonus[item.id] !== undefined;
      if (item.source === 'boss') return doc.levels[bossLevelOf(item.regionId)] !== undefined;
      const region = byId.get(item.regionId);
      return region !== undefined && regionDone(region, doc.levels);
    })
    .map((item) => item.id);
}

/** Đồ của một vùng theo thứ tự `region`, `boss`, `bonus` của file (màn nhận đồ cuối vùng, việc 19.2). */
export function regionDecor(regionId: string, file: DecorFile = decorFile): DecorItem[] {
  return file.items.filter((item) => item.regionId === regionId);
}

/** Phòng của gói; chưa có thì phòng trống mang dấu sửa sớm nhất (như `migrateProgress` đọc gói thiếu `room`). */
const roomOf = (doc: ProgressDoc<object>): DecorState['room'] =>
  doc.decor?.room ?? { updatedAt: MISSING_STAMP_AT, updatedBy: '' };

/**
 * Đồ đang bày ở mỗi ô, chỉ giữ chỗ hợp lệ: ô có thật, đồ có thật, đúng ô của đồ, hồ sơ đã có đồ. Chỗ khác (đồ bị đổi ô ở
 * bản dữ liệu sau, gói hỏng) coi như ô trống, không sửa gói.
 */
export function placedDecor<S extends object>(
  doc: ProgressDoc<S>,
  file: DecorFile = decorFile,
  regionList: readonly Region[] = everyRegion,
): Record<SlotId, DecorItem> {
  const owned = new Set(ownedDecor(doc, file, regionList));
  const room = roomOf(doc) as Record<string, string>;
  const out: Record<SlotId, DecorItem> = {};
  for (const slot of file.slots) {
    if (!Object.hasOwn(room, slot.id)) continue;
    const item = file.items.find((i) => i.id === room[slot.id]);
    if (item && item.slot === slot.id && owned.has(item.id)) out[slot.id] = item;
  }
  return out;
}

/**
 * Bày đồ `itemId` vào ô `slot` (`null` = cất đồ, ô trống) (P2-Q26). Phòng là một khối "sửa sau cùng" khi gộp (design
 * §7.1), nên mỗi lần bày ghi dấu sửa `edit` cho cả phòng. Ô lạ, đồ lạ, đồ sai ô hoặc chưa có, hay không đổi gì thì trả lại
 * đúng `doc`. Không sửa `doc`.
 */
export function placeDecor<S extends object>(
  doc: ProgressDoc<S>,
  slot: SlotId,
  itemId: string | null,
  edit: EditStamp,
  file: DecorFile = decorFile,
  regionList: readonly Region[] = everyRegion,
): ProgressDoc<S> {
  if (!file.slots.some((s) => s.id === slot)) return doc;
  if (itemId !== null) {
    const item = file.items.find((i) => i.id === itemId);
    if (!item || item.slot !== slot || !ownedDecor(doc, file, regionList).includes(itemId)) return doc;
  }
  // Chỉ chép ô có thật: khoá lạ trong gói (máy khác, gói hỏng) không đi theo mãi mỗi lần bày đồ
  const room = roomOf(doc) as Record<string, string>;
  const slots: Record<string, string> = {};
  for (const s of file.slots) if (Object.hasOwn(room, s.id)) slots[s.id] = room[s.id]!;
  if ((Object.hasOwn(slots, slot) ? slots[slot] : null) === itemId) return doc;
  if (itemId === null) delete slots[slot];
  else slots[slot] = itemId;
  return {
    ...doc,
    decor: { bonus: doc.decor?.bonus ?? {}, room: { ...slots, ...edit } },
  };
}

/**
 * Ghi đồ thưởng nhân đôi `itemId` vào `decor.bonus` lúc `at` (P2-Q25; D-1: Mầm nhận luôn khi xong vùng; quảng cáo / người
 * đã mua ở việc 19.3). Đã có thì giữ lúc nhận cũ (cùng luật gộp "giữ lúc sớm hơn"); đồ lạ hoặc không phải đồ `bonus` thì trả
 * lại đúng `doc`. Không sửa `doc`.
 */
export function grantBonusDecor<S extends object>(
  doc: ProgressDoc<S>,
  itemId: string,
  at: Iso,
  file: DecorFile = decorFile,
): ProgressDoc<S> {
  const item = file.items.find((i) => i.id === itemId);
  if (item?.source !== 'bonus' || doc.decor?.bonus[itemId] !== undefined) return doc;
  return {
    ...doc,
    decor: { bonus: { ...doc.decor?.bonus, [itemId]: at }, room: roomOf(doc) },
  };
}

/**
 * Đồ thưởng còn thiếu của các vùng hồ sơ đã có đồ `region` (D-1: Mầm không có quảng cáo nên nhận đồ thưởng luôn khi xong
 * vùng). Chỉ là danh sách, không ghi gì: nơi gọi tự `grantBonusDecor`. `regionIds` có thì chỉ xét các vùng đó (vùng vừa
 * xong trong lượt chơi).
 */
export function regionBonusDue<S extends object>(
  doc: ProgressDoc<S>,
  regionIds?: readonly string[],
  file: DecorFile = decorFile,
  regionList: readonly Region[] = everyRegion,
): string[] {
  const owned = new Set(ownedDecor(doc, file, regionList));
  const doneRegions = new Set(
    file.items.filter((i) => i.source === 'region' && owned.has(i.id)).map((i) => i.regionId),
  );
  return file.items
    .filter((i) => i.source === 'bonus' && !owned.has(i.id) && doneRegions.has(i.regionId))
    .filter((i) => regionIds === undefined || regionIds.includes(i.regionId))
    .map((i) => i.id);
}
