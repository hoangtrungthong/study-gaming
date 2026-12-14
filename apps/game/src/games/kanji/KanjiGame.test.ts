import { describe, expect, it } from 'vitest';
import { kanjiPartsFile, type KanjiPart } from '@study/content';
import { KANJI_CONFIG } from '../ageConfig';
import { seededRng } from '../random';
import { KanjiGame, type KanjiConfig, type KanjiRound } from './KanjiGame';

const config: KanjiConfig = { rounds: 3, extra: 2, showKanji: true };

const k = (kanji: string, parts: string[]): KanjiPart => ({
  kanji,
  parts,
  hanViet: 'X',
  meaningVi: kanji,
  emoji: '⭐',
  on: 'カ',
  explainVi: kanji,
});

const pool: KanjiPart[] = [
  k('休', ['人', '木']),
  k('本', ['木', '一']),
  k('男', ['田', '力']),
  k('語', ['言', '五', '口']),
];
const allParts = ['人', '木', '一', '田', '力', '言', '五', '口', '日', '月'];

const own = (r: KanjiRound) => r.tiles.filter((t) => r.entry.parts.includes(t.part));
const extra = (r: KanjiRound) => r.tiles.filter((t) => !r.entry.parts.includes(t.part));

/** Ghép đúng hết các chữ. */
function solveAll(g: KanjiGame) {
  for (;;) {
    const r = g.round!;
    own(r).forEach((t, i) => expect(g.pick(t.id)).toBe(i === r.entry.parts.length - 1 ? 'solved' : 'part'));
    if (!g.next()) break;
  }
}

describe('KanjiGame — đề', () => {
  it('mỗi lượt có đủ ô bộ phận của chữ cộng ô nhiễu; nhiễu không trùng nhau, không trùng bộ phận của chữ', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const g = new KanjiGame(pool, config, allParts, seededRng(seed));
      expect(g.rounds).toHaveLength(3);
      expect(new Set(g.rounds.map((r) => r.entry.kanji)).size).toBe(3);
      for (const r of g.rounds) {
        expect(
          own(r)
            .map((t) => t.part)
            .sort(),
        ).toEqual([...r.entry.parts].sort());
        expect(extra(r)).toHaveLength(2);
        expect(new Set(extra(r).map((t) => t.part)).size).toBe(2);
        expect(r.tiles.map((t) => t.id)).toEqual(r.tiles.map((_, i) => i));
      }
    }
  });

  it('nhiễu lấy bộ phận của chữ khác trong màn trước, rồi mới tới bảng ghép', () => {
    const levelParts = new Set(pool.flatMap((e) => e.parts));
    for (let seed = 1; seed <= 30; seed++) {
      const g = new KanjiGame(pool, config, allParts, seededRng(seed));
      for (const r of g.rounds) for (const t of extra(r)) expect(levelParts.has(t.part)).toBe(true);
    }
    // Màn một chữ: bộ phận khác chỉ có ở bảng ghép
    const one = new KanjiGame([pool[0]!], { ...config, extra: 3 }, allParts, seededRng(3));
    expect(extra(one.rounds[0]!)).toHaveLength(3);
    // Không có bảng ghép: ít ô nhiễu hơn
    const bare = new KanjiGame([pool[0]!], { ...config, extra: 3 }, [], seededRng(3));
    expect(bare.rounds[0]!.tiles).toHaveLength(2);
    expect(bare.canEliminate).toBe(false);
  });

  it('cùng hạt giống thì cùng đề; mặc định dùng Math.random', () => {
    const a = new KanjiGame(pool, config, allParts, seededRng(5));
    const b = new KanjiGame(pool, config, allParts, seededRng(5));
    expect(a.rounds).toEqual(b.rounds);
    expect(new KanjiGame(pool, config).rounds).toHaveLength(3);
  });

  it('màn ít chữ hơn số lượt thì chơi hết các chữ; không có chữ nào thì xong luôn', () => {
    expect(new KanjiGame(pool.slice(0, 2), config, allParts, seededRng(1)).rounds).toHaveLength(2);
    const empty = new KanjiGame([], config);
    expect(empty.done).toBe(true);
    expect(empty.round).toBeUndefined();
    expect(empty.slots).toEqual([]);
    expect(empty.pick(0)).toBe('ignored');
    expect(empty.canEliminate).toBe(false);
    expect(empty.eliminateWrong()).toBeNull();
  });

  it('cấu hình theo tuổi: Mầm ít chữ, ít nhiễu, thấy chữ; Cây nhiều nhiễu, không thấy chữ', () => {
    expect(KANJI_CONFIG.mam).toEqual({ rounds: 3, extra: 1, showKanji: true });
    expect(KANJI_CONFIG.choi.extra).toBeGreaterThan(KANJI_CONFIG.mam.extra);
    expect(KANJI_CONFIG.cay).toMatchObject({ extra: 3, showKanji: false });
    // Bảng ghép thật đủ chữ và bộ phận cho mọi nhóm
    for (const c of Object.values(KANJI_CONFIG)) {
      const g = new KanjiGame(kanjiPartsFile.kanji, c, Object.keys(kanjiPartsFile.names), seededRng(9));
      expect(g.rounds).toHaveLength(c.rounds);
      for (const r of g.rounds) expect(extra(r)).toHaveLength(c.extra);
    }
  });
});

