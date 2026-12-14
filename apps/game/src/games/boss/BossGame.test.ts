import { describe, expect, it } from 'vitest';
import { regions, type GameKind, type Level, type Region } from '@study/content';
import { BOSS_CONFIG } from '../ageConfig';
import { seededRng } from '../random';
import type { LevelResult } from '../result';
import { BOSS_HINTS, BossGame, WAVE_GAMES, bossPlan } from './BossGame';

const r1 = regions.en.find((r) => r.id === 'en-r1')!;
const boss: Level = { id: 'en-r1-l7', game: 'boss', kind: 'boss' };

/** Vùng giả: mỗi màn một trò, từ `a`…, câu `s1`… cho trò câu. */
function region(games: GameKind[], opts: { sentences?: boolean; items?: number } = {}): Region {
  const levels: Level[] = games.map((game, i) => ({
    id: `x-r1-l${i + 1}`,
    game,
    items: Array.from({ length: opts.items ?? 4 }, (_, k) => `i${i}-${k}`),
    ...(opts.sentences === false ? {} : { sentences: [`s${i}`] }),
  }));
  return { id: 'x-r1', subject: 'en', order: 1, titleVi: 'X', titleTarget: 'X', levels };
}

const gamesOf = (waves: { level: Level }[]) => waves.map((w) => w.level.game);

describe('bossPlan: kế hoạch đợt theo tuổi (design §5.2, P2-Q19)', () => {
  it('Chồi / Cây: 3 đợt trò khác nhau của vùng rồi Mưa Chữ với từ của vùng', () => {
    for (const age of ['choi', 'cay'] as const) {
      const plan = bossPlan(r1, boss, BOSS_CONFIG[age], seededRng(1));
      const games = gamesOf(plan);
      expect(games).toHaveLength(4);
      expect(games.at(-1)).toBe('rain');
      expect(new Set(games.slice(0, 3)).size).toBe(3);
      const own = new Set(r1.levels.map((l) => l.game));
      for (const g of games.slice(0, 3)) {
        expect(own.has(g)).toBe(true);
        expect(WAVE_GAMES).toContain(g);
      }
    }
  });

  it('Mầm: bản ngắn 2 đợt + Mưa Chữ; Hạt: không có màn trùm', () => {
    expect(gamesOf(bossPlan(r1, boss, BOSS_CONFIG.mam, seededRng(2)))).toHaveLength(3);
    expect(bossPlan(r1, boss, BOSS_CONFIG.hat, seededRng(2))).toEqual([]);
  });

  it('nội dung là cả vùng: từ (gồm từ mới) và câu của 6 màn, không trùng; mã đợt nối sau mã màn trùm', () => {
    const plan = bossPlan(r1, boss, BOSS_CONFIG.cay, seededRng(3));
    const items = [...new Set(r1.levels.flatMap((l) => [...(l.items ?? []), ...(l.newWords ?? [])]))];
    const sentences = [...new Set(r1.levels.flatMap((l) => l.sentences ?? []))];
    expect(plan.map((w) => w.level.id)).toEqual(['en-r1-l7-w1', 'en-r1-l7-w2', 'en-r1-l7-w3', 'en-r1-l7-w4']);
    for (const { level } of plan) {
      if (level.game === 'sentence') expect(level.sentences).toEqual(sentences);
      else expect(level.items).toEqual(items);
    }
  });

  it('bỏ trò không làm đợt (Viết Lại Từ, Vẽ Kana, mê cung, Mưa Chữ, trò chữ cái, Luyện gõ) và chính màn trùm', () => {
    const r = region(['write', 'kana', 'maze', 'rain', 'find', 'typing', 'listen']);
    r.levels.push({ ...boss, id: 'x-r1-l7' });
    expect(gamesOf(bossPlan(r, boss, BOSS_CONFIG.cay, seededRng(4)))).toEqual(['listen', 'rain']);
  });

  it('trò chưa nhận `wave` (trò mới của nhánh khác) bị bỏ, vùng vẫn chơi được', () => {
    const r = region(['match', 'memory']);
    r.levels.push({ id: 'x-r1-l3', game: 'binary' as GameKind, items: ['z'] });
    const games = gamesOf(bossPlan(r, boss, BOSS_CONFIG.cay, seededRng(5)));
    expect(games.sort()).toEqual(['match', 'memory', 'rain']);
  });

  it('trò câu cần câu, trò từ cần ít nhất 2 từ; vùng không có từ thì không có đợt mưa', () => {
    expect(gamesOf(bossPlan(region(['sentence', 'blank'], { sentences: false }), boss, BOSS_CONFIG.cay))).toEqual([
      'rain',
    ]);
    const lone = region(['match', 'blank'], { items: 0 });
    expect(gamesOf(bossPlan(lone, boss, BOSS_CONFIG.cay, seededRng(6)))).toEqual(['blank']);
    expect(bossPlan(lone, boss, BOSS_CONFIG.cay)[0]!.level.sentences).toEqual(['s0', 's1']);
  });

  it('cùng hạt giống thì cùng kế hoạch; hạt khác có thể chọn trò khác', () => {
    const many = region(['match', 'listen', 'memory', 'star', 'truefalse', 'sentence', 'blank']);
    const a = gamesOf(bossPlan(many, boss, BOSS_CONFIG.cay, seededRng(7)));
    expect(gamesOf(bossPlan(many, boss, BOSS_CONFIG.cay, seededRng(7)))).toEqual(a);
    const seen = new Set<string>();
    for (let s = 0; s < 20; s++) seen.add(gamesOf(bossPlan(many, boss, BOSS_CONFIG.cay, seededRng(s))).join());
    expect(seen.size).toBeGreaterThan(1);
  });
});

