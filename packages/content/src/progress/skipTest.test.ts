import { describe, expect, it } from 'vitest';
import { decks } from '../decks';
import { regions as realRegions } from '../regions';
import type { Level, Region } from '../types';
import { emptyProgress } from './migrate';
import {
  SKIP_GAMES,
  SKIP_KNOWN_IVL,
  SKIP_PART_WORDS,
  SKIP_PASS,
  canTrySkip,
  recordSkip,
  regionWords,
  skipAllowed,
  skipPlan,
  skipScore,
  skipTarget,
  startSkip,
} from './skipTest';
import { SKIP_QUESTIONS, type ProgressDoc, type SrsCard } from './types';
import { levelStates } from './unlock';
import { TIERS } from '../regions';

const NOW = new Date('2026-12-15T09:00:00');
const ctx = { deviceId: 'dev-a', now: NOW };
const base = (): ProgressDoc =>
  emptyProgress({ profileId: 'p1', deviceId: 'dev-a', now: NOW, ageGroup: 'choi', avatar: 'fox', settings: {} });

const words = decks.en.items.slice(0, 20).map((i) => i.id);
const lv = (id: string, items: string[], extra: Partial<Level> = {}): Level => ({ id, game: 'match', items, ...extra });
const region = (id: string, order: number, levels: Level[], extra: Partial<Region> = {}): Region => ({
  id,
  subject: 'en',
  order,
  titleVi: id,
  titleTarget: id,
  levels,
  ...extra,
});
const r1 = region('r1', 1, [lv('a1', words.slice(0, 4))]);
// 14 từ, có trùng giữa các màn, có từ lạ, có màn trùm
const r2 = region('r2', 2, [
  lv('b1', words.slice(4, 10), { newWords: [words[10]!] }),
  lv('b2', [...words.slice(8, 18), 'no-such-word']),
  lv('r2-boss', words.slice(18, 20), { kind: 'boss' }),
]);
const small = region('r3', 3, [lv('c1', words.slice(0, 5))]);
const card = (ivl: number, extra: Partial<SrsCard> = {}): SrsCard => ({
  due: '2026-12-20',
  ivl,
  ease: 230,
  lapses: 1,
  updatedAt: 'x',
  updatedBy: 'd',
  ...extra,
});

