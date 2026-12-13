import { describe, expect, it } from 'vitest';
import { dialogueFiles, type Dialogue } from '@study/content';
import { seededRng } from '../random';
import { DialogGame } from './DialogGame';

const dlg = (id: string, choices = 3): Dialogue => ({
  id,
  regionId: 'en-r1',
  speaker: 'lily',
  line: `${id}?`,
  lineVi: id,
  choices: Array.from({ length: choices }, (_, i) => ({
    text: `${id}-${i}`,
    textVi: `${id}-${i}`,
    emoji: ['🍎', '🐱', '🐶', '🐟'][i]!,
    correct: i === 1,
  })),
});
const pool = ['a', 'b', 'c', 'd', 'e'].map((id) => dlg(id, 4));

describe('DialogGame', () => {
  it('lấy tối đa số lượt, không lặp lời thoại; câu đáp gồm câu đúng + câu sai, đủ số theo cấu hình', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const g = new DialogGame(pool, { rounds: 4, choices: 3 }, seededRng(seed));
      expect(g.rounds).toHaveLength(4);
      expect(new Set(g.rounds.map((r) => r.dialogue.id)).size).toBe(4);
      for (const r of g.rounds) {
        expect(r.choices).toHaveLength(3);
        expect(r.choices[r.answer]!.correct).toBe(true);
        expect(r.choices.filter((c) => c.correct)).toHaveLength(1);
        expect(new Set(r.choices).size).toBe(3);
      }
    }
  });

  it('màn ít lời thoại hơn số lượt thì chơi hết; lời thoại ít câu đáp thì hiện hết; luôn có ít nhất một câu sai', () => {
    const g = new DialogGame([dlg('x', 2), dlg('y', 2)], { rounds: 6, choices: 4 }, seededRng(3));
    expect(g.rounds).toHaveLength(2);
    expect(g.rounds.every((r) => r.choices.length === 2)).toBe(true);
    const one = new DialogGame([dlg('z', 4)], { rounds: 1, choices: 1 }, seededRng(3));
    expect(one.rounds[0]!.choices).toHaveLength(2);
  });

  it('dùng được với file lời thoại thật (mọi lời thoại có đúng một câu đúng)', () => {
    const all = dialogueFiles.en!.dialogues;
    const g = new DialogGame(all, { rounds: all.length, choices: 2 }, seededRng(7));
    expect(g.rounds).toHaveLength(all.length);
    for (const r of g.rounds) expect(r.choices[r.answer]!.correct).toBe(true);
  });

  it('chọn sai: loại câu đó, tính lỗi, ghi sai một lần; chọn đúng sau đó không tính "đúng ngay"', () => {
    const g = new DialogGame(pool, { rounds: 2, choices: 4 }, seededRng(1));
    const wrong = g.round.choices.findIndex((c) => !c.correct);
    const other = g.round.choices.findIndex((c, i) => !c.correct && i !== wrong);
    expect(g.choose(wrong)).toBe('wrong');
    expect(g.choose(wrong)).toBe('ignored');
    expect(g.choose(other)).toBe('wrong');
    expect(g.choose(-1)).toBe('ignored');
    expect(g.choose(9)).toBe('ignored');
    expect(g.mistakes).toBe(2);
    expect(g.wrong).toEqual([g.round.dialogue.id]);
    expect([...g.disabled].sort()).toEqual([wrong, other].sort());
    expect(g.next()).toBe(false);
    expect(g.choose(g.round.answer)).toBe('correct');
    expect(g.choose(g.round.answer)).toBe('ignored');
    expect(g.firstTry).toEqual([]);
    expect(g.done).toBe(false);

    expect(g.next()).toBe(true);
    expect(g.disabled.size).toBe(0);
    expect(g.solved).toBe(false);
    expect(g.choose(g.round.answer)).toBe('correct');
    expect(g.firstTry).toEqual([g.round.dialogue.id]);
    expect(g.done).toBe(true);
    expect(g.next()).toBe(false);
  });

  it('Đèn Pin loại một câu sai, không tính lỗi; hết câu sai hoặc đã giải thì không loại được', () => {
    const g = new DialogGame([dlg('a', 3)], { rounds: 1, choices: 3 }, seededRng(2));
    expect(g.canEliminate).toBe(true);
    const first = g.eliminateWrong()!;
    expect(g.round.choices[first]!.correct).toBe(false);
    const second = g.eliminateWrong()!;
    expect(second).not.toBe(first);
    expect(g.canEliminate).toBe(false);
    expect(g.eliminateWrong()).toBeNull();
    expect(g.mistakes).toBe(0);
    expect(g.choose(g.round.answer)).toBe('correct');
    expect(g.firstTry).toEqual(['a']);
    expect(g.canEliminate).toBe(false);
    expect(g.eliminateWrong()).toBeNull();
  });

  it('không có lời thoại thì không có lượt', () => {
    expect(new DialogGame([], { rounds: 4, choices: 2 }).rounds).toEqual([]);
  });
});
