const systemNow = () => new Date();
let current: () => Date = systemNow;

/** Giờ hiện tại cho tiến độ (ngày học, chuỗi, nhiệm vụ). Màn và store lấy giờ ở đây để test thay được. */
export function now(): Date {
  return current();
}

/** Test thay đồng hồ; `null` để về giờ máy. */
export function setClock(clock: (() => Date) | null): void {
  current = clock ?? systemNow;
}
