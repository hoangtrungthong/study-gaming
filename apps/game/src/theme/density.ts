import { watch, type WatchStopHandle } from 'vue';
import type { AgeGroup } from '@study/content';

/**
 * Đặt nhóm tuổi lên `<html data-age="…">` để `tokens.css` chọn mật độ (vùng chạm, cỡ chữ, UI-7). Mọi màn dùng chung bộ
 * biến nên không màn nào phải tự rẽ nhánh theo tuổi cho cỡ nút / cỡ chữ cơ bản.
 */
export function applyAgeDensity(age: AgeGroup, root: HTMLElement = document.documentElement): void {
  root.dataset.age = age;
}

/** Theo dõi nhóm tuổi của hồ sơ đang chơi (đổi hồ sơ, đổi trong Cài đặt) và đặt lại mật độ ngay. */
export function syncAgeDensity(source: { ageGroup: AgeGroup }, root?: HTMLElement): WatchStopHandle {
  return watch(
    () => source.ageGroup,
    (age) => applyAgeDensity(age, root),
    { immediate: true },
  );
}
