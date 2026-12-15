import type { InjectionKey, Ref } from 'vue';

/** Bước tiếp sau bảng kết quả, ví dụ "Tiếp: Viết Lại Từ" khi màn còn phần gõ lại từ mới (CC-5, CK-6). */
export interface NextStep {
  label: string;
  go: () => void;
  /**
   * Bước này sang màn mới ("Màn tiếp"): chỉ bước này được hiện quảng cáo toàn màn hình trước khi đi (ui-redesign UI-12,
   * UI-14). "Tiếp: Viết Lại Từ" (vẫn màn đó) và phần sau của lượt ôn thì không.
   */
  interstitial?: boolean;
}

export const nextStepKey: InjectionKey<Ref<NextStep | null>> = Symbol('nextStep');

/**
 * Bảng kết quả này có tính cho quảng cáo không (SR-Q10): bảng giữa hai phần của lượt ôn không gọi `onResultShown`, không
 * mời xem quảng cáo, không có quảng cáo khi rời bảng; chỉ bảng cuối lượt tính là một màn. Không cung cấp = có tính.
 */
export const resultCountsForAdsKey: InjectionKey<Readonly<Ref<boolean>>> = Symbol('resultCountsForAds');

/** Bảng kết quả này có hiện sao không: bảng các phần của bài Thử vượt thì không (engagement chốt 2026-12-15). Không cung cấp = có. */
export const resultShowStarsKey: InjectionKey<Readonly<Ref<boolean>>> = Symbol('resultShowStars');
