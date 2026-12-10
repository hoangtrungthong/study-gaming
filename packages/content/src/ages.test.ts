import { describe, expect, it } from 'vitest';
import { AGE_GROUPS, isLittle } from './ages';

describe('nhóm tuổi', () => {
  it('bốn nhóm, nhỏ tới lớn', () => {
    expect(AGE_GROUPS).toEqual(['hat', 'mam', 'choi', 'cay']);
  });

  it('trẻ nhỏ là Hạt và Mầm; thiếu nhóm thì không phải trẻ nhỏ', () => {
    expect(AGE_GROUPS.filter(isLittle)).toEqual(['hat', 'mam']);
    expect(isLittle(null)).toBe(false);
    expect(isLittle(undefined)).toBe(false);
  });
});
