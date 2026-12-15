import { describe, expect, it } from 'vitest';
import { decks, type LearnItem, type Topic } from '@study/content';
import { LIBRARY_CONFIG } from '../ageConfig';
import { seededRng } from '../random';
import { LibraryGame, type LibraryConfig } from './LibraryGame';

const item = (id: string, topic?: Topic): LearnItem => ({ id, term: id, emoji: id, meaningVi: id, topic });
const animals = ['cat', 'dog', 'fish', 'bird', 'duck'].map((id) => item(id, 'animal'));
const colors = ['red', 'blue', 'green'].map((id) => item(id, 'color'));
const foods = ['apple', 'egg'].map((id) => item(id, 'food'));
const pool = [...animals, ...colors, ...foods];
const config = (over: Partial<LibraryConfig> = {}): LibraryConfig => ({ ...LIBRARY_CONFIG.choi, ...over });
const targetIds = (g: LibraryGame) => g.round.books.filter((b) => b.target).map((b) => b.item.id);
const otherIds = (g: LibraryGame) => g.round.books.filter((b) => !b.target).map((b) => b.item.id);

/** Chạm hết sách đúng của lượt hiện tại rồi sang lượt sau. */
function solveRound(g: LibraryGame) {
  for (const id of targetIds(g)) expect(g.tap(id)).toBe('correct');
}

describe('LibraryGame — sinh lượt', () => {
  it('mỗi lượt: đủ số sách, sách đúng cùng nhóm cần tìm, sách nhiễu khác nhóm, không trùng từ', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const g = new LibraryGame(pool, config(), seededRng(seed));
      expect(g.rounds).toHaveLength(LIBRARY_CONFIG.choi.rounds);
      for (const r of g.rounds) {
        expect(r.books).toHaveLength(LIBRARY_CONFIG.choi.books);
        const ids = r.books.map((b) => b.item.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(r.books.filter((b) => b.target)).toHaveLength(
          Math.min(2, pool.filter((i) => i.topic === r.topic).length),
        );
        for (const b of r.books) expect(b.item.topic === r.topic).toBe(b.target);
      }
    }
  });

  it('Chồi / Cây: mỗi lượt một nhóm, không lặp liền nhau, các nhóm được hỏi đều nhau', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const g = new LibraryGame(pool, config({ rounds: 6 }), seededRng(seed));
      const topics = g.rounds.map((r) => r.topic);
      for (let i = 1; i < topics.length; i++) expect(topics[i]).not.toBe(topics[i - 1]);
      for (const t of ['animal', 'color', 'food']) expect(topics.filter((x) => x === t)).toHaveLength(2);
    }
  });

  it('Mầm: cả màn một nhóm, là nhóm nhiều từ nhất; sách đúng lấy hết từ của nhóm rồi mới lặp', () => {
    const mam = LIBRARY_CONFIG.mam;
    expect(mam.oneTopic).toBe(true);
    for (let seed = 1; seed <= 20; seed++) {
      const g = new LibraryGame(pool, { ...mam, rounds: 3 }, seededRng(seed));
      expect(g.rounds.map((r) => r.topic)).toEqual(['animal', 'animal', 'animal']);
      const [r1, r2, r3] = g.rounds.map((r) => r.books.filter((b) => b.target).map((b) => b.item.id));
      // 5 con vật, mỗi lượt 2 sách đúng: lượt 1–2 là 4 từ khác nhau, lượt 3 có từ thứ năm (rồi mới lặp)
      expect(new Set([...r1!, ...r2!]).size).toBe(4);
      const fifth = animals.map((a) => a.id).find((id) => !r1!.includes(id) && !r2!.includes(id))!;
      expect(r3).toContain(fifth);
      expect(g.rounds.every((r) => r.books.length === mam.books)).toBe(true);
    }
  });

  it('nhóm ít từ: số sách đúng bằng số từ của nhóm, không lặp từ trong lượt', () => {
    const g = new LibraryGame(
      [...animals, item('sun', 'nature')],
      config({ targets: 3, oneTopic: true }),
      seededRng(3),
    );
    // Nhóm nhiều từ nhất là animal; nhóm kia chỉ có 1 từ làm sách nhiễu
    expect(g.rounds[0]!.books).toHaveLength(4);
    const lone = new LibraryGame([item('sun', 'nature'), ...colors], config({ rounds: 2 }), seededRng(5));
    const nature = lone.rounds.find((r) => r.topic === 'nature')!;
    expect(nature.books.filter((b) => b.target).map((b) => b.item.id)).toEqual(['sun']);
    // Lặp lại nhóm ít từ ở lượt sau: hàng chờ xáo lại, vẫn không trùng trong lượt
    const twice = new LibraryGame([...colors.slice(0, 2), ...foods], config({ rounds: 4, targets: 2 }), seededRng(9));
    for (const r of twice.rounds) expect(new Set(r.books.map((b) => b.item.id)).size).toBe(r.books.length);
  });

  it('bỏ từ không có nhóm, từ chức năng, từ trùng id; dưới 2 nhóm thì không có lượt nào', () => {
    const g = new LibraryGame(
      [...animals, animals[0]!, item('the', 'function'), item('book'), ...colors],
      config(),
      seededRng(1),
    );
    const all = g.rounds.flatMap((r) => r.books.map((b) => b.item.id));
    expect(all).not.toContain('the');
    expect(all).not.toContain('book');
    expect(new LibraryGame([...animals, item('the', 'function'), item('book')], config()).rounds).toEqual([]);
    expect(new LibraryGame([], config()).rounds).toEqual([]);
  });

  it('chạy được với từ thật của màn 1 tiếng Anh, mọi nhóm tuổi', () => {
    const items = decks.en.items.filter((i) => ['en-apple', 'en-cat', 'en-dog', 'en-sun', 'en-egg'].includes(i.id));
    for (const age of ['hat', 'mam', 'choi', 'cay'] as const) {
      const g = new LibraryGame(items, LIBRARY_CONFIG[age], seededRng(2));
      expect(g.rounds).toHaveLength(LIBRARY_CONFIG[age].rounds);
    }
  });
});

