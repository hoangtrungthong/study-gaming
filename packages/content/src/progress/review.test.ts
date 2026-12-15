import { describe, expect, it } from 'vitest';
import type { AgeGroup } from '../types';
import { emptyProgress } from './migrate';
import { emptyCounters } from './record';
import {
  MIN_ITEMS,
  RECALL_GAMES,
  RECOGNIZE_GAMES,
  REVIEW_DAILY_CAP,
  REVIEW_PART_SIZE,
  dailyLeft,
  dueCards,
  parseReviewId,
  partLevel,
  planReview,
  reviewLevelId,
  reviewRuns,
  reviewSubject,
} from './review';
import type { ProgressDoc, SrsCard } from './types';

const today = '2026-12-01';
const base = (ageGroup: AgeGroup = 'choi'): ProgressDoc =>
  emptyProgress({
    profileId: 'p1',
    deviceId: 'dev-a',
    now: new Date(2026, 10, 1),
    ageGroup,
    avatar: 'fox',
    settings: {},
  });
const card = (due: string, ivl = 1): SrsCard => ({
  due,
  ivl,
  ease: 250,
  lapses: 0,
  updatedAt: 'x',
  updatedBy: 'dev-a',
});
const withCards = (doc: ProgressDoc, srs: Record<string, SrsCard>): ProgressDoc => ({ ...doc, srs });
const withReview = (
  doc: ProgressDoc,
  byDevice: Record<string, { runs: number; cards?: Record<string, number> }>,
): ProgressDoc => ({
  ...doc,
  byDevice: Object.fromEntries(
    Object.entries(byDevice).map(([dev, r]) => [
      dev,
      { ...emptyCounters(), review: { runs: r.runs, cards: r.cards ?? {} } },
    ]),
  ),
});
const EN = ['en-apple', 'en-cat', 'en-dog', 'en-fish', 'en-bird', 'en-red', 'en-blue', 'en-green', 'en-sun', 'en-book'];
const dueAll = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, card(today)]));

describe('mã lượt ôn', () => {
  it('reviewLevelId ghép ngày, lượt, phần; parseReviewId tách lại', () => {
    expect(reviewLevelId('2026-12-01', 7, 1)).toBe('review-2026-12-01-7-1');
    expect(parseReviewId('review-2026-12-01-7-1')).toEqual({ day: '2026-12-01', run: 7, part: 1 });
    expect(parseReviewId('review-2026-12-01-0-2')).toEqual({ day: '2026-12-01', run: 0, part: 2 });
  });

  it('mã cũ review-<ngày> của MVP là phần 1; mã khác không phải mã ôn', () => {
    expect(parseReviewId('review-2026-11-19')).toEqual({ day: '2026-11-19', part: 1 });
    expect(parseReviewId('en-r1-1')).toBeUndefined();
    expect(parseReviewId('review-x')).toBeUndefined();
    expect(parseReviewId(undefined)).toBeUndefined();
  });
});

describe('dueCards', () => {
  it('chỉ thẻ đến hạn của đảo đó: quá hạn lâu nhất trước, rồi khoảng ngắn hơn, rồi id; bỏ id không còn trong bộ từ', () => {
    const doc = withCards(base(), {
      // Cùng hạn: khoảng 13 đứng trước 30 (so số, không so chuỗi "13" > "3")
      'en-dog': card('2026-11-30', 30),
      'en-cat': card('2026-11-30', 13),
      'en-apple': card('2026-11-30', 13),
      'en-fish': card('2026-11-20', 7),
      'en-sun': card('2026-11-25', 1),
      'en-bird': card('2026-12-02'),
      'en-da-xoa': card('2026-11-01'),
      'ja-mizu': card('2026-11-01'),
    });
    expect(dueCards(doc, 'en', today)).toEqual(['en-fish', 'en-sun', 'en-apple', 'en-cat', 'en-dog']);
    expect(dueCards(doc, 'ja', today)).toEqual(['ja-mizu']);
    expect(dueCards(doc, 'it', today)).toEqual([]);
    // Thẻ của mục đã xoá vẫn giữ trong gói
    expect(doc.srs['en-da-xoa']).toBeDefined();
  });
});

describe('dailyLeft', () => {
  it('trần theo nhóm tuổi trừ số thẻ mọi máy đã ôn hôm nay, không âm', () => {
    expect(REVIEW_DAILY_CAP).toEqual({ hat: 10, mam: 10, choi: 24, cay: 40 });
    expect(REVIEW_PART_SIZE).toEqual({ hat: 5, mam: 5, choi: 8, cay: 8 });
    const doc = withReview(base(), {
      'dev-a': { runs: 2, cards: { [today]: 8, '2026-11-30': 20 } },
      'dev-b': { runs: 1, cards: { [today]: 5 } },
    });
    expect(dailyLeft(doc, today, 'choi')).toBe(11);
    expect(dailyLeft(doc, today, 'cay')).toBe(27);
    expect(dailyLeft(doc, today, 'mam')).toBe(0);
    expect(dailyLeft(base(), today, 'mam')).toBe(10);
  });
});

