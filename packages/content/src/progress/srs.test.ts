import { describe, expect, it } from 'vitest';
import {
  EASE_MAX,
  EASE_MIN,
  EASE_RIGHT,
  EASE_START,
  EASE_WRONG,
  IVL_MAX,
  LEGACY_INTERVALS,
  MASTERED_IVL,
  applyOutcome,
  easeFromLapses,
  fromV4,
  isDue,
  isLearnItemId,
  outcomesOf,
  type SrsContext,
} from './srs';
import type { SrsCard } from './types';

const ctx = (today: string): SrsContext => ({ today, at: `${today}T10:00:00.000Z`, deviceId: 'dev-a' });
/** Thẻ gói 5; ease 230 khác `EASE_START` để thấy luật tạm (việc 1.2) giữ nguyên ease. */
const card = (ivl: number, due: string, lapses = 0, ease = 230): SrsCard => ({
  due,
  ivl,
  ease,
  lapses,
  updatedAt: '2026-01-01T00:00:00.000Z',
  updatedBy: 'dev-b',
});
const stamp = (today: string) => ({ updatedAt: `${today}T10:00:00.000Z`, updatedBy: 'dev-a' });

describe('hằng số (learning-loop design §2.1)', () => {
  it('ease 250 / 130 / 300, −20 / +5; khoảng tối đa 60, đã thuộc 30; thang cũ 1, 3, 7, 14, 30', () => {
    expect([EASE_START, EASE_MIN, EASE_MAX, EASE_WRONG, EASE_RIGHT]).toEqual([250, 130, 300, 20, 5]);
    expect([IVL_MAX, MASTERED_IVL]).toEqual([60, 30]);
    expect(LEGACY_INTERVALS).toEqual([1, 3, 7, 14, 30]);
  });
});

describe('fromV4 (design §3.3, LL-Q5)', () => {
  const v4 = { step: 2, due: '2026-12-10', lapses: 0, updatedAt: '2026-12-01T00:00:00.000Z', updatedBy: 'dev-b' };

  it('ivl theo bậc của thang cũ; giữ hạn, số lần quên, dấu sửa', () => {
    expect(fromV4(v4)).toEqual({
      due: '2026-12-10',
      ivl: 7,
      ease: 250,
      lapses: 0,
      updatedAt: '2026-12-01T00:00:00.000Z',
      updatedBy: 'dev-b',
    });
    expect([0, 1, 2, 3, 4].map((step) => fromV4({ ...v4, step }).ivl)).toEqual([1, 3, 7, 14, 30]);
  });

  it('ease theo số lần quên: 0 → 250, 1 → 230, 2 → 210, ≥ 3 → 190', () => {
    expect([0, 1, 2, 3, 7].map((lapses) => fromV4({ ...v4, lapses }).ease)).toEqual([250, 230, 210, 190, 190]);
    expect([0, 3, 100].map(easeFromLapses)).toEqual([250, 190, 190]);
  });

  it('giữ loại thẻ; không có loại thì không thêm', () => {
    expect(fromV4({ ...v4, kind: 'sentence' }).kind).toBe('sentence');
    expect(fromV4(v4)).not.toHaveProperty('kind');
  });

  it('bậc vượt thang (gói hỏng) lấy bậc cuối', () => {
    expect(fromV4({ ...v4, step: 9 }).ivl).toBe(30);
  });
});

describe('isDue', () => {
  it('đến hạn khi ngày đến hạn không sau hôm nay', () => {
    expect(isDue(card(1, '2026-12-01'), '2026-12-01')).toBe(true);
    expect(isDue(card(1, '2026-11-30'), '2026-12-01')).toBe(true);
    expect(isDue(card(1, '2026-12-02'), '2026-12-01')).toBe(false);
  });
});

