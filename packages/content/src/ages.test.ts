import { describe, expect, it } from 'vitest';
import { AGE_GROUPS, isLittle, switchNeedsGate } from './ages';

describe('nhóm tuổi', () => {
  it('bốn nhóm, nhỏ tới lớn', () => {
    expect(AGE_GROUPS).toEqual(['hat', 'mam', 'choi', 'cay']);
  });

  it('trẻ nhỏ là Hạt và Mầm; thiếu nhóm thì không phải trẻ nhỏ', () => {
    expect(AGE_GROUPS.filter(isLittle)).toEqual(['hat', 'mam']);
    expect(isLittle(null)).toBe(false);
    expect(isLittle(undefined)).toBe(false);
  });

  it('đổi hồ sơ: chỉ rời trẻ nhỏ sang nhóm lớn mới cần cổng (P2-Q33); chưa có hồ sơ đang chơi thì không', () => {
    const gated = AGE_GROUPS.flatMap((from) =>
      AGE_GROUPS.filter((to) => switchNeedsGate(from, to)).map((to) => `${from}>${to}`),
    );
    expect(gated).toEqual(['hat>choi', 'hat>cay', 'mam>choi', 'mam>cay']);
    expect(switchNeedsGate(null, 'cay')).toBe(false);
    expect(switchNeedsGate(undefined, 'choi')).toBe(false);
  });
});
