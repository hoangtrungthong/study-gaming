import { describe, expect, it } from 'vitest';
import { seededRng } from '../random';
import { LetterChoiceGame } from './LetterChoiceGame';

const config = { maxOptions: 3, timesEach: 2 };

describe('LetterChoiceGame (Tìm Chữ, Chữ và Hình)', () => {
  it('mỗi chữ hỏi 2 lượt, hai lượt liền nhau khác chữ; lựa chọn có chữ đúng, không trùng, chữ nhiễu đã học', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const g = new LetterChoiceGame(['C', 'D'], ['A', 'B', 'C', 'D'], config, seededRng(seed));
      const answers = g.rounds.map((r) => r.answer);
      expect(answers.slice().sort()).toEqual(['C', 'C', 'D', 'D']);
      for (let k = 1; k < answers.length; k++) expect(answers[k]).not.toBe(answers[k - 1]);
      for (const r of g.rounds) {
        expect(r.options).toHaveLength(3);
        expect(r.options).toContain(r.answer);
        expect(new Set(r.options).size).toBe(3);
        for (const o of r.options) expect(['A', 'B', 'C', 'D']).toContain(o);
      }
    }
  });

  it('nhóm đầu chỉ 2 chữ đã học: 2 lựa chọn (AB-Q2); màn một chữ vẫn có lượt', () => {
    const g = new LetterChoiceGame(['A', 'B'], ['A', 'B'], config, seededRng(3));
    expect(g.rounds.every((r) => r.options.length === 2)).toBe(true);
    const one = new LetterChoiceGame(['A'], [], config, seededRng(3));
    expect(one.rounds).toEqual([
      { answer: 'A', options: ['A'] },
      { answer: 'A', options: ['A'] },
    ]);
  });

  it('đúng ngay: firstTry, 3 sao; sai lần 2 thì reveal; sang lượt sau xoá reveal', () => {
    const g = new LetterChoiceGame(['A', 'B'], ['A', 'B', 'C'], config, seededRng(7));
    const first = g.round;
    const wrongs = first.options.filter((o) => o !== first.answer);
    expect(g.next()).toBe(false);
    expect(g.choose('Z')).toBe('ignored');
    expect(g.choose(wrongs[0]!)).toBe('wrong');
    expect(g.choose(wrongs[0]!)).toBe('ignored');
    expect(g.revealed).toBe(false);
    expect(g.choose(wrongs[1]!)).toBe('wrong');
    expect(g.revealed).toBe(true);
    expect(g.choose(first.answer)).toBe('correct');
    expect(g.choose(first.answer)).toBe('ignored');
    expect(g.wrong).toEqual([first.answer]);
    expect(g.next()).toBe(true);
    expect(g.revealed).toBe(false);
    expect(g.disabled.size).toBe(0);
    while (!g.done) {
      expect(g.choose(g.round.answer)).toBe('correct');
      if (!g.done) g.next();
    }
    expect(g.next()).toBe(false);
    const other = first.answer === 'A' ? 'B' : 'A';
    expect(g.firstTry).toEqual([other]);
    expect(g.mistakes).toBe(2);
    expect(g.stars()).toBe(2);
  });

  it('chữ đúng ngay lần đầu mà lượt sau sai thì bỏ khỏi firstTry', () => {
    const g = new LetterChoiceGame(['A', 'B'], ['A', 'B', 'C'], config, seededRng(11));
    const seen = new Map<string, number>();
    while (true) {
      const r = g.round;
      const n = seen.get(r.answer) ?? 0;
      seen.set(r.answer, n + 1);
      // Lượt thứ hai của chữ A: sai một lần
      if (r.answer === 'A' && n === 1) g.choose(r.options.find((o) => o !== 'A')!);
      g.choose(r.answer);
      if (g.done) break;
      g.next();
    }
    expect(g.firstTry).toEqual(['B']);
    expect(g.wrong).toEqual(['A']);
  });
});