describe('KanjiGame — chơi', () => {
  it('chạm đúng từng bộ phận (thứ tự nào cũng được), đủ thì ghép xong; chỗ của phép ghép điền theo bộ phận', () => {
    const g = new KanjiGame([pool[3]!], config, allParts, seededRng(2));
    const r = g.round!;
    const [a, b, c] = ['口', '言', '五'].map((p) => r.tiles.find((t) => t.part === p)!.id);
    expect(g.slots).toEqual([null, null, null]);
    expect(g.pick(a!)).toBe('part');
    expect(g.slots).toEqual([null, null, a]);
    // Chạm lại ô đã đặt thì bỏ qua
    expect(g.pick(a!)).toBe('ignored');
    expect(g.pick(b!)).toBe('part');
    expect(g.pick(c!)).toBe('solved');
    expect(g.slots).toEqual([b, c, a]);
    expect(g.solved).toBe(true);
    expect(g.done).toBe(true);
    expect(g.firstTry).toEqual(['語']);
    // Đã xong: chạm gì cũng bỏ qua, không sang lượt sau
    expect(g.pick(extra(r)[0]!.id)).toBe('ignored');
    expect(g.next()).toBe(false);
    expect(g.pick(99)).toBe('ignored');
  });

  it('hai bộ phận cùng chữ (木 + 木): mỗi ô vào một chỗ', () => {
    const g = new KanjiGame([k('林', ['木', '木'])], config, allParts, seededRng(4));
    const trees = g.round!.tiles.filter((t) => t.part === '木');
    expect(trees).toHaveLength(2);
    expect(g.pick(trees[1]!.id)).toBe('part');
    expect(g.pick(trees[0]!.id)).toBe('solved');
    expect(g.slots).toEqual([trees[1]!.id, trees[0]!.id]);
  });

  it('chạm ô nhiễu: sai, ô bị loại, chữ vào wrong và không vào firstTry; chưa ghép xong thì chưa sang được', () => {
    const g = new KanjiGame(pool, config, allParts, seededRng(6));
    const r = g.round!;
    const bad = extra(r)[0]!;
    expect(g.next()).toBe(false);
    expect(g.pick(bad.id)).toBe('wrong');
    expect(g.pick(bad.id)).toBe('ignored');
    expect(g.mistakes).toBe(1);
    expect(g.wrong).toEqual([r.entry.kanji]);
    solveAll(g);
    expect(g.firstTry).not.toContain(r.entry.kanji);
    expect(g.firstTry).toHaveLength(2);
    expect(g.done).toBe(true);
  });

  it('chữ lặp lại (Chơi tự do gộp màn): sai ở lần sau thì bỏ khỏi firstTry, đúng lại cũng không vào', () => {
    const twice = [pool[0]!, pool[0]!];
    const g = new KanjiGame(twice, { ...config, rounds: 2 }, allParts, seededRng(1));
    own(g.round!).forEach((t) => g.pick(t.id));
    expect(g.firstTry).toEqual(['休']);
    g.next();
    g.pick(extra(g.round!)[0]!.id);
    expect(g.firstTry).toEqual([]);
    own(g.round!).forEach((t) => g.pick(t.id));
    expect(g.firstTry).toEqual([]);
    expect(g.wrong).toEqual(['休']);
    // Đúng ngay cả hai lần: chỉ ghi một lần
    const ok = new KanjiGame(twice, { ...config, rounds: 2 }, allParts, seededRng(1));
    solveAll(ok);
    expect(ok.firstTry).toEqual(['休']);
  });

  it('Đèn Pin loại ô nhiễu (không tính lỗi, chữ không còn đúng ngay); hết ô nhiễu thì không loại được', () => {
    const g = new KanjiGame([pool[0]!], config, allParts, seededRng(8));
    const first = g.eliminateWrong(seededRng(1));
    expect(first).not.toBeNull();
    expect(extra(g.round!).map((t) => t.id)).toContain(first);
    expect(g.eliminateWrong()).not.toBeNull();
    expect(g.canEliminate).toBe(false);
    expect(g.eliminateWrong()).toBeNull();
    expect(g.mistakes).toBe(0);
    own(g.round!).forEach((t) => g.pick(t.id));
    expect(g.firstTry).toEqual([]);
    expect(g.wrong).toEqual([]);
    // Ghép xong thì không dùng Đèn Pin nữa
    const h = new KanjiGame([pool[0]!], config, allParts, seededRng(8));
    own(h.round!).forEach((t) => h.pick(t.id));
    expect(h.canEliminate).toBe(false);
    expect(h.eliminateWrong()).toBeNull();
  });
});
