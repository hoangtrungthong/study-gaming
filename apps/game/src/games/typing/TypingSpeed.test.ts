import { describe, expect, it } from 'vitest';
import { TYPING_MAX_WPM } from '@study/content';
import { seededRng } from '../random';
import { SPEED_DURATION_MS, TypingSpeed, clockText, typingAccuracy, wordsPerMinute } from './TypingSpeed';

/** Đồng hồ giả: `clock.t` là ms hiện tại. */
function fakeClock(start = 10_000) {
  const clock = { t: start, now: () => clock.t };
  return clock;
}

describe('wordsPerMinute, typingAccuracy (design §2.5, P2-4)', () => {
  it('từ / phút = (chữ gõ đúng / 5) / phút, làm tròn; chưa có thời gian thì 0; tối đa 200', () => {
    expect(wordsPerMinute(150, 60_000)).toBe(30);
    expect(wordsPerMinute(150, 30_000)).toBe(60);
    expect(wordsPerMinute(152, 60_000)).toBe(30);
    expect(wordsPerMinute(153, 60_000)).toBe(31);
    expect(wordsPerMinute(10, 0)).toBe(0);
    expect(wordsPerMinute(5000, 60_000)).toBe(TYPING_MAX_WPM);
  });

  it('độ chính xác là phân số 0…1, làm tròn 2 chữ số; chưa bấm phím nào thì 0', () => {
    expect(typingAccuracy(9, 10)).toBe(0.9);
    expect(typingAccuracy(2, 3)).toBe(0.67);
    expect(typingAccuracy(5, 5)).toBe(1);
    expect(typingAccuracy(0, 0)).toBe(0);
  });
});

describe('TypingSpeed (đồng hồ giả)', () => {
  it('đồng hồ chạy từ phím đầu tiên, hết 60 giây thì dừng và không nhận phím nữa', () => {
    const clock = fakeClock();
    const g = new TypingSpeed(['dad', 'sad'], seededRng(1), clock.now);
    expect(g.durationMs).toBe(SPEED_DURATION_MS);
    clock.t += 5000;
    // Chưa bấm phím: đồng hồ chưa chạy
    expect([g.elapsedMs(), g.remainingMs(), g.over]).toEqual([0, 60_000, false]);
    expect(g.press(g.target()!)).toBe('ok');
    clock.t += 20_000;
    expect([g.elapsedMs(), g.remainingMs(), g.over]).toEqual([20_000, 40_000, false]);
    clock.t += 40_000;
    expect([g.elapsedMs(), g.remainingMs(), g.over]).toEqual([60_000, 0, true]);
    expect(g.target()).toBeNull();
    const typed = g.typed;
    expect(g.press('d')).toBeNull();
    expect(g.typed).toBe(typed);
    clock.t += 10_000;
    expect(g.elapsedMs()).toBe(60_000);
  });

  it('gõ đúng sang chữ kế, hết từ sang từ khác; sai không sang chữ khác nhưng tính vào độ chính xác', () => {
    const clock = fakeClock();
    const g = new TypingSpeed(['dad', 'sad'], seededRng(2), clock.now);
    const first = g.word;
    expect(g.press(first[0]!.toUpperCase())).toBe('ok');
    expect(g.press('z')).toBe('wrong');
    expect(g.charIndex).toBe(1);
    g.press(g.target()!);
    g.press(g.target()!);
    expect(g.words).toBe(1);
    expect(g.word).not.toBe(first);
    expect(g.charIndex).toBe(0);
    expect([g.correct, g.typed, g.accuracy()]).toEqual([3, 4, 0.75]);
  });

  it('hết lượt từ thì xáo lại, không lặp một từ hai lần liền; chỉ một từ thì gõ lại từ đó', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const g = new TypingSpeed(['dad', 'sad', 'lad'], seededRng(seed), fakeClock().now);
      const seen = [g.word];
      for (let i = 0; i < 12; i++) {
        for (const c of g.word) g.press(c);
        seen.push(g.word);
      }
      for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1]);
      expect(new Set(seen)).toEqual(new Set(['dad', 'sad', 'lad']));
    }
    const one = new TypingSpeed(['f'], seededRng(1), fakeClock().now);
    one.press('f');
    one.press('f');
    expect([one.word, one.words]).toEqual(['f', 2]);
  });

  it('kết quả cuối lượt: từ / phút theo cả 60 giây, độ chính xác, lúc lập', () => {
    const clock = fakeClock();
    const g = new TypingSpeed(['salad', 'glass'], seededRng(3), clock.now);
    // 100 chữ đúng, 25 phím sai trong 60 giây: 20 từ / phút, đúng 80%
    for (let i = 0; i < 100; i++) {
      if (i % 4 === 0) g.press('q');
      g.press(g.target()!);
      clock.t += 500;
    }
    expect(g.wpm()).toBe(24);
    clock.t += 60_000;
    expect(g.over).toBe(true);
    expect(g.result(new Date('2026-12-12T03:00:00.000Z'))).toEqual({
      wpm: 20,
      accuracy: 0.8,
      at: '2026-12-12T03:00:00.000Z',
    });
  });

  it('dừng (App giữ trò, lớp nghỉ): đồng hồ đứng, phím không tính; chạy tiếp thì đếm phần còn lại', () => {
    const clock = fakeClock();
    const g = new TypingSpeed(['dad'], seededRng(1), clock.now);
    g.resume();
    g.press('d');
    clock.t += 10_000;
    g.pause();
    g.pause();
    clock.t += 120_000;
    expect([g.elapsedMs(), g.over]).toEqual([10_000, false]);
    expect(g.press('a')).toBeNull();
    expect([g.correct, g.typed]).toEqual([1, 1]);
    g.resume();
    expect(g.pausedMs).toBe(120_000);
    clock.t += 5000;
    expect(g.elapsedMs()).toBe(15_000);
    expect(g.press('a')).toBe('ok');
    clock.t += 45_000;
    expect(g.over).toBe(true);
  });

  it('không có từ nào thì báo lỗi; mặc định dùng Math.random và giờ máy', () => {
    expect(() => new TypingSpeed([])).toThrow();
    const g = new TypingSpeed(['ab']);
    g.press('a');
    expect(g.startedAt).toBeGreaterThan(0);
    expect(g.over).toBe(false);
  });
});

describe('clockText', () => {
  it('m:ss, làm tròn giây', () => {
    expect(clockText(0)).toBe('0:00');
    expect(clockText(41_499)).toBe('0:41');
    expect(clockText(59_500)).toBe('1:00');
    expect(clockText(125_000)).toBe('2:05');
  });
});
