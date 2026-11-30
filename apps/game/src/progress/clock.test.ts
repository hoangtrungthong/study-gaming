import { afterEach, describe, expect, it } from 'vitest';
import { now, setClock } from './clock';

afterEach(() => setClock(null));

describe('clock', () => {
  it('mặc định là giờ máy, test thay được rồi trả lại', () => {
    const before = Date.now();
    expect(now().getTime()).toBeGreaterThanOrEqual(before);
    setClock(() => new Date('2026-11-19T08:00:00'));
    expect(now()).toEqual(new Date('2026-11-19T08:00:00'));
    setClock(null);
    expect(now().getFullYear()).toBeGreaterThan(2000);
  });
});
