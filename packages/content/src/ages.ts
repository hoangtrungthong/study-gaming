import type { AgeGroup } from './types.js';

/** Mọi nhóm tuổi, nhỏ tới lớn. Nơi duy nhất liệt kê nhóm (alphabet design §2.1). */
export const AGE_GROUPS: readonly AgeGroup[] = ['hat', 'mam', 'choi', 'cay'];

/** Trẻ nhỏ (Hạt, Mầm): đọc tên nút trước khi chuyển, không quảng cáo, cổng phụ huynh khi hết giờ (alphabet Yêu cầu 1.3). */
export function isLittle(age: AgeGroup | null | undefined): boolean {
  return age === 'hat' || age === 'mam';
}

/**
 * Đổi hồ sơ cần cổng phụ huynh (phase-2 P2-Q33 (a), design §8.4): rời hồ sơ trẻ nhỏ sang hồ sơ nhóm lớn (Chồi / Cây), để bé
 * hết giờ không chuyển sang hồ sơ khác chơi tiếp. Giữa các hồ sơ trẻ nhỏ, hoặc chưa có hồ sơ đang chơi, thì không.
 */
export function switchNeedsGate(from: AgeGroup | null | undefined, to: AgeGroup): boolean {
  return isLittle(from) && !isLittle(to);
}
