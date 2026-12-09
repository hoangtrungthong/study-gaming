import { ref } from 'vue';

/**
 * Phụ huynh đã qua cổng của màn mua trong lượt này: đi đăng nhập rồi quay lại màn mua không phải trả lời lần nữa. `App.vue`
 * xoá khi rời màn mua.
 */
export const buyGatePassed = ref(false);

/** Yêu cầu mở màn mua; `App.vue` mở màn `buy` rồi quay lại màn đã gọi. */
export const buyRequest = ref(false);

/**
 * Mở màn "Bỏ quảng cáo" từ bất kỳ đâu (CC-16): `mvp-ads` gắn vào liên kết cạnh quảng cáo. Cổng phụ huynh (Mầm, Chồi) nằm
 * trong chính màn mua.
 */
export function openAdFreeOffer(): void {
  buyRequest.value = true;
}
