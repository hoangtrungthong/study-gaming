import { describe, expect, it } from 'vitest';
import type { BugSnippet } from '@study/content';
import { seededRng } from '../random';
import { BugGame } from './BugGame';

const snip = (id: string, bugLine = 2): BugSnippet => ({
  id,
  lang: 'python',
  lines: ['def f(x):', '    y = x', '', '    return x', 'print(f(1))'],
  bugLine,
  explainVi: `Giải thích ${id}`,
});
const pool = [snip('it-bug-a'), snip('it-bug-b', 4), snip('it-bug-c', 1), snip('it-bug-d', 5)];

describe('BugGame', () => {
  it('lấy số đoạn theo cấu hình, không lặp; màn ít đoạn hơn thì chơi hết', () => {
    const g = new BugGame(pool, { rounds: 3 }, seededRng(1));
    expect(g.rounds).toHaveLength(3);
    expect(new Set(g.rounds.map((s) => s.id)).size).toBe(3);
    expect(new BugGame(pool, { rounds: 9 }, seededRng(2)).rounds).toHaveLength(4);
    expect(new BugGame([], { rounds: 3 }).rounds).toEqual([]);
  });

  it('chạm dòng lỗi là đúng; chạm sai thì loại dòng đó, tính lỗi, đoạn vào danh sách sai', () => {
    const g = new BugGame([snip('it-bug-a')], { rounds: 1 }, seededRng(1));
    expect(g.choose(1)).toBe('wrong');
    expect(g.disabled.has(1)).toBe(true);
    expect(g.choose(1)).toBe('ignored');
    expect(g.mistakes).toBe(1);
    expect(g.choose(2)).toBe('correct');
    expect(g.solved).toBe(true);
    expect(g.done).toBe(true);
    expect(g.firstTry).toEqual([]);
    expect(g.wrong).toEqual(['it-bug-a']);
    // Đã giải thì không chạm nữa
    expect(g.choose(4)).toBe('ignored');
    expect(g.mistakes).toBe(1);
  });

  it('dòng trống và dòng ngoài đoạn không chạm được, không tính lỗi', () => {
    const g = new BugGame([snip('it-bug-a')], { rounds: 1 });
    expect(g.isLine(3)).toBe(false);
    expect(g.isLine(0)).toBe(false);
    expect(g.isLine(6)).toBe(false);
    expect(g.isLine(1)).toBe(true);
    for (const n of [3, 0, 6]) expect(g.choose(n)).toBe('ignored');
    expect(g.mistakes).toBe(0);
  });

  it('đúng ngay thì vào firstTry; sang đề sau xoá dòng đã loại; đề cuối thì không sang nữa', () => {
    const g = new BugGame(pool.slice(0, 2), { rounds: 2 }, seededRng(3));
    expect(g.next()).toBe(false);
    const first = g.snippet;
    g.choose(first.bugLine === 1 ? 2 : 1);
    g.choose(first.bugLine);
    expect(g.next()).toBe(true);
    expect(g.index).toBe(1);
    expect(g.solved).toBe(false);
    expect(g.disabled.size).toBe(0);
    g.choose(g.snippet.bugLine);
    expect(g.done).toBe(true);
    expect(g.next()).toBe(false);
    expect(g.firstTry).toEqual([g.rounds[1]!.id]);
    expect(g.wrong).toEqual([first.id]);
    expect(g.mistakes).toBe(1);
  });

  it('Đèn Pin loại một nửa (làm tròn xuống) số dòng không lỗi, chừa ít nhất một dòng sai, không tính lỗi', () => {
    const g = new BugGame([snip('it-bug-a')], { rounds: 1 }, seededRng(4));
    // Dòng có code không lỗi: 1, 4, 5 → loại 1, rồi 1 nữa; còn 1 dòng sai thì thôi (không lộ đáp án)
    expect(g.canEliminate).toBe(true);
    const out = g.eliminateWrong();
    expect(out).toHaveLength(1);
    expect(out).not.toContain(2);
    expect(out).not.toContain(3);
    const second = g.eliminateWrong();
    expect(second).toHaveLength(1);
    expect(out).not.toContain(second[0]);
    expect(g.canEliminate).toBe(false);
    expect(g.eliminateWrong()).toEqual([]);
    expect(g.mistakes).toBe(0);
    g.choose(2);
    expect(g.canEliminate).toBe(false);
    expect(g.eliminateWrong()).toEqual([]);
  });
});
