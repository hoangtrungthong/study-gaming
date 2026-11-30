import { phrases, viSegment } from '@study/content';
import { speaker } from '../audio';
import { hintsLeft, spendHint } from '../progress/store';

/** Số Đèn Pin lúc bắt đầu (đã chốt 2026-11-18). */
export { START_HINTS } from '@study/content';

/**
 * Kho Đèn Pin (gợi ý) của hồ sơ đang chơi (Yêu cầu 12): `progress/store.ts` đọc từ gói tiến độ và lưu mỗi lần dùng.
 * Chưa có hồ sơ thì chỉ đếm trong bộ nhớ.
 */
export const hints = hintsLeft;

/** Dùng một Đèn Pin. Hết thì Tomo báo và trả `false`. */
export function useHint(): boolean {
  if (!spendHint()) {
    void speaker.say([viSegment(phrases.noHints)]);
    return false;
  }
  void speaker.say([viSegment(phrases.hint)]);
  return true;
}
