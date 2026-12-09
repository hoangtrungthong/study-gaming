import type { InjectionKey, Ref } from 'vue';

/** Bước tiếp sau bảng kết quả, ví dụ "Tiếp: Viết Lại Từ" khi màn còn phần gõ lại từ mới (CC-5, CK-6). */
export interface NextStep {
  label: string;
  go: () => void;
}

export const nextStepKey: InjectionKey<Ref<NextStep | null>> = Symbol('nextStep');

/**
 * Bảng kết quả này có tính cho quảng cáo không (SR-Q10): bảng giữa hai phần của lượt ôn không gọi `onResultShown`, không
 * mời xem quảng cáo, không có quảng cáo khi rời bảng; chỉ bảng cuối lượt tính là một màn. Không cung cấp = có tính.
 */
export const resultCountsForAdsKey: InjectionKey<Readonly<Ref<boolean>>> = Symbol('resultCountsForAds');
