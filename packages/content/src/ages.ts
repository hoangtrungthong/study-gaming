import type { AgeGroup } from './types.js';

/** Mọi nhóm tuổi, nhỏ tới lớn. Nơi duy nhất liệt kê nhóm (alphabet design §2.1). */
export const AGE_GROUPS: readonly AgeGroup[] = ['hat', 'mam', 'choi', 'cay'];

/** Trẻ nhỏ (Hạt, Mầm): đọc tên nút trước khi chuyển, không quảng cáo, cổng phụ huynh khi hết giờ (alphabet Yêu cầu 1.3). */
export function isLittle(age: AgeGroup | null | undefined): boolean {
  return age === 'hat' || age === 'mam';
}
