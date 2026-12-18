import { contentOverlay, setContentOverlay, type ContentOverlay } from '../contentOverlay.js';
import { decks } from '../decks.js';
import { islandOfLevel, isSubject } from '../islands.js';
import { TIERS, isDraftRegion, regionTier, regions, sentenceDecks } from '../regions.js';
import { releasedLevelIds } from '../progress/unlock.js';
import type { Deck, Region, SentenceDeck, Subject } from '../types.js';
import type { PackContent } from './types.js';

/** Dữ liệu nội dung để gộp gói vào: dữ liệu đóng gói trong app, hoặc nội dung hiệu lực hiện tại. */
export type ContentBase = ContentOverlay;

/** Dữ liệu đóng gói trong app (không có gói). */
export function bundledContent(): ContentBase {
  return { regions, decks, sentenceDecks, releasedLevelIds };
}

/** Nội dung hiệu lực hiện tại: đóng gói + gói đã cài (`installPacks`). */
export function effectiveContent(): ContentBase {
  return contentOverlay() ?? bundledContent();
}

/**
 * Đặt vùng của gói vào danh sách vùng của đảo: cùng id thì thay tại chỗ; id mới thì nối vào cuối tầng của nó theo `order`
 * (trước vùng đầu tiên cùng tầng có `order` lớn hơn, hoặc trước tầng sau).
 */
function placeRegion(list: Region[], region: Region, tiers: readonly string[]): Region[] {
  const at = list.findIndex((r) => r.id === region.id);
  if (at >= 0) return list.map((r, i) => (i === at ? region : r));
  const tierAt = (r: Region) => tiers.indexOf(regionTier(r));
  const tier = tierAt(region);
  const pos = list.findIndex((r) => tierAt(r) > tier || (tierAt(r) === tier && r.order > region.order));
  return pos < 0 ? [...list, region] : [...list.slice(0, pos), region, ...list.slice(pos)];
}

/**
 * Gộp các gói (đã xếp theo `seq`) vào `base` (engagement design §8.6), hàm thuần:
 * - Vùng của gói **thay** vùng cùng id còn `draft` trong `base`; vùng cùng id đã duyệt trong `base` thì giữ bản của `base`;
 *   vùng id mới nối vào cuối tầng theo `order`. Hai gói cùng id vùng thì gói sau (seq lớn hơn) thắng.
 * - Từ: id chưa có thì thêm. Id đã có trong `base` mà không vùng đã duyệt nào của `base` dùng (chỉ vùng `draft` dùng, hoặc
 *   không vùng nào dùng) thì từ của gói **thay** bản của `base` (chủ sản phẩm chốt 2026-12-17, design §8.12): từ đã duyệt của
 *   gói thắng bản nháp chưa duyệt. Vùng đã duyệt của `base` dùng từ đó thì giữ bản của `base`. Từ một gói trước đã thêm thì
 *   giữ (gói sau không sửa từ của gói trước, CP-Q8).
 * - Câu: chỉ thêm id chưa có; id đã có thì giữ bản đang có.
 * - Mã màn phát hành hiệu lực: `base`, rồi `levelIds` của từng gói theo thứ tự, bỏ mã đã có.
 */