describe('skipTest (engagement Yêu cầu 3)', () => {
  it('chỉ Chồi / Cây được thử vượt', () => {
    expect((['hat', 'mam', 'choi', 'cay'] as const).map(skipAllowed)).toEqual([false, false, true, true]);
  });

  it('regionWords: từ của màn thường, không trùng, bỏ màn trùm và id lạ', () => {
    const got = regionWords(r2, 'en');
    expect(got).toEqual(words.slice(4, 18));
  });

  it('skipTarget: vùng khoá đầu tiên, đủ 12 từ; thiếu từ hoặc không còn vùng khoá thì null', () => {
    const doc = base();
    expect(skipTarget(levelStates(doc, 'en', [r1, r2]), [r1, r2])?.id).toBe('r2');
    expect(skipTarget(levelStates(doc, 'en', [r1, small]), [r1, small])).toBeNull();
    expect(skipTarget(levelStates(doc, 'en', [r1]), [r1])).toBeNull();
    const draft = { ...r2, status: 'draft' as const };
    expect(skipTarget(levelStates(doc, 'en', [r1, draft, small]), [r1, draft, small])).toBeNull();
  });

  it('skipTarget: vùng khoá của tầng còn khoá không được chọn (chốt 2026-12-15)', () => {
    const backup = [...TIERS.en];
    TIERS.en = ['A1', 'A2'];
    try {
      const doc = base();
      const tiered = [r1, { ...r2, tier: 'A2' }];
      expect(skipTarget(levelStates(doc, 'en', tiered), tiered)).toBeNull();
    } finally {
      TIERS.en = backup;
    }
  });

  it('startSkip: ghi lần thử hôm nay ngay lúc bắt đầu, ghi lại không trùng; recordSkip sau đó giữ nguyên', () => {
    const started = startSkip(base(), 'r2', ctx);
    expect(started.byDevice['dev-a']!.skipTries).toEqual({ '2026-12-15': ['r2'] });
    expect(canTrySkip(started, 'r2', '2026-12-15')).toBe(false);
    expect(startSkip(started, 'r2', ctx).byDevice['dev-a']!.skipTries).toEqual({ '2026-12-15': ['r2'] });
    const done = recordSkip(started, 'r2', { asked: [], firstTry: [], wrong: [] }, ctx);
    expect(done.byDevice['dev-a']!.skipTries).toEqual({ '2026-12-15': ['r2'] });
  });

  it('skipTarget trên dữ liệu thật: vùng thứ hai của đảo Anh có nút', () => {
    const list = realRegions.en;
    const target = skipTarget(levelStates(base(), 'en', list), list);
    expect(target).not.toBeNull();
    expect(regionWords(target!, 'en').length).toBeGreaterThanOrEqual(SKIP_QUESTIONS);
  });

  it('skipPlan: 3 phần × 4 từ khác nhau của vùng, trò theo thứ tự, như nhau trong ngày', () => {
    const plan = skipPlan(r2, 'en', 'p1', '2026-12-15');
    expect(plan.map((l) => l.id)).toEqual(['skip-r2-1', 'skip-r2-2', 'skip-r2-3']);
    expect(plan.map((l) => l.game)).toEqual(SKIP_GAMES);
    const all = plan.flatMap((l) => l.items!);
    expect(plan.every((l) => l.items!.length === SKIP_PART_WORDS)).toBe(true);
    expect(new Set(all).size).toBe(SKIP_QUESTIONS);
    expect(all.every((id) => regionWords(r2, 'en').includes(id))).toBe(true);
    expect(skipPlan(r2, 'en', 'p1', '2026-12-15')).toEqual(plan);
  });

  it('skipScore: đúng ngay lần đầu và không sai, chỉ từ đã hỏi, tối đa 12', () => {
    expect(skipScore({ asked: ['a', 'b', 'c'], firstTry: ['a', 'b', 'x'], wrong: ['b'] })).toBe(1);
    const many = Array.from({ length: 14 }, (_, i) => `w${i}`);
    expect(skipScore({ asked: many, firstTry: many, wrong: [] })).toBe(SKIP_QUESTIONS);
  });

  it('canTrySkip: chưa vượt và chưa máy nào thử hôm nay', () => {
    const doc = base();
    expect(canTrySkip(doc, 'r2', '2026-12-15')).toBe(true);
    const tried = recordSkip(doc, 'r2', { asked: [], firstTry: [], wrong: [] }, ctx);
    expect(canTrySkip(tried, 'r2', '2026-12-15')).toBe(false);
    expect(canTrySkip(tried, 'r3', '2026-12-15')).toBe(true);
    expect(canTrySkip(tried, 'r2', '2026-12-16')).toBe(true);
    const other = { ...tried, byDevice: { 'dev-b': tried.byDevice['dev-a']! } };
    expect(canTrySkip(other, 'r2', '2026-12-15')).toBe(false);
    expect(canTrySkip({ ...doc, skips: { r2: { at: 'x', score: 10 } } }, 'r2', '2026-12-16')).toBe(false);
  });

  it('recordSkip đạt: ghi lần thử, skips, thẻ đúng 7 ngày, thẻ sai như từ mới; không đổi levels, không Hạt Sáng', () => {
    const asked = words.slice(4, 16);
    const [w0, w1, w2, w3] = asked;
    const doc: ProgressDoc = {
      ...base(),
      srs: { [w1!]: card(30), [w2!]: card(2, { kind: 'item' }), [w3!]: card(3) },
    };
    const firstTry = asked.filter((id) => id !== w3);
    const out = recordSkip(doc, 'r2', { asked, firstTry, wrong: [w3!, 'no-such'] }, ctx);
    expect(out.skips).toEqual({ r2: { at: NOW.toISOString(), score: SKIP_QUESTIONS - 1 } });
    expect(out.byDevice['dev-a']!.skipTries).toEqual({ '2026-12-15': ['r2'] });
    expect(out.srs[w0!]).toEqual({
      due: '2026-12-22',
      ivl: SKIP_KNOWN_IVL,
      ease: 250,
      lapses: 0,
      updatedAt: NOW.toISOString(),
      updatedBy: 'dev-a',
    });
    // Thẻ đã dài hơn thì giữ nguyên; thẻ ngắn lên 7 ngày, giữ ease, lapses, loại thẻ
    expect(out.srs[w1!]).toEqual(card(30));
    expect(out.srs[w2!]).toMatchObject({ ivl: SKIP_KNOWN_IVL, ease: 230, lapses: 1, kind: 'item' });
    expect(out.srs[w3!]).toMatchObject({ due: '2026-12-16', ivl: 1, lapses: 2 });
    expect(out.srs['no-such']).toBeUndefined();
    expect(out.levels).toEqual(doc.levels);
    expect(out.byDevice['dev-a']!.xp).toBeUndefined();
    expect(doc.skips).toBeUndefined();
  });

  it('recordSkip trượt: chỉ ghi lần thử và lịch ôn; lần đạt cũ giữ nguyên; cắt lần thử cũ hơn 14 ngày', () => {
    const asked = words.slice(4, 16);
    const firstTry = asked.slice(0, SKIP_PASS - 1);
    const counters = base().byDevice['dev-a']!;
    const doc: ProgressDoc = {
      ...base(),
      byDevice: {
        'dev-a': {
          ...counters,
          skipTries: { '2026-12-01': ['r1'], '2026-12-02': ['r1'], '2026-12-15': ['r9'], '2099-01-01': ['r1'] },
        },
      },
    };
    const out = recordSkip(doc, 'r2', { asked, firstTry, wrong: [] }, ctx);
    expect(out.skips).toBeUndefined();
    expect(out.byDevice['dev-a']!.skipTries).toEqual({ '2026-12-02': ['r1'], '2026-12-15': ['r2', 'r9'] });
    expect(out.srs[asked[11]!]).toMatchObject({ ivl: 1, lapses: 0 });

    const passed = { ...doc, skips: { r2: { at: 'old', score: 10 } } };
    const again = recordSkip(passed, 'r2', { asked, firstTry: asked, wrong: [] }, ctx);
    expect(again.skips).toEqual({ r2: { at: 'old', score: 10 } });
  });

  it('recordSkip trên máy chưa có bộ đếm: tạo bộ đếm mới', () => {
    const doc = { ...base(), byDevice: {} };
    expect(recordSkip(doc, 'r2', { asked: [], firstTry: [], wrong: [] }, ctx).byDevice['dev-a']!.skipTries).toEqual({
      '2026-12-15': ['r2'],
    });
  });
});
