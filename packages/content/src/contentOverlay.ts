import type { Deck, Region, SentenceDeck, Subject } from './types.js';

/**
 * Nội dung hiệu lực khi đã cài gói nội dung tải về (engagement design §8.6): dữ liệu đóng gói trong app + các gói. Chỉ
 * `installPacks` (`packs/install.ts`) đặt giá trị; `null` = chỉ có dữ liệu đóng gói. Module này không import dữ liệu nào để
 * `decks.ts`, `regions.ts`, `progress/unlock.ts` cùng đọc được mà không vòng import.
 */
export interface ContentOverlay {
  regions: Record<Subject, Region[]>;
  decks: Record<Subject, Deck>;
  sentenceDecks: Partial<Record<Subject, SentenceDeck>>;
  releasedLevelIds: readonly string[];
}

let overlay: ContentOverlay | null = null;

export function setContentOverlay(next: ContentOverlay | null): void {
  overlay = next;
}

export function contentOverlay(): ContentOverlay | null {
  return overlay;
}
