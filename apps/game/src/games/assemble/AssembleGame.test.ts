import { describe, expect, it } from 'vitest';
import { assemblies, decks, type AssemblyBoard, type LearnItem } from '@study/content';
import { ASSEMBLE_CONFIG } from '../ageConfig';
import { seededRng } from '../random';
import { AssembleGame, type AssembleConfig } from './AssembleGame';

const item = (id: string, emoji = id, term = id): LearnItem => ({ id, term, emoji, meaningVi: `nghĩa ${id}` });
const items = ['a', 'b', 'c', 'd', 'e'].map((x) => item(x));
const pool = [...items, item('x'), item('y'), item('dup-emoji', 'a'), item('dup-term', 'z', 'B'), item('x')];

const board: AssemblyBoard = {
  id: 'it-asm-t',
  titleVi: 'Máy thử',
  emoji: '🖥️',
  slots: ['a', 'b', 'c', 'd', 'e'].map((id, i) => ({ itemId: id, x: 10 + i * 20, y: 50 })),
};

const config = (over: Partial<AssembleConfig> = {}): AssembleConfig => ({
  parts: 3,
  clue: 'emoji',
  partEmoji: true,
  distractors: 0,
  ...over,
});

const open = (g: AssembleGame) => g.slots.flatMap((s, i) => (s.preset ? [] : [i]));

/** Lắp đúng hết các ô trống. */
function solveAll(g: AssembleGame) {
  for (const i of open(g)) expect(g.place(g.slots[i]!.item.id, i)).toBe('correct');
}

describe('AssembleGame — đề', () => {
  it('trống đúng `parts` ô ngẫu nhiên, còn lại lắp sẵn; khay có đúng linh kiện của ô trống', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const g = new AssembleGame(board, items, pool, config(), seededRng(seed));
      expect(g.slots.map((s) => s.item.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
      expect(g.total).toBe(3);
      const targets = open(g).map((i) => g.slots[i]!.item.id);
      expect(g.tray.map((i) => i.id).sort()).toEqual([...targets].sort());
      seen.add(targets.sort().join());
      for (const [i, s] of g.slots.entries()) expect(g.filled(i)).toBe(s.preset);
    }
    // Ô trống đổi theo lượt chơi
    expect(seen.size).toBeGreaterThan(3);
  });

  it('hình ít ô hơn `parts` thì lắp hết; ô trỏ tới thẻ không có thì bỏ', () => {
    const g = new AssembleGame(board, items.slice(0, 2), [], config({ parts: 6 }), seededRng(1));
    expect(g.slots.map((s) => s.item.id)).toEqual(['a', 'b']);
    expect(g.total).toBe(2);
    expect(g.slots.every((s) => !s.preset)).toBe(true);
  });

  it('nhiễu: không trùng thẻ, emoji hay chữ (hoa thường) với linh kiện của máy, không lặp', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const g = new AssembleGame(board, items, pool, config({ distractors: 5 }), seededRng(seed));
      const extra = g.tray.map((i) => i.id).filter((id) => !board.slots.some((s) => s.itemId === id));
      expect(extra.sort()).toEqual(['x', 'y']);
      expect(g.tray).toHaveLength(5);
    }
  });

  it('máy không có ô nào: xong luôn, khay rỗng, Đèn Pin không làm gì', () => {
    const g = new AssembleGame({ ...board, slots: [] }, items, pool, config(), seededRng(1));
    expect(g.total).toBe(0);
    expect(g.done).toBe(true);
    expect(g.tray).toEqual([]);
    expect(g.hint()).toBe(-1);
    expect(g.filled(9)).toBe(false);
  });
});

