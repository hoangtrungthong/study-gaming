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
import { addDays } from './day';
import type { SrsCard } from './types';

const ctx = (today: string): SrsContext => ({ today, at: `${today}T10:00:00.000Z`, deviceId: 'dev-a' });
/** Thẻ gói 5; ease mặc định 230 khác `EASE_START` để thấy luật đọc ease của thẻ. */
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

describe('applyOutcome — lịch thích ứng (learning-loop design §2.1)', () => {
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

  it('sai → 1 ngày, ngày mai, ease −20, thêm một lần quên (kể cả khi chưa đến hạn)', () => {
    expect(applyOutcome(card(14, '2026-12-10', 2), 'wrong', ctx('2026-12-01'))).toEqual({
      due: '2026-12-02',
      ivl: 1,
      ease: 210,
      lapses: 3,
      ...stamp('2026-12-01'),
    });
  });

  it('sai không đưa ease xuống dưới sàn 130', () => {
    expect(applyOutcome(card(3, '2026-12-01', 5, 145), 'wrong', ctx('2026-12-01'))!.ease).toBe(130);
    expect(applyOutcome(card(3, '2026-12-01', 6, 130), 'wrong', ctx('2026-12-01'))!.ease).toBe(130);
  });

  it('nhờ Đèn Pin → giữ khoảng và ease, ngày mai (đến hạn hay chưa)', () => {
    const expected = { due: '2026-12-02', ivl: 7, ease: 230, lapses: 1, ...stamp('2026-12-01') };
    expect(applyOutcome(card(7, '2026-12-10', 1), 'hinted', ctx('2026-12-01'))).toEqual(expected);
    expect(applyOutcome(card(7, '2026-11-20', 1), 'hinted', ctx('2026-12-01'))).toEqual(expected);
  });

  it('đúng khi chưa đến hạn → không đổi', () => {
    expect(applyOutcome(card(3, '2026-12-02'), 'correct', ctx('2026-12-01'))).toBeUndefined();
  });

  it('đúng đúng hạn: ivl = floor(ivl × ease / 100), ít nhất ivl + 1; ease +5; đến hạn theo khoảng mới', () => {
    expect(applyOutcome(card(5, '2026-12-01', 2, 260), 'correct', ctx('2026-12-01'))).toEqual({
      due: '2026-12-14',
      ivl: 13,
      ease: 265,
      lapses: 2,
      ...stamp('2026-12-01'),
    });
    // floor(1 × 190 / 100) = 1 < ivl + 1
    expect(applyOutcome(card(1, '2026-12-01', 3, 190), 'correct', ctx('2026-12-01'))).toMatchObject({
      ivl: 2,
      ease: 195,
      due: '2026-12-03',
    });
  });

  /** Ôn đúng đúng ngày đến hạn `n` lần liên tiếp, bắt đầu từ thẻ vừa tạo / vừa sai (`ivl` 1). */
  function chain(ease: number, n: number) {
    let c = card(1, '2026-12-01', 0, ease);
    const out: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      c = applyOutcome(c, 'correct', ctx(c.due))!;
      out.push([c.ivl, c.ease]);
    }
    return out;
  }

  it('chuỗi §2.2, ease 250 (luôn đúng): 2, 5, 13, 34, trần 60', () => {
    expect(chain(250, 6)).toEqual([
      [2, 255],
      [5, 260],
      [13, 265],
      [34, 270],
      [60, 275],
      [60, 280],
    ]);
  });

  it('chuỗi §2.2, ease 190 (thẻ chuyển từ ≥ 3 lần quên): 2, 3, 6, 12, 25', () => {
    expect(chain(190, 5)).toEqual([
      [2, 195],
      [3, 200],
      [6, 205],
      [12, 210],
      [25, 215],
    ]);
  });

  it('ôn trễ: cộng nửa số ngày trễ (làm tròn xuống) vào ivl trước khi nhân (ví dụ §2.2: trễ 4 → 18)', () => {
    const at = (today: string) => applyOutcome(card(5, '2026-12-10', 0, 260), 'correct', ctx(today))!;
    expect(at('2026-12-14')).toMatchObject({ ivl: 18, ease: 265, due: '2027-01-01' });
    expect(at('2026-12-11').ivl).toBe(13); // trễ 1 → floor(1/2) = 0
    expect(at('2026-12-13').ivl).toBe(15); // trễ 3 → base 6 → floor(15,6)
  });

  it('trễ tính tối đa bằng ivl: trễ đúng ivl và trễ rất xa ra cùng khoảng', () => {
    const at = (today: string) => applyOutcome(card(5, '2026-12-10', 0, 260), 'correct', ctx(today))!.ivl;
    expect(at('2026-12-15')).toBe(18); // trễ 5 = ivl → base 7
    expect(at('2027-12-10')).toBe(18);
  });

  it('trần ease 300 và trần ivl 60', () => {
    expect(applyOutcome(card(10, '2026-12-01', 0, 300), 'correct', ctx('2026-12-01'))).toMatchObject({
      ivl: 30,
      ease: 300,
    });
    expect(applyOutcome(card(10, '2026-12-01', 0, 298), 'correct', ctx('2026-12-01'))!.ease).toBe(300);
    expect(applyOutcome(card(60, '2026-12-01', 0, 130), 'correct', ctx('2026-12-01'))).toMatchObject({
      ivl: 60,
      due: '2027-01-30',
    });
    expect(applyOutcome(card(59, '2026-11-01', 0, 300), 'correct', ctx('2026-12-01'))!.ivl).toBe(60);
  });

  it('giữ loại thẻ (kể cả loại của bản sau) qua mọi kết quả', () => {
    const typed = { ...card(3, '2026-12-01'), kind: 'sentence' };
    for (const outcome of ['correct', 'wrong', 'hinted'] as const) {
      expect(applyOutcome(typed, outcome, ctx('2026-12-01'))!.kind).toBe('sentence');
    }
    expect(applyOutcome(card(3, '2026-12-01'), 'wrong', ctx('2026-12-01'))).not.toHaveProperty('kind');
    expect(applyOutcome(card(3, '2026-12-01'), 'correct', ctx('2026-12-01'))).not.toHaveProperty('kind');
  });

  it('qua cuối tháng, cuối năm và ngày 29/2 năm nhuận', () => {
    expect(applyOutcome(undefined, 'correct', ctx('2026-12-31'))!.due).toBe('2027-01-01');
    expect(applyOutcome(card(1, '2028-02-27', 0, 250), 'correct', ctx('2028-02-27'))!.due).toBe('2028-02-29');
    // floor(14 × 250 / 100) = 35 ngày, qua 29/2
    expect(applyOutcome(card(14, '2028-02-15', 0, 250), 'correct', ctx('2028-02-15'))!.due).toBe('2028-03-21');
    expect(applyOutcome(card(5, '2026-12-20', 0, 250), 'correct', ctx('2026-12-20'))!.due).toBe('2027-01-01');
    expect(applyOutcome(undefined, 'wrong', ctx('2027-02-28'))!.due).toBe('2027-03-01');
  });

  it('mọi tổ hợp ivl 1…60 × ease 130…300 × trễ 0…ivl: phép chia số thực cho cùng kết quả với phép chia số nguyên', () => {
    let checked = 0;
    for (let ivl = 1; ivl <= IVL_MAX; ivl++) {
      for (let ease = EASE_MIN; ease <= EASE_MAX; ease++) {
        for (let late = 0; late <= ivl; late++) {
          const base = ivl + (late >> 1);
          const exact = Number((BigInt(base) * BigInt(ease)) / 100n);
          const want = Math.min(IVL_MAX, Math.max(ivl + 1, exact));
          const today = addDays('2026-12-01', late);
          const got = applyOutcome(card(ivl, '2026-12-01', 0, ease), 'correct', ctx(today))!;
          if (got.ivl !== want || got.due !== addDays(today, want))
            throw new Error(`${ivl}/${ease}/${late}: ${got.ivl}`);
          checked++;
        }
      }
    }
    expect(checked).toBe(60 * 171 + 171 * ((60 * 61) / 2));
    // Khoảng 330 nghìn lượt: cho máy CI chậm / đo độ phủ đủ thời gian
  }, 60_000);

  it('chuỗi dài tất định: mọi trường là số nguyên trong khoảng, chạy lại ra cùng kết quả', () => {
    const run = () => {
      let seed = 20261214;
      const next = () => (seed = (seed * 48271) % 2147483647);
      let today = '2026-12-14';
      let c: SrsCard | undefined;
      const log: SrsCard[] = [];
      for (let i = 0; i < 2000; i++) {
        const r = next() % 10;
        const outcome = r < 6 ? 'correct' : r < 8 ? 'hinted' : 'wrong';
        c = applyOutcome(c, outcome, ctx(today)) ?? c;
        log.push(c!);
        today = addDays(today, 1 + (next() % 40));
      }
      return log;
    };
    const log = run();
    for (const c of log) {
      for (const n of [c.ivl, c.ease, c.lapses]) expect(Number.isInteger(n)).toBe(true);
      expect(c.ivl).toBeGreaterThanOrEqual(1);
      expect(c.ivl).toBeLessThanOrEqual(IVL_MAX);
      expect(c.ease).toBeGreaterThanOrEqual(EASE_MIN);
      expect(c.ease).toBeLessThanOrEqual(EASE_MAX);
    }
    expect(log.some((c) => c.ivl === IVL_MAX)).toBe(true);
    expect(log.some((c) => c.ease === EASE_MIN)).toBe(true);
    expect(run()).toEqual(log);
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