export function mergePacks(base: ContentBase, list: readonly PackContent[]): ContentBase {
  const out: ContentBase = {
    regions: { ...base.regions },
    decks: { ...base.decks },
    sentenceDecks: { ...base.sentenceDecks },
    releasedLevelIds: base.releasedLevelIds,
  };
  const released = new Set(base.releasedLevelIds);
  const releasedList = [...base.releasedLevelIds];
  /** Từ của `base` đã được một gói thay: gói sau không thay lại. */
  const replaced = new Set<string>();
  for (const pack of list) {
    for (const region of pack.regions) {
      const subject = region.subject;
      const kept = base.regions[subject].find((r) => r.id === region.id);
      if (kept && !isDraftRegion(kept)) continue;
      out.regions[subject] = placeRegion(out.regions[subject], { ...region, status: 'reviewed' }, TIERS[subject]);
    }
    for (const item of pack.items) {
      const subject = subjectOf(item.id);
      if (!subject) continue;
      const deck: Deck = out.decks[subject];
      const at = deck.items.findIndex((i) => i.id === item.id);
      if (at < 0) out.decks[subject] = { ...deck, items: [...deck.items, item] };
      else if (!replaced.has(item.id) && replaceable(base, subject, item.id)) {
        replaced.add(item.id);
        out.decks[subject] = { ...deck, items: deck.items.map((i, n) => (n === at ? item : i)) };
      }
    }
    for (const sentence of pack.sentences ?? []) {
      const subject = subjectOf(sentence.id);
      if (!subject) continue;
      const deck: SentenceDeck = out.sentenceDecks[subject] ?? { subject, sentences: [] };
      if (!deck.sentences.some((s) => s.id === sentence.id))
        out.sentenceDecks[subject] = { ...deck, sentences: [...deck.sentences, sentence] };
    }
    for (const id of pack.levelIds) {
      if (released.has(id)) continue;
      released.add(id);
      releasedList.push(id);
    }
  }
  out.releasedLevelIds = releasedList;
  return out;
}

/** Id từ mà vùng đã duyệt của `base` dùng (`items`, `newWords` của các màn), theo môn; tính một lần cho mỗi `base`. */
const reviewedUse = new WeakMap<ContentBase, Map<Subject, Set<string>>>();

/**
 * Từ `id` được gói thay: từ có trong bộ từ của `base` (không phải từ một gói trước đã thêm) và không vùng đã duyệt nào của
 * `base` dùng nó.
 */
function replaceable(base: ContentBase, subject: Subject, id: string): boolean {
  if (!base.decks[subject].items.some((i) => i.id === id)) return false;
  let bySubject = reviewedUse.get(base);
  if (!bySubject) reviewedUse.set(base, (bySubject = new Map()));
  let used = bySubject.get(subject);
  if (!used) {
    used = new Set(
      base.regions[subject]
        .filter((r) => !isDraftRegion(r))
        .flatMap((r) => r.levels.flatMap((l) => [...(l.items ?? []), ...(l.newWords ?? [])])),
    );
    bySubject.set(subject, used);
  }
  return !used.has(id);
}

/** Môn của một id nội dung (`en-…`, `ja-…`, `it-…`); không có tiền tố môn (kể cả tiền tố đảo cờ) thì `undefined`. */
export function subjectOf(id: string): Subject | undefined {
  const island = islandOfLevel(id);
  return isSubject(island) ? island : undefined;
}

let installed: readonly PackContent[] = [];

/**
 * Bật các gói đã cài (đã xếp theo `seq`) cho cả app: các hàm lấy nội dung (`deckOf`, `regionsOfSubject`, `sentenceDeckOf`,
 * `effectiveReleasedLevelIds`) và mọi luật đọc qua chúng thấy vùng, từ, câu, mã màn của gói. Danh sách rỗng = chỉ có dữ liệu
 * đóng gói. Gọi lúc khởi động (trước khi dựng màn) và sau khi cài / gỡ gói.
 */
export function installPacks(list: readonly PackContent[]): void {
  setContentOverlay(list.length === 0 ? null : mergePacks(bundledContent(), list));
  installed = [...list];
}

/** Các gói đang bật (`installPacks`), theo thứ tự đã bật. */
export function installedPacks(): readonly PackContent[] {
  return installed;
}

/**
 * Mọi vùng của gói đã nằm trong dữ liệu đóng gói của app và đã duyệt (app đã cập nhật bản có các vùng đó): xoá được tệp gói
 * (engagement design §8.6). Gói không có vùng (gói giọng, `pack-voice`) không tự biết: trả `false`.
 */
export function packBundled(pack: PackContent, base: ContentBase = bundledContent()): boolean {
  if (pack.regions.length === 0) return false;
  return pack.regions.every((region) => {
    const kept = base.regions[region.subject].find((r) => r.id === region.id);
    return kept !== undefined && !isDraftRegion(kept);
  });
}
