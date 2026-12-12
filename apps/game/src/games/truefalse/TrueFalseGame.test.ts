import { describe, expect, it } from 'vitest';
import { decks, type LearnItem } from '@study/content';
import { seededRng } from '../random';
import { meaningParts, TrueFalseGame, type TrueFalseRound } from './TrueFalseGame';

const pool = decks.en.items.slice(0, 8);
const item = (id: string, emoji = id, meaningVi = id): LearnItem => ({ id, term: id, emoji, meaningVi });
const key = (r: TrueFalseRound) => `${r.item.id}=${r.claim.id}`;
const trues = (g: TrueFalseGame) => g.rounds.filter((r) => r.truth).length;

describe('TrueFalseGame — sinh câu', () => {
  it('đủ số câu; câu đúng ghép chính từ đó, câu sai ghép từ khác nghĩa, khác hình, khác chữ', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const g = new TrueFalseGame(pool, 6, seededRng(seed));
      expect(g.rounds).toHaveLength(6);
      for (const r of g.rounds) {
        if (r.truth) expect(r.claim).toBe(r.item);
        else {
          expect(r.claim.id).not.toBe(r.item.id);
          expect(r.claim.meaningVi).not.toBe(r.item.meaningVi);
          expect(r.claim.emoji).not.toBe(r.item.emoji);
          expect(r.claim.term).not.toBe(r.item.term);
          // Màn đủ từ thì nghĩa sai lấy trong màn
          expect(pool).toContain(r.claim);
        }
      }
    }
  });

  it('tỉ lệ: số câu đúng là nửa số câu (lẻ thì hơn / kém một), cả hai kiểu số lẻ đều có', () => {
    const odd = new Set<number>();
    for (let seed = 1; seed <= 40; seed++) {
      expect(trues(new TrueFalseGame(pool, 8, seededRng(seed)))).toBe(4);
      const g = new TrueFalseGame(pool, 5, seededRng(seed));
      expect([2, 3]).toContain(trues(g));
      odd.add(trues(g));
    }
    expect(odd).toEqual(new Set([2, 3]));
  });

  it('không lặp: đủ từ thì mỗi từ một câu', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const g = new TrueFalseGame(pool, 8, seededRng(seed));
      expect(new Set(g.rounds.map((r) => r.item.id)).size).toBe(8);
    }
  });

  it('màn ít từ: hỏi lại từ bằng câu ngược lại, không câu nào trùng, không hai câu liền nhau cùng từ, tỉ lệ vẫn một nửa', () => {
    const small = pool.slice(0, 3);
    for (let seed = 1; seed <= 40; seed++) {
      const g = new TrueFalseGame(small, 6, seededRng(seed));
      expect(g.rounds).toHaveLength(6);
      expect(new Set(g.rounds.map(key)).size).toBe(6);
      for (let i = 1; i < 6; i++) expect(g.rounds[i]!.item.id).not.toBe(g.rounds[i - 1]!.item.id);
      for (const it of small) {
        const asked = g.rounds.filter((r) => r.item.id === it.id);
        expect(asked.map((r) => r.truth).sort()).toEqual([false, true]);
      }
      expect(trues(g)).toBe(3);
    }
    // Số câu muốn nhiều hơn hai lần số từ: chỉ hỏi đủ hai lần mỗi từ
    expect(new TrueFalseGame(small, 10, seededRng(1)).rounds).toHaveLength(6);
  });

  it('một từ: chỉ một câu (không hỏi lại liền nhau); nghĩa sai lấy từ cả đảo khi màn không có', () => {
    const one = [pool[0]!];
    for (let seed = 1; seed <= 10; seed++) {
      const g = new TrueFalseGame(one, 6, seededRng(seed), pool);
      expect(g.rounds).toHaveLength(1);
      if (!g.rounds[0]!.truth) expect(pool).toContain(g.rounds[0]!.claim);
    }
  });

  it('từ cùng nghĩa / cùng hình không ghép sai với nhau; không ghép sai được thì luôn là câu đúng', () => {
    // Hai từ cùng nghĩa, hai từ cùng hình: không ghép sai được với nhau, không có nơi lấy thêm
    for (const same of [
      [item('a', '🍎', 'táo'), item('b', '🍏', 'táo')],
      [item('a', '🍎', 'táo'), item('b', '🍎', 'quả')],
    ]) {
      for (let seed = 1; seed <= 10; seed++) {
        const g = new TrueFalseGame(same, 6, seededRng(seed));
        expect(g.rounds).toHaveLength(2);
        expect(g.rounds.every((r) => r.truth)).toBe(true);
      }
    }
    // Có nơi lấy thêm: mỗi từ hỏi hai lần, câu sai lấy nghĩa từ cả đảo
    const same = [item('a', '🍎', 'táo'), item('b', '🍏', 'táo')];
    const withFallback = new TrueFalseGame(same, 6, seededRng(3), [...same, item('d', '🐶', 'chó')]);
    expect(withFallback.rounds).toHaveLength(4);
    expect(withFallback.rounds.filter((r) => !r.truth).every((r) => r.claim.id === 'd')).toBe(true);
    expect(trues(withFallback)).toBe(2);
  });

  it('nghĩa gần nhau (từ đồng nghĩa của bộ từ) không ghép làm câu sai', () => {
    expect(meaningParts('Mẹ, cách gọi của người Mỹ')).toEqual(['mẹ', 'cách gọi của người mỹ']);
    expect(meaningParts('máy tính (laptop) hoặc  máy  tính bảng / PC;')).toEqual(['máy tính', 'máy tính bảng', 'pc']);
    const find = (id: string) => decks.en.items.find((i) => i.id === id)!;
    // mother "mẹ" / mom "mẹ, …": trùng ý; "mẹ" / "mẹ ruột": ý này là đầu ý kia; con mèo / con chó: không gần
    const pairs: [LearnItem, LearnItem][] = [
      [find('en-mother'), find('en-mom')],
      [find('en-father'), find('en-dad')],
      [item('a', '🅰️', 'mẹ'), item('b', '🅱️', 'mẹ ruột')],
    ];
    for (const pair of pairs) {
      for (let seed = 1; seed <= 10; seed++) {
        expect(new TrueFalseGame(pair, 4, seededRng(seed)).rounds.every((r) => r.truth)).toBe(true);
      }
    }
    const far = [item('a', '🐱', 'con mèo'), item('b', '🐶', 'con chó')];
    expect(new TrueFalseGame(far, 4, seededRng(1)).rounds.some((r) => !r.truth)).toBe(true);
  });

  it('lượt hai chỉ còn đúng từ vừa hỏi cuối lượt một: bỏ, không hỏi liền nhau', () => {
    // a ghép sai được (nghĩa sai lấy từ cả đảo), b thì không: lượt hai chỉ có a
    const p = [item('a', '🐱', 'mèo'), item('b', '🐶', 'mèo con')];
    const extra = [...p, item('d', '🐶', 'chó')];
    const counts = new Set<number>();
    for (let seed = 1; seed <= 30; seed++) {
      const g = new TrueFalseGame(p, 6, seededRng(seed), extra);
      counts.add(g.rounds.length);
      for (let i = 1; i < g.rounds.length; i++) expect(g.rounds[i]!.item.id).not.toBe(g.rounds[i - 1]!.item.id);
    }
    expect(counts).toEqual(new Set([2, 3]));
  });

  it('từ trùng id trong màn chỉ tính một lần; màn rỗng không có câu nào', () => {
    expect(new TrueFalseGame([pool[0]!, pool[0]!, pool[1]!], 2, seededRng(1)).rounds).toHaveLength(2);
    const empty = new TrueFalseGame([], 6, seededRng(1));
    expect(empty.rounds).toEqual([]);
  });
});

