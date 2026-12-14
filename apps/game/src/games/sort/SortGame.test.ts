import { describe, expect, it } from 'vitest';
import { decks, SORT_MIN_TOPICS, type LearnItem, type Topic } from '@study/content';
import { SORT_CONFIG } from '../ageConfig';
import { seededRng } from '../random';
import { SortGame, type SortConfig } from './SortGame';

const item = (id: string, topic?: Topic): LearnItem => ({ id, term: id, emoji: '⭐', meaningVi: id, topic });

const pool: LearnItem[] = [
  item('cpu', 'hardware'),
  item('ram', 'hardware'),
  item('mouse', 'hardware'),
  item('screen', 'hardware'),
  item('printer', 'hardware'),
  item('file', 'data'),
  item('folder', 'data'),
  item('loop', 'coding'),
  item('bug', 'coding'),
  item('wifi', 'network'),
  item('plain'),
];

const config: SortConfig = { bins: 3, cards: 8, picture: true };

const wrongBin = (g: SortGame, card: LearnItem) => g.bins.find((b) => b !== card.topic)!;

describe('SortGame — đề', () => {
  it('giỏ là các nhóm khác nhau của màn; thẻ thuộc giỏ, không trùng, mỗi giỏ có thẻ và chia đều', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const g = new SortGame(pool, config, seededRng(seed));
      expect(g.bins).toHaveLength(3);
      expect(new Set(g.bins).size).toBe(3);
      expect(new Set(g.cards.map((c) => c.id)).size).toBe(g.cards.length);
      for (const c of g.cards) expect(g.bins).toContain(c.topic);
      const counts = g.bins.map((b) => g.cards.filter((c) => c.topic === b).length);
      for (const n of counts) expect(n).toBeGreaterThan(0);
      // Đủ thẻ thì các giỏ chênh nhau tối đa 1; giỏ ít từ thì lấy hết của nó, phần còn lại từ giỏ khác
      expect(g.cards.length).toBe(
        Math.min(
          config.cards,
          counts.reduce((a, b) => a + b, 0),
        ),
      );
      expect(g.cards.map((c) => c.id)).not.toContain('plain');
    }
  });

  it('hạt giống khác nhau cho giỏ khác nhau; cùng hạt giống thì cùng đề', () => {
    const bins = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) bins.add(new SortGame(pool, config, seededRng(seed)).bins.join());
    expect(bins.size).toBeGreaterThan(1);
    const a = new SortGame(pool, config, seededRng(7));
    const b = new SortGame(pool, config, seededRng(7));
    expect(a.cards.map((c) => c.id)).toEqual(b.cards.map((c) => c.id));
  });

  it('màn ít nhóm hơn số giỏ thì ít giỏ hơn; ít từ hơn số thẻ thì chơi hết các từ có nhóm', () => {
    const small = [item('cpu', 'hardware'), item('ram', 'hardware'), item('file', 'data')];
    const g = new SortGame([...small, small[0]!], config, seededRng(3));
    expect([...g.bins].sort()).toEqual(['data', 'hardware']);
    expect(g.cards.map((c) => c.id).sort()).toEqual(['cpu', 'file', 'ram']);
  });

  it(`dưới ${SORT_MIN_TOPICS} nhóm (hoặc từ không có nhóm) thì không có giỏ, không có thẻ, coi như xong`, () => {
    for (const p of [[item('cpu', 'hardware'), item('ram', 'hardware')], [item('plain')], []]) {
      const g = new SortGame(p, config, seededRng(1));
      expect(g.bins).toEqual([]);
      expect(g.cards).toEqual([]);
      expect(g.done).toBe(true);
    }
  });

  it('cấu hình tuổi: Mầm 2 giỏ, Chồi / Cây 3 giỏ; số thẻ tăng dần; Cây không có hình', () => {
    expect(SORT_CONFIG.mam).toEqual({ bins: 2, cards: 6, picture: true });
    expect(SORT_CONFIG.hat).toEqual(SORT_CONFIG.mam);
    expect(SORT_CONFIG.choi).toEqual({ bins: 3, cards: 8, picture: true });
    expect(SORT_CONFIG.cay).toEqual({ bins: 3, cards: 10, picture: false });
    for (const age of ['mam', 'choi', 'cay'] as const) {
      const g = new SortGame(pool, SORT_CONFIG[age], seededRng(5));
      expect(g.bins).toHaveLength(SORT_CONFIG[age].bins);
      expect(g.cards.length).toBeLessThanOrEqual(SORT_CONFIG[age].cards);
    }
  });

  it('từ IT thật của vùng 1 (phần cứng + dữ liệu) đủ cho Mầm', () => {
    const it1 = decks.it.items.filter((i) => ['it-cpu', 'it-ram', 'it-mouse', 'it-file'].includes(i.id));
    const g = new SortGame(it1, SORT_CONFIG.mam, seededRng(2));
    expect([...g.bins].sort()).toEqual(['data', 'hardware']);
    expect(g.cards).toHaveLength(4);
  });
});

