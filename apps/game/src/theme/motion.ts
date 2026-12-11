import { MOTION } from './tokens';

/** Máy đang bật "giảm chuyển động". Không có `matchMedia` (môi trường lạ) thì coi như bật cho an toàn. */
export function prefersReducedMotion(): boolean {
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true;
}

/** Cách cảnh Phaser cho một hình hiện ra và tan đi. */
export interface SceneMotion {
  /** Tỉ lệ lúc mới hiện; 1 là không phóng to dần. */
  appearFrom: number;
  /** Độ mờ lúc mới hiện (giảm chuyển động thì hiện dần thay cho phóng to). */
  appearAlpha: number;
  appearMs: number;
  appearEase: string;
  /** Hệ số quãng bay của mảnh vỡ khi hình tan; 0 là đứng yên, chỉ mờ đi. */
  burstSpread: number;
  /** Hệ số phần phóng to thêm của vệt / khói khi tan; 0 là giữ nguyên cỡ. */
  burstGrow: number;
  /** Thời lượng tan; `base` là thời lượng gốc của cảnh. */
  burstMs(base: number): number;
}

/**
 * Chuyển động của cảnh Phaser theo `prefers-reduced-motion` (CSS không chạm tới canvas). Khi giảm chuyển động: không nảy,
 * không bay, chỉ đổi độ mờ trong `MOTION.reduced` (audit §5 hướng A).
 */
export function sceneMotion(reduce: boolean): SceneMotion {
  if (reduce) {
    return {
      appearFrom: 1,
      appearAlpha: 0,
      appearMs: MOTION.reduced,
      appearEase: 'Linear',
      burstSpread: 0,
      burstGrow: 0,
      burstMs: () => MOTION.reduced,
    };
  }
  return {
    appearFrom: 0.4,
    appearAlpha: 1,
    appearMs: 220,
    appearEase: 'Back.Out',
    burstSpread: 1,
    burstGrow: 1,
    burstMs: (base) => base,
  };
}
