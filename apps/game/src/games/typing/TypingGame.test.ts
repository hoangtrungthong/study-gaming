import { describe, expect, it } from 'vitest';
import { decks, keysUpTo, typingLesson, type LearnItem } from '@study/content';
import { seededRng } from '../random';
import { TypingGame, type TypingConfig } from './TypingGame';

const config: TypingConfig = { keyTurns: 20, wordTurns: 6 };
const little: TypingConfig = { keyTurns: 12, wordTurns: 4 };
const lesson = (n: number) => typingLesson(`typing-l${n}`)!;
const word = (id: string): LearnItem => decks.en.items.find((i) => i.id === id)!;
const homeWords = ['en-dad', 'en-sad', 'en-glass', 'en-flag', 'en-salad', 'en-half', 'en-hall'].map(word);

/** Gõ đúng hết bài. */
function typeAll(g: TypingGame) {
  while (!g.over) g.press(g.target()!);
}

describe('TypingGame: bài phím', () => {
  it('số lượt theo cấu hình tuổi; phím mới gặp lần đầu theo thứ tự rồi xen kẽ với phím đã học', () => {
    const g = new TypingGame(lesson(2), [], config, seededRng(1));
    expect(g.turns).toHaveLength(20);
    expect(g.turns.slice(0, 2)).toEqual([
      { text: 'd', firstMeet: true },
      { text: 'k', firstMeet: true },
    ]);
    expect(g.turns.slice(2).some((t) => t.firstMeet)).toBe(false);
    expect(g.turns.every((t) => keysUpTo('typing-l2').includes(t.text))).toBe(true);
    // Lượt chẵn sau phần giới thiệu luôn là phím mới
    expect(g.turns.filter((_, i) => i >= 2 && i % 2 === 0).every((t) => ['d', 'k'].includes(t.text))).toBe(true);
    expect(g.turns.some((t) => ['f', 'j'].includes(t.text))).toBe(true);
    expect(new TypingGame(lesson(2), [], little, seededRng(1)).turns).toHaveLength(12);
  });

  it('không có ba lượt liền cùng một phím', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const texts = new TypingGame(lesson(1), [], config, seededRng(seed)).turns.map((t) => t.text);
      for (let i = 2; i < texts.length; i++) expect(texts[i] === texts[i - 1] && texts[i] === texts[i - 2]).toBe(false);
      expect(new Set(texts)).toEqual(new Set(['f', 'j']));
    }
  });

  it('bài một phím mới (H, Z) cũng không có ba lượt liền cùng một phím', () => {
    for (const n of [5, 16]) {
      for (let seed = 1; seed <= 50; seed++) {
        const joined = new TypingGame(lesson(n), [], config, seededRng(seed)).turns.map((t) => t.text).join('');
        expect(joined, `bài ${n}, hạt ${seed}`).not.toMatch(/(.)\1\1/);
      }
    }
  });

  it('bài một phím mới (H) vẫn ôn cả hàng cơ sở', () => {
    const g = new TypingGame(lesson(5), [], config, seededRng(7));
    expect(g.turns[0]).toEqual({ text: 'h', firstMeet: true });
    expect(g.turns.filter((t) => t.text === 'h').length).toBeGreaterThanOrEqual(10);
    expect(new Set(g.turns.map((t) => t.text)).size).toBeGreaterThan(2);
  });

  it('gõ đúng sang lượt kế, hết lượt thì xong bài; phím chữ hoa cũng nhận', () => {
    const g = new TypingGame(lesson(1), [], little, seededRng(2));
    expect(g.progress).toBe(0);
    expect(g.target()).toBe('f');
    expect(g.finger()).toBe('L2');
    expect(g.press('F')).toBe('ok');
    expect(g.turnIndex).toBe(1);
    expect(g.target()).toBe('j');
    expect(g.finger()).toBe('R2');
    typeAll(g);
    expect(g.over).toBe(true);
    expect(g.progress).toBe(1);
    expect(g.turn).toBeNull();
    expect(g.target()).toBeNull();
    expect(g.finger()).toBeNull();
    expect(g.press('f')).toBeNull();
    expect(g.stars()).toBe(3);
  });

  it('gõ sai không trừ, không sang chữ khác; mỗi chữ chỉ tính một lỗi dù sai nhiều lần', () => {
    const g = new TypingGame(lesson(1), [], little, seededRng(3));
    expect(g.press('j')).toBe('wrong');
    expect(g.press('k')).toBe('wrong');
    expect(g.press('j')).toBe('wrong');
    expect(g.mistakes).toBe(1);
    expect(g.turnIndex).toBe(0);
    expect(g.target()).toBe('f');
    expect(g.press('f')).toBe('ok');
    expect(g.press('f')).toBe('wrong');
    expect(g.mistakes).toBe(2);
  });
});

