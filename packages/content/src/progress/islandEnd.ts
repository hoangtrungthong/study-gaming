import type { IslandId } from '../types.js';
import type { ProgressDoc } from './types.js';

/**
 * Vùng cuối trong phạm vi giai đoạn 2 của mỗi đảo (P2-Q20 (a) theo P2-Q21 (a): duyệt thêm 3 vùng → 5 vùng mỗi đảo, design
 * §5.4 "vùng 5"). Không suy từ dữ liệu: vùng `reviewed` cuối sẽ đổi khi phát hành lô sau, còn cảnh chỉ phát một lần. IT
 * `kids` có 6 vùng, có thể duyệt cả tầng (P2-Q22): khi đó chủ sản phẩm chốt lại vùng cuối của IT.
 */
export const ISLAND_END_REGION: Readonly<Record<IslandId, string>> = {
  en: 'en-r5',
  ja: 'ja-r5',
  it: 'it-r5',
  // Đảo cờ: vùng 10 (spec `chess` design §9.5)
  chess: 'chess-r10',
  xiangqi: 'xiangqi-r10',
};

/** Mã màn trùm của vùng cuối (`<vùng>-l7`, design §5.1). */
export function islandEndLevelId(island: IslandId): string {
  return `${ISLAND_END_REGION[island]}-l7`;
}

/** Đảo có cảnh kết đảo ứng với mã màn này; mã khác thì `null`. */
export function islandEndSubject(levelId: string): IslandId | null {
  return (Object.keys(ISLAND_END_REGION) as IslandId[]).find((s) => islandEndLevelId(s) === levelId) ?? null;
}

/**
 * Đã xem cảnh kết đảo chưa: lưu bằng chính `levels[<vùng 5>-l7]` (design §5.4, không thêm trường vào gói). Màn trùm chỉ ghi
 * khi thắng (thua không ghi, §5.2) nên có bản ghi nghĩa là đã thắng, và cảnh đã phát lúc thắng lần đầu.
 */
export function islandEndSeen<S extends object>(doc: ProgressDoc<S>, island: IslandId): boolean {
  return doc.levels[islandEndLevelId(island)] !== undefined;
}

/**
 * Cảnh kết đảo cần phát sau lượt vừa thắng màn `levelId` không (P2-Q20): đúng màn trùm của vùng cuối và gói **trước khi ghi**
 * kết quả chưa có màn này (lần thắng đầu). Trả đảo cần phát, không thì `null`. Thắng lại, hoặc gói gộp từ máy khác đã có
 * màn này, thì không phát nữa.
 */
export function islandEndDue<S extends object>(levelId: string, before: ProgressDoc<S> | null): IslandId | null {
  const island = islandEndSubject(levelId);
  if (!island || !before || islandEndSeen(before, island)) return null;
  return island;
}
