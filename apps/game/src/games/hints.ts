import { computed, ref } from 'vue';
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

/**
 * Số Đèn Pin còn được dùng trong trận đang có giới hạn riêng (màn trùm: tối đa 3 lần, vẫn trừ kho chung, phase-2 design
 * §5.2); `null` = không giới hạn (mọi màn khác). `BossView` đặt khi bắt đầu trận và bỏ khi rời màn.
 */
export const hintLimit = ref<number | null>(null);

/** Bài Thử vượt (engagement EN-Q22 (a)): không dùng Đèn Pin. `App` bật khi vào bài, tắt khi rời. */
export const hintsOff = ref(false);

/** Số Đèn Pin nút hiện: kho chung, nhưng không quá số còn được dùng trong trận; bài không dùng Đèn Pin thì 0. */
export const hintsShown = computed(() => {
  if (hintsOff.value) return 0;
  return hintLimit.value === null ? hints.value : Math.min(hints.value, hintLimit.value);
});

/** Dùng một Đèn Pin. Hết (kho chung, hoặc hết lượt của trận) thì Tomo báo và trả `false`. */
export function useHint(): boolean {
  if (hintsOff.value) {
    void speaker.say([viSegment(phrases.skipNoHints)]);
    return false;
  }
  if (hintLimit.value !== null && hintLimit.value <= 0) {
    void speaker.say([viSegment(phrases.bossNoHints)]);
    return false;
  }
  if (!spendHint()) {
    void speaker.say([viSegment(phrases.noHints)]);
    return false;
  }
  if (hintLimit.value !== null) hintLimit.value--;
  void speaker.say([viSegment(phrases.hint)]);
  return true;
}