describe('planReview', () => {
  const games = (doc: ProgressDoc, age: AgeGroup = 'choi') =>
    planReview(doc, 'en', today, age).parts.map((p) => p.game);

  it('không có thẻ đến hạn → không có phần nào', () => {
    expect(planReview(base(), 'en', today, 'choi')).toEqual({ subject: 'en', day: today, run: 0, parts: [] });
  });

  it('Chồi / Cây: 2 phần cùng thẻ, phần 1 nhận ra, phần 2 nhớ lại; Mầm: 1 phần nhận ra', () => {
    const doc = withCards(base(), dueAll(EN));
    for (const age of ['choi', 'cay'] as const) {
      const plan = planReview(doc, 'en', today, age);
      expect(plan.parts).toHaveLength(2);
      expect(RECOGNIZE_GAMES).toContain(plan.parts[0]!.game);
      expect(RECALL_GAMES).toContain(plan.parts[1]!.game);
      expect(plan.parts[1]!.itemIds).toEqual(plan.parts[0]!.itemIds);
      expect(plan.parts[0]!.itemIds).toHaveLength(8);
    }
    expect(planReview(doc, 'en', today, 'hat').parts).toHaveLength(1);
    const mam = planReview(doc, 'en', today, 'mam');
    expect(mam.parts).toHaveLength(1);
    expect(RECOGNIZE_GAMES).toContain(mam.parts[0]!.game);
    expect(mam.parts[0]!.itemIds).toHaveLength(5);
  });

  it('xoay trò theo tổng số lượt ôn cộng qua máy (runs 0..5): lượt liền nhau khác trò', () => {
    const cards = withCards(base(), dueAll(EN));
    const at = (runs: number) =>
      games(
        withReview(cards, { 'dev-a': { runs: runs - Math.floor(runs / 2) }, 'dev-b': { runs: Math.floor(runs / 2) } }),
      );
    expect([0, 1, 2, 3, 4, 5].map(at)).toEqual([
      ['listen', 'rain'],
      ['match', 'write'],
      ['star', 'rain'],
      ['memory', 'write'],
      ['listen', 'rain'],
      ['match', 'write'],
    ]);
    expect(reviewRuns(withReview(cards, { a: { runs: 3 }, b: { runs: 4 } }))).toBe(7);
  });

  it('một thẻ: bỏ Ghép Đôi, Lật Thẻ Nhớ; hai lượt liền nhau vẫn khác trò', () => {
    expect(MIN_ITEMS).toEqual({ match: 2, memory: 2 });
    const one = withCards(base(), dueAll(['en-cat']));
    const first = [0, 1, 2, 3].map((runs) => games(withReview(one, { a: { runs } }), 'mam')[0]);
    expect(first).toEqual(['listen', 'star', 'listen', 'star']);
  });

  it('số thẻ = min(một phần, còn lại của trần ngày, số đến hạn); hết trần → không có phần', () => {
    const doc = withCards(base(), dueAll(EN));
    const used = (n: number) => withReview(doc, { a: { runs: 0, cards: { [today]: n } } });
    expect(planReview(used(20), 'en', today, 'choi').parts[0]!.itemIds).toHaveLength(4);
    expect(planReview(used(24), 'en', today, 'choi').parts).toEqual([]);
    const two = withCards(base(), dueAll(['en-cat', 'en-dog']));
    expect(planReview(two, 'en', today, 'choi').parts[0]!.itemIds).toEqual(['en-cat', 'en-dog']);
  });

  it('thẻ chọn sẵn (task nhiệm vụ): dùng thẻ đó, bỏ id trùng / đảo khác, không tính trần; mang ngày của nhiệm vụ', () => {
    const full = withReview(base(), { a: { runs: 1, cards: { [today]: 99 } } });
    const plan = planReview(full, 'en', today, 'choi', {
      itemIds: ['en-cat', 'ja-mizu', 'en-cat', 'en-dog'],
      day: '2026-11-30',
    });
    expect(plan).toEqual({
      subject: 'en',
      day: '2026-11-30',
      run: 1,
      parts: [
        { game: 'match', itemIds: ['en-cat', 'en-dog'] },
        { game: 'write', itemIds: ['en-cat', 'en-dog'] },
      ],
    });
    expect(planReview(full, 'en', today, 'choi', { itemIds: [] }).parts).toEqual([]);
  });

  it('tất định: cùng gói, cùng ngày ra cùng kế hoạch', () => {
    const doc = withCards(base(), dueAll(EN));
    expect(planReview(doc, 'en', today, 'cay')).toEqual(planReview(doc, 'en', today, 'cay'));
  });

  it('partLevel: mã theo ngày, lượt, phần; trò và thẻ của phần', () => {
    const doc = withReview(withCards(base(), dueAll(['en-cat', 'en-dog'])), { a: { runs: 3 } });
    const plan = planReview(doc, 'en', today, 'choi');
    expect(partLevel(plan, 0)).toEqual({ id: 'review-2026-12-01-3-1', game: 'memory', items: ['en-cat', 'en-dog'] });
    expect(partLevel(plan, 1)).toEqual({ id: 'review-2026-12-01-3-2', game: 'write', items: ['en-cat', 'en-dog'] });
  });
});

describe('reviewSubject', () => {
  it('đảo của thẻ đầu tiên; không rõ thì undefined', () => {
    expect(reviewSubject(['ja-mizu', 'en-cat'])).toBe('ja');
    expect(reviewSubject(['it-cpu'])).toBe('it');
    expect(reviewSubject([])).toBeUndefined();
    expect(reviewSubject(['x'])).toBeUndefined();
  });
});
