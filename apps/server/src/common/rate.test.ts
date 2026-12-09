import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { Clock } from './clock.js';
import { SlidingWindow } from './rate.js';

describe('SlidingWindow', () => {
  it('cho tới đúng giới hạn trong cửa sổ, lần sau báo số giây phải chờ', () => {
    const window = new SlidingWindow(2, 10_000);
    expect(window.take('a', 0)).toBe(0);
    expect(window.take('a', 1000)).toBe(0);
    expect(window.take('a', 2000)).toBe(8);
    expect(window.take('b', 2000)).toBe(0);
  });

  it('lần cũ ra khỏi cửa sổ thì cho tiếp', () => {
    const window = new SlidingWindow(1, 10_000);
    window.take('a', 0);
    expect(window.take('a', 9_999)).toBe(1);
    expect(window.take('a', 10_000)).toBe(0);
  });

  it('decorator của Nest có metadata kiểu tham số (bộ dịch của Vitest)', () => {
    expect(new Clock().now()).toBeInstanceOf(Date);
  });
});