describe('TypingGame: sao (starsByMistakes) và Đèn Pin', () => {
  it('không sai: 3 sao; sai 1–2 chữ: 2 sao; sai nhiều: 1 sao', () => {
    const play = (wrongChars: number) => {
      const g = new TypingGame(lesson(1), [], config, seededRng(4));
      let wrong = 0;
      while (!g.over) {
        if (wrong < wrongChars) {
          g.press(g.target() === 'f' ? 'j' : 'f');
          wrong++;
        }
        g.press(g.target()!);
      }
      return g;
    };
    expect(play(0).stars()).toBe(3);
    expect(play(1).stars()).toBe(2);
    expect(play(2).mistakes).toBe(2);
    expect(play(2).stars()).toBe(2);
    expect(play(4).stars()).toBe(2);
    expect(play(5).stars()).toBe(1);
  });

  it('Đèn Pin tô sáng phím và ngón của chữ đang chờ, hết sáng khi gõ đúng; dùng thì tối đa 2 sao', () => {
    const g = new TypingGame(lesson(1), [], little, seededRng(5));
    expect(g.showHint()).toEqual({ key: 'f', finger: 'L2' });
    expect(g.hinted).toBe('f');
    expect(g.usedHint).toBe(true);
    g.press('j');
    expect(g.hinted).toBe('f');
    g.press('f');
    expect(g.hinted).toBeNull();
    typeAll(g);
    expect(g.stars()).toBe(2);
    expect(g.showHint()).toBeNull();
  });
});

describe('TypingGame: bài từ', () => {
  it('lấy số từ theo cấu hình theo thứ tự đã xếp, gõ từng chữ của từ', () => {
    const g = new TypingGame(lesson(6), homeWords, little, seededRng(6));
    expect(g.turns.map((t) => t.text)).toEqual(['dad', 'sad', 'glass', 'flag']);
    expect(g.turns[0]!.item).toBe(homeWords[0]);
    expect(g.turns.some((t) => t.firstMeet)).toBe(false);
    expect(g.total).toBe(3 + 3 + 5 + 4);
    expect([g.press('d'), g.press('a')]).toEqual(['ok', 'ok']);
    expect(g.charIndex).toBe(2);
    expect(g.target()).toBe('d');
    expect(g.press('s')).toBe('wrong');
    expect(g.press('d')).toBe('ok');
    expect(g.turnIndex).toBe(1);
    expect(g.charIndex).toBe(0);
    expect(g.target()).toBe('s');
    expect(g.progress).toBe(0.25);
    expect(g.mistakes).toBe(1);
  });

  it('ít từ hơn số lượt thì lặp lại từ đầu danh sách', () => {
    const g = new TypingGame(lesson(6), homeWords.slice(0, 2), config, seededRng(7));
    expect(g.turns.map((t) => t.text)).toEqual(['dad', 'sad', 'dad', 'sad', 'dad', 'sad']);
  });

  it('chưa có từ nào: ôn phím đã học (không có phím mới) để bài vẫn chơi được', () => {
    const g = new TypingGame(lesson(6), [], little, seededRng(8));
    expect(g.turns).toHaveLength(12);
    expect(g.turns.some((t) => t.firstMeet)).toBe(false);
    expect(g.turns.every((t) => keysUpTo('typing-l6').includes(t.text))).toBe(true);
    typeAll(g);
    expect(g.stars()).toBe(3);
  });

  it('mặc định dùng Math.random', () => {
    expect(new TypingGame(lesson(3), [], little).turns).toHaveLength(12);
  });
});

describe('TypingGame: đồng hồ của bài (đồng hồ giả, design §2.5, A-3)', () => {
  it('đồng hồ chạy từ phím đầu (kể cả phím sai) tới chữ cuối; sao không đổi theo thời gian', () => {
    let t = 1000;
    const g = new TypingGame(lesson(1), [], little, seededRng(1), () => t);
    expect(g.elapsedMs()).toBe(0);
    t = 5000;
    // Lời hướng dẫn của Tomo chưa tính: chưa bấm phím nào
    expect(g.elapsedMs()).toBe(0);
    g.press(g.target() === 'f' ? 'j' : 'f');
    expect(g.startedAt).toBe(5000);
    t = 7500;
    expect(g.elapsedMs()).toBe(2500);
    while (!g.over) {
      t += 400;
      g.press(g.target()!);
    }
    expect(g.endedAt).toBe(t);
    const total = t - 5000;
    t += 60_000;
    // Xong bài thì đồng hồ dừng
    expect(g.elapsedMs()).toBe(total);
    expect(g.stars()).toBe(2);
    expect(g.press('f')).toBeNull();
    expect(g.elapsedMs()).toBe(total);
  });

  it('mặc định dùng giờ máy (Date.now)', () => {
    const g = new TypingGame(lesson(1), [], little, seededRng(1));
    g.press(g.target()!);
    expect(g.startedAt).toBeGreaterThan(0);
  });
});
