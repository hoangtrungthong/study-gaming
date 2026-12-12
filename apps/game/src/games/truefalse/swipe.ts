import { ref } from 'vue';

/** Kéo ngang bao xa (px) mới tính là vuốt; ngắn hơn thì thẻ về chỗ cũ. */
export const SWIPE_MIN = 64;

/** Hướng vuốt theo quãng kéo ngang: `true` phải (Đúng), `false` trái (Sai), `null` chưa đủ xa. */
export function swipeSide(dx: number, min = SWIPE_MIN): boolean | null {
  if (Math.abs(dx) < min) return null;
  return dx > 0;
}

/**
 * Vuốt ngang bằng Pointer Events (chạy cả chuột lẫn ngón tay, như `drag.ts`, không thêm thư viện). Gắn `down`, `move`, `up`,
 * `cancel` lên thẻ; thẻ cần CSS `touch-action: pan-y` để vuốt dọc vẫn cuộn trang. `dx`: quãng đang kéo, để thẻ đi theo tay.
 */
export function useSwipe(onSwipe: (right: boolean) => void) {
  const dx = ref(0);
  let from: { id: number; x: number } | null = null;

  function down(e: PointerEvent): void {
    // Chỉ ngón / nút chính; ngón thứ hai chạm vào không làm hỏng lần vuốt đang dở
    if (!e.isPrimary || e.button > 0 || from) return;
    from = { id: e.pointerId, x: e.clientX };
    (e.currentTarget as HTMLElement | null)?.setPointerCapture?.(e.pointerId);
  }

  function move(e: PointerEvent): void {
    if (from?.id === e.pointerId) dx.value = e.clientX - from.x;
  }

  function up(e: PointerEvent): void {
    if (from?.id !== e.pointerId) return;
    const side = swipeSide(e.clientX - from.x);
    cancel();
    if (side !== null) onSwipe(side);
  }

  function cancel(): void {
    from = null;
    dx.value = 0;
  }

  return { dx, down, move, up, cancel };
}