describe('AssembleGame — lắp', () => {
  it('lắp đúng hết: xong, mỗi linh kiện vào firstTry, không lỗi', () => {
    const g = new AssembleGame(board, items, pool, config(), seededRng(3));
    expect(g.done).toBe(false);
    solveAll(g);
    expect(g.done).toBe(true);
    expect(g.mistakes).toBe(0);
    expect(g.firstTry.sort()).toEqual(
      open(g)
        .map((i) => g.slots[i]!.item.id)
        .sort(),
    );
    expect(g.wrong).toEqual([]);
  });

  it('lắp sai: tính lỗi, linh kiện vẫn ở khay, vào wrong một lần và không vào firstTry khi lắp đúng sau đó', () => {
    const g = new AssembleGame(board, items, pool, config({ distractors: 1 }), seededRng(5));
    const [first, second] = open(g) as [number, number];
    const part = g.slots[first]!.item.id;
    expect(g.place(part, second)).toBe('wrong');
    expect(g.place(part, second)).toBe('wrong');
    expect(g.mistakes).toBe(2);
    expect(g.wrong).toEqual([part]);
    expect(g.inTray(part)).toBe(true);
    expect(g.place(part, first)).toBe('correct');
    expect(g.inTray(part)).toBe(false);
    expect(g.firstTry).not.toContain(part);
    // Linh kiện nhiễu không lắp được vào đâu
    const noise = g.tray.find((i) => !board.slots.some((s) => s.itemId === i.id))!;
    expect(g.place(noise.id, second)).toBe('wrong');
    expect(g.wrong).toEqual([part, noise.id]);
  });

  it('bỏ qua: ô lắp sẵn / đã lắp, ô không có, linh kiện không ở khay hoặc đã lắp', () => {
    const g = new AssembleGame(board, items, pool, config(), seededRng(7));
    const preset = g.slots.findIndex((s) => s.preset);
    const [slot] = open(g) as [number];
    const part = g.slots[slot]!.item.id;
    expect(g.place(part, preset)).toBe('ignored');
    expect(g.place(part, 99)).toBe('ignored');
    expect(g.place(g.slots[preset]!.item.id, slot)).toBe('ignored');
    expect(g.place('khong-co', slot)).toBe('ignored');
    expect(g.place(part, slot)).toBe('correct');
    expect(g.place(part, slot)).toBe('ignored');
    expect(g.mistakes).toBe(0);
  });

  it('Đèn Pin lắp hộ một ô trống: không tính lỗi, vào hinted, không vào firstTry; lắp hết thì -1', () => {
    const g = new AssembleGame(board, items, pool, config(), seededRng(9));
    const slots = [g.hint(), g.hint(), g.hint()];
    expect(slots.sort()).toEqual(open(g).sort());
    expect(g.hinted).toHaveLength(3);
    expect(g.firstTry).toEqual([]);
    expect(g.mistakes).toBe(0);
    expect(g.done).toBe(true);
    expect(g.hint()).toBe(-1);
  });
});

describe('ASSEMBLE_CONFIG và hình máy thật', () => {
  it('Mầm lắp 3 có hình mờ, Chồi 5 có nghĩa + 1 nhiễu, Cây tối đa 6 chỉ chữ + 2 nhiễu', () => {
    expect(ASSEMBLE_CONFIG.mam).toEqual({ parts: 3, clue: 'emoji', partEmoji: true, distractors: 0 });
    expect(ASSEMBLE_CONFIG.choi).toEqual({ parts: 5, clue: 'meaning', partEmoji: true, distractors: 1 });
    expect(ASSEMBLE_CONFIG.cay).toEqual({ parts: 6, clue: 'meaning', partEmoji: false, distractors: 2 });
    expect(ASSEMBLE_CONFIG.hat).toEqual(ASSEMBLE_CONFIG.mam);
  });

  it.each(['mam', 'choi', 'cay'] as const)('nhóm %s chơi được mọi hình máy của file thật', (age) => {
    const all = decks.it.items;
    for (const b of assemblies.it!.boards) {
      const g = new AssembleGame(b, all, all, ASSEMBLE_CONFIG[age], seededRng(1));
      expect(g.total).toBe(Math.min(ASSEMBLE_CONFIG[age].parts, b.slots.length));
      solveAll(g);
      expect(g.done).toBe(true);
    }
  });
});
