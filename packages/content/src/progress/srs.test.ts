import { describe, expect, it } from 'vitest';
import { SRS_INTERVALS, SRS_LAST_STEP, applyOutcome, isDue, isLearnItemId, outcomesOf, type SrsContext } from './srs';
import type { SrsCard } from './types';

const ctx = (today: string): SrsContext => ({ today, at: `${today}T10:00:00.000Z`, deviceId: 'dev-a' });
const card = (step: number, due: string, lapses = 0): SrsCard => ({
  step,
  due,
  lapses,
  updatedAt: '2026-01-01T00:00:00.000Z',
  updatedBy: 'dev-b',
});
const stamp = (today: string) => ({ updatedAt: `${today}T10:00:00.000Z`, updatedBy: 'dev-a' });

describe('SRS_INTERVALS', () => {
  it('theo SR-Q1: 1, 3, 7, 14, 30 ngày', () => {
    expect(SRS_INTERVALS).toEqual([1, 3, 7, 14, 30]);
    expect(SRS_LAST_STEP).toBe(4);
  });
});

describe('isDue', () => {
  it('đến hạn khi ngày đến hạn không sau hôm nay', () => {
    expect(isDue(card(0, '2026-12-01'), '2026-12-01')).toBe(true);
    expect(isDue(card(0, '2026-11-30'), '2026-12-01')).toBe(true);
    expect(isDue(card(0, '2026-12-02'), '2026-12-01')).toBe(false);
  });
});

describe('applyOutcome — bảng design §2', () => {
  it.each(['correct', 'wrong', 'hinted'] as const)('thẻ chưa có, %s → bậc 0, đến hạn ngày mai', (outcome) => {
    expect(applyOutcome(undefined, outcome, ctx('2026-12-01'))).toEqual({
      step: 0,
      due: '2026-12-02',
      lapses: 0,
      ...stamp('2026-12-01'),
    });
  });

  it('sai → bậc 0, ngày mai, thêm một lần quên (kể cả khi chưa đến hạn)', () => {
    expect(applyOutcome(card(3, '2026-12-10', 2), 'wrong', ctx('2026-12-01'))).toEqual({
      step: 0,
      due: '2026-12-02',
      lapses: 3,
      ...stamp('2026-12-01'),
    });
  });

  it('nhờ Đèn Pin → giữ bậc, ngày mai', () => {
    expect(applyOutcome(card(2, '2026-12-10', 1), 'hinted', ctx('2026-12-01'))).toEqual({
      step: 2,
      due: '2026-12-02',
      lapses: 1,
      ...stamp('2026-12-01'),
    });
  });

  it('đúng khi đến hạn → lên một bậc, đến hạn theo khoảng của bậc mới', () => {
    expect(applyOutcome(card(0, '2026-11-20'), 'correct', ctx('2026-12-01'))).toMatchObject({
      step: 1,
      due: '2026-12-04',
    });
    expect(applyOutcome(card(1, '2026-12-01'), 'correct', ctx('2026-12-01'))).toMatchObject({
      step: 2,
      due: '2026-12-08',
    });
    expect(applyOutcome(card(3, '2026-12-01', 4), 'correct', ctx('2026-12-01'))).toEqual({
      step: 4,
      due: '2026-12-31',
      lapses: 4,
      ...stamp('2026-12-01'),
    });
  });

  it('giữ loại thẻ (kể cả loại của bản sau) qua mọi kết quả', () => {
    const typed = { ...card(1, '2026-12-01'), kind: 'sentence' };
    for (const outcome of ['correct', 'wrong', 'hinted'] as const) {
      expect(applyOutcome(typed, outcome, ctx('2026-12-01'))!.kind).toBe('sentence');
    }
    expect(applyOutcome(card(1, '2026-12-01'), 'wrong', ctx('2026-12-01'))).not.toHaveProperty('kind');
  });

  it('bậc cuối lặp lại 30 ngày', () => {
    expect(applyOutcome(card(4, '2026-12-01'), 'correct', ctx('2026-12-01'))).toMatchObject({
      step: 4,
      due: '2026-12-31',
    });
  });

  it('đúng khi chưa đến hạn → không đổi', () => {
    expect(applyOutcome(card(1, '2026-12-02'), 'correct', ctx('2026-12-01'))).toBeUndefined();
  });

  it('qua cuối tháng, cuối năm và ngày 29/2 năm nhuận', () => {
    expect(applyOutcome(undefined, 'correct', ctx('2026-12-31'))!.due).toBe('2027-01-01');
    expect(applyOutcome(card(0, '2028-02-26'), 'correct', ctx('2028-02-26'))!.due).toBe('2028-02-29');
    expect(applyOutcome(card(3, '2028-02-15'), 'correct', ctx('2028-02-15'))!.due).toBe('2028-03-16');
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