/** Ván hai câu cố định: câu 1 đúng, câu 2 sai. */
function fixed(): TrueFalseGame {
  const g = new TrueFalseGame(pool.slice(0, 2), 2, seededRng(1));
  const [a, b] = pool;
  (g.rounds as TrueFalseRound[]).splice(
    0,
    2,
    { item: a!, claim: a!, truth: true },
    { item: b!, claim: a!, truth: false },
  );
  return g;
}

describe('TrueFalseGame — chơi', () => {
  it('trả lời đúng thì xong câu; trả lời nữa bị bỏ qua; sang câu sau rồi hết', () => {
    const g = fixed();
    expect(g.next()).toBe(false);
    expect(g.answer(true)).toBe('correct');
    expect(g.solved).toBe(true);
    expect(g.answer(false)).toBe('ignored');
    expect(g.done).toBe(false);
    expect(g.next()).toBe(true);
    expect(g.round.truth).toBe(false);
    expect(g.answer(false)).toBe('correct');
    expect(g.done).toBe(true);
    expect(g.next()).toBe(false);
    expect(g.mistakes).toBe(0);
    expect(g.firstTry).toEqual([pool[0]!.id, pool[1]!.id]);
    expect(g.wrong).toEqual([]);
  });

  it('chọn sai thì nút đó bị loại (chọn lại bị bỏ qua), đếm lỗi, từ vào danh sách sai; chọn nút kia thì xong', () => {
    const g = fixed();
    expect(g.answer(false)).toBe('wrong');
    expect(g.ruledOut).toBe(false);
    expect(g.answer(false)).toBe('ignored');
    expect(g.mistakes).toBe(1);
    expect(g.answer(true)).toBe('correct');
    expect(g.wrong).toEqual([pool[0]!.id]);
    expect(g.firstTry).toEqual([]);
    g.next();
    expect(g.ruledOut).toBeNull();
  });

  it('Đèn Pin hiện nghĩa thật một lần mỗi câu; đúng nhờ Đèn Pin vào danh sách riêng', () => {
    const g = fixed();
    expect(g.reveal()).toBe(true);
    expect(g.revealed).toBe(true);
    expect(g.reveal()).toBe(false);
    g.answer(true);
    expect(g.reveal()).toBe(false);
    expect(g.hinted).toEqual([pool[0]!.id]);
    expect(g.firstTry).toEqual([]);
    g.next();
    expect(g.revealed).toBe(false);
  });

  it('từ hỏi hai lần: sai một lần là sai; đúng ngay thắng "nhờ Đèn Pin"', () => {
    const [a, b] = pool;
    const make = (truths: boolean[]) => {
      const g = new TrueFalseGame(pool.slice(0, 2), 2, seededRng(1));
      (g.rounds as TrueFalseRound[]).splice(
        0,
        2,
        ...truths.map((truth) => ({ item: a!, claim: truth ? a! : b!, truth })),
      );
      return g;
    };
    // Đúng ngay rồi lần sau sai: sai
    const g1 = make([true, false]);
    g1.answer(true);
    g1.next();
    g1.answer(true);
    g1.answer(false);
    expect(g1.wrong).toEqual([a!.id]);
    expect(g1.firstTry).toEqual([]);
    // Nhờ Đèn Pin rồi lần sau đúng ngay: đúng ngay
    const g2 = make([true, false]);
    g2.reveal();
    g2.answer(true);
    g2.next();
    g2.answer(false);
    expect(g2.firstTry).toEqual([a!.id]);
    expect(g2.hinted).toEqual([]);
    // Đúng ngay rồi lần sau nhờ Đèn Pin: vẫn đúng ngay
    const g3 = make([true, false]);
    g3.answer(true);
    g3.next();
    g3.reveal();
    g3.answer(false);
    expect(g3.firstTry).toEqual([a!.id]);
    expect(g3.hinted).toEqual([]);
    // Sai rồi lần sau đúng ngay: vẫn sai
    const g4 = make([true, false]);
    g4.answer(false);
    g4.answer(true);
    g4.next();
    g4.answer(false);
    expect(g4.wrong).toEqual([a!.id]);
    expect(g4.firstTry).toEqual([]);
  });
});
