import { afterEach, describe, expect, it, vi } from 'vitest';
import { prefersReducedMotion, sceneMotion } from './motion';
import { MOTION } from './tokens';

afterEach(() => vi.unstubAllGlobals());

describe('prefersReducedMotion', () => {
  it('đọc lựa chọn "giảm chuyển động" của máy', () => {
    const query = vi.fn(() => ({ matches: true }));
    vi.stubGlobal('matchMedia', query);
    expect(prefersReducedMotion()).toBe(true);
    expect(query).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    expect(prefersReducedMotion()).toBe(false);
  });

  it('không có matchMedia thì coi như giảm chuyển động', () => {
    vi.stubGlobal('matchMedia', undefined);
    expect(prefersReducedMotion()).toBe(true);
  });
});

describe('sceneMotion (cảnh Phaser)', () => {
  it('bình thường: nảy từ 0,4, mảnh vỡ bay, giữ thời lượng gốc', () => {
    const m = sceneMotion(false);
    expect(m).toMatchObject({ appearFrom: 0.4, appearAlpha: 1, appearEase: 'Back.Out', burstSpread: 1, burstGrow: 1 });
    expect(m.burstMs(450)).toBe(450);
  });

  it('giảm chuyển động: không nảy, không bay, chỉ mờ dần trong 120 ms', () => {
    const m = sceneMotion(true);
    expect(m).toMatchObject({ appearFrom: 1, appearAlpha: 0, appearEase: 'Linear', burstSpread: 0, burstGrow: 0 });
    expect(m.appearMs).toBe(MOTION.reduced);
    expect(m.burstMs(450)).toBe(MOTION.reduced);
  });
});
