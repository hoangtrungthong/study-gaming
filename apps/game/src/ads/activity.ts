import { getCurrentInstance, onBeforeUnmount, reactive } from 'vue';
import type { AdScreen } from './types';

/**
 * Màn và hoạt động hiện tại cho bộ luật quảng cáo. `App.vue` đặt màn nền theo màn đang mở; bảng kết quả, lời mời thưởng,
 * cổng phụ huynh chồng một lớp lên trên khi hiện (`useAdScreen`) và gỡ khi đóng.
 */
export const adActivity = reactive({
  base: 'home' as AdScreen,
  layers: [] as { id: number; screen: AdScreen }[],
  /** Đang gõ từ (Mưa Chữ). */
  typing: false,
});

let nextId = 1;

export function currentAdScreen(): AdScreen {
  return adActivity.layers.at(-1)?.screen ?? adActivity.base;
}

/** Chồng một lớp màn; trả hàm gỡ đúng lớp đó (thứ tự gỡ không quan trọng). */
export function pushAdScreen(screen: AdScreen): () => void {
  const id = nextId++;
  adActivity.layers.push({ id, screen });
  return () => {
    const i = adActivity.layers.findIndex((l) => l.id === id);
    if (i >= 0) adActivity.layers.splice(i, 1);
  };
}

/**
 * Gọi trong `setup`: chồng lớp ngay (component con đọc được màn này lúc gắn), gỡ khi component bị gỡ. Ngoài component thì
 * chỉ chồng lớp (người gọi tự gỡ bằng hàm trả về).
 */
export function useAdScreen(screen: AdScreen): () => void {
  const pop = pushAdScreen(screen);
  if (getCurrentInstance()) onBeforeUnmount(pop);
  return pop;
}

/** Test: về trạng thái ban đầu. */
export function resetAdActivity(): void {
  adActivity.base = 'home';
  adActivity.layers.splice(0);
  adActivity.typing = false;
}
