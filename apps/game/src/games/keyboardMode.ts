import { isLittle, qwertyDone, type ProgressDoc } from '@study/content';
import type { Settings } from '../settings';

/** Bàn phím trên màn của trẻ nhỏ: `letters` chỉ có các chữ của từ (`VirtualKeyboard`), `qwerty` đủ ba hàng phím. */
export type LittleKeyboard = 'letters' | 'qwerty';

/**
 * Bàn phím trên màn của Mưa Chữ và Viết Lại Từ (phase-2 P2-Q9 (b), P2-Q10 (a), design §2.6): trẻ nhỏ đã xong chặng QWERTY
 * của Luyện gõ dùng QWERTY đầy đủ, trừ khi phụ huynh tắt (`littleQwerty === false`); còn lại bàn phím chữ của từ. Chưa có
 * hồ sơ (`doc` rỗng) thì coi như chưa xong chặng. Chồi / Cây gõ bằng bàn phím máy, màn không hỏi hàm này.
 */
export function littleKeyboard(
  doc: Pick<ProgressDoc, 'levels'> | null,
  settings: Pick<Settings, 'ageGroup' | 'littleQwerty'>,
): LittleKeyboard {
  return isLittle(settings.ageGroup) && doc !== null && qwertyDone(doc) && settings.littleQwerty !== false
    ? 'qwerty'
    : 'letters';
}