describe('SortGame — thả thẻ', () => {
  it('thả đúng giỏ: thẻ rời khay, vào firstTry; xong hết thì done', () => {
    const g = new SortGame(pool, config, seededRng(11));
    expect(g.left).toHaveLength(g.cards.length);
    for (const card of g.cards) {
      expect(g.drop(card.id, card.topic!)).toBe('correct');
      expect(g.left.map((c) => c.id)).not.toContain(card.id);
    }
    expect(g.done).toBe(true);
    expect(g.placed).toEqual(g.cards.map((c) => c.id));
    expect(g.firstTry).toEqual(g.cards.map((c) => c.id));
    expect(g.mistakes).toBe(0);
    expect(g.wrong).toEqual([]);
  });

  it('thả sai giỏ: tính lỗi, thẻ ở lại khay, không còn firstTry; sai lại không thêm id trùng', () => {
    const g = new SortGame(pool, config, seededRng(12));
    const card = g.cards[0]!;
    expect(g.drop(card.id, wrongBin(g, card))).toBe('wrong');
    expect(g.drop(card.id, wrongBin(g, card))).toBe('wrong');
    expect(g.mistakes).toBe(2);
    expect(g.wrong).toEqual([card.id]);
    expect(g.left.map((c) => c.id)).toContain(card.id);
    expect(g.drop(card.id, card.topic!)).toBe('correct');
    expect(g.firstTry).not.toContain(card.id);
  });

  it('bỏ qua: thẻ lạ, thẻ đã vào giỏ, giỏ không có trong màn', () => {
    const g = new SortGame(pool, config, seededRng(13));
    const card = g.cards[0]!;
    const other = (['hardware', 'data', 'coding', 'network'] as Topic[]).find((t) => !g.bins.includes(t))!;
    expect(g.drop('nope', card.topic!)).toBe('ignored');
    expect(g.drop(card.id, other)).toBe('ignored');
    expect(g.drop(card.id, 'toString')).toBe('ignored');
    expect(g.drop(card.id, card.topic!)).toBe('correct');
    expect(g.drop(card.id, card.topic!)).toBe('ignored');
    expect(g.mistakes).toBe(0);
  });
});

describe('SortGame — Đèn Pin', () => {
  it('chỉ giỏ đúng, không tính lỗi; thẻ vào hinted, không vào firstTry', () => {
    const g = new SortGame(pool, config, seededRng(21));
    const card = g.cards[0]!;
    expect(g.hint(card.id)).toBe(card.topic);
    expect(g.hint(card.id)).toBe(card.topic);
    expect(g.hinted).toEqual([card.id]);
    expect(g.drop(card.id, card.topic!)).toBe('correct');
    expect(g.firstTry).not.toContain(card.id);
    expect(g.mistakes).toBe(0);
    // Thẻ đã vào giỏ hoặc thẻ lạ: không chỉ gì
    expect(g.hint(card.id)).toBeNull();
    expect(g.hint('nope')).toBeNull();
  });

  it('được chỉ rồi vẫn thả sai: là thẻ sai, không còn ở hinted; thẻ đã sai được chỉ cũng không vào hinted', () => {
    const g = new SortGame(pool, config, seededRng(22));
    const [a, b] = g.cards;
    g.hint(a!.id);
    expect(g.drop(a!.id, wrongBin(g, a!))).toBe('wrong');
    expect(g.hinted).toEqual([]);
    expect(g.wrong).toEqual([a!.id]);
    g.drop(b!.id, wrongBin(g, b!));
    g.hint(b!.id);
    expect(g.hinted).toEqual([]);
  });
});
