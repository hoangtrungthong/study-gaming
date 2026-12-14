import networkData from '../data/networks/it.json' with { type: 'json' };
import { draftRegionsShown } from './regions.js';
import type { Deck, Level, NetworkFile, NetworkMap, Region, Subject } from './types.js';

/**
 * Bản đồ mạng của Gửi Thư Qua Mạng (phase-2 I6). Hiện chỉ có file mẫu `draft`: nội dung thật chờ tầng IT sau (P2-Q17), nên
 * người chơi không thấy bản đồ nào (trừ bản xem trước `VITE_SHOW_DRAFTS=1`).
 */
export const networkFile: NetworkFile = networkData as NetworkFile;

/** Tiền tố mã bản đồ mạng. */
export const NETWORK_ID_PREFIX = 'it-net-';

/** Số nút tối thiểu của một bản đồ: nơi gửi, đích và ít nhất một nút không nằm trên đường để có lựa chọn. */
export const NETWORK_MIN_NODES = 3;

/** Người chơi thấy bản đồ của file: file đã duyệt (thiếu `status` là `reviewed`), hoặc đang xem trước bản nháp. */
export function networkShown(file: NetworkFile = networkFile): boolean {
  return draftRegionsShown() || (file.status ?? 'reviewed') === 'reviewed';
}

/** Bản đồ mạng của màn (`level.network`); file `draft` thì không có (trừ xem trước). */
export function levelNetwork(level: Level, file: NetworkFile = networkFile): NetworkMap | undefined {
  return networkShown(file) ? file.networks.find((n) => n.id === level.network) : undefined;
}

/**
 * Kiểm file bản đồ mạng: mã `it-net-…` không trùng; mỗi bản đồ ít nhất `NETWORK_MIN_NODES` nút, mã nút không trùng, mỗi nút
 * trỏ tới một thẻ có thật của bộ IT và không hai nút cùng thẻ (người chơi chọn nút theo tên / hình); đường đi ít nhất 2 nút có
 * thật, không đi lại nút cũ, và còn ít nhất một nút không nằm trên đường.
 */
export function validateNetworkFile(file: NetworkFile, deck: Deck): string[] {
  const errors: string[] = [];
  if (file.status !== undefined && file.status !== 'draft' && file.status !== 'reviewed')
    errors.push('networks: status phải là draft hoặc reviewed');
  const itemIds = new Set(deck.items.map((i) => i.id));
  const ids = new Set<string>();
  for (const map of file.networks) {
    const where = `network/${map.id}`;
    if (!map.id?.startsWith(NETWORK_ID_PREFIX)) errors.push(`${where}: id phải bắt đầu bằng "${NETWORK_ID_PREFIX}"`);
    if (ids.has(map.id)) errors.push(`${where}: trùng id`);
    ids.add(map.id);
    if (map.nodes.length < NETWORK_MIN_NODES) errors.push(`${where}: cần ít nhất ${NETWORK_MIN_NODES} nút`);
    const nodeIds = new Set<string>();
    const items = new Set<string>();
    for (const node of map.nodes) {
      if (!node.id?.trim()) errors.push(`${where}: có nút thiếu id`);
      else if (nodeIds.has(node.id)) errors.push(`${where}: trùng nút "${node.id}"`);
      nodeIds.add(node.id);
      if (!itemIds.has(node.itemId)) errors.push(`${where}/${node.id}: thẻ "${node.itemId}" không tồn tại`);
      else if (items.has(node.itemId)) errors.push(`${where}/${node.id}: thẻ "${node.itemId}" trùng nút khác`);
      items.add(node.itemId);
    }
    if (map.path.length < 2) errors.push(`${where}: đường đi cần ít nhất 2 nút`);
    for (const id of map.path) if (!nodeIds.has(id)) errors.push(`${where}: đường đi có nút "${id}" không tồn tại`);
    if (new Set(map.path).size !== map.path.length) errors.push(`${where}: đường đi không được qua một nút hai lần`);
    if (map.nodes.every((n) => map.path.includes(n.id)))
      errors.push(`${where}: cần ít nhất 1 nút không nằm trên đường`);
  }
  return errors;
}

/**
 * Kiểm màn Gửi Thư Qua Mạng của các vùng: màn `network` trỏ tới bản đồ có thật, `network` chỉ ở màn `network`, và vùng đã
 * duyệt không dùng bản đồ của file còn `draft` (file mẫu không bao giờ tới tay người chơi).
 */
export function validateNetworkLevels(subject: Subject, list: Region[], file: NetworkFile = networkFile): string[] {
  const errors: string[] = [];
  const ids = new Set(file.networks.map((n) => n.id));
  for (const region of list) {
    for (const level of region.levels) {
      const lw = `${subject}/${level.id}`;
      if (level.network !== undefined && level.game !== 'network')
        errors.push(`${lw}: network chỉ dùng cho màn network`);
      if (level.game !== 'network') continue;
      if (level.network && !ids.has(level.network)) errors.push(`${lw}: bản đồ mạng "${level.network}" không tồn tại`);
      if ((region.status ?? 'reviewed') !== 'draft' && file.status === 'draft')
        errors.push(`${lw}: vùng đã duyệt không được dùng bản đồ mạng còn draft`);
    }
  }
  return errors;
}