const res = (over: Partial<LevelResult> = {}): LevelResult => ({
  game: 'match',
  stars: 3,
  firstTry: [],
  wrong: [],
  usedHint: false,
  ...over,
});

const waves = (n: number) => Array.from({ length: n }, (_, i) => ({ level: { id: `w${i}`, game: 'match' as const } }));

describe('BossGame: cộng kết quả các đợt', () => {
  it('đi lần lượt các đợt; xong hết thì `done`, ghi thêm không đổi gì', () => {
    const g = new BossGame(bossPlan(r1, boss, BOSS_CONFIG.mam, seededRng(1)));
    expect(BOSS_HINTS).toBe(3);
    expect(g.wave).toBe(g.waves[0]);
    g.finishWave(res({ firstTry: ['a', 'b'] }));
    g.finishWave(res({ firstTry: ['c'] }));
    expect(g.done).toBe(false);
    g.finishWave(res({ game: 'rain', firstTry: ['a'] }));
    expect(g.done).toBe(true);
    expect(g.wave).toBeUndefined();
    g.finishWave(res({ wrong: ['z'] }));
    expect(g.mistakes).toBe(0);
    expect(g.total).toBe(4);
    expect(g.stars).toBe(3);
  });

  it('sao theo tổng lỗi mọi đợt; dùng Đèn Pin ở đợt nào cũng tối đa 2 sao', () => {
    const g = new BossGame(waves(3));
    g.finishWave(res({ firstTry: ['a', 'b', 'c'], wrong: ['d'] }));
    expect(g.stars).toBe(2);
    const h = new BossGame(waves(3));
    h.finishWave(res({ firstTry: ['a'] }));
    h.finishWave(res({ firstTry: ['b'], usedHint: true, hinted: ['c'] }));
    expect(h.usedHint).toBe(true);
    expect(h.stars).toBe(2);
    const bad = new BossGame(waves(3));
    bad.finishWave(res({ firstTry: ['a'], wrong: ['b', 'c', 'd'] }));
    expect(bad.stars).toBe(1);
  });

  it('kết quả trận: sai ở đợt nào cũng là sai; đúng nhờ Đèn Pin không là đúng ngay', () => {
    const g = new BossGame(waves(3));
    g.finishWave(res({ firstTry: ['a', 'b', 'c'] }));
    g.finishWave(res({ firstTry: ['d'], wrong: ['a'], hinted: ['b', 'a'], usedHint: true }));
    expect(g.result()).toEqual({
      game: 'boss',
      stars: 2,
      firstTry: ['c', 'd'],
      wrong: ['a'],
      hinted: ['b'],
      usedHint: true,
    });
    const clean = new BossGame(waves(3));
    clean.finishWave(res({ firstTry: ['a'] }));
    expect(clean.result()).not.toHaveProperty('hinted');
  });
});