describe('LibraryGame — chơi', () => {
  it('chạm đúng thì sách vào kệ; chạm nhầm thì sách bị loại, đếm lỗi; chạm lại / chạm sách lạ thì bỏ qua', () => {
    const g = new LibraryGame(pool, config(), seededRng(4));
    const [t1, t2] = targetIds(g) as [string, string];
    const [o1] = otherIds(g) as [string];
    expect(g.left).toHaveLength(2);
    expect(g.tap(o1)).toBe('wrong');
    expect(g.out.has(o1)).toBe(true);
    expect(g.tap(o1)).toBe('ignored');
    expect(g.tap('khong-co')).toBe('ignored');
    expect(g.mistakes).toBe(1);
    expect(g.tap(t1)).toBe('correct');
    expect(g.tap(t1)).toBe('ignored');
    expect(g.solved).toBe(false);
    expect(g.next()).toBe(false);
    expect(g.tap(t2)).toBe('correct');
    expect(g.solved).toBe(true);
    // Lượt xong: chạm gì cũng bỏ qua
    expect(g.tap(otherIds(g)[1]!)).toBe('ignored');
    expect(g.next()).toBe(true);
    expect([g.index, g.found.size, g.out.size, g.lit]).toEqual([1, 0, 0, null]);
  });

  it('Đèn Pin tô một sách đúng còn lại; đang tô hoặc lượt xong thì không tô thêm; tìm sách được tô là "nhờ Đèn Pin"', () => {
    const g = new LibraryGame(pool, config({ rounds: 1 }), seededRng(6));
    const lit = g.hint()!;
    expect(targetIds(g)).toContain(lit);
    expect(g.hint()).toBeNull();
    const other = targetIds(g).find((id) => id !== lit)!;
    g.tap(other);
    expect(g.lit).toBe(lit);
    g.tap(lit);
    expect(g.lit).toBeNull();
    expect(g.hint()).toBeNull();
    expect(g.done).toBe(true);
    expect(g.next()).toBe(false);
    expect(g.firstTry).toEqual([other]);
    expect(g.hinted).toEqual([lit]);
  });

  it('kết quả từng từ: chạm nhầm thắng mọi thứ, tìm ngay thắng nhờ Đèn Pin; tổng sách đúng của cả màn', () => {
    const g = new LibraryGame(pool, { ...LIBRARY_CONFIG.mam, rounds: 3 }, seededRng(8));
    expect(g.totalTargets).toBe(6);
    const wrongId = otherIds(g)[0]!;
    g.tap(wrongId);
    solveRound(g);
    const first = targetIds(g);
    g.next();
    // Lượt 2: Đèn Pin cho một từ (từ đó lượt trước có thể đã tìm ngay, vẫn giữ "tìm ngay")
    const lit = g.hint()!;
    solveRound(g);
    g.next();
    solveRound(g);
    expect(g.done).toBe(true);
    expect(g.wrong).toEqual([wrongId]);
    expect(g.firstTry).toEqual(expect.arrayContaining(first));
    if (!first.includes(lit)) expect(g.hinted).toContain(lit);
    for (const id of g.hinted) expect(g.firstTry).not.toContain(id);
  });

  it('từ đã chạm nhầm ở lượt trước, lượt sau tìm đúng vẫn là "sai"', () => {
    const items = [item('cat', 'animal'), item('red', 'color')];
    const g = new LibraryGame(items, config({ rounds: 2, books: 2, targets: 1 }), seededRng(1));
    const [a, b] = g.rounds as [(typeof g.rounds)[0], (typeof g.rounds)[0]];
    expect(a.topic).not.toBe(b.topic);
    g.tap(otherIds(g)[0]!);
    solveRound(g);
    g.next();
    solveRound(g);
    expect(g.wrong).toEqual([b.books.find((x) => x.target)!.item.id]);
    expect(g.firstTry).toEqual([a.books.find((x) => x.target)!.item.id]);
  });
});