describe('applyOutcome — thang cũ trên thẻ gói 5 (learning-loop việc 1.2)', () => {
  it.each(['correct', 'wrong', 'hinted'] as const)(
    'thẻ chưa có, %s → 1 ngày, ease 250, đến hạn ngày mai',
    (outcome) => {
      expect(applyOutcome(undefined, outcome, ctx('2026-12-01'))).toEqual({
        due: '2026-12-02',
        ivl: 1,
        ease: 250,
        lapses: 0,
        ...stamp('2026-12-01'),
      });
    },
  );

  it('sai → 1 ngày, ngày mai, thêm một lần quên, giữ ease (kể cả khi chưa đến hạn)', () => {
    expect(applyOutcome(card(14, '2026-12-10', 2), 'wrong', ctx('2026-12-01'))).toEqual({
      due: '2026-12-02',
      ivl: 1,
      ease: 230,
      lapses: 3,
      ...stamp('2026-12-01'),
    });
  });

  it('nhờ Đèn Pin → giữ khoảng, ngày mai', () => {
    expect(applyOutcome(card(7, '2026-12-10', 1), 'hinted', ctx('2026-12-01'))).toEqual({
      due: '2026-12-02',
      ivl: 7,
      ease: 230,
      lapses: 1,
      ...stamp('2026-12-01'),
    });
  });

  it('đúng khi đến hạn → khoảng kế của thang cũ, đến hạn theo khoảng mới', () => {
    expect(applyOutcome(card(1, '2026-11-20'), 'correct', ctx('2026-12-01'))).toMatchObject({
      ivl: 3,
      due: '2026-12-04',
    });
    expect(applyOutcome(card(3, '2026-12-01'), 'correct', ctx('2026-12-01'))).toMatchObject({
      ivl: 7,
      due: '2026-12-08',
    });
    expect(applyOutcome(card(14, '2026-12-01', 4), 'correct', ctx('2026-12-01'))).toEqual({
      due: '2026-12-31',
      ivl: 30,
      ease: 230,
      lapses: 4,
      ...stamp('2026-12-01'),
    });
  });

  it('khoảng không nằm trên thang (thẻ của luật sau) đi từ bậc lớn nhất không vượt nó; dài hơn 30 thì không rút ngắn', () => {
    expect(applyOutcome(card(5, '2026-12-01'), 'correct', ctx('2026-12-01'))).toMatchObject({ ivl: 7 });
    expect(applyOutcome(card(13, '2026-12-01'), 'correct', ctx('2026-12-01'))).toMatchObject({ ivl: 14 });
    expect(applyOutcome(card(45, '2026-12-01'), 'correct', ctx('2026-12-01'))).toMatchObject({
      ivl: 45,
      due: '2027-01-15',
    });
  });

  it('giữ loại thẻ (kể cả loại của bản sau) qua mọi kết quả', () => {
    const typed = { ...card(3, '2026-12-01'), kind: 'sentence' };
    for (const outcome of ['correct', 'wrong', 'hinted'] as const) {
      expect(applyOutcome(typed, outcome, ctx('2026-12-01'))!.kind).toBe('sentence');
    }
    expect(applyOutcome(card(3, '2026-12-01'), 'wrong', ctx('2026-12-01'))).not.toHaveProperty('kind');
  });

  it('khoảng cuối (30) lặp lại 30 ngày', () => {
    expect(applyOutcome(card(30, '2026-12-01'), 'correct', ctx('2026-12-01'))).toMatchObject({
      ivl: 30,
      due: '2026-12-31',
    });
  });

  it('đúng khi chưa đến hạn → không đổi', () => {
    expect(applyOutcome(card(3, '2026-12-02'), 'correct', ctx('2026-12-01'))).toBeUndefined();
  });

  it('qua cuối tháng, cuối năm và ngày 29/2 năm nhuận', () => {
    expect(applyOutcome(undefined, 'correct', ctx('2026-12-31'))!.due).toBe('2027-01-01');
    expect(applyOutcome(card(1, '2028-02-26'), 'correct', ctx('2028-02-26'))!.due).toBe('2028-02-29');
    expect(applyOutcome(card(14, '2028-02-15'), 'correct', ctx('2028-02-15'))!.due).toBe('2028-03-16');
    expect(applyOutcome(undefined, 'wrong', ctx('2027-02-28'))!.due).toBe('2027-03-01');
  });
});

describe('outcomesOf', () => {
  it('mỗi id một kết quả: sai thắng Đèn Pin, Đèn Pin thắng đúng; trùng id chỉ một lần', () => {
    const out = outcomesOf({
      stars: 2,
      firstTry: ['a', 'b', 'c', 'a'],
      wrong: ['c', 'd', 'd'],
      hinted: ['b', 'c', 'e'],
    });
    expect([...out].sort()).toEqual([
      ['a', 'correct'],
      ['b', 'hinted'],
      ['c', 'wrong'],
      ['d', 'wrong'],
      ['e', 'hinted'],
    ]);
    expect([...outcomesOf({ stars: 1, firstTry: ['a'], wrong: [] })]).toEqual([['a', 'correct']]);
  });
});

describe('isLearnItemId', () => {
  it('chỉ id mục học của các bộ từ', () => {
    expect(isLearnItemId('en-apple')).toBe(true);
    expect(isLearnItemId('ja-mizu')).toBe(true);
    expect(isLearnItemId('あ')).toBe(false);
    expect(isLearnItemId('s-1')).toBe(false);
    expect(isLearnItemId('en-khong-co')).toBe(false);
  });
});
